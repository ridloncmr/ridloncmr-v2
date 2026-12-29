import { Card } from '../casino/cards';
import { bestHand, describeHand, HandType, keyRanks } from '../casino/poker';
import { Pay, Variant } from './video-poker-game';

const JACK = 11;

/** The best hands first. This is the "9/6" table, named after its full house and flush. */
const PAYS: (Pay & { type: HandType })[] = [
  { type: HandType.RoyalFlush, name: 'Royal flush', pays: 800 },
  { type: HandType.StraightFlush, name: 'Straight flush', shortName: 'Str. flush', pays: 50 },
  { type: HandType.FourOfAKind, name: 'Four of a kind', shortName: '4 of a kind', pays: 25 },
  { type: HandType.FullHouse, name: 'Full house', pays: 9 },
  { type: HandType.Flush, name: 'Flush', pays: 6 },
  { type: HandType.Straight, name: 'Straight', pays: 4 },
  { type: HandType.ThreeOfAKind, name: 'Three of a kind', shortName: '3 of a kind', pays: 3 },
  { type: HandType.TwoPair, name: 'Two pair', pays: 2 },
  { type: HandType.Pair, name: 'Jacks or better', shortName: 'High pair', pays: 1 },
];

export const JACKS_OR_BETTER: Variant = {
  title: 'JACKS OR BETTER',
  steps: ['Set your wager.', 'Deal, and hold the cards you want to keep.', 'Draw the rest, for five hands at once.'],
  help: [
    'You get five cards. The ones you hold are held in all five hands, and then each hand draws ' +
      'the rest from a deck of its own.',
    "Your wager is on each hand, so a deal costs five times that. Every hand pays what's in the " +
      "table times the wager. There's no dealer to beat.",
    'Tap a card to hold it, or press its number. Do it again to let it go.',
    'The payouts include your wager, so 1x only gets back what was on that hand. A pair has to be jacks, queens, ' +
      'kings or aces to pay.',
    'A good rule of thumb: hold anything that pays, but break up a high pair for four cards to a ' +
      'royal flush. With nothing yet, hold four cards to a flush, then a low pair, then four to an ' +
      'open straight, then your high cards.',
    'Played perfectly, the machine pays back about 99.5% of what goes in. The house keeps the ' +
      'rest, and most of your mistakes.',
  ],
  payTable: {
    headings: ['Your hand', 'Pays'],
    rows: PAYS.map(({ name, pays }) => [name, `${pays}x`]),
  },
  storageKey: 'jacks',
  houseScores: [
    { name: 'RYL', chips: 40_000, hands: 800 },
    { name: 'JAX', chips: 18_000, hands: 410 },
    { name: 'QUN', chips: 11_000, hands: 310 },
    { name: 'VEG', chips: 7500, hands: 250 },
    { name: '9N6', chips: 5000, hands: 195 },
    { name: 'CPU', chips: 4000, hands: 130 },
    { name: 'PAM', chips: 3000, hands: 90 },
    { name: 'TED', chips: 2200, hands: 50 },
    { name: 'DUO', chips: 1600, hands: 25 },
    { name: 'MEH', chips: 1100, hands: 5 },
  ],
  payFor,
  counts: ({ rank }, cards) => keyRanks(bestHand(cards))?.includes(rank) ?? true,
  describe: (cards) => describeHand(bestHand(cards)),
};

function payFor(cards: readonly Card[]): Pay | undefined {
  const { type, ranks } = bestHand(cards);
  if (type === HandType.Pair && ranks[0] < JACK) return undefined;
  return PAYS.find((row) => row.type === type);
}
