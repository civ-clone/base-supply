import City from '@civ-clone/core-city/City';
import { Depot } from './Depot';
import Game from '@civ-clone/core-game/Game';
import Pillaged from '@civ-clone/core-tile-improvement/Rules/Pillaged';
import Player from '@civ-clone/core-player/Player';
import { Shortage, ShortageRegistry, shortages } from './Shortage';
import Tile from '@civ-clone/core-world/Tile';
import TileImprovement from '@civ-clone/core-tile-improvement/TileImprovement';
import Unit from '@civ-clone/core-unit/Unit';

export type SupplyNumbers = {
  /** How far supply goes from a city or a depot, as the sum of `stepCost` along the way. */
  range: number;
  /** For how many turns an army lives on what it carries, before it is any weaker. */
  carried: number;
  /** How much weaker each turn after those makes it, as a share of its strength. */
  weakerEach: number;
  /** And the most it is weakened by. */
  weakest: number;
  /** How many turns a depot takes to build. */
  depotTurns: number;
  /** The fewest tiles between one player's depots, and between a depot and their cities. */
  depotsApart: number;
};

/** First guesses, for a game to change. */
export const NUMBERS: SupplyNumbers = {
  range: 5,
  carried: 2,
  weakerEach: 0.1,
  weakest: 0.5,
  depotTurns: 2,
  depotsApart: 4,
};

export type SupplyOptions = {
  numbers?: Partial<SupplyNumbers>;
  /** What carrying supply on to `tile` costs, or `null` where it can't go. 1 on land and never by water, if not given. */
  stepCost?: (tile: Tile, player: Player) => number | null;
  /** Whether `other` cuts `player`'s lines: everyone else does, if not given. */
  isEnemy?: (player: Player, other: Player) => boolean;
  /** Whether `player` is supplied from `other`'s cities and depots too, as an ally might be. Nobody, if not given. */
  shares?: (player: Player, other: Player) => boolean;
  /** Which units need supply: those on land that can attack, if not given. */
  needsSupply?: (unit: Unit) => boolean;
  /** Which units can build a depot: the same, if not given. */
  buildsDepots?: (unit: Unit) => boolean;
  /** Whose armies see to their own supply (`SupplyStrategy`): computer players'. Nobody's, if not given. */
  automatic?: (player: Player) => boolean;
};

// A way supply comes, from its far end back to the city. Never changed once made, as a depot can better the way to tiles
//  that the way to it goes by.
type Way = { tile: Tile; before: Way | null };

/** Why a unit is out of supply as things are now, and what could be done about it (`Supply.why`). */
export type WhyCutOff = {
  /**
   * `blocked`: supply would come, but for an enemy on the way.
   * `far`: there is a way over land, but it's longer than supply goes.
   * `no-way`: there is none over land from any city.
   * `no-city`: there is no city to supply it.
   */
  reason: 'blocked' | 'far' | 'no-way' | 'no-city';
  /** Where the enemies in the way are, along the best way there is, the nearest to the unit first. All of them are. */
  blockers: Tile[];
  /** Where supply comes that the unit could go to in the fewest steps, past no enemy, or null where there's nowhere. */
  nearest: Tile | null;
  /** Where a depot would bring it into supply, the nearest such tile to it, or null where none would. */
  depot: Tile | null;
};

/**
 * A game's supply lines: how far they reach, who is beyond them, and what that does. Made once for a game, and given to
 *  `supplyRules`. What there is to save is in the game's `ShortageRegistry`, and the depots on its map.
 *
 * Supply goes out from a player's cities over land, tile by tile, as far as `range`, and again as far from each depot
 *  it reaches. It doesn't pass a tile an enemy's unit, city or depot is on: an army across the road cuts off what is
 *  beyond it, and a depot cut off is no use.
 */
export class Supply {
  readonly numbers: SupplyNumbers;
  readonly options: SupplyOptions;
  private _game: Game;
  // Each player's reach as it was last looked at (`lastReach`): worked out, so never saved.
  private _last = new WeakMap<Player, Map<Tile, number>>();

  constructor(game: Game, options: SupplyOptions = {}) {
    this._game = game;
    this.options = options;
    this.numbers = { ...NUMBERS, ...options.numbers };
  }

  registry(): ShortageRegistry {
    return this._game.extension(shortages);
  }

  /**
   * Every tile `player` is supplied on, and how much further supply could go from it. Worked out afresh each time, in
   *  one search of the map from all their cities: ask once and keep the answer while nothing moves.
   */
  reach(player: Player): Map<Tile, number> {
    return this.search(player, this.blocked(player));
  }

