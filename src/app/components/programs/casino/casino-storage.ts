import { Card, isCard } from './cards';
import { CasinoGame, STARTING_CHIPS } from './casino-rules';
import { NO_STATS, readStats, RunStats } from './casino-stats';

/** A run you banked, or one of the house's. */
export interface Score {
  name: string;
  /** The chips you walked away with. */
  chips: number;
  /** How many hands it took. */
  hands: number;
  /** Which title it was played as, by its id. Only casino.exe has them. */
  title?: string;
}

/** What outlasts a run. */
export interface Records {
  /** Your own best runs, best first. */
  scores: Score[];
  /** What you last signed a score with. */
  name: string;
}

/** What the casino keeps track of during a run, besides the game itself. */
interface RunRecords {
  /** Missing for a run that started before these were counted. */
  stats?: RunStats;
  /** The chips before the last hand, in case it isn't over. */
  chipsBefore?: number;
}

export interface SavedGame extends Records, RunRecords {
  chips: number;
  peak: number;
  hands: number;
  /** Empty for games that shuffle every hand. */
  shoe: readonly Card[];
  /** Whatever else the game saved. It has to check this for itself. */
  extra?: unknown;
}

const SCORE_LIMIT = 10;
export const NAME_LENGTH = 3;
const DEFAULT_NAME = 'YOU';

/** Your scores in among the house's, best first. */
export function leaderboard(house: readonly Score[], scores: readonly Score[]): Score[] {
  return rank([...house, ...scores]);
}

/** Adds a run to your scores. Its place on the board counts from 0, or is -1 if it didn't make it. */
export function addScore(
  house: readonly Score[],
  scores: readonly Score[],
  score: Score,
): { scores: Score[]; place: number } {
  const place = leaderboard(house, [...scores, score]).indexOf(score);
  return { scores: place < 0 ? [...scores] : rank([...scores, score]), place };
}

/** Up to three capital letters or digits. */
export function cleanName(name: string): string {
  return name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, NAME_LENGTH);
}

function rank(scores: Score[]): Score[] {
  return scores.sort((a, b) => b.chips - a.chips || b.hands - a.hands).slice(0, SCORE_LIMIT);
}

export function load(storageKey: string): SavedGame {
  let saved: Partial<SavedGame> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
  } catch {
    // Storage is blocked or was edited by hand, so start over
  }
  const scores = Array.isArray(saved?.scores) ? rank(saved.scores.flatMap(readScore)) : [];
  const name = cleanName(String(saved?.name ?? '')) || DEFAULT_NAME;
  const { chips, peak, hands } = saved ?? {};
  if (!isCount(chips) || !isCount(peak) || !isCount(hands)) {
    const chips = STARTING_CHIPS;
    return { chips, peak: chips, hands: 0, shoe: [], extra: saved?.extra, scores, name, stats: NO_STATS };
  }
  const shoe = Array.isArray(saved?.shoe) && saved.shoe.every(isCard) ? saved.shoe : [];
  const stats = readStats(saved?.stats) ?? (hands ? undefined : NO_STATS);
  const chipsBefore = isCount(saved?.chipsBefore) ? saved.chipsBefore : undefined;
  return { chips, peak, hands, shoe, extra: saved?.extra, scores, name, stats, chipsBefore };
}

export function save(
  storageKey: string,
  { chips, peak, hands, shoe }: CasinoGame,
  records: Records & RunRecords,
  extra?: unknown,
): void {
  try {
    const saved = { chips, peak, hands, shoe, extra, ...records };
    localStorage.setItem(storageKey, JSON.stringify(saved));
  } catch {
    // Storage can be blocked. The game still works until the page closes.
  }
}

/** One score, or none if it's unreadable. The first ones had no name, and counted the peak. */
function readScore(value: unknown): Score[] {
  const saved = value as (Partial<Score> & { peak?: number }) | null | undefined;
  const chips = saved?.chips ?? saved?.peak;
  const hands = saved?.hands;
  if (!isCount(chips) || !isCount(hands)) return [];
  return [{ name: cleanName(String(saved?.name ?? '')) || DEFAULT_NAME, chips, hands }];
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}
