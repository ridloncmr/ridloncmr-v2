import { addRound, NO_STATS, readStats } from './casino-stats';

describe('casino stats', () => {
  it('counts what was bet, and only calls it a win if it came out ahead', () => {
    const stats = [50, -10, 0, 20].reduce((stats, net) => addRound(stats, 10, net), NO_STATS);
    expect(stats).toEqual({ rounds: 4, wins: 2, wagered: 40, biggestWin: 50 });
    expect(addRound(NO_STATS, 10, -10).biggestWin).toBe(0);
  });

  it('survives storage, unless it is missing or broken', () => {
    const stats = addRound(NO_STATS, 10, 5);
    expect(readStats(JSON.parse(JSON.stringify(stats)))).toEqual(stats);
    for (const broken of [undefined, null, {}, { ...stats, wins: -1 }, { ...stats, rounds: '4' }]) {
      expect(readStats(broken)).toBeUndefined();
    }
  });
});
