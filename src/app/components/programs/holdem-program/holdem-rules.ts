import { PayTable } from '../casino/casino-rules';
import { Score } from '../casino/casino-storage';
import { BLIND_PAYS, TRIPS_PAYS } from './holdem-game';
import { HandType } from './poker';

export const STEPS = ['Set your bets.', 'Deal.', "Beat the dealer's hand."];

export const HELP = [
  'The Ante and Blind are always equal. You get one Play bet, and the longer you wait, ' +
    'the smaller it is: 3x or 4x the ante before the flop, 2x after it, or 1x at the end. ' +
    "If you still haven't bet by then, it's that or fold.",
  'The dealer needs a pair to qualify. Without one, your ante comes back unless you ' +
    'folded. The Blind only pays when you win with a straight or better.',
  'Trips is a side bet on your own hand. It pays for three of a kind or better, even if ' +
    'the dealer wins.',
  'Folding gives up your ante and blind, but not a winning Trips bet. You can only fold ' +
    'on the last round, and it rarely comes up with a hand that good. The usual case is ' +
    'three of a kind on the board: the dealer has it too, so if your other cards are low, ' +
    'you can fold, save the Play bet and still collect on Trips.',
];

const HAND_NAMES: Partial<Record<HandType, string>> = {
  [HandType.RoyalFlush]: 'Royal flush',
  [HandType.StraightFlush]: 'Straight flush',
  [HandType.FourOfAKind]: 'Four of a kind',
  [HandType.FullHouse]: 'Full house',
  [HandType.Flush]: 'Flush',
  [HandType.Straight]: 'Straight',
  [HandType.ThreeOfAKind]: 'Three of a kind',
};

export const PAY_TABLE: PayTable = {
  headings: ['Your hand', 'Blind', 'Trips'],
  rows: Object.entries(HAND_NAMES)
    .map(([type, name]) => ({ type: Number(type) as HandType, name }))
    .sort((a, b) => b.type - a.type)
    .map(({ type, name }) => [name, odds(BLIND_PAYS[type]), odds(TRIPS_PAYS[type])]),
};

/** Like any arcade cabinet, the board comes with scores to beat. */
export const HOUSE_SCORES: Score[] = [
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

function odds(pays: number | undefined): string {
  if (!pays) return '-';
  return Number.isInteger(pays) ? `${pays}:1` : `${pays * 2}:2`;
}
