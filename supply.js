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
        return this.search(player, this.blocked(player));
    }
    // `reach`, past all but what's `blocked`, noting in `ways` how supply comes to each tile.
    search(player, blocked, ways) {
        const left = new Map(), { range } = this.numbers, depots = this.depotsFor(player);
        // Each tile whose reach has grown, to go on from: a tile may be come to again, by a better way.
        let edge = this._game.cities
            .entries()
            .filter((city) => !city.destroyed() && this.supplies(city.player(), player))
            .map((city) => city.tile());
        edge.forEach((tile) => {
            left.set(tile, range);
            ways === null || ways === void 0 ? void 0 : ways.set(tile, { tile, before: null });
        });
        while (edge.length > 0) {
            const next = new Set();
            edge.forEach((tile) => {
                var _a;
                const here = left.get(tile), before = (_a = ways === null || ways === void 0 ? void 0 : ways.get(tile)) !== null && _a !== void 0 ? _a : null;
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
                        ways === null || ways === void 0 ? void 0 : ways.set(neighbour, { tile: neighbour, before });
                        next.add(neighbour);
                    }
                });
            });
            edge = [...next];
        }
        return left;
    }
    // Whether what is `owner`'s feeds `player`.
    supplies(owner, player) {
        var _a, _b;
        return owner === player || ((_b = (_a = this.options).shares) === null || _b === void 0 ? void 0 : _b.call(_a, player, owner)) === true;
    }
    // Where the depots are that feed `player` once supply comes to them.
    depotsFor(player) {
        return new Set(this.depots()
            .filter((depot) => this.supplies(depot.player(), player))
            .map((depot) => depot.tile()));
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
    /**
     * Why `unit` is out of supply, as things are now rather than as its player's turn started, or null where it isn't.
     *  It says where enemies are whether its player can see them or not: whoever tells a person must leave those out.
     *  Worked out afresh, in a few searches of the map.
     */
    why(unit) {
        const player = unit.player(), tile = unit.tile();
        if (!this.needsSupply(unit)) {
            return null;
        }
        const blocked = this.blocked(player), reach = this.search(player, blocked);
        if (reach.has(tile)) {
            return null;
        }
        const ways = new Map(), unblocked = this.search(player, new Set(), ways), nearest = this.nearestOnFoot(tile, player, blocked, (other) => reach.has(other)), depot = this.depotFor(unit, reach, blocked);
        if (unblocked.has(tile)) {
            // A line may pass a tile on the way to a depot and come back over it.
            const blockers = new Set();
            for (let way = ways.get(tile); way !== null; way = way.before) {
                if (blocked.has(way.tile)) {
                    blockers.add(way.tile);
                }
            }
            return { reason: 'blocked', blockers: [...blockers], nearest, depot };
        }
        return {
            reason: unblocked.size === 0
                ? 'no-city'
                : this.stepCost(tile, player) === null ||
                    this.nearestOnFoot(tile, player, new Set(), (other) => unblocked.has(other)) === null
                    ? 'no-way'
                    : 'far',
            blockers: [],
            nearest,
            depot,
        };
    }
    // The tile fewest steps from `start` that is `wanted`, by tiles supply could be carried over that aren't `blocked`.
    nearestOnFoot(start, player, blocked, wanted) {
        const seen = new Set([start]);
        // Added to as it's gone through, so the nearest come first.
        for (const tile of seen) {
            if (wanted(tile)) {
                return tile;
            }
            tile.getNeighbours().forEach((neighbour) => {
                if (!blocked.has(neighbour) &&
                    this.stepCost(neighbour, player) !== null) {
                    seen.add(neighbour);
                }
            });
        }
        return null;
    }
    // Where a depot could be built in `reach` that would supply `unit`, the fewest tiles from it.
    depotFor(unit, reach, blocked) {
        const player = unit.player(), here = unit.tile(), depots = this.depotsFor(player), 
        // How far supply would have to go on from each tile to come to the unit's, worked out from the unit outwards. From
        //  a depot that is itself cut off it goes its whole range again, so it has only to come to one.
        costs = new Map([[here, 0]]);
        let edge = [here], best = null;
        // Nothing comes past an enemy on the unit's own tile.
        if (blocked.has(here)) {
            return null;
        }
        while (edge.length > 0) {
            const next = new Set();
            edge.forEach((tile) => {
                const step = this.stepCost(tile, player);
                if (step === null) {
                    return;
                }
                const cost = costs.get(tile) + step;
                if (cost > this.numbers.range) {
                    return;
                }
                tile.getNeighbours().forEach((neighbour) => {
                    var _a;
                    const there = depots.has(neighbour) ? 0 : cost;
                    if (!blocked.has(neighbour) &&
                        this.stepCost(neighbour, player) !== null &&
                        there < ((_a = costs.get(neighbour)) !== null && _a !== void 0 ? _a : Infinity)) {
                        costs.set(neighbour, there);
                        next.add(neighbour);
                    }
                });
            });
            edge = [...next];
        }
        costs.forEach((_, tile) => {
            if (reach.has(tile) &&
                (best === null || here.distanceFrom(tile) < here.distanceFrom(best)) &&
                this.canHoldDepot(tile, player)) {
                best = tile;
            }
        });
        return best;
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
    /** Forgets a unit that is gone, which may have been what was in somebody's way. */
    forget(unit) {
        const shortage = this.registry().getByUnit(unit);
        if (shortage !== null) {
            this.registry().unregister(shortage);
        }
        if (unit.attack().value() > 0) {
            this.changed((player) => this.isEnemy(player, unit.player()));
        }
    }
    /**
     * Tells the engine (`supply:changed`, with the unit) of each unit cut off whose player is one of `whose`: why it is
     *  (`why`) may not be as it was, though it's counted out of supply until its player's next turn.
     */
    changed(whose = () => true) {
        this.registry()
            .entries()
            .map((shortage) => shortage.unit())
            .filter((unit) => !unit.destroyed() && whose(unit.player()))
            .forEach((unit) => void this._game.engine.emit('supply:changed', unit));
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
        this.changed();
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
        return (((_c = (_b = (_a = this.options).buildsDepots) === null || _b === void 0 ? void 0 : _b.call(_a, unit)) !== null && _c !== void 0 ? _c : unit.attack().value() > 0) &&
            this.canHoldDepot(unit.tile(), unit.player()));
    }
    /** Whether there is room on `tile` for a depot of `player`'s, whoever would build it. */
    canHoldDepot(tile, player) {
        const near = (other) => tile.distanceFrom(other) < this.numbers.depotsApart;
        return (tile.isLand() &&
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