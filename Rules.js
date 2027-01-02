"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DepotBuilt = exports.MayBuildDepot = void 0;
const Rule_1 = require("@civ-clone/core-rule/Rule");
/**
 * Whether `unit` may build a depot where it is. Asked as it starts, and again as it finishes: another army may have
 *  built one by then, or a city been founded. With no such rule it may.
 */
class MayBuildDepot extends Rule_1.default {
}
exports.MayBuildDepot = MayBuildDepot;
/** A depot is built and has its owner, which it hasn't yet as the `Built` rules run. */
class DepotBuilt extends Rule_1.default {
}
exports.DepotBuilt = DepotBuilt;
exports.default = MayBuildDepot;
//# sourceMappingURL=Rules.js.map