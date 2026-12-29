import { addScore, leaderboard } from './casino-storage';

describe('casino storage', () => {
  const HOUSE = [25_000, 15_000, 10_000, 7500, 5000, 4000, 3000, 2500, 1750, 1250].map((chips) => ({
    name: 'CPU',
    chips,
    hands: 10,
  }));

  it('ranks your scores with the house, and drops what misses the board', () => {
    const score = (chips: number, hands = 10) => ({ name: 'CMR', chips, hands });
    expect(leaderboard(HOUSE, [])).toHaveLength(10);
    expect(addScore(HOUSE, [], score(30_000)).place).toBe(0);
    expect(addScore(HOUSE, [score(30_000)], score(5000)).place).toBe(6); // the house wins ties
    expect(addScore(HOUSE, [], score(1000))).toEqual({ scores: [], place: -1 });
    const full = Array.from({ length: 10 }, () => score(40_000));
    expect(addScore(HOUSE, full, score(50_000)).scores).toHaveLength(10);
  });
});
