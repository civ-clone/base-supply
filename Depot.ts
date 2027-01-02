import Player from '@civ-clone/core-player/Player';
import {
  RuleRegistry,
  instance as ruleRegistryInstance,
} from '@civ-clone/core-rule/RuleRegistry';
import { DepotBuilt } from './Rules';
import Tile from '@civ-clone/core-world/Tile';
import TileImprovement from '@civ-clone/core-tile-improvement/TileImprovement';

/**
 * Where an army keeps its grain: supply goes on from one as from a city, so long as it is itself in supply. It belongs
 *  to whoever built it, until an enemy army takes it or burns it.
 *
 * The `Built` rules run before it has an owner, as for every improvement: go by
 *  `DepotBuilt`, which comes after them, to ask `player()`.
 */
export class Depot extends TileImprovement {
  private _player: Player;

  constructor(
    tile: Tile,
    player: Player,
    ruleRegistry: RuleRegistry = ruleRegistryInstance
  ) {
    super(tile, ruleRegistry);

    this._player = player;

    this.addKey('player');

    ruleRegistry.process(DepotBuilt, this);
  }

  player(): Player {
    return this._player;
  }

  setPlayer(player: Player): void {
    this._player = player;
  }
}

export default Depot;
