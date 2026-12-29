import { Game, STARTING_CHIPS } from './holdem-game';

/** A run you banked, or one of the house's. */
export interface Score {
  name: string;
  /** The chips you walked away with. */
  chips: number;
  /** How many hands it took. */
  hands: number;
}

/** What outlasts a run. */
export interface Records {
  /** Your own best runs, best first. */
  scores: Score[];
  /** The most chips ever held, banked or not. */
  high: number;
  /** What you last signed a score with. */
  name: string;
}

export interface SavedGame extends Records {
  chips: number;
  peak: number;
  hands: number;
}

const STORAGE_KEY = 'holdem';
const SCORE_LIMIT = 10;
export const NAME_LENGTH = 3;
const DEFAULT_NAME = 'YOU';

/** Like any arcade cabinet, the board comes with scores to beat. */
const HOUSE_SCORES: Score[] = [
  { name: 'ACE', chips: 25_000, hands: 210 },
  { name: 'KNG', chips: 15_000, hands: 164 },
  { name: 'QUE', chips: 10_000, hands: 121 },
  { name: 'JAK', chips: 7500, hands: 98 },
  { name: 'TEN', chips: 5000, hands: 77 },
  { name: 'CPU', chips: 4000, hands: 64 },
  { name: 'ROB', chips: 3000, hands: 42 },
  { name: 'BOB', chips: 2500, hands: 35 },
  { name: 'LOL', chips: 1750, hands: 20 },
  { name: 'BUM', chips: 1250, hands: 6 },
];

/** Your scores in among the house's, best first. */
export function leaderboard(scores: readonly Score[]): Score[] {
  return rank([...HOUSE_SCORES, ...scores]);
}

/** Adds a run to your scores. Its place on the board counts from 0, or is -1 if it didn't make it. */
export function addScore(scores: readonly Score[], score: Score): { scores: Score[]; place: number } {
  const place = leaderboard([...scores, score]).indexOf(score);
  return { scores: place < 0 ? [...scores] : rank([...scores, score]), place };
}

/** Up to three capital letters or digits. */
export function cleanName(name: string): string {
  return name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, NAME_LENGTH);
}

function rank(scores: Score[]): Score[] {
  return scores.sort((a, b) => b.chips - a.chips || b.hands - a.hands).slice(0, SCORE_LIMIT);
}

export function load(): SavedGame {
  let saved: Partial<SavedGame> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    // Storage is blocked or was edited by hand, so start over
  }
  const scores = Array.isArray(saved?.scores) ? rank(saved.scores.flatMap(readScore)) : [];
  const name = cleanName(String(saved?.name ?? '')) || DEFAULT_NAME;
  const { chips, peak, hands, high } = saved ?? {};
  const best = Math.max(STARTING_CHIPS, ...scores.map((score) => score.chips));
  if (!isCount(chips) || !isCount(peak) || !isCount(hands)) {
    const records = { scores, high: isCount(high) ? high : best, name };
    return { chips: STARTING_CHIPS, peak: STARTING_CHIPS, hands: 0, ...records };
  }
  return { chips, peak, hands, scores, high: isCount(high) ? high : Math.max(best, peak), name };
}

export function save({ chips, peak, hands }: Game, records: Records): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ chips, peak, hands, ...records }));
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
