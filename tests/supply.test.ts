import { Attack, Defence } from '@civ-clone/core-unit/Yields';
import { BuildDepot, Depot } from '..';
import Captured from '@civ-clone/core-city/Rules/Captured';
import CityDestroyed from '@civ-clone/core-city/Rules/Destroyed';
import Transferred from '@civ-clone/core-city/Rules/Transferred';
import setUp, { Foot, Settlers, automatic, reload } from './lib/setUp';
import Game from '@civ-clone/core-game/Game';
import Pillageable from '@civ-clone/base-unit-action-pillage/Rules/Pillageable';
import PillageTarget from '@civ-clone/base-unit-action-pillage/Rules/PillageTarget';
import Defeated from '@civ-clone/core-player/Rules/Defeated';
import Effect from '@civ-clone/core-rule/Effect';
import Moved from '@civ-clone/core-unit/Rules/Moved';
import Player from '@civ-clone/core-player/Player';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import Strength from '@civ-clone/core-unit/Rules/Strength';
import TurnStart from '@civ-clone/core-player/Rules/TurnStart';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import { expect } from 'chai';

const startTurn = (game: Game, player: Player, times: number = 1): void => {
    for (let turn = 0; turn < times; turn++) {
      game.rules.process(TurnStart, player);
    }
  },
  strengths = (game: Game, attacker: Unit, defender: Unit): number[] => {
    const attack = new Attack(4),
      defence = new Defence(2);

    game.rules.process(Strength, attacker, defender, attack, defence);

    return [attack.value(), defence.value()].map(
      (value) => Math.round(value * 1000) / 1000
    );
  },
  build = (unit: Unit): boolean => {
    const [action] = unit.actions().filter((one) => one instanceof BuildDepot);

    if (action === undefined) {
      return false;
    }

    unit.action(action);

    return true;
  },
  // Turns passing until the unit has done what it is at.
  finish = (game: Game, unit: Unit): void => {
    for (let turn = 0; turn < 5 && unit.busy(); turn++) {
      game.turn.increment();

      if (unit.busy()?.validate()) {
        unit.busy()!.process();
      }
    }
  };

