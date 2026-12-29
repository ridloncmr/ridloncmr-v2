import { BET_SIZES, largestBet, lowerBet, maxBet, raiseBet, SMALLEST_BET } from '../casino/bets';
import { CasinoGame, STARTING_CHIPS } from '../casino/casino-rules';

/** The board goes from 1 to this. */
export const NUMBERS = 80;
export const BALLS = 20;
export const MAX_PICKS = 10;
/** How many numbers a quick pick chooses if you haven't picked any yourself. */
export const QUICK_PICKS = 6;

/**
 * What each number of hits pays, times the wager, by how many numbers you picked. It includes the
 * wager itself, so 1 breaks even. Every row pays back 93 to 95% over the long run.
 */
export const PAYS: Record<number, Record<number, number>> = {
  1: { 1: 3.8 },
  2: { 2: 15.5 },
  3: { 2: 2, 3: 48 },
  4: { 2: 1, 3: 8, 4: 125 },
  5: { 3: 3, 4: 20, 5: 700 },
  6: { 3: 2, 4: 9, 5: 75, 6: 1500 },
  7: { 3: 1, 4: 4, 5: 25, 6: 300, 7: 5000 },
  8: { 4: 2, 5: 18, 6: 90, 7: 1200, 8: 10_000 },
  9: { 4: 1, 5: 7, 6: 50, 7: 300, 8: 4000, 9: 20_000 },
  10: { 0: 3, 5: 3, 6: 22, 7: 130, 8: 1000, 9: 8000, 10: 50_000 },
};

export interface Game extends CasinoGame {
  /** `drawing`: the wager is in and the numbers are decided, but the balls are still rolling */
  phase: 'betting' | 'drawing';
  wager: number;
  picks: readonly number[];
  /** In the order they come out. They stay on the board until you change your picks. */
  drawn: readonly number[];
  /** What the last draw paid, until the next one. */
  result?: {
    wager: number;
    hits: number;
    won: number;
  };
}

/** What a game keeps between visits, besides its chips. */
type SavedDraw = Pick<Game, 'phase' | 'wager' | 'picks' | 'drawn'>;

export function newGame(
  chips = STARTING_CHIPS,
  peak = chips,
  hands = 0,
  _shoe?: unknown,
  saved?: unknown,
): Game {
  const { phase, wager, picks, drawn } = (saved ?? {}) as Partial<SavedDraw>;
  const hasWager = BET_SIZES.includes(wager!);
  const base = { chips, peak, hands, picks: areNumbers(picks) && picks.length <= MAX_PICKS ? picks : [] };
  if (
    phase === 'drawing' &&
    hasWager &&
    base.picks.length &&
    areNumbers(drawn) &&
    drawn.length === BALLS
  ) {
    return { ...base, phase, wager: wager!, drawn };
  }
  return {
    ...base,
    phase: 'betting',
    wager: hasWager ? largestBet(wager!, (size) => size <= chips) : SMALLEST_BET,
    drawn: [],
  };
}

/** Starts over with the same numbers. */
export function nextRun({ picks }: Game): Game {
  return { ...newGame(), picks };
}

export function toSave({ phase, wager, picks, drawn }: Game): SavedDraw {
  return { phase, wager, picks, drawn };
}

export function isBroke({ phase, chips }: Game): boolean {
  return phase === 'betting' && chips < SMALLEST_BET;
}

/** Moves the wager to the next size you can afford, then back to the smallest. */
export function raiseWager(game: Game): Game {
  return { ...game, wager: raiseBet(game.wager, (size) => size <= game.chips) || SMALLEST_BET };
}

/** Moves the wager to the largest size you can afford. */
export function maxWager(game: Game): Game {
  return { ...game, wager: maxBet(game.wager, (size) => size <= game.chips) };
}

/** Moves the wager down a size, and stops at the smallest. */
export function lowerWager(game: Game): Game {
  return { ...game, wager: lowerBet(game.wager) || SMALLEST_BET };
}

/** Picks a number, or changes your mind about it. Does nothing once you have all you can. */
export function togglePick(game: Game, number: number): Game {
  const { picks } = game;
  if (picks.includes(number)) return setPicks(game, picks.filter((pick) => pick !== number));
  return picks.length < MAX_PICKS ? setPicks(game, [...picks, number]) : game;
}

/** Swaps your picks for as many random ones. */
export function quickPick(game: Game, random = Math.random): Game {
  return setPicks(game, pickNumbers(game.picks.length || QUICK_PICKS, random));
}

export function clearPicks(game: Game): Game {
  return setPicks(game, []);
}

/** New picks clear the last draw off the board. */
function setPicks(game: Game, picks: readonly number[]): Game {
  if (game.phase !== 'betting') return game;
  return { ...game, picks, drawn: [], result: undefined };
}

/** Takes the wager and decides the numbers. The balls only reveal them. */
export function draw(game: Game, random = Math.random): Game {
  if (game.phase !== 'betting' || !game.picks.length || game.wager > game.chips) return game;
  return {
    ...game,
    phase: 'drawing',
    chips: game.chips - game.wager,
    hands: game.hands + 1,
    drawn: pickNumbers(BALLS, random),
    result: undefined,
  };
}

/** Pays for the hits, once every ball is out. */
export function settle(game: Game): Game {
  if (game.phase !== 'drawing') return game;
  const { picks, drawn, wager } = game;
  const hits = countHits(picks, drawn);
  // Rounded because 3.8 isn't exact in binary. The wager is a multiple of 10, so it's always whole.
  const won = Math.round(payFor(picks.length, hits) * wager);
  const chips = game.chips + won;
  return {
    ...game,
    phase: 'betting',
    chips,
    peak: Math.max(game.peak, chips),
    // Keep the same wager if there's enough left
    wager: largestBet(wager, (size) => size <= chips),
    result: { wager, hits, won },
  };
}

/** Times the wager, or 0 if it doesn't pay. */
export function payFor(picks: number, hits: number): number {
  return PAYS[picks]?.[hits] ?? 0;
}

export function countHits(picks: readonly number[], drawn: readonly number[]): number {
  return picks.filter((pick) => drawn.includes(pick)).length;
}

/** Different numbers from the board, in random order. */
function pickNumbers(count: number, random: () => number): number[] {
  const left = Array.from({ length: NUMBERS }, (_, i) => i + 1);
  return Array.from({ length: count }, () => left.splice(Math.floor(random() * left.length), 1)[0]);
}

/** What comes out of storage could be edited by hand. */
function areNumbers(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.every((number) => Number.isInteger(number) && number >= 1 && number <= NUMBERS) &&
    new Set(value).size === value.length
  );
}
