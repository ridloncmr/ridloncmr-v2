import * as casino from './casino-run';
import { newPerk } from './perks';
import { TableId } from './tables';
import { Career, Moment, newTitles, NO_CAREER, readCareer, TITLE_IDS, TitleId, TITLES } from './titles';

const half = () => 0.5;

describe('titles', () => {
  const as = (role: TitleId, changes: Partial<casino.Run> = {}): casino.Run => ({
    ...casino.newRun('CMR', role, half),
    peak: 1000,
    perks: [],
    hot: 'jacks',
    ...changes,
  });
  const play = (run: casino.Run, net: number, staked = Math.abs(net), table: TableId = 'holdem') => {
    const hand = { table, chipsBefore: 1000, chips: 1000 + net, staked };
    const { run: next, extras, gift } = casino.finishRound(run, hand, half);
    return { next, gift, added: extras.map(({ amount }) => amount) };
  };

  it('change what you walk in with', () => {
    const start = (role: TitleId) => {
      const { chips, perks } = casino.newRun('CMR', role, half);
      return [chips, perks.length];
    };
    expect(start('tourist')).toEqual([1000, 1]);
    expect(start('degenerate')).toEqual([500, 0]);
    expect(start('comeback')).toEqual([600, 2]);
    expect(start('whale')).toEqual([2000, 0]);
    expect(start('legend')).toEqual([1000, 3]);
    expect(start('house')).toEqual([5000, 0]);
    expect(casino.traySize({ role: 'packrat' })).toBe(4);
    expect(as('whale').stock).toHaveLength(2);
    expect(as('lucky').stock).toHaveLength(1);
    expect(casino.traySize({ role: 'critic' })).toBe(2);
  });

  it('give a food critic the first restock of the hour', () => {
    const night = { ...as('critic').night, hasSpent: false };
    const first = casino.restock(as('critic', { night }), half);
    expect(first).toMatchObject({ chips: 1000, restocks: 1, night: { hasSpent: false } });
    const second = casino.restock(first, half);
    expect(second).toMatchObject({ chips: 980, restocks: 2, night: { hasSpent: true } });
    expect(casino.restockPrice(second)).toBe(40);
    expect(casino.restockPrice(play({ ...second, rounds: 11 }, 10).next)).toBe(0);
  });

  it('double a high roller, but only what they could have covered', () => {
    expect(play(as('highroller'), 100).added).toEqual([100]);
    expect(play(as('highroller'), -100).added).toEqual([-100]);
    expect(play(as('highroller'), 1000).added).toEqual([]); // all in already
    expect(play(as('highroller'), -800).added).toEqual([-200]);
    // The refund covers the whole loss
    const run = as('highroller', { perks: [newPerk('refill', 1000)] });
    expect(play(run, -20).added).toEqual([-20, 40]);
  });

  it('put twice the cut in the sock', () => {
    const { added, next } = play(as('coward'), 100);
    expect(added).toEqual([-20]);
    expect(next.sock).toBe(40);
    expect(play(next, -100).next.sock).toBe(40);
    // It stops taking once it's full
    const almost = play(as('coward', { sock: 4980 }), 1000);
    expect(almost.added).toEqual([-10]);
    expect(almost.next.sock).toBe(5000);
    expect(play(almost.next, 1000).added).toEqual([]);
  });

  it('refund a degenerate from the third loss in a row', () => {
    let run = as('degenerate');
    const added = [-40, -40, -40, -40, 40, -40].map((net) => {
      const round = play(run, net);
      run = round.next;
      return round.added;
    });
    expect(added).toEqual([[], [], [40], [40], [], []]);
    expect(play({ ...run, night: { ...run.night, slump: 5 } }, -500).added).toEqual([500]);
  });

  it('pay extra for the right kind of win', () => {
    expect(play(as('daredevil'), 100, 500).added).toEqual([25]);
    expect(play(as('daredevil'), 100, 490).added).toEqual([]);
    expect(play(as('hothand', { streak: 1 }), 100).added).toEqual([]);
    expect(play(as('hothand', { streak: 2 }), 100).added).toEqual([25]);
    expect(play(as('earlybird', { rounds: 11 }), 100).added).toEqual([50]);
    expect(play(as('earlybird', { rounds: 12 }), 100).added).toEqual([-5]);
    const drifter = play(as('drifter'), 50);
    expect(drifter.added).toEqual([50]);
    expect(play(drifter.next, 50).added).toEqual([]);
    expect(play(drifter.next, 50, 50, 'slots').added).toEqual([50]);
    expect(play(as('cardshark'), 100, 100, 'keno').added).toEqual([-10]);
    expect(play(as('cardshark'), 100, 100, 'blackjack').added).toEqual([]);
  });

  it('pay, charge and feed on the hour', () => {
    expect(play(as('nightowl', { rounds: 11 }), 0).added).toEqual([50]);
    expect(play(as('nightowl', { rounds: 10 }), 0).added).toEqual([]);
    expect(play(as('house'), -100).added).toEqual([10]);
    expect(play(as('house', { rounds: 23 }), -100).added).toEqual([10, -500]);
    expect(play(as('house', { rounds: 95 }), 0, 100).added).toEqual([10, -1010]); // all there is
    const { gift, next } = play(as('ghost', { rounds: 11 }), 0);
    expect(gift).toBeDefined();
    expect(next).toMatchObject({ perks: [{ id: gift }], stock: [] });
  });

  describe('are earned', () => {
    const night = (changes: Partial<casino.Night> = {}) => ({
      ...casino.newRun('CMR').night,
      hasSpent: true,
      losses: 1,
      ...changes,
    });
    const run = (changes: Partial<casino.Run> = {}) => ({
      ...casino.newRun('CMR'),
      rounds: 40,
      night: night(),
      ...changes,
    });
    const earned = (moment: Partial<Moment>, career: Partial<Career> = {}) =>
      newTitles({ run: run(), ...moment, career: { ...NO_CAREER, ...career } });
    const round = { total: 10, staked: 10, chipsBefore: 1000, isJackpot: false };

    it('by a round', () => {
      expect(earned({ round })).toEqual([]);
      expect(earned({ round: { ...round, total: 1000 } })).toEqual(['highroller']);
      expect(earned({ round: { ...round, staked: 900 } })).toEqual(['daredevil']);
      expect(earned({ round: { ...round, isJackpot: true } })).toEqual(['lucky']);
      expect(earned({ round, run: run({ wins: 5 }) })).toEqual(['hothand']);
      expect(earned({ round, run: run({ streak: 5, wins: 0 }) })).toEqual([]);
      expect(earned({ round, run: run({ rounds: 72 }) })).toEqual(['nightowl']);
    });

    it('over a career', () => {
      expect(earned({}, { rounds: 249, hotWins: 24, bought: 24, busts: 4, blackjackStreak: 3 })).toEqual([]);
      expect(earned({}, { rounds: 250 })).toEqual(['regular']);
      expect(earned({}, { hotWins: 25 })).toEqual(['hustler']);
      expect(earned({}, { bought: 25 })).toEqual(['packrat']);
      expect(earned({}, { busts: 5 })).toEqual(['degenerate']);
      expect(earned({}, { blackjackStreak: 4 })).toEqual(['cardshark']);
    });

    it('by how a night ends, once', () => {
      const titles: TitleId[] = ['tourist'];
      const cashed = (chips: number) => ({ type: 'cashed' as const, chips });
      const vault = (chips: number) => ({ type: 'vault' as const, chips });
      expect(earned({ end: { type: 'busted', chips: 60_000 } })).toEqual([]);
      expect(earned({ end: cashed(1000) })).toEqual([]);
      expect(earned({ end: cashed(1005) })).toEqual(['tourist']);
      expect(earned({ end: cashed(1005), run: run({ role: 'whale' }) })).toEqual([]);
      expect(earned({ end: cashed(1300), run: run({ brought: 300 }) })).toEqual([]);
      expect(earned({ end: cashed(505), run: run({ role: 'degenerate' }) })).toEqual(['tourist']);
      const early = (chips: number, changes: Partial<casino.Run> = {}) =>
        earned({ end: cashed(chips), run: run({ rounds: 12, ...changes }) }, { titles });
      expect(early(2500)).toEqual(['earlybird']);
      expect(early(2495)).toEqual([]);
      expect(early(2500, { rounds: 13 })).toEqual([]);
      expect(early(7495, { brought: 5000 })).toEqual([]);
      expect(early(7500, { brought: 5000 })).toEqual(['earlybird']);
      expect(early(2000, { role: 'degenerate' })).toEqual(['earlybird']);
      expect(earned({ end: cashed(1000), run: run({ night: night({ low: 100 }) }) }, { titles })).toEqual(['comeback']);
      const clean = night({ losses: 0, wonAt: ['keno'] });
      expect(earned({ end: cashed(900), run: run({ night: clean }) }, { titles })).toEqual(['coward']);
      expect(earned({ end: cashed(105_001) }, { titles })).toEqual(['whale', 'legend']);
      const spotless = night({ hasSpent: false });
      expect(earned({ end: vault(9999), run: run({ rounds: 96, night: spotless }) }, { titles })).toEqual(['ghost']);
      // It has to be 4 AM
      expect(earned({ end: vault(9999), run: run({ night: spotless }) }, { titles })).toEqual([]);
      expect(earned({ end: vault(10_000) }, { titles })).toEqual(['house']);
    });
  });

  it('survive being saved, but not being made up', () => {
    const isPerk = casino.isPerkId;
    const career: Career = { ...NO_CAREER, rounds: 3, tried: ['pie'], titles: ['ghost'] };
    expect(readCareer(JSON.parse(JSON.stringify(career)), isPerk)).toEqual(career);
    expect(readCareer({ rounds: -1, tried: ['soup'], titles: ['king'] }, isPerk)).toEqual(NO_CAREER);
    expect(readCareer(undefined, isPerk)).toEqual(NO_CAREER);
    // A night from before there were titles can't earn a clean one
    const { night, ...old } = casino.newRun('CMR');
    expect(night.hasSpent).toBe(false);
    expect(casino.readRun(old)!.night).toMatchObject({ hasSpent: true, losses: 1 });
  });

  it('come in at 20', () => {
    expect(TITLE_IDS).toHaveLength(20);
    expect(new Set(TITLE_IDS.map((id) => TITLES[id].name)).size).toBe(20);
  });
});