  // `reach`, past all but what's `blocked`, noting in `ways` how supply comes to each tile.
  private search(
    player: Player,
    blocked: ReadonlySet<Tile>,
    ways?: Map<Tile, Way>
  ): Map<Tile, number> {
    const left = new Map<Tile, number>(),
      { range } = this.numbers,
      depots = this.depotsFor(player);

    // Each tile whose reach has grown, to go on from: a tile may be come to again, by a better way.
    let edge: Tile[] = this._game.cities
      .entries()
      .filter(
        (city: City): boolean =>
          !city.destroyed() && this.supplies(city.player(), player)
      )
      .map((city: City): Tile => city.tile());

    edge.forEach((tile: Tile): void => {
      left.set(tile, range);
      ways?.set(tile, { tile, before: null });
    });

    while (edge.length > 0) {
      const next = new Set<Tile>();

      edge.forEach((tile: Tile): void => {
        const here = left.get(tile)!,
          before = ways?.get(tile) ?? null;

        tile.getNeighbours().forEach((neighbour: Tile): void => {
          if (blocked.has(neighbour)) {
            return;
          }

          const cost = this.stepCost(neighbour, player);

          if (cost === null || cost > here) {
            return;
          }

          const there = depots.has(neighbour) ? range : here - cost;

          if (there > (left.get(neighbour) ?? -1)) {
            left.set(neighbour, there);
            ways?.set(neighbour, { tile: neighbour, before });
            next.add(neighbour);
          }
        });
      });

      edge = [...next];
    }

    return left;
  }

  // Whether what is `owner`'s feeds `player`.
  private supplies(owner: Player, player: Player): boolean {
    return owner === player || this.options.shares?.(player, owner) === true;
  }

  // Where the depots are that feed `player` once supply comes to them.
  private depotsFor(player: Player): Set<Tile> {
    return new Set<Tile>(
      this.depots()
        .filter((depot: Depot): boolean =>
          this.supplies(depot.player(), player)
        )
        .map((depot: Depot): Tile => depot.tile())
    );
  }

  /**
   * `player`'s reach as it was when their units were last counted, which is as their turn started, or when a depot last
   *  changed hands: what their armies have been fed by. Cheap to ask, for a map to show. Read it, and don't change it.
   */
  lastReach(player: Player): ReadonlyMap<Tile, number> {
    let last = this._last.get(player);

    if (last === undefined) {
      last = this.reach(player);
      this._last.set(player, last);
    }

    return last;
  }

  /** Works out `player`'s reach again, and tells the engine which tiles have changed (`supply:reach`), if any have. */
  look(player: Player): ReadonlyMap<Tile, number> {
    const before = this._last.get(player) ?? new Map<Tile, number>(),
      now = this.reach(player),
      changed = [...new Set([...before.keys(), ...now.keys()])].filter(
        (tile: Tile): boolean => before.get(tile) !== now.get(tile)
      );

    this._last.set(player, now);

    if (changed.length > 0) {
      this._game.engine.emit('supply:reach', player, changed);
    }

    return now;
  }

  /**
   * Why `unit` is out of supply, as things are now rather than as its player's turn started, or null where it isn't.
   *  It says where enemies are whether its player can see them or not: whoever tells a person must leave those out.
   *  Worked out afresh, in a few searches of the map.
   */
  why(unit: Unit): WhyCutOff | null {
    const player = unit.player(),
      tile = unit.tile();

    if (!this.needsSupply(unit)) {
      return null;
    }

    const blocked = this.blocked(player),
      reach = this.search(player, blocked);

    if (reach.has(tile)) {
      return null;
    }

    const ways = new Map<Tile, Way>(),
      unblocked = this.search(player, new Set(), ways),
      nearest = this.nearestOnFoot(tile, player, blocked, (other) =>
        reach.has(other)
      ),
      depot = this.depotFor(unit, reach, blocked);

    if (unblocked.has(tile)) {
      // A line may pass a tile on the way to a depot and come back over it.
      const blockers = new Set<Tile>();

      for (
        let way: Way | null = ways.get(tile)!;
        way !== null;
        way = way.before
      ) {
        if (blocked.has(way.tile)) {
          blockers.add(way.tile);
        }
      }

      return { reason: 'blocked', blockers: [...blockers], nearest, depot };
    }

    return {
      reason:
        unblocked.size === 0
          ? 'no-city'
          : this.stepCost(tile, player) === null ||
            this.nearestOnFoot(tile, player, new Set(), (other) =>
              unblocked.has(other)
            ) === null
          ? 'no-way'
          : 'far',
      blockers: [],
      nearest,
      depot,
    };
  }

