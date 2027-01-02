import Game from '@civ-clone/core-game/Game';
import Rule from '@civ-clone/core-rule/Rule';
import { Supply } from './supply';
/** What being cut off is put down to in a unit's strength. */
export declare const CUT_OFF = 'Cut off';
/** The ids of the rules `supplyRules` makes. */
export declare const supplyRuleIds: (id: string) => {
  build: string;
  buildTurns: string;
  captured: string;
  city: string;
  defeated: string;
  depotBuilt: string;
  depotGone: string;
  destroyed: string;
  forget: string;
  founded: string;
  mayBuild: string;
  pillage: string;
  pillageFirst: string;
  strength: string;
  taken: string;
  transferred: string;
  turn: string;
};
/** The rules that count who is cut off and weaken them, and that let depots be built, taken and burnt. */
export declare const supplyRules: (
  game: Game,
  supply: Supply,
  id: string
) => Rule[];
export default supplyRules;
