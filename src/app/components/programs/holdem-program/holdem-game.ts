import { bestHand, Card, compareHands, Hand, HandType, shuffledDeck } from './poker';

export const STARTING_CHIPS = 1000;
/** The smallest ante, its blind, and enough left to call on the river. */
export const TABLE_MINIMUM = 30;

// Every bet is a multiple of 10, so a 3 to 2 payout never needs half a chip
const BET_SIZES = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000];

/** What the Blind bet pays per chip when you win. Anything less gets the bet back. */
export const BLIND_PAYS: Partial<Record<HandType, number>> = {
  [HandType.RoyalFlush]: 500,
  [HandType.StraightFlush]: 50,
  [HandType.FourOfAKind]: 10,
  [HandType.FullHouse]: 3,
  [HandType.Flush]: 1.5,
  [HandType.Straight]: 1,
};

/** What the Trips bet pays per chip, whether or not you beat the dealer. */
export const TRIPS_PAYS: Partial<Record<HandType, number>> = {
  [HandType.RoyalFlush]: 50,
  [HandType.StraightFlush]: 40,
  [HandType.FourOfAKind]: 30,
  [HandType.FullHouse]: 8,
  [HandType.Flush]: 6,
  [HandType.Straight]: 5,
  [HandType.ThreeOfAKind]: 3,
};

export type Phase = 'betting' | 'preflop' | 'flop' | 'river';

export interface Result {
  outcome: 'win' | 'lose' | 'tie' | 'fold';
  player: Hand;
  dealer: Hand;
  dealerQualifies: boolean;
  /** Chips won or lost on each bet. */
  ante: number;
  blind: number;
  play: number;
  trips: number;
  total: number;
}

export interface Game {
  phase: Phase;
  /** Chips that aren't on the table. */
  chips: number;
  /** The blind always matches it. */
  ante: number;
  trips: number;
  play: number;
  player: readonly Card[];
  dealer: readonly Card[];
  /** All five cards, including those still face down. */
  board: readonly Card[];
  /** How the last hand ended, until the next deal. */
  result?: Result;
  /** The most chips held between hands since the last time you went broke. */
  peak: number;
  /** Hands dealt since the last time you went broke. */
  hands: number;
}

export function newGame(chips = STARTING_CHIPS, peak = chips, hands = 0): Game {
  const cards = { player: [], dealer: [], board: [] };
  return { phase: 'betting', chips, ante: 10, trips: 0, play: 0, ...cards, peak, hands };
}

export function isBroke({ phase, chips }: Game): boolean {
  return phase === 'betting' && chips < TABLE_MINIMUM;
}

/** Moves the ante to the next size you can afford, then back to the smallest. */
export function raiseAnte(game: Game): Game {
  const next = BET_SIZES.find((size) => size > game.ante);
  return { ...game, ante: next && canAfford(game, next, game.trips) ? next : BET_SIZES[0] };
}

/** Moves the Trips bet to the next size you can afford, then back to none. */
export function raiseTrips(game: Game): Game {
  const next = BET_SIZES.find((size) => size > game.trips);
  return { ...game, trips: next && canAfford(game, game.ante, next) ? next : 0 };
}

export function deal(game: Game, deck: readonly Card[] = shuffledDeck()): Game {
  const { chips, ante, trips } = game;
  return {
    ...game,
    phase: 'preflop',
    chips: chips - 2 * ante - trips,
    play: 0,
    player: deck.slice(0, 2),
    dealer: deck.slice(2, 4),
    board: deck.slice(4, 9),
    result: undefined,
    hands: game.hands + 1,
  };
}

/** The Play bets on offer, as multiples of the ante. */
export function playOptions({ phase }: Game): number[] {
  return { betting: [], preflop: [4, 3], flop: [2], river: [1] }[phase];
}

export function check(game: Game): Game {
  return { ...game, phase: game.phase === 'preflop' ? 'flop' : 'river' };
}

/** Makes the Play bet, which ends the hand. */
export function bet(game: Game, multiple: number): Game {
  const play = game.ante * multiple;
  return finish({ ...game, play, chips: game.chips - play }, false);
}

export function fold(game: Game): Game {
  return finish(game, true);
}

/** Chips won or lost on Trips once the whole board shows. Beating the dealer or folding don't matter. */
export function tripsPayout({ trips, player, board }: Game): number {
  return trips * (TRIPS_PAYS[bestHand([...player, ...board]).type] ?? -1);
}

/** How many of the board's cards are face up. */
export function boardShown({ phase }: Game): number {
  return { betting: 5, preflop: 0, flop: 3, river: 5 }[phase];
}

function canAfford({ chips }: Game, ante: number, trips: number): boolean {
  return 3 * ante + trips <= chips;
}

function finish(game: Game, folded: boolean): Game {
  const result = settle(game, folded);
  const { ante, trips, play } = game;
  const chips = game.chips + 2 * ante + trips + play + result.total;
  const next: Game = { ...game, phase: 'betting', chips, result, peak: Math.max(game.peak, chips) };

  // Keep the same bets for the next hand if there's enough left
  if (!canAfford(next, ante, trips)) {
    next.trips = 0;
    next.ante = BET_SIZES.filter((size) => size <= ante && canAfford(next, size, 0)).at(-1) ?? 10;
  }
  return next;
}

function settle(game: Game, folded: boolean): Result {
  const { ante, play, player, dealer, board } = game;
  const playerHand = bestHand([...player, ...board]);
  const dealerHand = bestHand([...dealer, ...board]);
  const dealerQualifies = dealerHand.type >= HandType.Pair;
  const difference = folded ? -1 : Math.sign(compareHands(playerHand, dealerHand));

  const bets = {
    // Without a pair the dealer gives the ante back, unless you folded
    ante: folded || dealerQualifies ? difference * ante : 0,
    blind: difference > 0 ? ante * (BLIND_PAYS[playerHand.type] ?? 0) : difference * ante,
    play: difference * play,
    trips: tripsPayout(game),
  };
  for (const key of ['ante', 'blind', 'play', 'trips'] as const) bets[key] ||= 0; // no -0

  return {
    outcome: folded ? 'fold' : difference > 0 ? 'win' : difference < 0 ? 'lose' : 'tie',
    player: playerHand,
    dealer: dealerHand,
    dealerQualifies,
    ...bets,
    total: bets.ante + bets.blind + bets.play + bets.trips,
  };
}
