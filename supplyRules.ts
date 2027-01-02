import { Attack, Defence } from '@civ-clone/core-unit/Yields';
import Action from '@civ-clone/core-unit/Rules/Action';
import { BuildDepot } from './BuildDepot';
import Built from '@civ-clone/core-tile-improvement/Rules/Built';
import Captured from '@civ-clone/core-city/Rules/Captured';
import City from '@civ-clone/core-city/City';
import Created from '@civ-clone/core-city/Rules/Created';
import Criterion from '@civ-clone/core-rule/Criterion';
import Defeated from '@civ-clone/core-player/Rules/Defeated';
import { Depot } from './Depot';
import Destroyed from '@civ-clone/core-city/Rules/Destroyed';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import High from '@civ-clone/core-rule/Priorities/High';
import Low from '@civ-clone/core-rule/Priorities/Low';
import MayBuildDepot from './Rules';
import Moved from '@civ-clone/core-unit/Rules/Moved';
import MovementCost from '@civ-clone/core-unit/Rules/MovementCost';
import PillageTarget from '@civ-clone/base-unit-action-pillage/Rules/PillageTarget';
import Pillageable from '@civ-clone/base-unit-action-pillage/Rules/Pillageable';
import Pillaged from '@civ-clone/core-tile-improvement/Rules/Pillaged';
import Player from '@civ-clone/core-player/Player';
import Rule from '@civ-clone/core-rule/Rule';
import Strength from '@civ-clone/core-unit/Rules/Strength';
import { Supply } from './supply';
import Tile from '@civ-clone/core-world/Tile';
import TileImprovement from '@civ-clone/core-tile-improvement/TileImprovement';
import Transferred from '@civ-clone/core-city/Rules/Transferred';
import TurnStart from '@civ-clone/core-player/Rules/TurnStart';
import Unit from '@civ-clone/core-unit/Unit';
import UnitAction from '@civ-clone/core-unit/Action';
import UnitDestroyed from '@civ-clone/core-unit/Rules/Destroyed';

/** What being cut off is put down to in a unit's strength. */
export const CUT_OFF = 'Cut off';

/** The ids of the rules `supplyRules` makes. */
export const supplyRuleIds = (id: string) => ({
  build: `${id}:unit/action/build-depot`,
  buildTurns: `${id}:unit/movement-cost/build-depot`,
  captured: `${id}:city/captured/supply`,
  city: `${id}:city/created/depot`,
  defeated: `${id}:player/defeated/depots`,
  depotBuilt: `${id}:tile-improvement/built/supply`,
  depotGone: `${id}:tile-improvement/pillaged/supply`,
  destroyed: `${id}:city/destroyed/supply`,
  forget: `${id}:unit/destroyed/supply`,
  founded: `${id}:city/created/supply`,
  mayBuild: `${id}:unit/may-build-depot/supply`,
  pillage: `${id}:tile-improvement/pillageable/depot`,
  pillageFirst: `${id}:unit/pillage-target/depot`,
  strength: `${id}:unit/strength/supply`,
  taken: `${id}:unit/moved/take-depot`,
  transferred: `${id}:city/transferred/supply`,
  turn: `${id}:player/turn-start/supply`,
});

const isDepot = (improvement: TileImprovement): boolean =>
  improvement instanceof Depot;

