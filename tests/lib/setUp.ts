import { Attack, Defence, Movement } from '@civ-clone/core-unit/Yields';
import { Land, Water } from '@civ-clone/core-terrain/Types';
import City from '@civ-clone/core-city/City';
import Civilization from '@civ-clone/core-civilization/Civilization';
import Built from '@civ-clone/core-tile-improvement/Rules/Built';
import {
  Depot,
  Shortage,
  Supply,
  SupplyOptions,
  SupplyStrategy,
  supplyRules,
} from '../..';
import CityCreated from '@civ-clone/core-city/Rules/Created';
import Criterion from '@civ-clone/core-rule/Criterion';
import Destroyed from '@civ-clone/core-unit/Rules/Destroyed';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import Generator from '@civ-clone/core-world-generator/Generator';
import Move from '@civ-clone/base-unit-action-move/Move';
import Moved from '@civ-clone/core-unit/Rules/Moved';
import MovesRule from '@civ-clone/core-unit/Rules/Action';
import Pillaged from '@civ-clone/core-tile-improvement/Rules/Pillaged';
import MovementCost from '@civ-clone/core-unit/Rules/MovementCost';
import ValidateMove from '@civ-clone/core-unit/Rules/ValidateMove';
import Player from '@civ-clone/core-player/Player';
import Terrain from '@civ-clone/core-terrain/Terrain';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import UnitCreated from '@civ-clone/core-unit/Rules/Created';
import { Yield as UnitYield } from '@civ-clone/core-unit/Rules/Yield';
import World from '@civ-clone/core-world/World';
import Yield from '@civ-clone/core-yield/Yield';
import { hydrate } from '@civ-clone/core-save-game/hydrate';
import { registerClasses } from '@civ-clone/core-save-game/registerClasses';
import { instance as pendingEffects } from '@civ-clone/core-pending-effect';
import { save } from '@civ-clone/core-save-game/save';

export class Field extends Land {}
export class Sea extends Water {}
export class Wei extends Civilization {}
export class Shu extends Civilization {}
export class Foot extends Unit {}
export class Horse extends Unit {}
export class Settlers extends Unit {}

/** 15 wide and 9 high, with the sea down the east edge. */
class Fields extends Generator {
  async generate(): Promise<Terrain[]> {
    return Array.from({ length: 135 }, (_, index) =>
      index % 15 === 14 ? new Sea() : new Field()
    );
  }
}

const STATS = new Map<unknown, [number, number, number]>([
  [Foot, [2, 2, 1]],
  [Horse, [4, 2, 2]],
  [Settlers, [0, 1, 1]],
]);

export const automatic = new Set<string>();

/** A game with the least a rule set does, and supply lines. */
export const newGame = (
  more: SupplyOptions = {}
): { game: Game; supply: Supply; strategy: SupplyStrategy } => {
  // The handlers of delayed actions are registered with the one registry, as a real game's is.
  const game = new Game({ pendingEffects }),
    supply = new Supply(game, {
      automatic: (player: Player): boolean => automatic.has(player.id()),
      ...more,
    });

  game.rules.register(
    new UnitCreated(
      new Effect((unit: Unit): void => game.units.register(unit))
    ),
    new UnitYield(
      new Effect((unit: Unit, unitYield: Yield): void => {
        const index = [Attack, Defence, Movement].findIndex(
          (Type) => unitYield instanceof Type
        );

        if (index !== -1) {
          unitYield.set(STATS.get(unit.constructor)![index], 'test');
        }
      })
    ),
    new Destroyed(
      new Effect((unit: Unit): void => {
        game.units.unregister(unit);
        unit.setDestroyed();
      })
    ),
    new CityCreated(
      new Effect((city: City): void => game.cities.register(city))
    ),
    new Built(
      new Effect((tile, improvement): void =>
        game.tileImprovements.register(improvement)
      )
    ),
    new Pillaged(
      new Effect((tile, improvement): void =>
        game.tileImprovements.unregister(improvement)
      )
    ),
    new MovesRule(
      new Criterion(
        (unit: Unit, to: Tile, from: Tile = unit.tile()): boolean =>
          to.isNeighbourOf(from) && to.isLand()
      ),
      new Effect(
        (unit: Unit, to: Tile, from: Tile = unit.tile()) =>
          new Move(from, to, unit, game.rules)
      )
    ),
    new MovementCost(
      new Criterion((unit: Unit, action) => action instanceof Move),
      new Effect((): number => 1)
    ),
    new ValidateMove(
      new Effect((unit: Unit, cost: number): boolean => {
        unit.moves().subtract(cost, 'test');

        return true;
      })
    ),
    ...(supplyRules(game, supply, 'test') as any[])
  );
  game.engine.registerPlugins({ '@civ-clone/base-supply': 'test' });
  registerClasses(game);
  game.classes.register(
    ...([Field, Sea, Foot, Horse, Settlers, Depot, Shortage, Wei, Shu] as any[])
  );

  return { game, supply, strategy: new SupplyStrategy(game, supply) };
};

export const setUp = async (more: SupplyOptions = {}) => {
  const { game, supply, strategy } = newGame(more),
    world = await new World(
      new Fields(9, 15, { wrapX: false, wrapY: false }),
      game.rules,
      game.landMasses
    ).build(),
    [cao, yuan] = [new Player(game.rules), new Player(game.rules)],
    told: string[] = [];

  cao.setCivilization(new Wei());
  yuan.setCivilization(new Shu());
  game.players.register(cao, yuan);
  automatic.clear();

  ['short', 'restored', 'depot-taken'].forEach((what) =>
    game.engine.on(`supply:${what}`, () => told.push(what))
  );

  const at = (x: number, y: number): Tile => world.get(x, y);

  return {
    game,
    supply,
    strategy,
    cao,
    yuan,
    told,
    at,
    unit: (
      player: Player,
      UnitType: typeof Unit,
      x: number,
      y: number
    ): Unit => {
      const unit = new UnitType(null, player, at(x, y), game.rules);

      unit.moves().set(unit.movement().value(), 'test');
      unit.setActive();

      return unit;
    },
    city: (player: Player, name: string, x: number, y: number): City =>
      new City(player, at(x, y), name, game.rules),
    depot: (player: Player, x: number, y: number): Depot =>
      new Depot(at(x, y), player, game.rules),
  };
};

/** The game as it is once saved and loaded into another. */
export const reload = (game: Game): ReturnType<typeof newGame> => {
  const file = save(game, { name: 'test', createdAt: 0 }),
    loaded = newGame();

  hydrate(JSON.parse(JSON.stringify(file)), loaded.game);

  return loaded;
};

export default setUp;
