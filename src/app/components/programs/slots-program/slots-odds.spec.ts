import * as slots from './slots-game';
import { REELS, ROWS } from './slots-reels';

/** Always the same numbers, so this can't fail by bad luck. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

describe('slots odds', () => {
  // The rare, big wins make this swing by a couple of percent. It's here to catch a change that throws
  // the odds off, not to measure them: that takes millions of spins.
  it('pays back about what it takes', { timeout: 60_000 }, () => {
    const SPINS = 150_000;
    const random = seeded(7);
    let game = slots.newGame(1e12);
    let won = 0;
    let wins = 0;
    for (let i = 0; i < SPINS; i++) {
      game = slots.spin(game, random);
      while (game.phase !== 'betting') game = step(game, random);
      const amount = slots.amountWon(game);
      won += amount;
      if (amount) wins++;
    }
    expect(game.grid.flat()).toHaveLength(REELS * ROWS);
    expect(won / (SPINS * 10)).toBeGreaterThan(0.93);
    expect(won / (SPINS * 10)).toBeLessThan(1.05);
    expect(wins / SPINS).toBeGreaterThan(0.3);
  });

  function step(game: slots.Game, random: () => number): slots.Game {
    if (game.phase === 'spinning') return slots.settle(game);
    if (game.phase === 'free') return slots.spin(game, random);
    if (game.phase === 'bonus') return slots.openBonus(game, random);
    if (slots.isBoardDone(game)) return slots.closeBoard(game);
    const board = game.round!.board!;
    return slots.chooseTile(game, board.type === 'match' ? board.flipped.length : 0);
  }
});