/** The rules that count who is cut off and weaken them, and that let depots be built, taken and burnt. */
export const supplyRules = (game: Game, supply: Supply, id: string): Rule[] => {
  const ids = supplyRuleIds(id),
    changed = (): void => supply.changed();

  return [
    new TurnStart(
      ids.turn,
      new Effect((player: Player): void => supply.count(player))
    ),
    new UnitDestroyed(
      ids.forget,
      // Once it is gone, so that whoever is told of it finds the way open.
      new Low(),
      new Effect((unit: Unit): void => supply.forget(unit))
    ),
    // After everything that makes a unit stronger, as a share of what that comes to.
    new Strength(
      ids.strength,
      new Low(),
      new Effect(
        (
          attacker: Unit,
          defender: Unit,
          attack: Attack,
          defence: Defence
        ): void => {
          const attacking = supply.weakness(attacker),
            defending = supply.weakness(defender);

          if (attacking > 0) {
            attack.subtract(attack.value() * attacking, CUT_OFF);
          }

          if (defending > 0) {
            defence.subtract(defence.value() * defending, CUT_OFF);
          }
        }
      )
    ),
    new Action(
      ids.build,
      new Criterion(
        (unit: Unit, to: Tile, from: Tile = unit.tile()): boolean =>
          to === from && from === unit.tile()
      ),
      new Criterion((unit: Unit): boolean => unit.moves().value() >= 0.1),
      new Criterion((unit: Unit): boolean =>
        game.rules.process(MayBuildDepot, unit).every((may) => may)
      ),
      // One that no supply comes to would feed nobody. Asked last, and afresh, as the line may have been cut or fought
      //  open since the turn started. It isn't asked of one under way, which the enemy may cut off.
      new Criterion((unit: Unit): boolean =>
        supply.reach(unit.player()).has(unit.tile())
      ),
      new Effect(
        (unit: Unit, to: Tile, from: Tile = unit.tile()): UnitAction =>
          new BuildDepot(
            from,
            to,
            unit,
            game.rules,
            game.turn,
            game.pendingEffects
          )
      )
    ),
    new MovementCost(
      ids.buildTurns,
      new Criterion(
        (unit: Unit, action: UnitAction): boolean =>
          action instanceof BuildDepot
      ),
      new Effect((): number => supply.numbers.depotTurns)
    ),
    // An enemy army that comes to a depot eats from it. After whatever else a move does, and asked only then: a move
    //  on to it in peacetime is what makes an enemy of them.
    new Moved(
      ids.taken,
      new Low(),
      new Criterion((unit: Unit): boolean => !unit.destroyed()),
      new Effect((unit: Unit): void => void supply.take(unit))
    ),
    new MayBuildDepot(
      ids.mayBuild,
      new Effect((unit: Unit): boolean => supply.canBuildDepot(unit))
    ),
    new Defeated(
      ids.defeated,
      new Effect((player: Player): void => supply.abandon(player))
    ),
    new Pillageable(
      ids.pillage,
      new Criterion(isDepot),
      new Effect((): boolean => true)
    ),
    // Before the road it stands on.
    new PillageTarget(
      ids.pillageFirst,
      new High(),
      new Criterion(
        (unit: Unit, tile: Tile, candidates: TileImprovement[]): boolean =>
          candidates.some(isDepot)
      ),
      new Effect((unit: Unit, tile: Tile, candidates: TileImprovement[]) =>
        candidates.find(isDepot)
      )
    ),
    // Where supply comes from, or what is in its way, isn't what it was.
    ...[
      new Captured(ids.captured, new Low(), new Effect(changed)),
      new Transferred(ids.transferred, new Low(), new Effect(changed)),
      new Destroyed(ids.destroyed, new Low(), new Effect(changed)),
      new Created(ids.founded, new Low(), new Effect(changed)),
      new Built(
        ids.depotBuilt,
        new Low(),
        new Criterion((tile: Tile, depot: TileImprovement) => isDepot(depot)),
        new Effect(changed)
      ),
      new Pillaged(
        ids.depotGone,
        new Low(),
        new Criterion((tile: Tile, depot: TileImprovement) => isDepot(depot)),
        new Effect(changed)
      ),
    ],
    // A city feeds an army itself.
    new Created(
      ids.city,
      new Effect((city: City): void => {
        const depot = supply.depotAt(city.tile());

        if (depot !== null) {
          game.rules.process(Pillaged, city.tile(), depot);
        }
      })
    ),
  ];
};

export default supplyRules;
