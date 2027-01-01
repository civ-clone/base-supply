"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BuildDepot = exports.BuildingDepot = exports.COMPLETE = void 0;
const Busy_1 = require("@civ-clone/core-unit/Rules/Busy");
const DelayedAction_1 = require("@civ-clone/core-unit/DelayedAction");
const Depot_1 = require("./Depot");
const Rules_1 = require("./Rules");
const Moved_1 = require("@civ-clone/core-unit/Rules/Moved");
const MovementCost_1 = require("@civ-clone/core-unit/Rules/MovementCost");
const registerDelayedAction_1 = require("@civ-clone/core-unit/registerDelayedAction");
exports.COMPLETE = 'base-supply:build-depot:complete';
/** An army building a depot. */
class BuildingDepot extends Busy_1.default {
}
exports.BuildingDepot = BuildingDepot;
/** An army builds a depot on its tile, in the turns the game's `MovementCost` rule for it says. */
class BuildDepot extends DelayedAction_1.default {
    perform() {
        const [turns = 0] = this.ruleRegistry()
            .process(MovementCost_1.default, this.unit(), this)
            .sort((a, b) => b - a);
        super.perform(turns, exports.COMPLETE, BuildingDepot);
        this.ruleRegistry().process(Moved_1.default, this.unit(), this);
    }
}
exports.BuildDepot = BuildDepot;
// At import, as every delayed action is, so that a game saved part way through one can be loaded. It changes no game
//  that doesn't offer the action.
(0, registerDelayedAction_1.default)({
    BusyRule: BuildingDepot,
    handler: exports.COMPLETE,
    action: (unit, context) => new BuildDepot(unit.tile(), unit.tile(), unit, context.rules, context.turn, context.pendingEffects),
    complete: (unit, pendingEffect, action) => {
        if (action
            .ruleRegistry()
            .process(Rules_1.default, unit)
            .every((may) => may)) {
            new Depot_1.Depot(unit.tile(), unit.player(), action.ruleRegistry());
        }
    },
});
exports.default = BuildDepot;
//# sourceMappingURL=BuildDepot.js.map