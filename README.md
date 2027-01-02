# base-supply

Supply lines for [civ-clone](https://github.com/civ-clone): armies that fight worse the longer they are cut off, lines an
enemy can cut, and depots that carry them further. For scenarios first (civ-clone/web-renderer#2545), but nothing here is
about one period. Importing it changes no game.

## Using it

```ts
const supply = new Supply(game, {
  isEnemy: (player, other) => atWar(player, other),
  shares: (player, other) => allied(player, other),
  stepCost: (tile) => (hasRoad(tile) ? 0.5 : tile.isLand() ? 1 : null),
  automatic: (player) => isComputer(player),
});

game.classes.register(Depot, Shortage);
game.rules.register(...supplyRules(game, supply, 'three-kingdoms'));
game.strategies.register(new SupplyStrategy(game, supply));
```

A game's own rules must put an improvement on the map when it is `Built` and take it off when it is `Pillaged`, and give
the strategy a priority. Every number is in `NUMBERS`, and `numbers` changes any of them. They are first guesses. Each
rule has an id (`supplyRuleIds`), to disable or replace it by.

## How it works

**Supply goes out from each of a player's cities**, tile by tile, as far as `range` (5), and as far again from each depot
it reaches. `stepCost` says what each tile costs, or that supply can't pass. Without it every land tile costs 1, and it
doesn't go by water.

**An enemy across the road cuts it.** Supply doesn't pass a tile with an enemy's city or depot, or an enemy's unit that
can attack. A depot that is cut off supplies nobody.

**An army that is cut off** lives on what it carries for 2 turns (`carried`). After that each turn takes 10% from its
attack and defence (`weakerEach`), to half at the worst (`weakest`). It is counted as its player's turn starts, and is
over as soon as a turn starts with it in supply. At sea it gets no worse and no better. Only units on land that can attack need supply, unless `needsSupply`
says otherwise: a game with barbarians, who have no cities to be supplied from, should leave them out.

**A depot** takes an army 2 turns to build, at least 4 tiles from its player's cities and other depots, and where supply
still comes: one beyond it would feed nobody. It belongs to a
player: an enemy army that comes to it, or is there when war breaks out, takes it over, and can then pillage it. As with a road, nothing
keeps anybody else from pillaging one they stand on. It goes
if a city is founded on it, or its player is out of the game. Nothing comes of the work if, by the time it is done, there
is a depot or a city too near (the `MayBuildDepot` rule).

## Computer players

`SupplyStrategy` is for the armies of the players `automatic` names. Near the end of its line, an army stops
to build a depot if there is an enemy's city about. One that has used up what it carries goes back towards supply, round
any enemy, unless there is a city near enough to take, and builds a depot where it comes to it. Everything else it leaves to the strategies after it.

## For a UI

`lastReach(player)` gives every tile in supply as their armies were last counted (or a depot last changed hands), and how much further supply could go
from it; `reach(player)` works that out afresh. Neither is saved with a game, so read `lastReach` when one is loaded, and go by
`supply:reach` after that. `turnsShort(unit)` and `weakness(unit)` say how an army is faring.

`why(unit)` says why it is out of supply as things are now, or `null` where it isn't: an enemy is on the way (`blocked`,
with `blockers`), it's too far (`far`), there's no way over land (`no-way`) or no city (`no-city`). It also says what
could be done: the `nearest` tile supply comes to, and where a `depot` would reach it. It doesn't know what a person can
see, so leave out any enemy they can't before telling them. `supply:changed` (the unit) says it may have a new answer, as an
enemy's unit is gone, or a city or depot is new, gone or somebody else's. Nothing is said as units move, which they do all
the time, nor of a war, a peace or an alliance: call `changed()` as one is made. Each `why` takes a few searches of the map, so ask for the units on show rather than for everyone's.

The
engine emits `supply:reach` (the player, and the tiles whose reach has changed),
`supply:short` (the unit, and for how many turns), `supply:cut-off` (the player, and all their units newly cut off), `supply:restored` (the unit) and `supply:depot-taken` (the depot, and
whose it was).

## Building and testing

```bash
pnpm install --ignore-scripts
npm run build
npm test
```

The compiled `.js`, `.d.ts` and `.js.map` files are committed beside each `.ts`.
