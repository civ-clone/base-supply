import { BuildDepot, BuildingDepot } from './BuildDepot';
import City from '@civ-clone/core-city/City';
import Game from '@civ-clone/core-game/Game';
import Move from '@civ-clone/base-unit-action-move/Move';
import Player from '@civ-clone/core-player/Player';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import Strategy from '@civ-clone/core-strategy/Strategy';
import { Supply } from './supply';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';

/**
 * How a computer player's armies mind their supply, for a game to register ahead of what else moves them:
 *
 * - near the end of its line, an army stops to build a depot, if there is an enemy about or it has had to come back for
 *   want of one;
 * - one that has been cut off for as long as it can carry goes back towards supply, unless there is an enemy's city
 *   near enough to take.
 *
 * Any other it leaves to the strategies after it.
 */
export class SupplyStrategy extends Strategy {
  private _game: Game;
  private _supply: Supply;
  // Each player's reach as their turn began: their lines hardly change as they move, and each unit asks.
  private _reach = new WeakMap<
    Player,
    { turn: number; reach: Map<Tile, number> }
  >();

  // Those that ran short and turned back: they'd only do the same again with no depot to go on from. Not saved, so one
  //  loaded on its way back may go out once more without.
  private _returning = new WeakSet<Unit>();

  constructor(game: Game, supply: Supply) {
    super(game.rules);

    this._game = game;
    this._supply = supply;
  }

  handles(action: PlayerAction): boolean {
    const unit = action.value();

    return (
      unit instanceof Unit &&
      this._supply.options.automatic?.(action.player()) === true &&
      this._supply.needsSupply(unit)
    );
  }

  attempt(action: PlayerAction): boolean {
    const unit = action.value() as Unit,
      left = this._reachOf(unit.player()).get(unit.tile());

    if (left === undefined) {
      return (
        this._supply.turnsShort(unit) >= this._supply.numbers.carried &&
        !this._enemyCityWithin(unit, 2) &&
        this._goBack(unit)
      );
    }

    if (
      left > this._supply.numbers.range / 3 ||
      !(
        this._returning.has(unit) ||
        this._enemyCityWithin(unit, this._supply.numbers.range * 2)
      )
    ) {
      return false;
    }

    this._returning.delete(unit);

    return this._build(unit);
  }

  private _reachOf(player: Player): Map<Tile, number> {
    const turn = this._game.turn.value(),
      known = this._reach.get(player);

    if (known?.turn === turn) {
      return known.reach;
    }

    const reach = this._supply.reach(player);

    this._reach.set(player, { turn, reach });

    return reach;
  }

  private _build(unit: Unit): boolean {
    const [build] = unit
      .actions()
      .filter((action): boolean => action instanceof BuildDepot);

    // Another of the same army is at it.
    if (
      build === undefined ||
      this._game.units
        .getByTile(unit.tile())
        .some((other: Unit): boolean => other.busy() instanceof BuildingDepot)
    ) {
      return false;
    }

    unit.action(build);

    return true;
  }

  // One step towards the nearest tile in supply, by a way a supply line could take, round any enemy.
  private _goBack(unit: Unit): boolean {
    const reach = this._reachOf(unit.player()),
      from = unit.tile(),
      blocked = this._supply.blocked(unit.player()),
      cameFrom = new Map<Tile, Tile>([[from, from]]),
      // Further than it would be worth going.
      most = (this._supply.numbers.range * 2 + 1) ** 2;
    let edge = [from];

    while (edge.length > 0 && cameFrom.size <= most) {
      const next: Tile[] = [];

      for (const tile of edge) {
        for (const neighbour of tile.getNeighbours()) {
          if (
            cameFrom.has(neighbour) ||
            blocked.has(neighbour) ||
            this._supply.stepCost(neighbour, unit.player()) === null
          ) {
            continue;
          }

          cameFrom.set(neighbour, tile);

          if (reach.has(neighbour)) {
            return this._stepTowards(unit, neighbour, cameFrom);
          }

          next.push(neighbour);
        }
      }

      edge = next;
    }

    return false;
  }

  private _stepTowards(
    unit: Unit,
    to: Tile,
    cameFrom: Map<Tile, Tile>
  ): boolean {
    let step = to;

    while (cameFrom.get(step) !== unit.tile()) {
      step = cameFrom.get(step)!;
    }

    const [move] = unit
      .actions(step)
      .filter((action): boolean => action.constructor === Move);

    if (move === undefined) {
      return false;
    }

    unit.action(move);
    this._returning.add(unit);

    return unit.tile() === step;
  }

  private _enemyCityWithin(unit: Unit, tiles: number): boolean {
    return this._game.cities
      .entries()
      .some(
        (city: City): boolean =>
          !city.destroyed() &&
          this._supply.isEnemy(unit.player(), city.player()) &&
          city.tile().distanceFrom(unit.tile()) <= tiles
      );
  }
}

export default SupplyStrategy;
