import DataObject from '@civ-clone/core-data-object/DataObject';
import EntityRegistry from '@civ-clone/core-registry/EntityRegistry';
import Unit from '@civ-clone/core-unit/Unit';
import { defineExtension } from '@civ-clone/core-game/Extension';

/** A unit that is cut off, and for how many of its player's turns it has been. One in supply has none. */
export class Shortage extends DataObject {
  private _unit: Unit;
  private _turns: number = 1;

  constructor(unit: Unit) {
    super();

    this._unit = unit;

    this.addKey('unit', 'turns');
  }

  unit(): Unit {
    return this._unit;
  }

  turns(): number {
    return this._turns;
  }

  setTurns(turns: number): void {
    this._turns = turns;
  }
}

export class ShortageRegistry extends EntityRegistry<Shortage> {
  // A shortage's unit never changes.
  private _byUnit = this.index((shortage: Shortage): Unit => shortage.unit());

  constructor() {
    super(Shortage);
  }

  getByUnit(unit: Unit): Shortage | null {
    return this._byUnit.get(unit)[0] ?? null;
  }
}

/** Every unit that is cut off, saved with the game. */
export const shortages = defineExtension('base-supply:shortages', {
  create: () => new ShortageRegistry(),
  disposition: 'state',
});

export default Shortage;
