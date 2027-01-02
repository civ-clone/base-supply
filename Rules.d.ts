import Rule from '@civ-clone/core-rule/Rule';
import type TileImprovement from '@civ-clone/core-tile-improvement/TileImprovement';
import Unit from '@civ-clone/core-unit/Unit';
/**
 * Whether `unit` may build a depot where it is. Asked as it starts, and again as it finishes: another army may have
 *  built one by then, or a city been founded. With no such rule it may.
 */
export declare class MayBuildDepot extends Rule<[Unit], boolean> {}
/** A depot is built and has its owner, which it hasn't yet as the `Built` rules run. */
export declare class DepotBuilt extends Rule<[TileImprovement], void> {}
export default MayBuildDepot;
