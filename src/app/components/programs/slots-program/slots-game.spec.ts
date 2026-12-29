import * as slots from './slots-game';
import { findWins, Grid } from './slots-reels';
import { SlotSymbol } from './slots-symbols';

/** Rows, as they look on screen. A dot is a scatter that's all alone, so it never pays. */
function grid(...rows: string[]): Grid {
  const names: Record<string, SlotSymbol> = {
    k: 'lenny', c: 'cpu', f: 'floppy', o: 'coffee', b: 'bug', h: 'hash', s: 'semicolon',
    W: 'wild', N: 'mini', G: 'grand', F: 'scatter', M: 'match',
  };
  const cells = rows.map((row) => [...row].map((letter) => names[letter]));
  return [0, 1, 2, 3, 4].map((reel) => cells.map((row) => row[reel]));
}

const NOTHING = grid('kcfob', 'kcfob', 'kcfob', 'kcfob');
const first = () => 0;

/** Spins with a wager of 100, and stops on this grid. */
function land(reels: Grid, game = { ...slots.newGame(), wager: 100 }): slots.Game {
  return slots.settle({ ...slots.spin(game), grid: reels });
}

describe('slots', () => {
  it('pays every way from the left, with wilds standing in', () => {
    // Two lennys, a wild and one lenny make two ways across four reels
    expect(findWins(grid('kWkkb', 'kcfob', 'ccfob', 'ccfob')).pays).toBe(2 * 40);
    // Not from the second reel
    expect(findWins(grid('kcccc', 'kffff', 'khhhh', 'kssss')).pays).toBe(0);
    // All 1,024
    expect(findWins(grid('sssss', 'sssss', 'sssss', 'sssss')).pays).toBe(1024 * 10);
    expect(findWins(NOTHING)).toEqual({ pays: 0, cells: [], lines: [] });
  });

  it('takes the wager and pays the reels', () => {
    const lost = land(NOTHING);
    expect(lost).toMatchObject({ phase: 'betting', chips: 900, hands: 1, peak: 1000 });
    expect(lost.result).toMatchObject({ total: -100, won: {} });
    const won = land(grid('kkkob', 'kcfob', 'kcfob', 'kcfob'));
    expect(won.result).toMatchObject({ total: 300, won: { reels: 400 } });
    expect(won).toMatchObject({ chips: 1300, peak: 1300 });
  });

  it('lowers the wager to what is left', () => {
    const game = land(NOTHING, { ...slots.newGame(130), wager: 100 });
    expect(game).toMatchObject({ chips: 30, wager: 20 });
    expect(slots.isBroke(land(NOTHING, { ...slots.newGame(10), wager: 10 }))).toBe(true);
  });

  describe('jackpots', () => {
    const HIT = grid('kGkob', 'kcfob', 'kcfob', 'kcfob');

    it('only trigger as part of a win', () => {
      expect(land(grid('kGcob', 'kcfob', 'kcfob', 'kcfob')).phase).toBe('betting');
      expect(land(HIT)).toMatchObject({ phase: 'bonus', round: { queue: ['grand'] } });
    });

    it('pay what has built up, then start over, for that wager alone', () => {
      let game = slots.openBonus(land(HIT));
      const tiles = game.round!.board!.tiles as slots.PickTile[];
      expect([...tiles].map(String).sort()).toEqual(['100', '50', 'jackpot']);
      game = slots.chooseTile(game, tiles.indexOf('jackpot'));
      expect(game.round!.won.grand).toBe(100_000); // the 0.3 this spin added is rounded off
      expect(game.jackpots[100].grand).toBe(100_000);
      expect(slots.chooseTile(game, 0)).toBe(game); // one pick only
      game = slots.closeBoard(game);
      // Four ways for three lennys, plus the jackpot
      expect(game.chips).toBe(900 + 400 + 100_000);
    });

    it('stay up when you find a smaller prize', () => {
      let game = slots.openBonus(land(HIT));
      const grand = game.jackpots[100].grand;
      game = slots.chooseTile(game, game.round!.board!.tiles.findIndex((tile) => tile === 50));
      expect(game.round!.won.grand).toBe(5000);
      expect(game.jackpots[100].grand).toBe(grand);
      expect(grand).toBeGreaterThan(100_000);
      expect(game.jackpots[10].grand).toBe(10_000);
    });

    it('last from one run to the next', () => {
      const game = land(NOTHING);
      expect(slots.nextRun(game)).toMatchObject({ chips: 1000, hands: 0, jackpots: game.jackpots });
    });
  });

  it('plays the match game until the first pair', () => {
    let game = slots.openBonus(land(grid('Mcfob', 'kcMob', 'kcfoM', 'kcfob')));
    const { tiles } = game.round!.board!;
    const pair = tiles.flatMap((tile, i) => (tile === 25 ? [i] : []));
    const other = tiles.findIndex((tile) => tile === 5);
    game = slots.chooseTile(game, pair[0]);
    expect(slots.chooseTile(game, pair[0])).toBe(game); // the same tile twice isn't a pair
    game = slots.chooseTile(slots.chooseTile(game, other), pair[1]);
    expect(slots.isBoardDone(game)).toBe(true);
    expect(slots.closeBoard(game).result).toMatchObject({ won: { match: 2500 }, total: 2400 });
  });

  describe('free spins', () => {
    const TRIGGER = grid('Fcfob', 'kFfob', 'kcFob', 'kcfob');

    it('cost nothing, lock wilds and pay at the end', () => {
      let game = land(TRIGGER);
      expect(game).toMatchObject({ phase: 'free', chips: 900, round: { free: { left: 8 } } });
      game = slots.settle({ ...slots.spin(game), grid: grid('kWcob', 'kcfob', 'kcfob', 'kcfob') });
      expect(game).toMatchObject({ chips: 900, hands: 1, round: { free: { left: 7, played: 1 } } });
      for (let i = 0; i < 7; i++) {
        game = slots.spin(game, first);
        expect(game.grid[1][0]).toBe('wild');
        expect(game.round!.free!.locked).toContain(4);
        game = slots.settle({ ...game, grid: grid('kWkob', 'kcfob', 'kcfob', 'kcfob') });
      }
      // Four ways for three lennys, seven times
      expect(game.result).toMatchObject({ won: { free: 7 * 400 }, total: 2700 });
      expect(game).toMatchObject({ phase: 'betting', chips: 3700 });
    });

    it('stack up, to a limit', () => {
      let game = land(TRIGGER);
      game = slots.settle({ ...slots.spin(game), grid: TRIGGER });
      expect(game.round!.free).toMatchObject({ left: 10, played: 1 });
      while (game.phase === 'free') {
        game = slots.settle({ ...slots.spin(game), grid: TRIGGER });
        if (game.round) expect(game.round.free!.left + game.round.free!.played).toBeLessThan(26);
      }
      expect(game.phase).toBe('betting');
    });

    it('trigger a jackpot once, not on every spin it stays locked', () => {
      const hit = grid('kNkob', 'kcfob', 'kcfob', 'kcfob');
      let game = slots.settle({ ...slots.spin(land(TRIGGER)), grid: hit });
      expect(game).toMatchObject({ phase: 'bonus', round: { queue: ['mini'] } });
      game = slots.chooseTile(slots.openBonus(game), 0);
      game = slots.closeBoard(game);
      expect(game.phase).toBe('free');
      expect(slots.spin(game).grid[1][0]).toBe('wild');
    });
  });

  it('comes back from storage in the middle of a round', () => {
    const reload = (game: slots.Game, change = {}) => {
      const saved = JSON.parse(JSON.stringify({ ...slots.toSave(game), ...change }));
      return slots.newGame(game.chips, game.peak, game.hands, [], saved);
    };
    const bonus = land(grid('kGkob', 'McMoM', 'kcfob', 'kcfob'));
    const free = land(grid('Fcfob', 'kFfob', 'kcFob', 'kcfob'));
    const board = slots.openBonus(bonus);
    const states = [slots.spin(slots.newGame()), bonus, free, board, slots.chooseTile(board, 1)];
    for (const game of states) {
      const back = reload(game);
      expect(JSON.stringify(slots.toSave(back))).toBe(JSON.stringify(slots.toSave(game)));
    }
    // Anything broken means starting between rounds
    for (const change of [
      { round: undefined },
      { round: { won: {}, queue: ['nope'] } },
      { grid: [['lenny']] },
      { phase: 'free' },
      { phase: 'nope' },
      { wager: 15 },
      { jackpots: 'lots' },
    ]) {
      const back = reload(bonus, change);
      expect(back.phase).toBe('jackpots' in change ? 'bonus' : 'betting');
      expect(back.jackpots[10].mini).toBe(200);
    }
  });
});
