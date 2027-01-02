import Player from '@civ-clone/core-player/Player';
import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import Tile from '@civ-clone/core-world/Tile';
import TileImprovement from '@civ-clone/core-tile-improvement/TileImprovement';
/**
 * Where an army keeps its grain: supply goes on from one as from a city, so long as it is itself in supply. It belongs
 *  to whoever built it, until an enemy army takes it or burns it.
 *
 * The `Built` rules run before it has an owner, as for every improvement: go by
 *  `DepotBuilt`, which comes after them, to ask `player()`.
 */
export declare class Depot extends TileImprovement {
  private _player;
  constructor(tile: Tile, player: Player, ruleRegistry?: RuleRegistry);
  player(): Player;
  setPlayer(player: Player): void;
}
export default Depot;
