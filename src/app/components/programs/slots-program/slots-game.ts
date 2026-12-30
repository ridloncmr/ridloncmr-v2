import { BET_SIZES, largestBet, lowerBet, maxBet, raiseBet, SMALLEST_BET } from '../casino/bets';
import { CasinoGame, STARTING_CHIPS } from '../casino/casino-rules';
import { cellId, countSymbol, drawReels, findWins, Grid, Random, REELS, ROWS } from './slots-reels';
import { isJackpot, isSymbol, isWild, Jackpot, JACKPOTS } from './slots-symbols';

/** What each jackpot starts at, and the two smaller prizes hidden with it. All times the wager. */
export const JACKPOT_PRIZES: Record<Jackpot, { start: number; others: [number, number] }> = {
  mini: { start: 20, others: [5, 3] },
  minor: { start: 50, others: [10, 5] },
  major: { start: 250, others: [25, 15] },
  grand: { start: 1000, others: [100, 50] },
};
/** How much of every wager goes into each jackpot. */
const JACKPOT_SHARES: Record<Jackpot, number> = {
  mini: 0.005,
  minor: 0.004,
  major: 0.003,
  grand: 0.003,
};

/** What each pair in the match game is worth, times the wager. */
export const MATCH_PRIZES = [5, 8, 10, 15, 25, 50];

/** For 3, 4 and 5 scatters. */
export const FREE_SPINS = [8, 10, 12];
export const EXTRA_SPINS = [3, 4, 5];
export const MAX_FREE_SPINS = 25;

export type Jackpots = Record<Jackpot, number>;

/** A bonus game that's waiting its turn. */
export type Bonus = Jackpot | 'match';

/** One tile of the jackpot pick: the jackpot, or a prize times the wager. */
export type PickTile = 'jackpot' | number;

/** The bonus game on screen. */
export type Board =
  | { type: 'pick'; jackpot: Jackpot; tiles: readonly PickTile[]; picked?: number; prize: number }
  | { type: 'match'; tiles: readonly number[]; flipped: readonly number[]; prize: number };

/** Everything one wager leads to: the spin, and any bonuses it sets off. */
export interface Round {
  /** Chips won so far on each part. They're paid out when the round is over. */
  won: Partial<Record<'reels' | 'free' | Bonus, number>>;
  queue: readonly Bonus[];
  /** It hit a jackpot, rather than one of the smaller prizes hidden with it. */
  hasJackpot?: boolean;
  board?: Board;
  free?: {
    left: number;
    played: number;
    /** The spots with a wild that was already there before this spin. */
    locked: readonly number[];
  };
}

export interface Game extends CasinoGame {
  /**
   * - `spinning`: the grid is drawn, but not paid yet
   * - `bonus`: a bonus game is about to start
   * - `board`: a bonus game is on screen
   * - `free`: the next free spin is about to start
   */
  phase: 'betting' | 'spinning' | 'bonus' | 'board' | 'free';
  wager: number;
  grid: Grid;
  /** Every wager has its own set, in chips. They grow by fractions, so round them down. */
  jackpots: Readonly<Record<number, Jackpots>>;
  round?: Round;
  /** What the last round won, until the next one. */
  result?: { won: Round['won']; wager: number; total: number; hasJackpot: boolean };
}

/** What a game keeps between visits, besides its chips. */
type SavedSlots = Pick<Game, 'phase' | 'wager' | 'grid' | 'jackpots' | 'round'>;

export function newGame(
  chips = STARTING_CHIPS,
  peak = chips,
  hands = 0,
  _shoe?: unknown,
  saved?: unknown,
): Game {
  const extra = (saved ?? {}) as Partial<SavedSlots>;
  const jackpots = readJackpots(extra.jackpots);
  const base = { chips, peak, hands, jackpots };
  const { phase, wager, grid, round } = extra;
  const hasWager = BET_SIZES.includes(wager!);
  if (hasWager && isGrid(grid) && isRound(round) && fitsPhase(phase, round)) {
    return { ...base, phase: phase!, wager: wager!, grid, round };
  }
  return {
    ...base,
    phase: 'betting',
    wager: hasWager ? largestBet(wager!, (size) => size <= chips) : SMALLEST_BET,
    grid: isGrid(grid) ? grid : drawReels(Math.random),
  };
}

/** Fresh chips, but the same jackpots. */
export function nextRun({ jackpots }: Game): Game {
  return newGame(STARTING_CHIPS, STARTING_CHIPS, 0, undefined, { jackpots });
}

export function toSave({ phase, wager, grid, jackpots, round }: Game): SavedSlots {
  return { phase, wager, grid, jackpots, round };
}

export function isBroke({ phase, chips }: Game): boolean {
  return phase === 'betting' && chips < SMALLEST_BET;
}

