import Rule from '@civ-clone/core-rule/Rule';
import Unit from '@civ-clone/core-unit/Unit';
/**
 * Whether `unit` may build a depot where it is. Asked as it starts, and again as it finishes: another army may have
 *  built one by then, or a city been founded. With no such rule it may.
 */
export declare class MayBuildDepot extends Rule<[Unit], boolean> {}
export default MayBuildDepot;