  // The tile fewest steps from `start` that is `wanted`, by tiles supply could be carried over that aren't `blocked`.
  private nearestOnFoot(
    start: Tile,
    player: Player,
    blocked: ReadonlySet<Tile>,
    wanted: (tile: Tile) => boolean
  ): Tile | null {
    const seen = new Set<Tile>([start]);

    // Added to as it's gone through, so the nearest come first.
    for (const tile of seen) {
      if (wanted(tile)) {
        return tile;
      }

      tile.getNeighbours().forEach((neighbour: Tile): void => {
        if (
          !blocked.has(neighbour) &&
          this.stepCost(neighbour, player) !== null
        ) {
          seen.add(neighbour);
        }
      });
    }

    return null;
  }

  // Where a depot could be built in `reach` that would supply `unit`, the fewest tiles from it.
  private depotFor(
    unit: Unit,
    reach: ReadonlyMap<Tile, number>,
    blocked: ReadonlySet<Tile>
  ): Tile | null {
    const player = unit.player(),
      here = unit.tile(),
      depots = this.depotsFor(player),
      // How far supply would have to go on from each tile to come to the unit's, worked out from the unit outwards. From
      //  a depot that is itself cut off it goes its whole range again, so it has only to come to one.
      costs = new Map<Tile, number>([[here, 0]]);
    let edge: Tile[] = [here],
      best: Tile | null = null;

    // Nothing comes past an enemy on the unit's own tile.
    if (blocked.has(here)) {
      return null;
    }

    while (edge.length > 0) {
      const next = new Set<Tile>();

      edge.forEach((tile: Tile): void => {
        const step = this.stepCost(tile, player);

        if (step === null) {
          return;
        }

        const cost = costs.get(tile)! + step;

        if (cost > this.numbers.range) {
          return;
        }

        tile.getNeighbours().forEach((neighbour: Tile): void => {
          const there = depots.has(neighbour) ? 0 : cost;

          if (
            !blocked.has(neighbour) &&
            this.stepCost(neighbour, player) !== null &&
            there < (costs.get(neighbour) ?? Infinity)
          ) {
            costs.set(neighbour, there);
            next.add(neighbour);
          }
        });
      });

      edge = [...next];
    }

    costs.forEach((_, tile: Tile): void => {
      if (
        reach.has(tile) &&
        (best === null || here.distanceFrom(tile) < here.distanceFrom(best)) &&
        this.canHoldDepot(tile, player)
      ) {
        best = tile;
      }
    });

    return best;
  }

  /** For how many turns `unit` has been cut off: 0 in supply. */
  turnsShort(unit: Unit): number {
    return this.registry().getByUnit(unit)?.turns() ?? 0;
  }

  /** How much weaker `unit` is for being cut off, as a share of its strength. */
  weakness(unit: Unit): number {
    const { carried, weakerEach, weakest } = this.numbers;

    return Math.min(
      weakest,
      Math.max(0, this.turnsShort(unit) - carried) * weakerEach
    );
  }

  needsSupply(unit: Unit): boolean {
    return (
      !unit.destroyed() &&
      unit.tile().isLand() &&
      (this.options.needsSupply?.(unit) ?? unit.attack().value() > 0)
    );
  }

  /**
   * Counts a turn for each of `player`'s units that is cut off, and forgets it for each that is in supply. One at sea
   *  is neither: it is no hungrier, and no better fed. The engine's told of each: `supply:short` with the unit and for
   *  how many turns, and `supply:restored`. And once, of everyone newly cut off: `supply:cut-off` with the player and
   *  the units.
   */
  count(player: Player): void {
    const registry = this.registry(),
      units = this._game.units.getByPlayer(player);

    // A war may have begun with an army already at a depot.
    units.forEach((unit: Unit): void => void this.take(unit));

    const reach = this.look(player),
      cutOff: Unit[] = [];

    units.forEach((unit: Unit): void => {
      const shortage = registry.getByUnit(unit);

      if (!unit.tile().isLand()) {
        return;
      }

      if (!this.needsSupply(unit) || reach.has(unit.tile())) {
        if (shortage !== null) {
          registry.unregister(shortage);
          this._game.engine.emit('supply:restored', unit);
        }

        return;
      }

      if (shortage === null) {
        registry.register(new Shortage(unit));
        cutOff.push(unit);
      } else {
        shortage.setTurns(shortage.turns() + 1);
      }

      this._game.engine.emit('supply:short', unit, this.turnsShort(unit));
    });

    if (cutOff.length > 0) {
      this._game.engine.emit('supply:cut-off', player, cutOff);
    }
  }

