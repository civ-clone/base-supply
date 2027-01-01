import Busy from '@civ-clone/core-unit/Rules/Busy';
import { BusyContext } from '@civ-clone/core-unit/BusyRegistry';
import DelayedAction from '@civ-clone/core-unit/DelayedAction';
import { Depot } from './Depot';
import MayBuildDepot from './Rules';
import Moved from '@civ-clone/core-unit/Rules/Moved';
import MovementCost from '@civ-clone/core-unit/Rules/MovementCost';
import Unit from '@civ-clone/core-unit/Unit';
import registerDelayedAction from '@civ-clone/core-unit/registerDelayedAction';

export const COMPLETE = 'base-supply:build-depot:complete';

/** An army building a depot. */
export class BuildingDepot extends Busy {}

/** An army builds a depot on its tile, in the turns the game's `MovementCost` rule for it says. */
export class BuildDepot extends DelayedAction {
  perform(): void {
    const [turns = 0]: number[] = this.ruleRegistry()
      .process(MovementCost, this.unit(), this)
      .sort((a: number, b: number): number => b - a);

    super.perform(turns, COMPLETE, BuildingDepot);

    this.ruleRegistry().process(Moved, this.unit(), this);
  }
}

// At import, as every delayed action is, so that a game saved part way through one can be loaded. It changes no game
//  that doesn't offer the action.
registerDelayedAction({
  BusyRule: BuildingDepot,
  handler: COMPLETE,
  action: (unit: Unit, context: BusyContext) =>
    new BuildDepot(
      unit.tile(),
      unit.tile(),
      unit,
      context.rules,
      context.turn,
      context.pendingEffects
    ),
  complete: (unit: Unit, pendingEffect, action) => {
    if (
      action
        .ruleRegistry()
        .process(MayBuildDepot, unit)
        .every((may: boolean): boolean => may)
    ) {
      new Depot(unit.tile(), unit.player(), action.ruleRegistry());
    }
  },
});

export default BuildDepot;
