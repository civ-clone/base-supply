import Game from '@civ-clone/core-game/Game';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import Strategy from '@civ-clone/core-strategy/Strategy';
import { Supply } from './supply';
/**
 * How a computer player's armies mind their supply, for a game to register ahead of what else moves them:
 *
 * - near the end of its line, with an enemy about, an army stops to build a depot;
 * - one that has been cut off for as long as it can carry goes back towards supply, unless there is an enemy's city
 *   near enough to take.
 *
 * Any other it leaves to the strategies after it.
 */
export declare class SupplyStrategy extends Strategy {
    private _game;
    private _supply;
    private _reach;
    constructor(game: Game, supply: Supply);
    handles(action: PlayerAction): boolean;
    attempt(action: PlayerAction): boolean;
    private _reachOf;
    private _build;
    private _goBack;
    private _stepTowards;
    private _enemyCityWithin;
}
export default SupplyStrategy;
