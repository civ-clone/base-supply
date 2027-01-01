"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Supply = exports.NUMBERS = void 0;
const Depot_1 = require("./Depot");
const Pillaged_1 = require("@civ-clone/core-tile-improvement/Rules/Pillaged");
const Shortage_1 = require("./Shortage");
/** First guesses, for a game to change. */
exports.NUMBERS = {
    range: 5,
    carried: 2,
    weakerEach: 0.1,
    weakest: 0.5,
    depotTurns: 2,
    depotsApart: 4,
};
/**
 * A game's supply lines: how far they reach, who is beyond them, and what that does. Made once for a game, and given to
 *  `supplyRules`. What there is to save is in the game's `ShortageRegistry`, and the depots on its map.
 *
 * Supply goes out from a player's cities over land, tile by tile, as far as `range`, and again as far from each depot
 *  it reaches. It doesn't pass a tile an enemy's unit, city or depot is on: an army across the road cuts off what is
 *  beyond it, and a depot cut off is no use.
 */
class Supply {
    constructor(game, options = {}) {
        // Each player's reach as it was last looked at (`lastReach`): worked out, so never saved.
        this._last = new WeakMap();
        this._game = game;
        this.options = options;
        this.numbers = { ...exports.NUMBERS, ...options.numbers };
    }
    registry() {
        return this._game.extension(Shortage_1.shortages);
    }
    /**
     * Every tile `player` is supplied on, and how much further supply could go from it. Worked out afresh each time, in
     *  one search of the map from all their cities: ask once and keep the answer while nothing moves.
     */
    reach(player) {
        const left = new Map(), { range } = this.numbers, supplies = (other) => { var _a, _b; return other === player || ((_b = (_a = this.options).shares) === null || _b === void 0 ? void 0 : _b.call(_a, player, other)) === true; }, depots = new Set(this.depots()
            .filter((depot) => supplies(depot.player()))
            .map((depot) => depot.tile())), blocked = this.blocked(player);
        // Each tile whose reach has grown, to go on from: a tile may be come to again, by a better way.
        let edge = this._game.cities
            .entries()
            .filter((city) => !city.destroyed() && supplies(city.player()))
            .map((city) => city.tile());
        edge.forEach((tile) => void left.set(tile, range));
        while (edge.length > 0) {
            const next = new Set();
            edge.forEach((tile) => {
                const here = left.get(tile);
                tile.getNeighbours().forEach((neighbour) => {
                    var _a;
                    if (blocked.has(neighbour)) {
                        return;
                    }
                    const cost = this.stepCost(neighbour, player);
                    if (cost === null || cost > here) {
                        return;
                    }
                    const there = depots.has(neighbour) ? range : here - cost;
                    if (there > ((_a = left.get(neighbour)) !== null && _a !== void 0 ? _a : -1)) {
                        left.set(neighbour, there);
                        next.add(neighbour);
                    }
                });
            });
            edge = [...next];
        }
        return left;
    }
    /**
     * `player`'s reach as it was when their units were last counted, which is as their turn started, or when a depot last
     *  changed hands: what their armies have been fed by. Cheap to ask, for a map to show. Read it, and don't change it.
     */
    lastReach(player) {
        let last = this._last.get(player);
        if (last === undefined) {
            last = this.reach(player);
            this._last.set(player, last);
        }
        return last;
    }
    /** Works out `player`'s reach again, and tells the engine which tiles have changed (`supply:reach`), if any have. */
    look(player) {
        var _a;
        const before = (_a = this._last.get(player)) !== null && _a !== void 0 ? _a : new Map(), now = this.reach(player), changed = [...new Set([...before.keys(), ...now.keys()])].filter((tile) => before.get(tile) !== now.get(tile));
        this._last.set(player, now);
        if (changed.length > 0) {
            this._game.engine.emit('supply:reach', player, changed);
        }
        return now;
    }
    /** For how many turns `unit` has been cut off: 0 in supply. */
    turnsShort(unit) {
        var _a, _b;
        return (_b = (_a = this.registry().getByUnit(unit)) === null || _a === void 0 ? void 0 : _a.turns()) !== null && _b !== void 0 ? _b : 0;
    }
    /** How much weaker `unit` is for being cut off, as a share of its strength. */
    weakness(unit) {
        const { carried, weakerEach, weakest } = this.numbers;
        return Math.min(weakest, Math.max(0, this.turnsShort(unit) - carried) * weakerEach);
    }
    needsSupply(unit) {
        var _a, _b, _c;
        return (!unit.destroyed() &&
            unit.tile().isLand() &&
            ((_c = (_b = (_a = this.options).needsSupply) === null || _b === void 0 ? void 0 : _b.call(_a, unit)) !== null && _c !== void 0 ? _c : unit.attack().value() > 0));
    }
    /**
     * Counts a turn for each of `player`'s units that is cut off, and forgets it for each that is in supply. One at sea
     *  is neither: it is no hungrier, and no better fed. The engine's told of each: `supply:short` with the unit and for
     *  how many turns, and `supply:restored`. And once, of everyone newly cut off: `supply:cut-off` with the player and
     *  the units.
     */
    count(player) {
        const registry = this.registry(), units = this._game.units.getByPlayer(player);
        // A war may have begun with an army already at a depot.
        units.forEach((unit) => void this.take(unit));
        const reach = this.look(player), cutOff = [];
        units.forEach((unit) => {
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
                registry.register(new Shortage_1.Shortage(unit));
                cutOff.push(unit);
            }
            else {
                shortage.setTurns(shortage.turns() + 1);
            }
            this._game.engine.emit('supply:short', unit, this.turnsShort(unit));
        });
        if (cutOff.length > 0) {
            this._game.engine.emit('supply:cut-off', player, cutOff);
        }
    }
    /** Forgets a unit that is gone. */
    forget(unit) {
        const shortage = this.registry().getByUnit(unit);
        if (shortage !== null) {
            this.registry().unregister(shortage);
        }
    }
    /** `unit` takes the depot it has come to, if it is an enemy's. Whether it did. */
    take(unit) {
        const depot = unit.destroyed() || unit.attack().value() <= 0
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
        ]).forEach((player) => void this.look(player));
        this._game.engine.emit('supply:depot-taken', depot, from);
        return true;
    }
    /** `player` is out of the game: nobody keeps their depots, which are burnt. */
    abandon(player) {
        this.depots()
            .filter((depot) => depot.player() === player)
            .forEach((depot) => void this._game.rules.process(Pillaged_1.default, depot.tile(), depot));
    }
    depots() {
        return this._game.tileImprovements
            .entries()
            .filter((improvement) => improvement instanceof Depot_1.Depot);
    }
    depotAt(tile) {
        var _a;
        return ((_a = this._game.tileImprovements
            .getByTile(tile)
            .find((improvement) => improvement instanceof Depot_1.Depot)) !== null && _a !== void 0 ? _a : null);
    }
    /** Whether `unit` may build a depot where it is: on land, and far enough from its player's cities and other depots. */
    canBuildDepot(unit) {
        var _a, _b, _c;
        const tile = unit.tile(), player = unit.player(), near = (other) => tile.distanceFrom(other) < this.numbers.depotsApart;
        return (tile.isLand() &&
            ((_c = (_b = (_a = this.options).buildsDepots) === null || _b === void 0 ? void 0 : _b.call(_a, unit)) !== null && _c !== void 0 ? _c : unit.attack().value() > 0) &&
            this._game.cities.getByTile(tile) === null &&
            this.depotAt(tile) === null &&
            !this._game.cities
                .getByPlayer(player)
                .some((city) => near(city.tile())) &&
            !this.depots().some((depot) => depot.player() === player && near(depot.tile())));
    }
    isEnemy(player, other) {
        var _a, _b, _c;
        return player !== other && ((_c = (_b = (_a = this.options).isEnemy) === null || _b === void 0 ? void 0 : _b.call(_a, player, other)) !== null && _c !== void 0 ? _c : true);
    }
    /** Where supply can't pass: an enemy of `player`'s has a city, a depot, or a unit that can hold the road. */
    blocked(player) {
        const blocked = new Set();
        this._game.players
            .entries()
            .filter((other) => this.isEnemy(player, other))
            .forEach((enemy) => {
            this._game.units.getByPlayer(enemy).forEach((unit) => {
                if (!blocked.has(unit.tile()) && unit.attack().value() > 0) {
                    blocked.add(unit.tile());
                }
            });
            this._game.cities
                .getByPlayer(enemy)
                .forEach((city) => void blocked.add(city.tile()));
        });
        this.depots().forEach((depot) => {
            if (this.isEnemy(player, depot.player())) {
                blocked.add(depot.tile());
            }
        });
        return blocked;
    }
    /** What carrying supply on to `tile` costs, or `null` where it can't go. */
    stepCost(tile, player) {
        return this.options.stepCost
            ? this.options.stepCost(tile, player)
            : tile.isLand()
                ? 1
                : null;
    }
}
exports.Supply = Supply;
exports.default = Supply;
//# sourceMappingURL=supply.js.map