/** Moves the wager to the next size you can afford, then back to the smallest. */
export function raiseWager(game: Game): Game {
  const wager = raiseBet(game.wager, (size) => size <= game.chips) || SMALLEST_BET;
  return { ...game, wager };
}

/** Moves the wager to the largest size you can afford. */
export function maxWager(game: Game): Game {
  return { ...game, wager: maxBet(game.wager, (size) => size <= game.chips) };
}

/** Moves the wager down a size, and stops at the smallest. */
export function lowerWager(game: Game): Game {
  return { ...game, wager: lowerBet(game.wager) || SMALLEST_BET };
}

/** Starts a round, or the next free spin of one. */
export function spin(game: Game, random: Random = Math.random): Game {
  const { round, wager } = game;
  if (round?.free) {
    const { left, played } = round.free;
    // The wilds that landed on the spin that won the free spins don't lock
    const locked = played ? wildCells(game.grid) : [];
    const free = { left: left - 1, played: played + 1, locked };
    return {
      ...game,
      phase: 'spinning',
      grid: drawReels(random, true, locked),
      round: { ...round, free },
    };
  }

  const jackpots = { ...game.jackpots[wager] };
  for (const jackpot of JACKPOTS) jackpots[jackpot] += wager * JACKPOT_SHARES[jackpot];
  return {
    ...game,
    phase: 'spinning',
    chips: game.chips - wager,
    hands: game.hands + 1,
    grid: drawReels(random),
    jackpots: { ...game.jackpots, [wager]: jackpots },
    round: { won: {}, queue: [] },
    result: undefined,
  };
}

/** Once the reels have stopped, counts what they won and lines up the bonuses. */
export function settle(game: Game): Game {
  const { grid, wager } = game;
  const round = game.round!;
  const { pays, cells } = findWins(grid);
  const winning = new Set(cells);

  // A jackpot only counts as it lands. By the next free spin it's a plain wild.
  const jackpots = grid.flatMap((symbols, reel) =>
    symbols.filter((symbol, row) => isJackpot(symbol) && winning.has(cellId(reel, row))),
  ) as Jackpot[];
  const hasMatch = countSymbol(grid, 'match') === 3;

  return next({
    ...game,
    round: {
      ...addWin(round, round.free ? 'free' : 'reels', (pays * wager) / 10),
      queue: [...round.queue, ...jackpots, ...(hasMatch ? (['match'] as const) : [])],
      free: addFreeSpins(round.free, countSymbol(grid, 'scatter')),
    },
  });
}

/** Deals the tiles of the next bonus game. */
export function openBonus(game: Game, random: Random = Math.random): Game {
  const [bonus, ...queue] = game.round!.queue;
  const board: Board =
    bonus === 'match'
      ? {
          type: 'match',
          tiles: shuffle([...MATCH_PRIZES, ...MATCH_PRIZES], random),
          flipped: [],
          prize: 0,
        }
      : {
          type: 'pick',
          jackpot: bonus,
          tiles: shuffle<PickTile>(['jackpot', ...JACKPOT_PRIZES[bonus].others], random),
          prize: 0,
        };
  return { ...game, phase: 'board', round: { ...game.round!, queue, board } };
}

/** Whether the bonus game on screen has paid. */
export function isBoardDone({ round }: Game): boolean {
  return !!round?.board?.prize;
}

/** Turns over one tile of the bonus game. */
export function chooseTile(game: Game, index: number): Game {
  const { wager } = game;
  const round = game.round!;
  const board = round.board;
  if (!board || board.prize || !(index in board.tiles)) return game;

  if (board.type === 'pick') {
    const { jackpot, tiles } = board;
    const tile = tiles[index];
    const current = game.jackpots[wager];
    const isHit = tile === 'jackpot';
    const prize = isHit ? Math.floor(current[jackpot]) : tile * wager;
    const start = JACKPOT_PRIZES[jackpot].start * wager;
    return {
      ...game,
      jackpots: isHit
        ? { ...game.jackpots, [wager]: { ...current, [jackpot]: start } }
        : game.jackpots,
      round: {
        ...addWin(round, jackpot, prize),
        hasJackpot: round.hasJackpot || isHit,
        board: { ...board, picked: index, prize },
      },
    };
  }

  const { tiles, flipped } = board;
  if (flipped.includes(index)) return game;
  const isPair = flipped.some((other) => tiles[other] === tiles[index]);
  const prize = isPair ? tiles[index] * wager : 0;
  return {
    ...game,
    round: {
      ...addWin(round, 'match', prize),
      board: { ...board, flipped: [...flipped, index], prize },
    },
  };
}

