"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Depot = void 0;
const TileImprovement_1 = require("@civ-clone/core-tile-improvement/TileImprovement");
/**
 * Where an army keeps its grain: supply goes on from one as from a city, so long as it is itself in supply. It belongs
 *  to whoever built it, until an enemy army takes it or burns it.
 *
 * The `Built` rules run before it has an owner, as for every improvement: ask `player()` after them.
 */
class Depot extends TileImprovement_1.default {
    constructor(tile, player, ruleRegistry) {
        super(tile, ruleRegistry);
        this._player = player;
        this.addKey('player');
    }
    player() {
        return this._player;
    }
    setPlayer(player) {
        this._player = player;
    }
}
exports.Depot = Depot;
exports.default = Depot;
//# sourceMappingURL=Depot.js.map