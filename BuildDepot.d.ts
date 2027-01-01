import Busy from '@civ-clone/core-unit/Rules/Busy';
import DelayedAction from '@civ-clone/core-unit/DelayedAction';
export declare const COMPLETE = "base-supply:build-depot:complete";
/** An army building a depot. */
export declare class BuildingDepot extends Busy {
}
/** An army builds a depot on its tile, in the turns the game's `MovementCost` rule for it says. */
export declare class BuildDepot extends DelayedAction {
    perform(): void;
}
export default BuildDepot;
