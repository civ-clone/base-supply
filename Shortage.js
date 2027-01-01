"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shortages = exports.ShortageRegistry = exports.Shortage = void 0;
const DataObject_1 = require("@civ-clone/core-data-object/DataObject");
const EntityRegistry_1 = require("@civ-clone/core-registry/EntityRegistry");
const Extension_1 = require("@civ-clone/core-game/Extension");
/** A unit that is cut off, and for how many of its player's turns it has been. One in supply has none. */
class Shortage extends DataObject_1.default {
    constructor(unit) {
        super();
        this._turns = 1;
        this._unit = unit;
        this.addKey('unit', 'turns');
    }
    unit() {
        return this._unit;
    }
    turns() {
        return this._turns;
    }
    setTurns(turns) {
        this._turns = turns;
    }
}
exports.Shortage = Shortage;
class ShortageRegistry extends EntityRegistry_1.default {
    constructor() {
        super(Shortage);
        // A shortage's unit never changes.
        this._byUnit = this.index((shortage) => shortage.unit());
    }
    getByUnit(unit) {
        var _a;
        return (_a = this._byUnit.get(unit)[0]) !== null && _a !== void 0 ? _a : null;
    }
}
exports.ShortageRegistry = ShortageRegistry;
/** Every unit that is cut off, saved with the game. */
exports.shortages = (0, Extension_1.defineExtension)('base-supply:shortages', {
    create: () => new ShortageRegistry(),
    disposition: 'state',
});
exports.default = Shortage;
//# sourceMappingURL=Shortage.js.map