import {
  isWild,
  Jackpot,
  JACKPOTS,
  PAY_SYMBOLS,
  PAYS,
  PaySymbol,
  SlotSymbol,
} from './slots-symbols';

export const REELS = 5;
export const ROWS = 4;

/** The symbols on each reel, from the top. */
export type Grid = readonly (readonly SlotSymbol[])[];

/** From 0 up to 1, like Math.random. */
export type Random = () => number;

/*
 * The odds. Together with the pays and the bonus prizes they return about 99% of what's wagered, which
 * slots-odds.spec.ts checks. Changing any of them changes that.
 */
const ODD_REELS: Record<PaySymbol, number> = {
  lenny: 8,
  cpu: 2,
  floppy: 13,
  coffee: 3,
  bug: 18,
  braces: 4,
  brackets: 23,
  hash: 5,
  semicolon: 27,
};
/** What's common on reels 1, 3 and 5 is rare on 2 and 4, and the other way around. */
const EVEN_REELS: Record<PaySymbol, number> = {
  lenny: 2,
  cpu: 12,
  floppy: 3,
  coffee: 17,
  bug: 4,
  braces: 22,
  brackets: 5,
  hash: 27,
  semicolon: 5,
};
const WEIGHTS = [ODD_REELS, EVEN_REELS];
const TOTALS = WEIGHTS.map((weights) => Object.values(weights).reduce((sum, n) => sum + n, 0));
/** For each spot on the middle reels. */
const WILD_CHANCE = 0.022;
/** They lock, so a few go a long way. */
const FREE_WILD_CHANCE = 0.018;
/** For each wild that lands. */
const JACKPOT_CHANCES: Record<Jackpot, number> = {
  mini: 0.031,
  minor: 0.0095,
  major: 0.0015,
  grand: 0.0004,
};
/** For each reel, which never has more than one. */
const SCATTER_CHANCE = 0.103;
/** For each of reels 1, 3 and 5. */
const MATCH_CHANCE = 0.172;

/** A spot on the grid as one number, down each reel in turn. */
export function cellId(reel: number, row: number): number {
  return reel * ROWS + row;
}

/** Spins every spot except the locked ones, which stay wild. */
export function drawReels(random: Random, isFree = false, locked: readonly number[] = []): Grid {
  return Array.from({ length: REELS }, (_, reel) => {
    const hasWilds = reel > 0 && reel < REELS - 1;
    const wildChance = hasWilds ? (isFree ? FREE_WILD_CHANCE : WILD_CHANCE) : 0;
    const symbols = Array.from({ length: ROWS }, () =>
      random() < wildChance ? drawWild(random) : drawPaySymbol(random, reel % 2),
    );
    const scatterRow = Math.floor(random() * ROWS);
    if (random() < SCATTER_CHANCE) symbols[scatterRow] = 'scatter';
    // Never on top of the scatter
    const matchRow = (scatterRow + 1 + Math.floor(random() * (ROWS - 1))) % ROWS;
    if (reel % 2 === 0 && random() < MATCH_CHANCE) symbols[matchRow] = 'match';
    return symbols.map((symbol, row) => (locked.includes(cellId(reel, row)) ? 'wild' : symbol));
  });
}

function drawWild(random: Random): SlotSymbol {
  let roll = random();
  for (const jackpot of JACKPOTS) {
    roll -= JACKPOT_CHANCES[jackpot];
    if (roll < 0) return jackpot;
  }
  return 'wild';
}

function drawPaySymbol(random: Random, side: number): SlotSymbol {
  let roll = random() * TOTALS[side];
  return PAY_SYMBOLS.find((symbol) => (roll -= WEIGHTS[side][symbol]) < 0) ?? 'semicolon';
}

/** Every way that one symbol won. */
export interface Line {
  symbol: PaySymbol;
  /** How many reels it's on, from the first. */
  reels: number;
  ways: number;
  /** For all of the ways together, in tenths of the wager. */
  pays: number;
  /** The spots that are part of it. */
  cells: number[];
}

export interface ReelWins {
  /** In tenths of the wager. */
  pays: number;
  /** The spots that are part of a win. */
  cells: number[];
  /** One for each symbol that won, the biggest first. */
  lines: Line[];
}

/**
 * Pays every way to line a symbol up on neighboring reels, starting from the first. Wilds never land
 * on the first reel, so every win starts with a symbol of its own.
 */
export function findWins(grid: Grid): ReelWins {
  const lines: Line[] = [];
  for (const symbol of PAY_SYMBOLS) {
    if (!grid[0].includes(symbol)) continue;
    let ways = 1;
    const matches: number[][] = [];
    for (const [reel, symbols] of grid.entries()) {
      const found = symbols.flatMap((other, row) =>
        other === symbol || isWild(other) ? [cellId(reel, row)] : [],
      );
      if (!found.length) break;
      ways *= found.length;
      matches.push(found);
    }
    if (matches.length < 3) continue;
    const reels = matches.length;
    lines.push({
      symbol,
      reels,
      ways,
      pays: ways * PAYS[symbol][reels - 3],
      cells: matches.flat(),
    });
  }
  return {
    pays: lines.reduce((sum, { pays }) => sum + pays, 0),
    cells: [...new Set(lines.flatMap(({ cells }) => cells))],
    lines: lines.sort((a, b) => b.pays - a.pays),
  };
}

/** One way of a line: a single spot on each reel. */
export interface Way {
  line: Line;
  /** Which of the line's ways it is, from 1. */
  number: number;
  cells: number[];
  /** What this and every way before it pay together, in tenths of the wager. */
  total: number;
}

/** Counts up the ways, the smallest wins first. With too many it skips some, but never the last. */
export function countWays(lines: readonly Line[], most: number): Way[] {
  let total = 0;
  const ways = [...lines].reverse().flatMap((line) => {
    let paths: number[][] = [[]];
    for (let reel = 0; reel < line.reels; reel++) {
      const spots = line.cells.filter((cell) => Math.floor(cell / ROWS) === reel);
      paths = paths.flatMap((path) => spots.map((spot) => [...path, spot]));
    }
    return paths.map((cells, i): Way => {
      total += line.pays / line.ways;
      return { line, number: i + 1, cells, total };
    });
  });
  if (ways.length <= most) return ways;
  return Array.from({ length: most }, (_, i) => ways[Math.ceil(((i + 1) * ways.length) / most) - 1]);
}

export function countSymbol(grid: Grid, symbol: SlotSymbol): number {
  return grid.flat().filter((other) => other === symbol).length;
}
