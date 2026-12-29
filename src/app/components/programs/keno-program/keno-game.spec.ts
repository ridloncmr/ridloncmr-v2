import * as keno from './keno-game';

/** Every way to choose this many out of that many. */
function choose(total: number, count: number): number {
  let ways = 1;
  for (let i = 0; i < count; i++) ways = (ways * (total - i)) / (i + 1);
  return count > total ? 0 : ways;
}

const withPicks = (...picks: number[]): keno.Game => ({ ...keno.newGame(), picks });
/** Draws these first, then whatever else is lowest. */
const drawing = (game: keno.Game, ...first: number[]): keno.Game => {
  const rest = Array.from({ length: keno.NUMBERS }, (_, i) => i + 1).filter(
    (number) => !first.includes(number) && !game.picks.includes(number),
  );
  return { ...keno.draw(game), drawn: [...first, ...rest].slice(0, keno.BALLS) };
};

describe('keno', () => {
  it.each(Object.keys(keno.PAYS).map(Number))('pays back 93 to 95%% on %i picks', (picks) => {
    let back = 0;
    for (let hits = 0; hits <= picks; hits++) {
      const ways =
        choose(keno.BALLS, hits) * choose(keno.NUMBERS - keno.BALLS, picks - hits);
      back += (ways / choose(keno.NUMBERS, picks)) * keno.payFor(picks, hits);
    }
    expect(back).toBeGreaterThan(0.93);
    expect(back).toBeLessThan(0.955);
  });

  it('pays whole chips at every wager', () => {
    for (const pays of Object.values(keno.PAYS)) {
      for (const pay of Object.values(pays)) {
        expect(Math.abs(pay * 10 - Math.round(pay * 10))).toBeLessThan(1e-9);
      }
    }
  });

  it('picks and takes back numbers, up to ten', () => {
    let game = keno.newGame();
    for (let number = 1; number <= 11; number++) game = keno.togglePick(game, number);
    expect(game.picks).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(keno.togglePick(game, 3).picks).not.toContain(3);
    expect(keno.clearPicks(game).picks).toEqual([]);
  });

  it('quick picks as many as you had, or six', () => {
    expect(new Set(keno.quickPick(keno.newGame()).picks).size).toBe(6);
    expect(new Set(keno.quickPick(withPicks(1, 2, 3)).picks).size).toBe(3);
  });

  it('draws 20 different numbers from the whole board', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const { drawn } = keno.draw(withPicks(1));
      expect(new Set(drawn).size).toBe(20);
      drawn.forEach((number) => seen.add(number));
    }
    expect(seen.size).toBe(80);
    expect(Math.min(...seen)).toBe(1);
    expect(Math.max(...seen)).toBe(80);
  });

  it('takes the wager on the draw and pays at the end', () => {
    const game = drawing(withPicks(70, 71, 72), 70, 71);
    expect(game).toMatchObject({ phase: 'drawing', chips: 990, hands: 1 });
    expect(keno.togglePick(game, 5)).toBe(game);
    const done = keno.settle(game);
    expect(done).toMatchObject({ phase: 'betting', chips: 1010, peak: 1010 });
    expect(done.result).toEqual({ wager: 10, hits: 2, won: 20 });
    expect(keno.settle(done)).toBe(done); // can't pay twice
  });

  it("doesn't draw without picks, or chips for the wager", () => {
    const empty = keno.newGame();
    expect(keno.draw(empty)).toBe(empty);
    const poor = { ...withPicks(1), chips: 5 };
    expect(keno.draw(poor)).toBe(poor);
    expect(keno.isBroke(poor)).toBe(true);
  });

  it('lowers the wager to what is left', () => {
    const game = { ...withPicks(80), chips: 1000, wager: 500 };
    expect(keno.settle(drawing({ ...game, chips: 550 })).wager).toBe(50);
  });

  it('picks up where it left off, and ignores anything tampered with', () => {
    const game = drawing(withPicks(70, 71), 70);
    const saved = keno.toSave(game);
    expect(keno.newGame(990, 1000, 1, [], saved)).toEqual(game);
    const reload = (changes: object) => keno.newGame(990, 1000, 1, [], { ...saved, ...changes });
    expect(reload({ drawn: Array(20).fill(70) }).phase).toBe('betting');
    expect(reload({ picks: [0, 81] }).picks).toEqual([]);
    expect(reload({ picks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }).picks).toEqual([]);
    expect(reload({ wager: 7 }).phase).toBe('betting');
  });
});
