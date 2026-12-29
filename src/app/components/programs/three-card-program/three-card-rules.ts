import { odds } from '../casino/bets';
import { PayTable } from '../casino/casino-rules';
import { Score } from '../casino/casino-storage';
import { BONUS_PAYS, PAIR_PLUS_PAYS } from './three-card-game';
import { HandType } from './three-card-hand';

export const STEPS = ['Set your bets.', 'Deal.', 'Play or fold your three cards.'];

export const HELP = [
  'You and the dealer get three cards each. Match your ante to play against them, or fold and ' +
    'lose it. With only three cards, a straight beats a flush.',
  "The dealer needs a queen high or better to qualify. Without one, your ante wins and your Play " +
    'bet comes back, whatever you have.',
  'Play a straight or better and the ante pays a bonus, even if the dealer wins.',
  'Pair Plus is a side bet on your own hand. It pays for a pair or better, even if the dealer ' +
    'wins, but you lose it if you fold.',
  'A good rule of thumb: play with queen, six, four or better, and fold the rest.',
];

const HAND_NAMES: [HandType, string][] = [
  [HandType.StraightFlush, 'Straight flush'],
  [HandType.ThreeOfAKind, 'Three of a kind'],
  [HandType.Straight, 'Straight'],
  [HandType.Flush, 'Flush'],
  [HandType.Pair, 'Pair'],
];

export const PAY_TABLE: PayTable = {
  headings: ['Your hand', 'Bonus', 'Pair Plus'],
  rows: HAND_NAMES.map(([type, name]) => [
    name,
    odds(BONUS_PAYS[type]),
    odds(PAIR_PLUS_PAYS[type]),
  ]),
};

export const HOUSE_SCORES: Score[] = [
  { name: 'TRI', chips: 20_000, hands: 333 },
  { name: '3PO', chips: 12_500, hands: 203 },
  { name: 'MAX', chips: 8500, hands: 147 },
  { name: 'ZOE', chips: 6000, hands: 111 },
  { name: 'GUS', chips: 4500, hands: 93 },
  { name: 'CPU', chips: 3500, hands: 64 },
  { name: 'MOE', chips: 2750, hands: 51 },
  { name: 'LEO', chips: 2000, hands: 33 },
  { name: 'III', chips: 1500, hands: 13 },
  { name: 'OOF', chips: 1150, hands: 3 },
];
