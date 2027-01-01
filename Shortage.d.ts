import DataObject from '@civ-clone/core-data-object/DataObject';
import EntityRegistry from '@civ-clone/core-registry/EntityRegistry';
import Unit from '@civ-clone/core-unit/Unit';
/** A unit that is cut off, and for how many of its player's turns it has been. One in supply has none. */
export declare class Shortage extends DataObject {
    private _unit;
    private _turns;
    constructor(unit: Unit);
    unit(): Unit;
    turns(): number;
    setTurns(turns: number): void;
}
export declare class ShortageRegistry extends EntityRegistry<Shortage> {
    private _byUnit;
    constructor();
    getByUnit(unit: Unit): Shortage | null;
}
/** Every unit that is cut off, saved with the game. */
export declare const shortages: import("@civ-clone/core-game/Extension").Extension<ShortageRegistry>;
export default Shortage;