  /** Forgets a unit that is gone, which may have been what was in somebody's way. */
  forget(unit: Unit): void {
    const shortage = this.registry().getByUnit(unit);

    if (shortage !== null) {
      this.registry().unregister(shortage);
    }

    if (unit.attack().value() > 0) {
      this.changed((player: Player): boolean =>
        this.isEnemy(player, unit.player())
      );
    }
  }

  /**
   * Tells the engine (`supply:changed`, with the unit) of each unit cut off whose player is one of `whose`: why it is
   *  (`why`) may not be as it was, though it's counted out of supply until its player's next turn.
   */
  changed(whose: (player: Player) => boolean = () => true): void {
    this.registry()
      .entries()
      .map((shortage: Shortage): Unit => shortage.unit())
      .filter(
        (unit: Unit): boolean => !unit.destroyed() && whose(unit.player())
      )
      .forEach(
        (unit: Unit): void =>
          void this._game.engine.emit('supply:changed', unit)
      );
  }

  /** `unit` takes the depot it has come to, if it is an enemy's. Whether it did. */
  take(unit: Unit): boolean {
    const depot =
      unit.destroyed() || unit.attack().value() <= 0
        ? null
        : this.depotAt(unit.tile());

    if (depot === null || !this.isEnemy(depot.player(), unit.player())) {
      return false;
    }

    const from = depot.player();

    depot.setPlayer(unit.player());
    // And everyone who may be fed through it.
    new Set([
      from,
      unit.player(),
      ...this._game.players
        .entries()
        .filter((player) => this._last.has(player)),
    ]).forEach((player: Player): void => void this.look(player));
    this._game.engine.emit('supply:depot-taken', depot, from);
    this.changed();

    return true;
  }

  /** `player` is out of the game: nobody keeps their depots, which are burnt. */
  abandon(player: Player): void {
    this.depots()
      .filter((depot: Depot): boolean => depot.player() === player)
      .forEach(
        (depot: Depot): void =>
          void this._game.rules.process(Pillaged, depot.tile(), depot)
      );
  }

  depots(): Depot[] {
    return this._game.tileImprovements
      .entries()
      .filter(
        (improvement: TileImprovement): improvement is Depot =>
          improvement instanceof Depot
      );
  }

  depotAt(tile: Tile): Depot | null {
    return (
      this._game.tileImprovements
        .getByTile(tile)
        .find(
          (improvement: TileImprovement): improvement is Depot =>
            improvement instanceof Depot
        ) ?? null
    );
  }

  /** Whether `unit` may build a depot where it is: on land, and far enough from its player's cities and other depots. */
  canBuildDepot(unit: Unit): boolean {
    return (
      (this.options.buildsDepots?.(unit) ?? unit.attack().value() > 0) &&
      this.canHoldDepot(unit.tile(), unit.player())
    );
  }

  /** Whether there is room on `tile` for a depot of `player`'s, whoever would build it. */
  canHoldDepot(tile: Tile, player: Player): boolean {
    const near = (other: Tile): boolean =>
      tile.distanceFrom(other) < this.numbers.depotsApart;

    return (
      tile.isLand() &&
      this._game.cities.getByTile(tile) === null &&
      this.depotAt(tile) === null &&
      !this._game.cities
        .getByPlayer(player)
        .some((city: City): boolean => near(city.tile())) &&
      !this.depots().some(
        (depot: Depot): boolean =>
          depot.player() === player && near(depot.tile())
      )
    );
  }

  isEnemy(player: Player, other: Player): boolean {
    return player !== other && (this.options.isEnemy?.(player, other) ?? true);
  }

  /** Where supply can't pass: an enemy of `player`'s has a city, a depot, or a unit that can hold the road. */
  blocked(player: Player): Set<Tile> {
    const blocked = new Set<Tile>();

    this._game.players
      .entries()
      .filter((other: Player): boolean => this.isEnemy(player, other))
      .forEach((enemy: Player): void => {
        this._game.units.getByPlayer(enemy).forEach((unit: Unit): void => {
          if (!blocked.has(unit.tile()) && unit.attack().value() > 0) {
            blocked.add(unit.tile());
          }
        });
        this._game.cities
          .getByPlayer(enemy)
          .forEach((city: City): void => void blocked.add(city.tile()));
      });

    this.depots().forEach((depot: Depot): void => {
      if (this.isEnemy(player, depot.player())) {
        blocked.add(depot.tile());
      }
    });

    return blocked;
  }

  /** What carrying supply on to `tile` costs, or `null` where it can't go. */
  stepCost(tile: Tile, player: Player): number | null {
    return this.options.stepCost
      ? this.options.stepCost(tile, player)
      : tile.isLand()
      ? 1
      : null;
  }
}

export default Supply;
