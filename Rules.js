"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MayBuildDepot = void 0;
const Rule_1 = require("@civ-clone/core-rule/Rule");
/**
 * Whether `unit` may build a depot where it is. Asked as it starts, and again as it finishes: another army may have
 *  built one by then, or a city been founded. With no such rule it may.
 */
class MayBuildDepot extends Rule_1.default {
}
exports.MayBuildDepot = MayBuildDepot;
exports.default = MayBuildDepot;
//# sourceMappingURL=Rules.js.map