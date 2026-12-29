import { Game, STARTING_CHIPS } from './holdem-game';

/** One run, from the first chips to going broke. */
export interface Score {
  /** The most chips held. */
  peak: number;
  /** How many hands the chips lasted. */
  hands: number;
}

export interface SavedGame {
  chips: number;
  peak: number;
  hands: number;
  /** The best runs, best first. */
  scores: Score[];
}

const STORAGE_KEY = 'holdem';
const SCORE_LIMIT = 5;

/** Adds a run to the high scores. Its place counts from 0, or is -1 if it didn't make the list. */
export function addScore(scores: readonly Score[], score: Score): { scores: Score[]; place: number } {
  const ranked = [...scores, score]
    .sort((a, b) => b.peak - a.peak || b.hands - a.hands)
    .slice(0, SCORE_LIMIT);
  return { scores: ranked, place: ranked.indexOf(score) };
}

export function load(): SavedGame {
  let saved: Partial<SavedGame> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    // Storage is blocked or was edited by hand, so start over
  }
  const scores = Array.isArray(saved?.scores) ? saved.scores.filter(isScore) : [];
  const { chips, peak, hands } = saved ?? {};
  if (!isCount(chips) || !isCount(peak) || !isCount(hands)) {
    return { chips: STARTING_CHIPS, peak: STARTING_CHIPS, hands: 0, scores };
  }
  return { chips, peak, hands, scores };
}

export function save({ chips, peak, hands }: Game, scores: Score[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ chips, peak, hands, scores }));
  } catch {
    // Storage can be blocked. The game still works until the page closes.
  }
}

function isScore(value: unknown): value is Score {
  const score = value as Score | null | undefined;
  return isCount(score?.peak) && isCount(score.hands);
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}
