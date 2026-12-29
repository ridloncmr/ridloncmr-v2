import { odds } from '../casino/bets';
import { PayTable } from '../casino/casino-rules';
import { Score } from '../casino/casino-storage';
import { BLACKJACK_PAYS, INSURANCE_PAYS } from './blackjack-game';

export const STEPS = [
  'Set your wager, on one hand or two.',
  'Deal.',
  'Get closer to 21 than the dealer without going over.',
];

export const HELP = [
  'Face cards are worth 10, and aces are 1 or 11, whichever helps. An ace and a 10 right away is a ' +
    'blackjack, which pays 3:2 and beats any other 21.',
  'Hit for another card, or stand to keep what you have. The dealer draws to 16 and stands on 17.',
  'Double your first two cards to double the bet for exactly one more card.',
  'Split two cards worth the same to play them as two hands, with the same bet on each. You ' +
    'can keep splitting until one hand has become four, and double after. Split aces get one card ' +
    "each, and 21 on a split isn't a blackjack.",
  'Surrender instead of playing a hand to get half its bet back. Once you hit, double or split ' +
    "it, it's too late.",
  'When the dealer shows an ace, you can insure your hands for half of what you bet on them. It ' +
    'pays 2:1 if the dealer has a blackjack, and loses if not.',
  'The dealer checks for a blackjack before you play. The cards come ' +
    'from two decks, which are shuffled for you to cut once half of them are gone. Counting them ' +
    "can help, and the house hasn't noticed yet.",
];

export const PAY_TABLE: PayTable = {
  headings: ['Your hand', 'Pays'],
  rows: [
    ['Blackjack', odds(BLACKJACK_PAYS)],
    ['Any other win', odds(1)],
    ['Same as the dealer', 'Push'],
    ['Surrender', 'Half back'],
    ['Insurance', odds(INSURANCE_PAYS)],
  ],
};

export const HOUSE_SCORES: Score[] = [
  { name: 'MIT', chips: 21_000, hands: 221 },
  { name: 'RAY', chips: 14_000, hands: 171 },
  { name: 'VIC', chips: 9500, hands: 121 },
  { name: 'SAL', chips: 7000, hands: 96 },
  { name: 'DOT', chips: 5500, hands: 77 },
  { name: 'CPU', chips: 4000, hands: 64 },
  { name: 'KEN', chips: 3000, hands: 49 },
  { name: 'HIT', chips: 2100, hands: 31 },
  { name: 'SIT', chips: 1600, hands: 17 },
  { name: 'OWW', chips: 1210, hands: 5 },
];
