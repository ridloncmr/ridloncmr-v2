import { BET_SIZES, largestBet, lowerBet, maxBet, raiseBet, SMALLEST_BET } from '../casino/bets';
import { Card, isCard, shuffledDeck } from '../casino/cards';
import { CasinoGame, PayTable, STARTING_CHIPS } from '../casino/casino-rules';
import { Score } from '../casino/casino-storage';

export const HAND_SIZE = 5;
/** How many hands draw to the same held cards. */
export const HAND_COUNT = 5;
/** The smallest wager on every hand. */
export const TABLE_MINIMUM = SMALLEST_BET * HAND_COUNT;

/** A row of the pay table. */
export interface Pay {
  name: string;
  /** Times the wager on that hand. It includes the wager itself, so 1 breaks even. */
  pays: number;
  /** For the hands that are too narrow for the name and what it won. */
  shortName?: string;
}

/** What sets one kind of video poker apart from another. */
export interface Variant {
  title: string;
  steps: string[];
  help: string[];
  payTable: PayTable;
  storageKey: string;
  houseScores: Score[];
  /** What five cards win, if anything. */
  payFor(cards: readonly Card[]): Pay | undefined;
  /** Whether a card is part of what makes the hand, rather than along for the ride. */
  counts(card: Card, cards: readonly Card[]): boolean;
  /** Such as "Pair of Jacks". */
  describe(cards: readonly Card[]): string;
}

export interface Game extends CasinoGame {
  /** `holding`: the first five cards are out, and you're choosing which to keep */
  phase: 'betting' | 'holding';
  /** On each hand. */
  wager: number;
  /** The five cards you were dealt, or none before the first deal. */
  cards: readonly Card[];
  /** The positions of the cards you're keeping, or that you kept. */
  held: readonly number[];
  /** What each hand ended up with after the draw. The first one is the hand you held cards in. */
  drawn: readonly (readonly Card[])[];
  /** What the last draw paid, until the next deal. */
  result?: {
    /** By hand. */
    won: readonly number[];
    /** On all of them together. */
    stake: number;
    total: number;
  };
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
  const base = { chips, peak, hands, drawn: [] };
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
    wager: hasWager ? largestBet(wager!, (size) => canAfford(chips, size)) : SMALLEST_BET,
    cards: [],
    held: [],
  };
}

export function toSave({ phase, wager, cards, held }: Game): SavedHand {
  return { phase, wager, cards, held };
}

export function isBroke({ phase, chips }: Game): boolean {
  return phase === 'betting' && chips < TABLE_MINIMUM;
}

/** Moves the wager to the next size you can afford, then back to the smallest. */
export function raiseWager(game: Game): Game {
  const wager = raiseBet(game.wager, (size) => canAfford(game.chips, size)) || SMALLEST_BET;
  return { ...game, wager };
}

/** Moves the wager to the largest size you can afford on every hand. */
export function maxWager(game: Game): Game {
  return { ...game, wager: maxBet(game.wager, (size) => canAfford(game.chips, size)) };
}

/** Moves the wager down a size, and stops at the smallest. */
export function lowerWager(game: Game): Game {
  return { ...game, wager: lowerBet(game.wager) || SMALLEST_BET };
}

export function deal(game: Game, deck: readonly Card[] = shuffledDeck()): Game {
  return {
    ...game,
    phase: 'holding',
    chips: game.chips - game.wager * HAND_COUNT,
    hands: game.hands + HAND_COUNT,
    cards: deck.slice(0, HAND_SIZE),
    held: [],
    drawn: [],
    result: undefined,
  };
}

/** Takes back the wager and deals five new cards. Only before the draw. */
export function redeal(game: Game, deck?: readonly Card[]): Game {
  const chips = game.chips + game.wager * HAND_COUNT;
  return deal({ ...game, chips, hands: game.hands - HAND_COUNT }, deck);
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

/** Replaces the cards you didn't keep, in every hand, and pays for what that makes. */
export function draw(
  game: Game,
  payFor: Variant['payFor'],
  shuffle: () => readonly Card[] = shuffledDeck,
): Game {
  const { wager } = game;
  // Each hand has a deck of its own, so two of them can draw the same card
  const drawn = Array.from({ length: HAND_COUNT }, () => fillHand(game, shuffle()));
  const won = drawn.map((cards) => (payFor(cards)?.pays ?? 0) * wager);
  const paid = won.reduce((sum, amount) => sum + amount, 0);
  const stake = wager * HAND_COUNT;
  const chips = game.chips + paid;
  return {
    ...game,
    phase: 'betting',
    chips,
    peak: Math.max(game.peak, chips),
    drawn,
    // Keep the same wager if there's enough left
    wager: largestBet(wager, (size) => canAfford(chips, size)),
    result: { won, stake, total: paid - stake },
  };
}

function fillHand({ cards, held }: Game, deck: readonly Card[]): Card[] {
  // The cards you throw away don't come back
  const left = deck.filter(
    ({ rank, suit }) => !cards.some((card) => card.rank === rank && card.suit === suit),
  );
  let used = 0;
  return cards.map((card, i) => (held.includes(i) ? card : left[used++]));
}

function canAfford(chips: number, wager: number): boolean {
  return wager * HAND_COUNT <= chips;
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
