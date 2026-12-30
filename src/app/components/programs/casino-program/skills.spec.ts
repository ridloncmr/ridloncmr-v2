import * as casino from './casino-run';
import { newPerk, PerkId, PERKS, rollPerk } from './perks';
import { describeSnack } from './item-choices';
import { describeSkill } from './skill-status';
import {
  buySkill,
  canBuyAny,
  pointPrice,
  pointsIn,
  SKILL_IDS,
  SkillId,
  Skills,
  SKILLS,
  skillsIn,
  snackLimit,
  TREE_IDS,
  whyNotSkill,
} from './skills';
import { TableId } from './tables';
import { TrinketId } from './trinkets';

const half = () => 0.5;
const lucky = () => 0.01;
const unlucky = () => 0.99;

describe('skills', () => {
  const having = (skills: Skills, changes: Partial<casino.Run> = {}): casino.Run => ({
    ...casino.newRun('CMR', undefined, half),
    hot: 'keno',
    nextHot: 'jacks',
    visits: [],
    skills,
    ...changes,
  });
  const play = (
    run: casino.Run,
    net: number,
    { table = 'slots' as TableId, staked = Math.abs(net), chips = 1000, random = half } = {},
  ) => {
    const { run: next, extras, ...rest } = casino.finishRound(
      run,
      { table, chipsBefore: chips, chips: chips + net, staked },
      random,
    );
    const added = extras.map(({ amount }) => amount);
    const total = added.reduce((sum, amount) => sum + amount, net);
    expect(next.chips).toBe(chips + total);
    return { next, added, total, labels: extras.map(({ label }) => label), ...rest };
  };
  const snacks = (...ids: PerkId[]) => ids.map((id) => newPerk(id, 1000));
  /** Ten points in each tree, on the way to the big one. */
  const HEATER: Skills = { warmup: 3, goodseat: 2, coolhead: 3, smoke: 1, doubletime: 1 };
  const trinkets = (...ids: TrinketId[]) => ({ trinkets: ids });

  describe('in the shop', () => {
    it('come in three trees, with 13 points each and a big one at the end', () => {
      for (const tree of TREE_IDS) {
        const ids = skillsIn(tree);
        expect(ids.map((id) => SKILLS[id].row)).toEqual([0, 0, 1, 1, 2, 2, 3]);
        expect(ids.reduce((sum, id) => sum + SKILLS[id].ranks, 0)).toBe(13);
      }
      for (const id of SKILL_IDS) expect(!!SKILLS[id].amount).toBe(SKILLS[id].ranks > 1);
    });

    it('cost 5% of your peak, and 1% more for every point in any tree', () => {
      expect(pointPrice(having({}), 'heater')).toBe(50);
      expect(pointPrice(having({ ...HEATER }), 'heater')).toBe(150);
      expect(pointPrice(having({ ...HEATER }), 'buffet')).toBe(150);
      expect(pointPrice(having({ ...HEATER, onfire: 1, grudge: 2, thickskin: 1 }), 'heater')).toBe(190);
      expect(pointPrice(having({}, { peak: 1234 }), 'heater')).toBe(60);
      // All the way down one tree
      let run = having({}, { chips: 5000, peak: 1000 });
      for (const [id, rank] of Object.entries(HEATER)) {
        for (let i = 0; i < rank; i++) run = buySkill(run, id as SkillId);
      }
      run = buySkill(run, 'onfire');
      expect(run.skills).toEqual({ ...HEATER, onfire: 1 });
      expect(5000 - run.chips).toBe(1100);
    });

    it('cost half in the Spiral while you are below half your peak', () => {
      expect(pointPrice(having({}, { chips: 500 }), 'spiral')).toBe(50);
      expect(pointPrice(having({}, { chips: 495 }), 'spiral')).toBe(25);
      expect(pointPrice(having({}, { chips: 495 }), 'heater')).toBe(50);
    });

    it('open a row at 3, 6 and 10 points in the same tree', () => {
      const isOpen = (skills: Skills, id: SkillId) => !whyNotSkill(having(skills), id);
      expect(isOpen({ warmup: 2 }, 'coolhead')).toBe(false);
      expect(isOpen({ warmup: 3 }, 'coolhead')).toBe(true);
      expect(isOpen({ warmup: 2, bigbites: 3 }, 'coolhead')).toBe(false);
      expect(isOpen({ warmup: 3, coolhead: 2 }, 'muscle')).toBe(false);
      expect(isOpen({ warmup: 3, coolhead: 3 }, 'muscle')).toBe(true);
      expect(isOpen({ ...HEATER, doubletime: 0 }, 'onfire')).toBe(false);
      expect(isOpen(HEATER, 'onfire')).toBe(true);
    });

    it('stop at 15 points, at all of a skill, and at the last of your chips', () => {
      const full = having({ ...HEATER, onfire: 1, thickskin: 3, grudge: 1 }, { chips: 9000 });
      expect(pointsIn(full)).toBe(15);
      expect(whyNotSkill(full, 'grudge')).toContain('out of points');
      expect(canBuyAny(full)).toBe(false);
      expect(buySkill(full, 'grudge')).toBe(full);
      expect(whyNotSkill(having({ warmup: 3 }), 'warmup')).toContain('all there is');
      expect(whyNotSkill(having({}, { chips: 59 }), 'warmup')).toContain('afford');
      expect(buySkill(having({}, { chips: 60 }), 'warmup')).toMatchObject({ chips: 10, chipsBefore: 10 });
    });

    it('sell to anyone, and do not count as concessions', () => {
      const ghost = having({}, { role: 'ghost' });
      const bought = buySkill(ghost, 'warmup');
      expect(bought.skills).toEqual({ warmup: 1 });
      expect(bought.night.hasSpent).toBe(false);
    });
  });

  describe('of the Heater', () => {
    it('warm up from the 2nd win in a row', () => {
      expect(play(having({ warmup: 3 }), 100).added).toEqual([]);
      const pays = (warmup: number, net = 100) => play(having({ warmup }, { streak: 1 }), net).total - net;
      expect([1, 2, 3].map((rank) => pays(rank))).toEqual([5, 10, 15]);
      expect(pays(3, 30)).toBe(0); // 4.5, rounded down
      expect(play(having({ warmup: 3 }, { streak: 4 }), -100).added).toEqual([]);
    });

    it('raise the hot table, and its limit to match', () => {
      const pays = (goodseat: number, net: number, changes: Partial<casino.Run> = {}) =>
        play(having({ goodseat }, changes), net, { table: 'keno' }).total - net;
      expect([1, 2].map((rank) => pays(rank, 50))).toEqual([15, 20]);
      expect([0, 1, 2].map((rank) => pays(rank, 1000))).toEqual([30, 45, 60]);
      expect(pays(2, 1000, { role: 'regular' })).toBe(0);
      expect(pays(2, 1000, { role: 'hustler' })).toBe(1000);
      expect(pays(1, 1000, { ...trinkets('matchbook'), matches: 1 })).toBe(500);
    });

    it('keep a streak alive, or half of it', () => {
      const after = (skills: Skills, random = half, changes: Partial<casino.Run> = {}) =>
        play(having(skills, { streak: 5, wins: 5, ...changes }), -10, { random }).next;
      const odds = (coolhead: number, roll: number) => after({ coolhead }, () => roll).streak;
      expect([odds(1, 0.14), odds(1, 0.16), odds(2, 0.29), odds(2, 0.31), odds(3, 0.44), odds(3, 0.46)]).toEqual(
        [5, 0, 5, 0, 5, 0],
      );
      expect(after({ coolhead: 3, muscle: 1 }, lucky).streak).toBe(5);
      expect(after({ coolhead: 3, muscle: 1 }, unlucky).streak).toBe(2);
      expect(after({ muscle: 1 }).streak).toBe(2);
      expect(after({ muscle: 1 }).wins).toBe(0);
      // Losses don't end one with socks, so there's nothing to save
      for (const random of [lucky, unlucky]) {
        expect(after({ coolhead: 3, muscle: 1 }, random, trinkets('socks')).streak).toBe(6);
      }
    });

    it('add two to a streak now and then, in time for the bonuses, but it is still one win', () => {
      const run = having({ doubletime: 2, warmup: 3 });
      const { next, added } = play(run, 100, { random: () => 0.49 });
      expect(next).toMatchObject({ streak: 2, wins: 1 });
      expect(added).toEqual([15]);
      expect(play(run, 100, { random: () => 0.51 }).next.streak).toBe(1);
      expect(play({ ...run, skills: { doubletime: 1 } }, 100, { random: () => 0.26 }).next.streak).toBe(1);
    });

    it('know where the hot table goes next', () => {
      const run = having({ smoke: 1 }, { rounds: 11 });
      expect(casino.nextHotTable(run)).toBe('jacks');
      expect(casino.nextHotTable(having({}))).toBeUndefined();
      const { next, isNewHour } = play(run, 10);
      expect(isNewHour).toBe(true);
      expect(next.hot).toBe('jacks');
      expect(next.nextHot).not.toBe('jacks');
      expect(casino.nextHotTable({ ...run, rounds: 90 })).toBeUndefined(); // there's no next hour
    });

    it('make every table hot when you are on fire, times your streak', () => {
      const run = having({ onfire: 1 });
      expect(play(run, 1000).added).toEqual([200]);
      expect(play({ ...run, streak: 4 }, 1000, { table: 'jacks' })).toMatchObject({
        added: [1000],
        labels: ['+100%'],
      });
      expect(play({ ...run, skills: { onfire: 1, goodseat: 2 }, streak: 4 }, 1000).added).toEqual([2000]);
      expect(play({ ...run, role: 'regular', streak: 4 }, 1000).added).toEqual([]);
      expect(play({ ...run, role: 'hustler', streak: 1 }, 1000).added).toEqual([1000]);
    });

    it('never reset a matchbook when you are on fire', () => {
      let run = having({ onfire: 1 }, { ...trinkets('matchbook'), rounds: 10 });
      const { hot } = run;
      for (const table of ['slots', 'jacks', 'holdem'] as const) run = play(run, 100, { table }).next;
      expect(run).toMatchObject({ matches: 3, rounds: 13, hot });
      expect(play(run, -10).next.matches).toBe(3);
      expect(play(run, 100).added).toEqual([320]); // 80%, 4 in a row
    });
  });

  describe('of the Buffet', () => {
    it('raise the limits of what you already have', () => {
      const perks = snacks('espresso', 'doggybag', 'corndog');
      const limits = (bigbites: number) => perks.map((perk) => snackLimit(having({ bigbites }), perk));
      expect(limits(0).slice(0, 2)).toEqual([65, 300]);
      expect([1, 2, 3].map((rank) => limits(rank).slice(0, 2))).toEqual([[75, 360], [90, 420], [100, 480]]);
      expect(limits(3)[2]).toBe(perks[2].limit);
      const run = having({ bigbites: 3 }, { perks });
      expect(play(run, 5000).added[0]).toBe(100);
      expect(play(run, -1000).total).toBe(-520);
      expect(describeSnack(run, perks[0])).toContain('up to 100 extra');
    });

    it('take a bit off at the stand', () => {
      const stock = [{ id: 'fries' as const, isSold: false }];
      const price = (coupons: number, changes = {}) => casino.priceOf(having({ coupons }, { stock, ...changes }), 'fries');
      expect([0, 1, 2].map((rank) => price(rank))).toEqual([120, 110, 95]);
      expect(price(2, { role: 'regular' })).toBe(50);
      expect(casino.restockPrice(having({ coupons: 2 }))).toBe(15);
    });

    it('spare a snack now and then, whatever would have used it', () => {
      const run = having({ leftovers: 3 }, { perks: snacks('fries', 'cone') });
      const left = (random: () => number, changes: Partial<casino.Run> = {}) =>
        play({ ...run, ...changes }, 10, { random }).next.perks.map((perk) => perk.left);
      expect(left(() => 0.29)).toEqual([4, 10]);
      expect(left(() => 0.31)).toEqual([3, 9]);
      expect(left(lucky, trinkets('tapeworm'))).toEqual([4, 10]);
      expect(play({ ...run, ...trinkets('waistband') }, 10, { random: lucky }).next.perks).toHaveLength(2);
    });

    it('carry one more', () => {
      expect(casino.traySize(having({ extrahand: 1 }))).toBe(4);
      expect(casino.traySize(having({ extrahand: 1 }, { role: 'packrat' }))).toBe(5);
      expect(casino.traySize(having({ extrahand: 1 }, trinkets('shorts')))).toBe(11);
      expect(casino.pangsTimes(having({ extrahand: 1 }, trinkets('pangs')))).toBe(2.5);
    });

    it('find the good stuff more often', () => {
      const share = (times: number) => {
        const rolls = Array.from({ length: 2000 }, (_, i) =>
          rollPerk([], () => i / 2000, { epic: times, legendary: times }),
        );
        return rolls.filter((id) => ['epic', 'legendary'].includes(PERKS[id!].tier)).length / rolls.length;
      };
      expect(share(1)).toBeCloseTo(0.15, 2);
      expect(share(2)).toBeCloseTo(30 / 115, 2);
      // 0.8 is a rare without it, since those go up to 0.85
      const shown = (secretmenu: number) =>
        PERKS[casino.restock(having({ secretmenu }), () => 0.8).stock[0].id].tier;
      expect([shown(0), shown(2)]).toEqual(['rare', 'epic']);
    });

    it('pay for a clean plate on the next win', () => {
      const run = having({ cleanplate: 1 }, { perks: snacks('espresso') });
      const first = play(run, 50);
      expect(first.added).toEqual([50]);
      expect(first.next.hasCleanPlate).toBe(true);
      const lost = play(first.next, -50).next;
      expect(lost.hasCleanPlate).toBe(true);
      const { added, next } = play(lost, 100);
      expect(added).toEqual([50]);
      expect(next.hasCleanPlate).toBe(false);
      expect(casino.toss(run, 'espresso').hasCleanPlate).toBe(false);
      expect(play(having({}, { perks: snacks('espresso') }), 50).next.hasCleanPlate).toBe(false);
    });

    it('make a last use last until the hour is up', () => {
      let run = having({ allyoucaneat: 1, cleanplate: 1 }, { perks: snacks('espresso'), rounds: 8 });
      for (let i = 0; i < 3; i++) {
        const { added, next } = play(run, 20);
        expect(added).toEqual([20]);
        expect(next.perks).toMatchObject([{ id: 'espresso', isLasting: true }]);
        expect(next.hasCleanPlate).toBe(false);
        run = next;
      }
      expect(describeSnack(run, run.perks[0])).toContain('until the hour is up');
      const { next, added } = play(run, 20);
      expect(added).toEqual([20]);
      expect(next).toMatchObject({ rounds: 12, perks: [], hasCleanPlate: true });
      // One that hasn't got to its last use is still good after the hour
      const fresh = having({ allyoucaneat: 1 }, { perks: snacks('fries'), rounds: 11 });
      expect(play(fresh, 20).next.perks).toMatchObject([{ left: 3 }]);
      expect(play(fresh, -20).next.perks).toMatchObject([{ left: 4 }]);
    });

    it('have the raccoon refill what the hour takes', () => {
      const perks = snacks('espresso').map((perk) => ({ ...perk, isLasting: true }));
      const run = having({ allyoucaneat: 1 }, { ...trinkets('raccoon'), perks, rounds: 11 });
      expect(play(run, 20).finds).toHaveLength(1);
      expect(play({ ...run, rounds: 5 }, 20).finds).toHaveLength(0);
    });

    it('take the limit off for an hour with a waistband', () => {
      let run = having({ allyoucaneat: 1 }, { ...trinkets('waistband'), perks: snacks('fries'), rounds: 9 });
      for (let i = 0; i < 2; i++) {
        const { added, next } = play(run, 5000);
        expect(added).toEqual([5000]);
        expect(next.perks).toHaveLength(1);
        run = next;
      }
      expect(play(run, 5000)).toMatchObject({ added: [5000], next: { rounds: 12, perks: [] } });
    });

    it('keep the hour from ending with a watch, while you win', () => {
      let run = having({ allyoucaneat: 1 }, { ...trinkets('watch'), perks: snacks('espresso'), rounds: 11 });
      for (let i = 0; i < 5; i++) {
        const { added, next } = play(run, 20);
        expect(added).toEqual([20]);
        run = next;
      }
      expect(play(run, -20).next.perks).toEqual([]);
    });

    it('stop a tapeworm at the last use', () => {
      const perks = snacks('nachos').map((perk) => ({ ...perk, left: 1 }));
      let run = having({ allyoucaneat: 1 }, { ...trinkets('tapeworm'), perks });
      for (let i = 0; i < 4; i++) run = play(run, 10).next;
      expect(run.perks).toMatchObject([{ id: 'nachos', left: 1, isLasting: true }]);
    });

    it('open the doggy bag once', () => {
      const run = having({ allyoucaneat: 1 }, { perks: snacks('doggybag') });
      expect(play(run, -1000)).toMatchObject({ added: [300], next: { chips: 300, perks: [] } });
    });
  });

  describe('of the Spiral', () => {
    it('give a little back', () => {
      const back = (thickskin: number, net: number) => play(having({ thickskin }), net).added;
      expect([1, 2, 3].map((rank) => back(rank, -500))).toEqual([[15], [30], [45]]);
      expect(back(3, -10)).toEqual([]);
      expect(back(3, -100)).toEqual([5]); // 9, rounded down
      // It isn't a snack, so the lawyer stays out of it
      expect(play(having({ thickskin: 3 }, trinkets('lawyer')), -500)).toMatchObject({ added: [45], outcome: 'loss' });
    });

    it('hold a grudge, for longer with a good memory', () => {
      const lose = (run: casino.Run, times: number) => {
        for (let i = 0; i < times; i++) run = play(run, -10).next;
        return run;
      };
      expect(play(lose(having({ grudge: 1 }), 3), 100).added).toEqual([30]);
      const after = play(lose(having({ grudge: 2 }), 5), 100);
      expect(after.added).toEqual([100]);
      expect(after.next.grudge).toBe(0);
      const kept = (memory: number, losses: number) =>
        play(lose(having({ grudge: 2, memory }), losses), 100).next.grudge;
      expect([kept(1, 5), kept(2, 5), kept(2, 1)]).toEqual([1, 2, 0]);
      expect(play(lose(having({ grudge: 1 }), 2), 0).next.grudge).toBe(2);
      expect(lose(having({ grudge: 1 }, trinkets('socks')), 2).grudge).toBe(2);
    });

    it('pay when there is nothing to lose, or nothing left', () => {
      const pays = (skills: Skills, chips: number, staked = 10) =>
        play(having(skills, { chips }), 100, { chips, staked }).total - 100;
      expect([1, 2, 3].map((nothing) => pays({ nothing }, 495))).toEqual([10, 20, 30]);
      expect(pays({ nothing: 3 }, 500)).toBe(0);
      expect([pays({ shove: 1 }, 600, 600), pays({ shove: 1 }, 600, 595), pays({ shove: 1 }, 600, 590)]).toEqual([50, 50, 0]);
      // One tree, one bonus
      const all = play(having({ nothing: 3, shove: 1, grudge: 2 }, { grudge: 2 }), 100, { chips: 400, staked: 400 });
      expect(all).toMatchObject({ added: [120], labels: ['+120%'] });
    });

    it('build on the other trees, one step each', () => {
      const run = having({ warmup: 2, grudge: 2 }, { streak: 1, grudge: 5 });
      expect(play(run, 100).added).toEqual([10, 110]);
    });

    it('hand out a snack for losing a quarter', () => {
      const run = having({ pity: 1 });
      expect(play(run, -250).pity).toBeDefined();
      expect(play(run, -245).pity).toBeUndefined();
      expect(play(run, -250).next.perks).toHaveLength(1);
      const refunded = { ...run, perks: snacks('refill') };
      expect(play(refunded, -300).pity).toBeUndefined(); // 60 came back
      expect(play({ ...run, perks: snacks('fries', 'espresso', 'corndog') }, -500).pity).toBeUndefined();
      expect(play(run, -1000).pity).toBeUndefined(); // you're out
      expect(play(run, 500).pity).toBeUndefined();
    });

    it('come back from rock bottom with less every time', () => {
      let run = having({ rockbottom: 1 });
      const chips: number[] = [];
      for (let i = 0; i < 7; i++) {
        run = play(run, -run.chips, { chips: run.chips }).next;
        chips.push(run.chips);
      }
      expect(chips).toEqual([500, 250, 125, 60, 30, 15, 0]);
      expect(run).toMatchObject({ brokes: 7, rescues: 6 });
      expect(casino.isBroke(run)).toBe(true);
      expect(play(having({ rockbottom: 1 }), -995).next.chips).toBe(500);
    });

    it('pay another 100% for every time you went broke', () => {
      const pays = (brokes: number) => play(having({ rockbottom: 1 }, { brokes }), 100).total;
      expect([0, 1, 2, 3].map(pays)).toEqual([100, 200, 300, 400]);
      expect(play(having({ rockbottom: 1 }, { brokes: 2 }), 100).labels).toEqual(['x3']);
    });

    it('let the pig pay first, and still count it', () => {
      const run = having({ rockbottom: 1 }, { ...trinkets('pig'), pig: 200 });
      const { next } = play(run, -1000);
      expect(next).toMatchObject({ chips: 400, pig: 0, brokes: 1, rescues: 0 });
      expect(play(next, -400, { chips: 400 }).next).toMatchObject({ chips: 500, brokes: 2, rescues: 1 });
      const bag = play(having({ rockbottom: 1 }, { perks: snacks('doggybag') }), -1000);
      expect(bag.next).toMatchObject({ chips: 300, brokes: 1, rescues: 0 });
    });
  });

  it('do nothing until you have them', () => {
    const run = having({}, { streak: 3, grudge: 4, brokes: 2, hasCleanPlate: false });
    expect(play(run, 100).added).toEqual([]);
    expect(play({ ...run, chips: 400 }, -100).added).toEqual([]);
    expect(play(run, -1000).next.chips).toBe(0);
  });

  it('say how they are doing', () => {
    const run = having({ rockbottom: 1, grudge: 2, onfire: 1 }, { brokes: 1, rescues: 1, grudge: 3, streak: 2 });
    expect(describeSkill(run, 'rockbottom').note).toBe('Wins pay x2. Next time, you come back with 250.');
    expect(describeSkill(run, 'grudge')).toMatchObject({ tag: '2/2', note: 'The next win pays 60% extra.' });
    expect(describeSkill(run, 'onfire').note).toBe('The next win pays 60% extra.');
  });

  describe('when saved', () => {
    const reload = (run: object) => casino.readRun(JSON.parse(JSON.stringify(run)), half);

    it('come back the way they were', () => {
      const run = having(
        { ...HEATER, onfire: 1 },
        { grudge: 2, brokes: 1, rescues: 1, hasCleanPlate: true, hasSeenShop: true, perks: [{ ...newPerk('cone', 1000), isLasting: true }] },
      );
      expect(reload(run)).toEqual(run);
      expect(casino.newRun('CMR').skills).toEqual({});
    });

    it('are missing from a night from before there were any', () => {
      const { skills, nextHot, grudge, brokes, rescues, hasCleanPlate, ...old } = having({}, { chips: 4321 });
      const run = reload(old)!;
      expect(run).toMatchObject({ chips: 4321, skills, grudge, brokes, rescues, hasCleanPlate });
      expect(nextHot).toBeDefined();
      expect(run.nextHot).not.toBe(run.hot);
    });

    it('are limited to what you could have bought, without losing the night', () => {
      const skills = (value: unknown) => reload({ ...having({}), skills: value })!.skills;
      expect(skills('lots')).toEqual({});
      expect(skills(null)).toEqual({});
      expect(skills([3])).toEqual({});
      expect(skills({ warmup: 99, jazz: 1, goodseat: -1, grudge: 1.5 })).toEqual({ warmup: 3 });
      expect(skills({ onfire: 1, warmup: 3 })).toEqual({ warmup: 3 });
      const everything = Object.fromEntries(SKILL_IDS.map((id) => [id, SKILLS[id].ranks]));
      expect(pointsIn({ skills: skills(everything) })).toBe(15);
      expect(reload({ ...having({}), grudge: 'big', brokes: -1, nextHot: 'bar' })).toMatchObject({ grudge: 0, brokes: 0 });
    });
  });

  it('are fine with any trinket, whatever happens', () => {
    const builds: Skills[] = [
      { ...HEATER, muscle: 1, onfire: 1 },
      { bigbites: 3, coupons: 2, leftovers: 3, extrahand: 1, secretmenu: 1, cleanplate: 1, allyoucaneat: 1 },
      { thickskin: 3, grudge: 2, nothing: 3, pity: 1, memory: 1, shove: 1, rockbottom: 1 },
    ];
    const all: TrinketId[] = [
      'raccoon', 'waistband', 'watch', 'matchbook', 'applause', 'lawyer', 'fakeid', 'shorts', 'socks', 'tapeworm',
      'handcuffs', 'pig', 'pangs',
    ];
    for (const skills of builds) {
      for (const trinket of all) {
        let run = having(skills, { ...trinkets(trinket, 'photocopy'), perks: snacks('fries', 'pie', 'corndog'), rounds: 7 });
        for (const net of [100, -100, 0, 900, -900, 500_000, -1000, -1000, 100]) {
          const { next, total } = play(run, net, { table: 'keno', random: lucky });
          expect(total).toBeGreaterThanOrEqual(-1000);
          expect(next.chips).toBeLessThanOrEqual(casino.VAULT);
          expect(casino.readRun(JSON.parse(JSON.stringify(next)))).toEqual(next);
          run = next;
        }
      }
    }
  });
});
