"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupplyStrategy = void 0;
const BuildDepot_1 = require("./BuildDepot");
const Move_1 = require("@civ-clone/base-unit-action-move/Move");
const Strategy_1 = require("@civ-clone/core-strategy/Strategy");
const Unit_1 = require("@civ-clone/core-unit/Unit");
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
class SupplyStrategy extends Strategy_1.default {
    constructor(game, supply) {
        super(game.rules);
        // Each player's reach as their turn began: their lines hardly change as they move, and each unit asks.
        this._reach = new WeakMap();
        // Those that ran short and turned back: they'd only do the same again with no depot to go on from. Not saved, so one
        //  loaded on its way back may go out once more without.
        this._returning = new WeakSet();
        this._game = game;
        this._supply = supply;
    }
    handles(action) {
        var _a, _b;
        const unit = action.value();
        return (unit instanceof Unit_1.default &&
            ((_b = (_a = this._supply.options).automatic) === null || _b === void 0 ? void 0 : _b.call(_a, action.player())) === true &&
            this._supply.needsSupply(unit));
    }
    attempt(action) {
        const unit = action.value(), left = this._reachOf(unit.player()).get(unit.tile());
        if (left === undefined) {
            return (this._supply.turnsShort(unit) >= this._supply.numbers.carried &&
                !this._enemyCityWithin(unit, 2) &&
                this._goBack(unit));
        }
        if (left > this._supply.numbers.range / 3 ||
            !(this._returning.has(unit) ||
                this._enemyCityWithin(unit, this._supply.numbers.range * 2))) {
            return false;
        }
        this._returning.delete(unit);
        return this._build(unit);
    }
    _reachOf(player) {
        const turn = this._game.turn.value(), known = this._reach.get(player);
        if ((known === null || known === void 0 ? void 0 : known.turn) === turn) {
            return known.reach;
        }
        const reach = this._supply.reach(player);
        this._reach.set(player, { turn, reach });
        return reach;
    }
    _build(unit) {
        const [build] = unit
            .actions()
            .filter((action) => action instanceof BuildDepot_1.BuildDepot);
        // Another of the same army is at it.
        if (build === undefined ||
            this._game.units
                .getByTile(unit.tile())
                .some((other) => other.busy() instanceof BuildDepot_1.BuildingDepot)) {
            return false;
        }
        unit.action(build);
        return true;
    }
    // One step towards the nearest tile in supply, by a way a supply line could take, round any enemy.
    _goBack(unit) {
        const reach = this._reachOf(unit.player()), from = unit.tile(), blocked = this._supply.blocked(unit.player()), cameFrom = new Map([[from, from]]), 
        // Further than it would be worth going.
        most = (this._supply.numbers.range * 2 + 1) ** 2;
        let edge = [from];
        while (edge.length > 0 && cameFrom.size <= most) {
            const next = [];
            for (const tile of edge) {
                for (const neighbour of tile.getNeighbours()) {
                    if (cameFrom.has(neighbour) ||
                        blocked.has(neighbour) ||
                        this._supply.stepCost(neighbour, unit.player()) === null) {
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
    _stepTowards(unit, to, cameFrom) {
        let step = to;
        while (cameFrom.get(step) !== unit.tile()) {
            step = cameFrom.get(step);
        }
        const [move] = unit
            .actions(step)
            .filter((action) => action.constructor === Move_1.default);
        if (move === undefined) {
            return false;
        }
        unit.action(move);
        this._returning.add(unit);
        return unit.tile() === step;
    }
    _enemyCityWithin(unit, tiles) {
        return this._game.cities
            .entries()
            .some((city) => !city.destroyed() &&
            this._supply.isEnemy(unit.player(), city.player()) &&
            city.tile().distanceFrom(unit.tile()) <= tiles);
    }
}
exports.SupplyStrategy = SupplyStrategy;
exports.default = SupplyStrategy;
//# sourceMappingURL=SupplyStrategy.js.map