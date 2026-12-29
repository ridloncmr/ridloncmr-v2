import { parseCards } from './parse-cards';
import { addScore, leaderboard, load, save } from './casino-storage';

describe('casino storage', () => {
  it('saves the shoe, and does without one that is missing or broken', () => {
    const game = { chips: 500, peak: 900, hands: 7 };
    const shoe = parseCards('Ts 2h');
    save('test', { ...game, shoe }, { scores: [], name: 'CMR' });
    expect(load('test')).toMatchObject({ ...game, shoe });
    for (const broken of [undefined, 'cards', [null], [{ rank: 15, suit: '♠' }], [{ rank: 2 }]]) {
      localStorage.setItem('test', JSON.stringify({ ...game, shoe: broken }));
      expect(load('test')).toMatchObject({ ...game, shoe: [] });
    }
    localStorage.removeItem('test');
  });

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
