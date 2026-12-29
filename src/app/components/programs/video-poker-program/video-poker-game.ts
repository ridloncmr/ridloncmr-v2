import { BET_SIZES, largestBet, raiseBet, SMALLEST_BET } from '../casino/bets';
import { Card, isCard, shuffledDeck } from '../casino/cards';
import { CasinoGame, PayTable, STARTING_CHIPS } from '../casino/casino-rules';
import { Score } from '../casino/casino-storage';

export const HAND_SIZE = 5;

/** What sets one kind of video poker apart from another. */
export interface Variant {
  title: string;
  steps: string[];
  help: string[];
  payTable: PayTable;
  storageKey: string;
  houseScores: Score[];
  /** What five cards pay, times the wager. That includes the wager itself, so 1 breaks even. */
  pays(cards: readonly Card[]): number;
  /** Such as "Pair of Jacks". */
  describe(cards: readonly Card[]): string;
}

export interface Game extends CasinoGame {
  /** `holding`: the first five cards are out, and you're choosing which to keep */
  phase: 'betting' | 'holding';
  wager: number;
  /** Five cards, or none before the first deal. */
  cards: readonly Card[];
  /** The positions of the cards you're keeping, or that you kept. */
  held: readonly number[];
  /** What the last hand paid, until the next deal. */
  result?: { won: number; wager: number; total: number };
}

/** What a game keeps between visits, besides its chips. */
type SavedHand = Pick<Game, 'phase' | 'wager' | 'cards' | 'held'>;

export function newGame(
  chips = STARTING_CHIPS,
  peak = chips,
  hands = 0,
  _shoe?: unknown,
  saved?: unknown,
): Game {
  const { phase, wager, cards, held } = (saved ?? {}) as Partial<SavedHand>;
  const base = { chips, peak, hands };
  const hasWager = BET_SIZES.includes(wager!);
  if (phase === 'holding' && hasWager && isHand(cards)) {
    const isPosition = (value: unknown) => [...cards.keys()].includes(value as number);
    return {
      ...base,
      phase,
      wager: wager!,
      cards,
      held: Array.isArray(held) ? held.filter(isPosition) : [],
    };
  }
  return {
    ...base,
    phase: 'betting',
    wager: hasWager ? largestBet(wager!, (size) => size <= chips) : SMALLEST_BET,
    cards: [],
    held: [],
  };
}

export function toSave({ phase, wager, cards, held }: Game): SavedHand {
  return { phase, wager, cards, held };
}

export function isBroke({ phase, chips }: Game): boolean {
  return phase === 'betting' && chips < SMALLEST_BET;
}

/** Moves the wager to the next size you can afford, then back to the smallest. */
export function raiseWager(game: Game): Game {
  const wager = raiseBet(game.wager, (size) => size <= game.chips) || SMALLEST_BET;
  return { ...game, wager };
}

export function deal(game: Game, deck: readonly Card[] = shuffledDeck()): Game {
  return {
    ...game,
    phase: 'holding',
    chips: game.chips - game.wager,
    hands: game.hands + 1,
    cards: deck.slice(0, HAND_SIZE),
    held: [],
    result: undefined,
  };
}

/** Keeps a card, or changes your mind about it. */
export function toggleHold(game: Game, position: number): Game {
  const { phase, held } = game;
  if (phase !== 'holding') return game;
  return {
    ...game,
    held: held.includes(position)
      ? held.filter((other) => other !== position)
      : [...held, position],
  };
}

/** Replaces the cards you didn't keep, and pays for what that makes. */
export function draw(
  game: Game,
  pays: Variant['pays'],
  deck: readonly Card[] = shuffledDeck(),
): Game {
  const { wager, held } = game;
  // The cards you throw away don't come back either
  const left = deck.filter(
    ({ rank, suit }) => !game.cards.some((card) => card.rank === rank && card.suit === suit),
  );
  let drawn = 0;
  const cards = game.cards.map((card, i) => (held.includes(i) ? card : left[drawn++]));

  const won = pays(cards) * wager;
  const chips = game.chips + won;
  return {
    ...game,
    phase: 'betting',
    chips,
    peak: Math.max(game.peak, chips),
    cards,
    // Keep the same wager if there's enough left
    wager: largestBet(wager, (size) => size <= chips),
    result: { won, wager, total: won - wager },
  };
}

/** What comes out of storage could be edited by hand. */
function isHand(value: unknown): value is Card[] {
  return (
    Array.isArray(value) &&
    value.length === HAND_SIZE &&
    value.every(isCard) &&
    new Set(value.map(({ rank, suit }) => rank + suit)).size === HAND_SIZE
  );
}
