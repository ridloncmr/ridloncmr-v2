import { largestBet, lowerBet, maxBet, raiseBet, SMALLEST_BET } from '../casino/bets';
import { Card, shuffledDeck } from '../casino/cards';
import { CasinoGame, STARTING_CHIPS } from '../casino/casino-rules';
import { compareHands } from '../casino/hands';
import { bestHand, Hand, HandType } from '../casino/poker';

/** The smallest ante, its blind, and enough left to call on the river. */
export const TABLE_MINIMUM = 30;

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

/** `showdown`: the Play bet is in, and the rest of the cards are turning over */
export type Phase = 'betting' | 'preflop' | 'flop' | 'river' | 'showdown';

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

export interface Game extends CasinoGame {
  phase: Phase;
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
}

export function newGame(chips = STARTING_CHIPS, peak = chips, hands = 0): Game {
  const cards = { player: [], dealer: [], board: [] };
  return { phase: 'betting', chips, ante: SMALLEST_BET, trips: 0, play: 0, ...cards, peak, hands };
}

export function isBroke({ phase, chips }: Game): boolean {
  return phase === 'betting' && chips < TABLE_MINIMUM;
}

/** Moves the ante to the next size you can afford, then back to the smallest. */
export function raiseAnte(game: Game): Game {
  const canRaise = (size: number) => canAfford(game, size, game.trips);
  return { ...game, ante: raiseBet(game.ante, canRaise) || SMALLEST_BET };
}

/** Moves the Trips bet to the next size you can afford, then back to none. */
export function raiseTrips(game: Game): Game {
  return { ...game, trips: raiseBet(game.trips, (size) => canAfford(game, game.ante, size)) };
}

/**
 * Moves the ante to the largest size that still leaves you every choice: the ante, the blind, and
 * playing 4x. Raising it by hand can go further than that. The Trips bet stays.
 */
export function maxAnte(game: Game): Game {
  return { ...game, ante: maxBet(game.ante, (size) => 6 * size + game.trips <= game.chips) };
}

/** Moves the ante down a size, and stops at the smallest. */
export function lowerAnte(game: Game): Game {
  return { ...game, ante: lowerBet(game.ante) || SMALLEST_BET };
}

/** Moves the Trips bet down a size, and stops at none. */
export function lowerTrips(game: Game): Game {
  return { ...game, trips: lowerBet(game.trips) };
}

/** Takes the last hand off the table. The bets stay. */
export function clearTable(game: Game): Game {
  return { ...game, play: 0, player: [], dealer: [], board: [], result: undefined };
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

/** Takes back every bet and deals the hand again. Only before you play. */
export function redeal(game: Game, deck?: readonly Card[]): Game {
  const chips = game.chips + 2 * game.ante + game.trips;
  return deal({ ...game, chips, hands: game.hands - 1 }, deck);
}

/** The Play bets on offer, as multiples of the ante. */
export function playOptions({ phase }: Game): number[] {
  return { betting: [], preflop: [4, 3], flop: [2], river: [1], showdown: [] }[phase];
}

export function check(game: Game): Game {
  return { ...game, phase: game.phase === 'preflop' ? 'flop' : 'river' };
}

/** Makes the Play bet, which is your last decision. */
export function bet(game: Game, multiple: number): Game {
  const play = game.ante * multiple;
  return { ...game, phase: 'showdown', play, chips: game.chips - play };
}

/** Compares the hands and pays the bets. */
export function showDown(game: Game): Game {
  return finish(game, false);
}

export function fold(game: Game): Game {
  return finish(game, true);
}

/** Chips won or lost on Trips once the whole board shows. Beating the dealer or folding don't matter. */
export function tripsPayout({ trips, player, board }: Game): number {
  return trips * (TRIPS_PAYS[bestHand([...player, ...board]).type] ?? -1);
}

/** How many of the board's cards you get to see. */
export function boardShown({ phase }: Game): number {
  return { betting: 5, preflop: 0, flop: 3, river: 5, showdown: 5 }[phase];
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
    next.ante = largestBet(ante, (size) => canAfford(next, size, 0));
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
