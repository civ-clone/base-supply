"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.supplyRules = exports.supplyRuleIds = exports.CUT_OFF = void 0;
const Action_1 = require("@civ-clone/core-unit/Rules/Action");
const BuildDepot_1 = require("./BuildDepot");
const Built_1 = require("@civ-clone/core-tile-improvement/Rules/Built");
const Captured_1 = require("@civ-clone/core-city/Rules/Captured");
const Created_1 = require("@civ-clone/core-city/Rules/Created");
const Criterion_1 = require("@civ-clone/core-rule/Criterion");
const Defeated_1 = require("@civ-clone/core-player/Rules/Defeated");
const Depot_1 = require("./Depot");
const Destroyed_1 = require("@civ-clone/core-city/Rules/Destroyed");
const Effect_1 = require("@civ-clone/core-rule/Effect");
const High_1 = require("@civ-clone/core-rule/Priorities/High");
const Low_1 = require("@civ-clone/core-rule/Priorities/Low");
const Rules_1 = require("./Rules");
const Moved_1 = require("@civ-clone/core-unit/Rules/Moved");
const MovementCost_1 = require("@civ-clone/core-unit/Rules/MovementCost");
const PillageTarget_1 = require("@civ-clone/base-unit-action-pillage/Rules/PillageTarget");
const Pillageable_1 = require("@civ-clone/base-unit-action-pillage/Rules/Pillageable");
const Pillaged_1 = require("@civ-clone/core-tile-improvement/Rules/Pillaged");
const Strength_1 = require("@civ-clone/core-unit/Rules/Strength");
const Transferred_1 = require("@civ-clone/core-city/Rules/Transferred");
const TurnStart_1 = require("@civ-clone/core-player/Rules/TurnStart");
const Destroyed_2 = require("@civ-clone/core-unit/Rules/Destroyed");
/** What being cut off is put down to in a unit's strength. */
exports.CUT_OFF = 'Cut off';
/** The ids of the rules `supplyRules` makes. */
const supplyRuleIds = (id) => ({
    build: `${id}:unit/action/build-depot`,
    buildTurns: `${id}:unit/movement-cost/build-depot`,
    captured: `${id}:city/captured/supply`,
    city: `${id}:city/created/depot`,
    defeated: `${id}:player/defeated/depots`,
    depotBuilt: `${id}:tile-improvement/built/supply`,
    depotGone: `${id}:tile-improvement/pillaged/supply`,
    destroyed: `${id}:city/destroyed/supply`,
    forget: `${id}:unit/destroyed/supply`,
    founded: `${id}:city/created/supply`,
    mayBuild: `${id}:unit/may-build-depot/supply`,
    pillage: `${id}:tile-improvement/pillageable/depot`,
    pillageFirst: `${id}:unit/pillage-target/depot`,
    strength: `${id}:unit/strength/supply`,
    taken: `${id}:unit/moved/take-depot`,
    transferred: `${id}:city/transferred/supply`,
    turn: `${id}:player/turn-start/supply`,
});
exports.supplyRuleIds = supplyRuleIds;
const isDepot = (improvement) => improvement instanceof Depot_1.Depot;
/** The rules that count who is cut off and weaken them, and that let depots be built, taken and burnt. */
const supplyRules = (game, supply, id) => {
    const ids = (0, exports.supplyRuleIds)(id), changed = () => supply.changed();
    return [
        new TurnStart_1.default(ids.turn, new Effect_1.default((player) => supply.count(player))),
        new Destroyed_2.default(ids.forget, 
        // Once it is gone, so that whoever is told of it finds the way open.
        new Low_1.default(), new Effect_1.default((unit) => supply.forget(unit))),
        // After everything that makes a unit stronger, as a share of what that comes to.
        new Strength_1.default(ids.strength, new Low_1.default(), new Effect_1.default((attacker, defender, attack, defence) => {
            const attacking = supply.weakness(attacker), defending = supply.weakness(defender);
            if (attacking > 0) {
                attack.subtract(attack.value() * attacking, exports.CUT_OFF);
            }
            if (defending > 0) {
                defence.subtract(defence.value() * defending, exports.CUT_OFF);
            }
        })),
        new Action_1.default(ids.build, new Criterion_1.default((unit, to, from = unit.tile()) => to === from && from === unit.tile()), new Criterion_1.default((unit) => unit.moves().value() >= 0.1), new Criterion_1.default((unit) => game.rules.process(Rules_1.default, unit).every((may) => may)), 
        // One that no supply comes to would feed nobody. Asked last, and afresh, as the line may have been cut or fought
        //  open since the turn started. It isn't asked of one under way, which the enemy may cut off.
        new Criterion_1.default((unit) => supply.reach(unit.player()).has(unit.tile())), new Effect_1.default((unit, to, from = unit.tile()) => new BuildDepot_1.BuildDepot(from, to, unit, game.rules, game.turn, game.pendingEffects))),
        new MovementCost_1.default(ids.buildTurns, new Criterion_1.default((unit, action) => action instanceof BuildDepot_1.BuildDepot), new Effect_1.default(() => supply.numbers.depotTurns)),
        // An enemy army that comes to a depot eats from it. After whatever else a move does, and asked only then: a move
        //  on to it in peacetime is what makes an enemy of them.
        new Moved_1.default(ids.taken, new Low_1.default(), new Criterion_1.default((unit) => !unit.destroyed()), new Effect_1.default((unit) => void supply.take(unit))),
        new Rules_1.default(ids.mayBuild, new Effect_1.default((unit) => supply.canBuildDepot(unit))),
        new Defeated_1.default(ids.defeated, new Effect_1.default((player) => supply.abandon(player))),
        new Pillageable_1.default(ids.pillage, new Criterion_1.default(isDepot), new Effect_1.default(() => true)),
        // Before the road it stands on.
        new PillageTarget_1.default(ids.pillageFirst, new High_1.default(), new Criterion_1.default((unit, tile, candidates) => candidates.some(isDepot)), new Effect_1.default((unit, tile, candidates) => candidates.find(isDepot))),
        // Where supply comes from, or what is in its way, isn't what it was.
        ...[
            new Captured_1.default(ids.captured, new Low_1.default(), new Effect_1.default(changed)),
            new Transferred_1.default(ids.transferred, new Low_1.default(), new Effect_1.default(changed)),
            new Destroyed_1.default(ids.destroyed, new Low_1.default(), new Effect_1.default(changed)),
            new Created_1.default(ids.founded, new Low_1.default(), new Effect_1.default(changed)),
            new Built_1.default(ids.depotBuilt, new Low_1.default(), new Criterion_1.default((tile, depot) => isDepot(depot)), new Effect_1.default(changed)),
            new Pillaged_1.default(ids.depotGone, new Low_1.default(), new Criterion_1.default((tile, depot) => isDepot(depot)), new Effect_1.default(changed)),
        ],
        // A city feeds an army itself.
        new Created_1.default(ids.city, new Effect_1.default((city) => {
            const depot = supply.depotAt(city.tile());
            if (depot !== null) {
                game.rules.process(Pillaged_1.default, city.tile(), depot);
            }
        })),
    ];
};
exports.supplyRules = supplyRules;
exports.default = exports.supplyRules;
//# sourceMappingURL=supplyRules.js.map