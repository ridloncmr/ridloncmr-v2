import { largestBet, lowerBet, maxBet, raiseBet, SMALLEST_BET } from '../casino/bets';
import { Card, shuffledDeck } from '../casino/cards';
import { CasinoGame, STARTING_CHIPS } from '../casino/casino-rules';
import { compareHands } from '../casino/hands';
import { Hand, HandType, rankHand } from './three-card-hand';

/** The smallest ante, and enough left to play. */
export const TABLE_MINIMUM = 20;

const QUEEN = 12;

/** What the ante pays extra per chip when you play, whether or not you beat the dealer. */
export const BONUS_PAYS: Partial<Record<HandType, number>> = {
  [HandType.StraightFlush]: 5,
  [HandType.ThreeOfAKind]: 4,
  [HandType.Straight]: 1,
};

/** What Pair Plus pays per chip, whether or not you beat the dealer. */
export const PAIR_PLUS_PAYS: Partial<Record<HandType, number>> = {
  [HandType.StraightFlush]: 40,
  [HandType.ThreeOfAKind]: 30,
  [HandType.Straight]: 6,
  [HandType.Flush]: 4,
  [HandType.Pair]: 1,
};

export interface Result {
  outcome: 'win' | 'lose' | 'tie' | 'fold';
  dealer: Hand;
  dealerQualifies: boolean;
  /** Chips won or lost on each bet. */
  ante: number;
  play: number;
  bonus: number;
  pairPlus: number;
  total: number;
}

export interface Game extends CasinoGame {
  /** `showdown`: the Play bet is in, and the dealer's cards are turning over */
  phase: 'betting' | 'playing' | 'showdown';
  ante: number;
  pairPlus: number;
  /** Matches the ante once you play. */
  play: number;
  player: readonly Card[];
  dealer: readonly Card[];
  /** How the last hand ended, until the next deal. */
  result?: Result;
}

export function newGame(chips = STARTING_CHIPS, peak = chips, hands = 0): Game {
  const bets = { ante: SMALLEST_BET, pairPlus: 0, play: 0 };
  return { phase: 'betting', chips, ...bets, player: [], dealer: [], peak, hands };
}

export function isBroke({ phase, chips }: Game): boolean {
  return phase === 'betting' && chips < TABLE_MINIMUM;
}

/** Moves the ante to the next size you can afford, then back to the smallest. */
export function raiseAnte(game: Game): Game {
  const canRaise = (size: number) => canAfford(game, size, game.pairPlus);
  return { ...game, ante: raiseBet(game.ante, canRaise) || SMALLEST_BET };
}

/** Moves the Pair Plus bet to the next size you can afford, then back to none. */
export function raisePairPlus(game: Game): Game {
  const canRaise = (size: number) => canAfford(game, game.ante, size);
  return { ...game, pairPlus: raiseBet(game.pairPlus, canRaise) };
}

/** Moves the ante to the largest size that leaves enough to play. The Pair Plus bet stays. */
export function maxAnte(game: Game): Game {
  return { ...game, ante: maxBet(game.ante, (size) => canAfford(game, size, game.pairPlus)) };
}

/** Moves the ante down a size, and stops at the smallest. */
export function lowerAnte(game: Game): Game {
  return { ...game, ante: lowerBet(game.ante) || SMALLEST_BET };
}

/** Moves the Pair Plus bet down a size, and stops at none. */
export function lowerPairPlus(game: Game): Game {
  return { ...game, pairPlus: lowerBet(game.pairPlus) };
}

/** Takes the last hand off the table. The bets stay. */
export function clearTable(game: Game): Game {
  return { ...game, play: 0, player: [], dealer: [], result: undefined };
}

/** Three cards each, the player's first. */
export function deal(game: Game, deck: readonly Card[] = shuffledDeck()): Game {
  const { chips, ante, pairPlus } = game;
  return {
    ...game,
    phase: 'playing',
    chips: chips - ante - pairPlus,
    play: 0,
    player: deck.slice(0, 3),
    dealer: deck.slice(3, 6),
    result: undefined,
    hands: game.hands + 1,
  };
}

/** Takes back every bet and deals the hand again. Only before you play. */
export function redeal(game: Game, deck?: readonly Card[]): Game {
  const chips = game.chips + game.ante + game.pairPlus;
  return deal({ ...game, chips, hands: game.hands - 1 }, deck);
}

/** Matches the ante, which is your last decision. */
export function play(game: Game): Game {
  return { ...game, phase: 'showdown', play: game.ante, chips: game.chips - game.ante };
}

/** Compares the hands and pays the bets. */
export function showDown(game: Game): Game {
  return finish(game, false);
}

export function fold(game: Game): Game {
  return finish(game, true);
}

/** Leaves enough to play after the deal. */
function canAfford({ chips }: Game, ante: number, pairPlus: number): boolean {
  return 2 * ante + pairPlus <= chips;
}

function finish(game: Game, folded: boolean): Game {
  const result = settle(game, folded);
  const { ante, pairPlus, play } = game;
  const chips = game.chips + ante + pairPlus + play + result.total;
  const next: Game = { ...game, phase: 'betting', chips, result, peak: Math.max(game.peak, chips) };

  // Keep the same bets for the next hand if there's enough left
  if (!canAfford(next, ante, pairPlus)) {
    next.pairPlus = 0;
    next.ante = largestBet(ante, (size) => canAfford(next, size, 0));
  }
  return next;
}

function settle({ ante, pairPlus, player, dealer }: Game, folded: boolean): Result {
  const playerHand = rankHand(player);
  const dealerHand = rankHand(dealer);
  const dealerQualifies = dealerHand.type > HandType.HighCard || dealerHand.ranks[0] >= QUEEN;
  const outcome = { dealer: dealerHand, dealerQualifies };

  // Folding gives up everything, even a Pair Plus bet that would have paid
  if (folded) {
    const bets = { ante: -ante, play: 0, bonus: 0, pairPlus: pairPlus && -pairPlus };
    return { outcome: 'fold', ...outcome, ...bets, total: -ante - pairPlus };
  }

  // Against a dealer who doesn't qualify the ante wins, and the Play bet comes back
  const difference = dealerQualifies ? Math.sign(compareHands(playerHand, dealerHand)) : 1;
  const bets = {
    ante: difference * ante || 0, // no -0
    play: (dealerQualifies && difference * ante) || 0,
    bonus: ante * (BONUS_PAYS[playerHand.type] ?? 0),
    pairPlus: pairPlus && pairPlus * (PAIR_PLUS_PAYS[playerHand.type] ?? -1),
  };
  return {
    outcome: difference > 0 ? 'win' : difference < 0 ? 'lose' : 'tie',
    ...outcome,
    ...bets,
    total: bets.ante + bets.play + bets.bonus + bets.pairPlus,
  };
}
