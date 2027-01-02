import { Depot } from './Depot';
import Game from '@civ-clone/core-game/Game';
import Player from '@civ-clone/core-player/Player';
import { ShortageRegistry } from './Shortage';
import Tile from '@civ-clone/core-world/Tile';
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
export declare const NUMBERS: SupplyNumbers;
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
export declare class Supply {
  readonly numbers: SupplyNumbers;
  readonly options: SupplyOptions;
  private _game;
  private _last;
  constructor(game: Game, options?: SupplyOptions);
  registry(): ShortageRegistry;
  /**
   * Every tile `player` is supplied on, and how much further supply could go from it. Worked out afresh each time, in
   *  one search of the map from all their cities: ask once and keep the answer while nothing moves.
   */
  reach(player: Player): Map<Tile, number>;
  private search;
  private supplies;
  private depotsFor;
  /**
   * `player`'s reach as it was when their units were last counted, which is as their turn started, or when a depot last
   *  changed hands: what their armies have been fed by. Cheap to ask, for a map to show. Read it, and don't change it.
   */
  lastReach(player: Player): ReadonlyMap<Tile, number>;
  /** Works out `player`'s reach again, and tells the engine which tiles have changed (`supply:reach`), if any have. */
  look(player: Player): ReadonlyMap<Tile, number>;
  /**
   * Why `unit` is out of supply, as things are now rather than as its player's turn started, or null where it isn't.
   *  It says where enemies are whether its player can see them or not: whoever tells a person must leave those out.
   *  Worked out afresh, in a few searches of the map.
   */
  why(unit: Unit): WhyCutOff | null;
  private nearestOnFoot;
  private depotFor;
  /** For how many turns `unit` has been cut off: 0 in supply. */
  turnsShort(unit: Unit): number;
  /** How much weaker `unit` is for being cut off, as a share of its strength. */
  weakness(unit: Unit): number;
  needsSupply(unit: Unit): boolean;
  /**
   * Counts a turn for each of `player`'s units that is cut off, and forgets it for each that is in supply. One at sea
   *  is neither: it is no hungrier, and no better fed. The engine's told of each: `supply:short` with the unit and for
   *  how many turns, and `supply:restored`. And once, of everyone newly cut off: `supply:cut-off` with the player and
   *  the units.
   */
  count(player: Player): void;
  /** Forgets a unit that is gone, which may have been what was in somebody's way. */
  forget(unit: Unit): void;
  /**
   * Tells the engine (`supply:changed`, with the unit) of each unit cut off whose player is one of `whose`: why it is
   *  (`why`) may not be as it was, though it's counted out of supply until its player's next turn.
   */
  changed(whose?: (player: Player) => boolean): void;
  /** `unit` takes the depot it has come to, if it is an enemy's. Whether it did. */
  take(unit: Unit): boolean;
  /** `player` is out of the game: nobody keeps their depots, which are burnt. */
  abandon(player: Player): void;
  depots(): Depot[];
  depotAt(tile: Tile): Depot | null;
  /** Whether `unit` may build a depot where it is: on land, and far enough from its player's cities and other depots. */
  canBuildDepot(unit: Unit): boolean;
  /** Whether there is room on `tile` for a depot of `player`'s, whoever would build it. */
  canHoldDepot(tile: Tile, player: Player): boolean;
  isEnemy(player: Player, other: Player): boolean;
  /** Where supply can't pass: an enemy of `player`'s has a city, a depot, or a unit that can hold the road. */
  blocked(player: Player): Set<Tile>;
  /** What carrying supply on to `tile` costs, or `null` where it can't go. */
  stepCost(tile: Tile, player: Player): number | null;
}
export default Supply;