describe('supply', (): void => {
  describe('why an army is out of it', (): void => {
    const place = (tile: Tile | null): number[] | null =>
      tile === null ? null : [tile.x(), tile.y()];

    it('should have no reason where supply comes, nor for who needs none', async (): Promise<void> => {
      const { supply, cao, city, unit } = await setUp();

      city(cao, 'Xuchang', 1, 4);
      expect(supply.why(unit(cao, Foot, 4, 4))).to.equal(null);
      expect(supply.why(unit(cao, Settlers, 12, 4))).to.equal(null);
    });

    it('should be too far, and say where supply comes nearest and where a depot would do', async (): Promise<void> => {
      const { supply, cao, city, depot, unit } = await setUp();

      city(cao, 'Xuchang', 1, 4);

      const army = unit(cao, Foot, 9, 4),
        why = supply.why(army)!;

      expect([why.reason, why.blockers]).to.deep.equal(['far', []]);
      expect(why.nearest!.x()).to.equal(6);
      expect(why.depot!.x()).to.equal(6);

      // And it would.
      depot(cao, ...(place(why.depot) as [number, number]));
      expect(supply.why(army)).to.equal(null);

      // Then the next, from there.
      const further = supply.why(unit(cao, Foot, 13, 4))!;

      expect([further.reason, further.depot?.x()]).to.deep.equal(['far', 11]);
    });

    it('should name no depot where one could not stand, or would still not reach', async (): Promise<void> => {
      const { supply, cao, city, unit } = await setUp({
        numbers: { depotsApart: 9 },
      });

      city(cao, 'Xuchang', 1, 4);
      expect(supply.why(unit(cao, Foot, 9, 4))!.depot).to.equal(null);

      const near = await setUp();

      near.city(near.cao, 'Xuchang', 1, 4);
      expect(near.supply.why(near.unit(near.cao, Foot, 13, 4))!.depot).to.equal(
        null
      );
    });

    it('should be the enemy on the way, where supply would come but for them', async (): Promise<void> => {
      const { supply, cao, yuan, city, unit } = await setUp();

      city(cao, 'Xuchang', 1, 4);

      const army = unit(cao, Foot, 5, 4),
        line = Array.from({ length: 9 }, (_, y) => unit(yuan, Foot, 3, y)),
        why = supply.why(army)!;

      expect(why.reason).to.equal('blocked');
      expect(why.blockers.map((tile) => tile.x())).to.deep.equal([3]);
      // Nowhere to go back to, past them.
      expect([why.nearest, why.depot]).to.deep.equal([null, null]);

      // Each it says is in the way is, and with those gone it is fed.
      line
        .filter((enemy) => why.blockers.includes(enemy.tile()))
        .forEach((enemy) => enemy.destroy());
      expect(supply.why(army)).to.equal(null);
    });

    it('should find them whichever side of a depot they are', async (): Promise<void> => {
      for (const [x, armyAt] of [
        [8, 10],
        [3, 10],
      ]) {
        const { supply, cao, yuan, city, depot, unit } = await setUp();

        city(cao, 'Xuchang', 1, 4);
        depot(cao, 6, 4);

        const army = unit(cao, Foot, armyAt, 4),
          line = Array.from({ length: 9 }, (_, y) => unit(yuan, Foot, x, y)),
          why = supply.why(army)!;

        expect(why.reason).to.equal('blocked');
        expect(why.blockers.map((tile) => tile.x())).to.deep.equal([x]);
        line
          .filter((enemy) => why.blockers.includes(enemy.tile()))
          .forEach((enemy) => enemy.destroy());
        expect(supply.why(army)).to.equal(null);
      }
    });

    it('should name one once that the line passes twice', async (): Promise<void> => {
      // To the depot by 6,6, and back over it to go north from 5,5.
      const open = '1,6 2,6 3,6 4,6 5,5 6,6 7,6 8,6 5,4 5,3 5,2 5,1'.split(' '),
        { supply, cao, yuan, city, depot, unit } = await setUp({
          numbers: { range: 7 },
          stepCost: (tile) =>
            open.includes(`${tile.x()},${tile.y()}`) ? 1 : null,
        });

      city(cao, 'Xuchang', 1, 6);
      depot(cao, 8, 6);

      const army = unit(cao, Foot, 5, 1);

      expect(supply.why(army) === null).to.equal(true);
      unit(yuan, Foot, 6, 6);
      expect(supply.why(army)!.blockers.map(place)).to.deep.equal([[6, 6]]);
    });

    it('should be right as soon as a depot is told of', async (): Promise<void> => {
      const { game, supply, cao, city, depot, unit } = await setUp(),
        found: unknown[] = [];

      city(cao, 'Xuchang', 1, 4);
      unit(cao, Foot, 9, 4);
      startTurn(game, cao);
      game.engine.on('supply:changed', (unit: Unit) =>
        found.push(supply.why(unit)?.reason ?? 'fed')
      );
      depot(cao, 6, 4);
      expect(found).to.deep.equal(['fed']);
    });

    it('should name a depot that would bring supply to another cut off', async (): Promise<void> => {
      const { supply, cao, city, depot, unit } = await setUp();

      city(cao, 'Xuchang', 1, 4);
      depot(cao, 10, 4);

      const army = unit(cao, Foot, 13, 4),
        why = supply.why(army)!;

      expect(why.reason).to.equal('far');
      depot(cao, ...(place(why.depot) as [number, number]));
      expect(supply.why(army)).to.equal(null);
    });

    it('should be that there is no way, or no city', async (): Promise<void> => {
      const { supply, cao, city, unit } = await setUp({
          stepCost: (tile) => (tile.x() === 7 ? null : 1),
        }),
        army = unit(cao, Foot, 9, 4);

      expect(supply.why(army)).to.deep.equal({
        reason: 'no-city',
        blockers: [],
        nearest: null,
        depot: null,
      });
      city(cao, 'Xuchang', 1, 4);
      expect([
        supply.why(army)!.reason,
        supply.why(army)!.nearest,
      ]).to.deep.equal(['no-way', null]);
      expect(supply.why(unit(cao, Foot, 7, 4))!.reason).to.equal('no-way');
    });
  });

  it('should tell of who is cut off when an enemy of theirs is gone, or a city changes hands', async (): Promise<void> => {
    const { game, supply, cao, yuan, city, depot, unit } = await setUp(),
      told: Unit[] = [];

    game.engine.on('supply:changed', (unit: Unit) => told.push(unit));
    city(cao, 'Xuchang', 1, 4);

    const army = unit(cao, Foot, 12, 4),
      enemy = unit(yuan, Foot, 9, 4);

    unit(yuan, Settlers, 9, 5).destroy();
    enemy.destroy();
    expect(told, 'nobody is cut off yet').to.deep.equal([]);

    startTurn(game, cao);
    unit(yuan, Settlers, 9, 5).destroy();
    unit(cao, Foot, 2, 4).destroy();
    expect(told, 'neither was in the way').to.deep.equal([]);

    unit(yuan, Foot, 9, 4).destroy();
    expect(told).to.deep.equal([army]);

    // It was all that was in the way, and isn't by the time anyone's told.
    const last = Array.from({ length: 9 }, (_, y) => unit(yuan, Foot, 3, y)),
      near = unit(cao, Foot, 5, 4);

    startTurn(game, cao);

    const found: (string | undefined)[] = [];

    game.engine.on(
      'supply:changed',
      (unit: Unit) => unit === near && found.push(supply.why(unit)?.reason)
    );
    last.forEach((enemy) => enemy.destroy());
    expect(found[found.length - 1]).to.equal(undefined);
    expect(found[0]).to.equal('blocked');
    near.destroy();
    told.splice(0, told.length, army);

    const ye = city(yuan, 'Ye', 12, 2);

    expect(told, 'a city is founded').to.deep.equal([army, army]);
    told.pop();

    (
      [
        () => game.rules.process(Captured, ye, cao, yuan, null),
        () => game.rules.process(Transferred, ye, cao, yuan),
        () => game.rules.process(CityDestroyed, ye, null),
        () => depot(yuan, 9, 7),
        () => supply.abandon(yuan),
      ] as (() => unknown)[]
    ).forEach((happens, index) => {
      told.length = 0;
      happens();
      expect(told, String(index)).to.deep.equal([army]);
    });
  });

  describe('how far it goes', (): void => {
    it('should go as far as its range from each city, and not by water', async (): Promise<void> => {
      const { supply, cao, city, at } = await setUp();

      city(cao, 'Xuchang', 10, 4);

      const reach = supply.reach(cao);

      expect(reach.get(at(10, 4))).to.equal(5);
      expect(reach.get(at(5, 4))).to.equal(0);
      expect(reach.has(at(4, 4))).to.equal(false);
      expect(reach.has(at(14, 4)), 'the sea').to.equal(false);
    });

    it('should go as a game says each tile costs', async (): Promise<void> => {
      const { supply, cao, city, at } = await setUp({
        stepCost: (tile) => (tile.y() === 4 ? 0.5 : 2),
      });

      city(cao, 'Xuchang', 1, 4);

      const reach = supply.reach(cao);

      expect(reach.has(at(11, 4)), 'along the road').to.equal(true);
      expect(reach.has(at(12, 4))).to.equal(false);
      expect(reach.has(at(1, 7)), 'off it').to.equal(false);
    });

    it('should tell once of everyone newly cut off', async (): Promise<void> => {
      const { game, cao, city, unit } = await setUp(),
        told: number[] = [];

      game.engine.on('supply:cut-off', (_: Player, units: Unit[]) =>
        told.push(units.length)
      );
      city(cao, 'Xuchang', 1, 4);
      [unit(cao, Foot, 11, 4), unit(cao, Foot, 12, 4), unit(cao, Foot, 2, 4)];
      startTurn(game, cao, 3);
      expect(told).to.deep.equal([2]);
    });

    it('should be known as it was last counted, and tell of each tile that changes', async (): Promise<void> => {
      const { game, supply, cao, yuan, city, depot, unit, at } = await setUp(),
        told: [string, number, boolean][] = [];

      game.engine.on('supply:reach', (player: Player, tiles: Tile[]) =>
        told.push([player.id(), tiles.length, tiles.includes(at(10, 4))])
      );
      city(cao, 'Xuchang', 1, 4);

      const before = supply.lastReach(cao);

      expect(before.has(at(6, 4))).to.equal(true);
      depot(cao, 5, 4);
      expect(supply.lastReach(cao) === before, 'not until counted').to.equal(
        true
      );

      startTurn(game, cao);
      expect(supply.lastReach(cao).get(at(10, 4))).to.equal(0);
      expect(told).to.have.length(1);
      expect([told[0][0] === cao.id(), told[0][2]]).to.deep.equal([true, true]);

      // Nothing has changed.
      startTurn(game, cao);
      expect(told).to.have.length(1);

      // An enemy takes the depot.
      supply.take(unit(yuan, Foot, 5, 4));
      expect(told.slice(1).map(([player]) => player)).to.include(cao.id());
      expect(supply.lastReach(cao).has(at(10, 4))).to.equal(false);
    });

    it('should go on from a depot only while that is in supply', async (): Promise<void> => {
      const { supply, cao, yuan, city, depot, unit, at } = await setUp();

      city(cao, 'Xuchang', 1, 4);
      depot(cao, 5, 4);

      expect(supply.reach(cao).get(at(10, 4))).to.equal(0);
      expect(supply.reach(yuan).size, 'and for nobody else').to.equal(0);

      // A line of his from top to bottom between the two.
      for (let y = 0; y < 9; y++) {
        unit(yuan, Foot, 3, y);
      }

      const cut = supply.reach(cao);

      expect(cut.has(at(5, 4))).to.equal(false);
      expect(cut.has(at(2, 4))).to.equal(true);
    });

    it('should go round an enemy, and take no notice of one that can’t fight or isn’t one', async (): Promise<void> => {
      let peace = false;

      const { supply, cao, yuan, city, unit, at } = await setUp({
        isEnemy: () => !peace,
      });

      city(cao, 'Xuchang', 1, 4);
      unit(yuan, Settlers, 2, 3);

      const army = unit(yuan, Foot, 3, 4);

      expect(supply.reach(cao).has(army.tile())).to.equal(false);
      expect(supply.reach(cao).get(at(4, 4))).to.equal(2);
      expect(supply.reach(cao).has(at(2, 3))).to.equal(true);
      peace = true;
      expect(supply.reach(cao).has(army.tile())).to.equal(true);
    });

    it('should come from those who share theirs', async (): Promise<void> => {
      const { supply, cao, yuan, city, at } = await setUp({
        isEnemy: () => false,
        shares: () => true,
      });

      city(yuan, 'Ye', 1, 1);

      expect(supply.reach(cao).has(at(1, 1))).to.equal(true);
    });
  });

  describe('being cut off', (): void => {
    it('should weaken an army more each turn, once it has eaten what it carries, to a point', async (): Promise<void> => {
      const { game, supply, cao, yuan, city, unit, told } = await setUp(),
        far = unit(cao, Foot, 12, 4),
        enemy = unit(yuan, Foot, 13, 4);

      city(cao, 'Xuchang', 1, 4);
      startTurn(game, cao, 2);
      expect(strengths(game, far, enemy)).to.deep.equal([4, 2]);
      startTurn(game, cao);
      expect(strengths(game, far, enemy)).to.deep.equal([3.6, 2]);
      expect(strengths(game, enemy, far)).to.deep.equal([4, 1.8]);
      startTurn(game, cao, 20);
      expect(strengths(game, far, enemy)).to.deep.equal([2, 2]);

      far.setTile(city(cao, 'Wan', 9, 4).tile());
      startTurn(game, cao);
      expect(supply.turnsShort(far)).to.equal(0);
      expect(told.slice(-1)).to.deep.equal(['restored']);
    });

    it('should leave out those that don’t fight, and forget those that are gone', async (): Promise<void> => {
      const { game, supply, cao, unit } = await setUp(),
        people = unit(cao, Settlers, 12, 4),
        army = unit(cao, Foot, 12, 5);

      startTurn(game, cao);
      expect(supply.turnsShort(people)).to.equal(0);
      expect(supply.turnsShort(army)).to.equal(1);
      army.destroy();
      expect(supply.registry().entries()).to.deep.equal([]);
    });
  });

  describe('depots', (): void => {
    it('should be built by an army, apart from its cities and other depots', async (): Promise<void> => {
      const { game, supply, cao, city, unit, depot } = await setUp(),
        army = unit(cao, Foot, 5, 4);

      city(cao, 'Xuchang', 1, 4);
      expect(build(unit(cao, Foot, 3, 4)), 'beside a city').to.equal(false);
      expect(build(unit(cao, Settlers, 5, 5)), 'by settlers').to.equal(false);
      expect(build(unit(cao, Foot, 9, 4)), 'beyond supply').to.equal(false);
      expect(build(army)).to.equal(true);
      expect(supply.depotAt(army.tile())).to.equal(null);
      finish(game, army);

      expect(supply.depotAt(army.tile())!.player()).to.equal(cao);
      expect(build(unit(cao, Foot, 7, 4)), 'beside a depot').to.equal(false);
      depot(cao, 12, 1);
    });

    it('should be for where supply comes now, and not as the turn started', async (): Promise<void> => {
      const { supply, cao, yuan, city, depot, unit } = await setUp(),
        offered = (one: Unit): boolean =>
          one.actions().some((action) => action instanceof BuildDepot);

      city(cao, 'Xuchang', 1, 4);

      const first = depot(cao, 5, 4),
        army = unit(cao, Foot, 9, 4),
        line = Array.from({ length: 9 }, (_, y) => unit(yuan, Foot, 3, y));

      supply.count(cao);
      expect(offered(army), 'cut off').to.equal(false);
      line.forEach((one) => one.destroy());
      expect(supply.reach(cao).has(army.tile()), 'reached').to.equal(true);
      expect(offered(army), 'fought open').to.equal(true);
      supply.count(cao);
      first.setPlayer(yuan);
      expect(offered(army), 'its depot lost').to.equal(false);
    });

    it('should be the enemy’s who comes to it, and can be burnt', async (): Promise<void> => {
      const { game, supply, cao, yuan, unit, depot, told } = await setUp(),
        wuchao = depot(yuan, 5, 4),
        raider = unit(cao, Foot, 4, 4),
        [move] = raider.actions(wuchao.tile());

      raider.action(move);
      expect(wuchao.player()).to.equal(cao);
      expect(told).to.deep.equal(['depot-taken']);
      expect(game.rules.process(Pillageable, wuchao)).to.deep.equal([true]);
      expect(
        game.rules.process(PillageTarget, raider, wuchao.tile(), [wuchao])
      ).to.deep.equal([wuchao]);
      expect(supply.depots()).to.have.length(1);
    });

    it('should be one where two armies build it, and none where there is no longer room', async (): Promise<void> => {
      const { game, supply, cao, unit, city } = await setUp(),
        armies = [unit(cao, Foot, 5, 4), unit(cao, Foot, 5, 4)],
        beside = unit(cao, Foot, 6, 4),
        late = unit(cao, Foot, 11, 4);

      city(cao, 'Xuchang', 1, 4);
      city(cao, 'Xiapi', 14, 8);
      [...armies, beside, late].forEach((army) =>
        expect(build(army)).to.equal(true)
      );
      city(cao, 'Wan', 11, 4);
      [...armies, beside, late].forEach((army) => finish(game, army));

      // All of them, in the order they began.
      expect(
        supply.depots().map((one) => [one.tile().x(), one.tile().y()])
      ).to.deep.equal([[5, 4]]);
      expect(beside.busy()).to.equal(null);
    });

    it('should be taken where coming to it is what starts the war, or the war starts later', async (): Promise<void> => {
      let war = false;

      const { game, supply, cao, yuan, unit, depot } = await setUp({
          isEnemy: () => war,
        }),
        wuchao = depot(yuan, 5, 4),
        raider = unit(cao, Foot, 4, 4);

      // As a rule set ends a peace once the move is made.
      game.rules.register(
        new Moved(
          new Effect((): void => {
            war = true;
          })
        )
      );
      raider.action(raider.actions(wuchao.tile())[0]);
      expect(wuchao.player() === cao).to.equal(true);

      war = false;
      const guest = unit(yuan, Foot, 5, 4);

      expect(supply.take(guest)).to.equal(false);
      war = true;
      startTurn(game, yuan);
      expect(wuchao.player() === yuan).to.equal(true);
    });

    it('should go with their player', async (): Promise<void> => {
      const { game, supply, cao, yuan, depot } = await setUp();

      depot(cao, 5, 4);
      depot(yuan, 9, 4);
      depot(yuan, 9, 8);
      game.rules.process(Defeated, yuan, cao);
      expect(supply.depots().map((one) => one.tile().x())).to.deep.equal([5]);
    });

    it('should go when a city is founded on it', async (): Promise<void> => {
      const { supply, cao, city, depot } = await setUp();

      depot(cao, 5, 4);
      city(cao, 'Wan', 5, 4);
      expect(supply.depots()).to.deep.equal([]);
    });
  });

  it('should leave an army at sea as it was', async (): Promise<void> => {
    const { game, supply, cao, unit, city, at } = await setUp(),
      army = unit(cao, Foot, 13, 4);

    city(cao, 'Xuchang', 1, 4);
    startTurn(game, cao, 4);
    army.setTile(at(14, 4));
    startTurn(game, cao, 2);
    expect(supply.turnsShort(army)).to.equal(4);
    army.setTile(at(13, 4));
    startTurn(game, cao);
    expect(supply.turnsShort(army)).to.equal(5);
  });

  describe('seeing to itself', (): void => {
    const turnOf = (unit: Unit): PlayerAction =>
      new PlayerAction(unit.player(), unit);

    it('should only be for a player who leaves it to it, and units that need it', async (): Promise<void> => {
      const { strategy, cao, unit } = await setUp(),
        army = unit(cao, Foot, 5, 4);

      expect(strategy.handles(turnOf(army))).to.equal(false);
      automatic.add(cao.id());
      expect(strategy.handles(turnOf(army))).to.equal(true);
      expect(strategy.handles(turnOf(unit(cao, Settlers, 5, 4)))).to.equal(
        false
      );
    });

    it('should stop to build a depot near the end of its line, with an enemy about, and once', async (): Promise<void> => {
      const { game, supply, strategy, cao, yuan, city, unit } = await setUp(),
        army = unit(cao, Foot, 5, 4),
        other = unit(cao, Foot, 5, 4);

      automatic.add(cao.id());
      city(cao, 'Xuchang', 1, 4);
      expect(strategy.attempt(turnOf(army)), 'no enemy').to.equal(false);
      city(yuan, 'Ye', 12, 4);
      expect(strategy.attempt(turnOf(army))).to.equal(true);
      expect(strategy.attempt(turnOf(other)), 'another').to.equal(false);
      finish(game, army);
      expect(supply.depots()).to.have.length(1);
    });

    it('should build however often one was begun and left', async (): Promise<void> => {
      const { strategy, cao, yuan, city, unit } = await setUp(),
        army = unit(cao, Foot, 5, 4);

      automatic.add(cao.id());
      city(cao, 'Xuchang', 1, 4);
      city(yuan, 'Ye', 12, 4);
      strategy.attempt(turnOf(army));
      army.setActive();
      army.setBusy();
      army.moves().set(1, 'test');
      expect(strategy.attempt(turnOf(army))).to.equal(true);
    });

    it('should build a depot where it comes back to supply, and go round an enemy on the way', async (): Promise<void> => {
      const { game, supply, strategy, cao, yuan, city, unit } = await setUp(),
        army = unit(cao, Foot, 8, 4);

      automatic.add(cao.id());
      city(cao, 'Xuchang', 1, 4);
      unit(yuan, Foot, 7, 4);
      startTurn(game, cao, 2);

      for (let turn = 0; turn < 4 && !army.busy(); turn++) {
        game.turn.increment();
        army.moves().set(1, 'test');
        expect(strategy.attempt(turnOf(army))).to.equal(true);
        expect(
          [army.tile().x(), army.tile().y()],
          'not through the enemy'
        ).to.not.deep.equal([7, 4]);
        startTurn(game, cao);
      }

      finish(game, army);
      expect(supply.depots()).to.have.length(1);
    });

    it('should go back once what it carries is gone, unless there is a city to take', async (): Promise<void> => {
      const { game, strategy, cao, yuan, city, unit, at } = await setUp(),
        army = unit(cao, Foot, 9, 4);

      automatic.add(cao.id());
      city(cao, 'Xuchang', 1, 4);
      startTurn(game, cao);
      expect(strategy.attempt(turnOf(army)), 'not yet').to.equal(false);
      startTurn(game, cao);
      expect(strategy.attempt(turnOf(army))).to.equal(true);
      expect(army.tile().x()).to.equal(8);

      const bold = unit(cao, Foot, 12, 1);

      city(yuan, 'Ye', 12, 3);
      startTurn(game, cao, 2);
      expect(strategy.attempt(turnOf(bold))).to.equal(false);
      expect(bold.tile()).to.equal(at(12, 1));
    });
  });

  it('should be saved with the game, part way through a depot and all', async (): Promise<void> => {
    const { game, cao, yuan, unit, depot, city } = await setUp(),
      builder = unit(cao, Foot, 5, 4);

    city(cao, 'Xuchang', 1, 4);
    depot(yuan, 9, 1);
    unit(cao, Foot, 12, 4);
    startTurn(game, cao, 4);
    build(builder);

    const loaded = reload(game),
      [builder2, far2] = loaded.game.units.entries(),
      [cao2, yuan2] = loaded.game.players.entries();

    expect(loaded.supply.turnsShort(far2)).to.equal(4);
    expect(loaded.supply.weakness(far2)).to.equal(0.2);
    expect(loaded.supply.depots().map((one) => one.player())).to.deep.equal([
      yuan2,
    ]);
    finish(loaded.game, builder2);

    const built = loaded.supply.depotAt(builder2.tile());

    expect(built).to.be.instanceOf(Depot);
    expect(built!.player()).to.equal(cao2);
  });
});