/** Puts away a finished bonus game. */
export function closeBoard(game: Game): Game {
  return next({ ...game, round: { ...game.round!, board: undefined } });
}

/** What the round has won so far, or what the last one did. */
export function amountWon({ round, result }: Game): number {
  return sum((round ?? result)?.won ?? {});
}

/** The bonus games come first, then the free spins. */
function next(game: Game): Game {
  const round = game.round!;
  if (round.queue.length) return { ...game, phase: 'bonus' };
  if (round.free?.left) return { ...game, phase: 'free' };

  const { wager } = game;
  const won = sum(round.won);
  const chips = game.chips + won;
  return {
    ...game,
    phase: 'betting',
    chips,
    peak: Math.max(game.peak, chips),
    // Keep the same wager if there's enough left
    wager: largestBet(wager, (size) => size <= chips),
    round: undefined,
    result: { won: round.won, wager, total: won - wager, hasJackpot: !!round.hasJackpot },
  };
}

function addWin(round: Round, part: keyof Round['won'], amount: number): Round {
  if (!amount) return round;
  return { ...round, won: { ...round.won, [part]: (round.won[part] ?? 0) + amount } };
}

function addFreeSpins(free: Round['free'], scatters: number): Round['free'] {
  if (scatters < 3) return free;
  if (!free) return { left: FREE_SPINS[scatters - 3], played: 0, locked: [] };
  const left = Math.min(free.left + EXTRA_SPINS[scatters - 3], MAX_FREE_SPINS - free.played);
  return { ...free, left };
}

function wildCells(grid: Grid): number[] {
  return grid.flatMap((symbols, reel) =>
    symbols.flatMap((symbol, row) => (isWild(symbol) ? [cellId(reel, row)] : [])),
  );
}

function sum(won: Round['won']): number {
  return Object.values(won).reduce((total, amount) => total + amount, 0);
}

function shuffle<T>(items: T[], random: Random): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

// What comes out of storage could be missing, from an older version, or edited by hand

function readJackpots(value: unknown): Game['jackpots'] {
  const saved = (value ?? {}) as Partial<Record<number, Partial<Jackpots>>>;
  return Object.fromEntries(
    BET_SIZES.map((wager) => {
      const read = (jackpot: Jackpot) => {
        const amount = saved[wager]?.[jackpot];
        const start = JACKPOT_PRIZES[jackpot].start * wager;
        return Number.isFinite(amount) ? Math.max(start, amount!) : start;
      };
      return [
        wager,
        { mini: read('mini'), minor: read('minor'), major: read('major'), grand: read('grand') },
      ];
    }),
  );
}

function isGrid(value: unknown): value is Grid {
  return (
    isListOf(value, (reel) => isListOf(reel, isSymbol) && reel.length === ROWS) &&
    value.length === REELS
  );
}

function isRound(value: unknown): value is Round {
  const { won, queue, board, free } = (value ?? {}) as Partial<Round>;
  return (
    !!won &&
    typeof won === 'object' &&
    Object.entries(won).every(
      ([part, amount]) =>
        (part === 'reels' || part === 'free' || isBonus(part)) && isCount(amount),
    ) &&
    isListOf(queue, isBonus) &&
    (board === undefined || isBoard(board)) &&
    (free === undefined ||
      (!!free &&
        isCount(free.left) &&
        isCount(free.played) &&
        free.left + free.played <= MAX_FREE_SPINS &&
        isListOf(free.locked, isCount)))
  );
}

function isBoard(board: Partial<Board> | null): boolean {
  if (!board || !isCount(board.prize)) return false;
  if (board.type === 'pick') {
    const { jackpot, tiles, picked } = board;
    return (
      isJackpot(jackpot) &&
      isListOf(tiles, (tile) => tile === 'jackpot' || isCount(tile)) &&
      tiles.length === 3 &&
      (picked === undefined || isCount(picked))
    );
  }
  if (board.type !== 'match') return false;
  const { tiles, flipped } = board;
  return (
    isListOf(tiles, isCount) &&
    tiles.length === 2 * MATCH_PRIZES.length &&
    isListOf(flipped, isCount)
  );
}

function fitsPhase(phase: unknown, { queue, board, free }: Round): boolean {
  if (phase === 'spinning') return true;
  if (phase === 'bonus') return queue.length > 0;
  if (phase === 'board') return !!board;
  return phase === 'free' && !!free?.left;
}

function isBonus(value: unknown): value is Bonus {
  return value === 'match' || isJackpot(value);
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function isListOf<T>(value: unknown, test: (item: unknown) => item is T): value is T[];
function isListOf(value: unknown, test: (item: unknown) => boolean): value is any[];
function isListOf(value: unknown, test: (item: unknown) => boolean): boolean {
  return Array.isArray(value) && value.every(test);
}
