import { HandType } from '../casino/poker';
import { countsInDeuces, DeucesHand, describeDeuces, rankDeuces } from './deuces-hand';
import { Pay, Variant } from './video-poker-game';

/** The best hands first. Players know this table as "Not So Ugly Deuces". */
const PAYS: (Pay & { type: DeucesHand['type'] })[] = [
  { type: HandType.RoyalFlush, name: 'Natural royal flush', shortName: 'Nat. royal', pays: 800 },
  { type: 'four-deuces', name: 'Four deuces', pays: 200 },
  { type: 'wild-royal', name: 'Wild royal flush', shortName: 'Wild royal', pays: 25 },
  { type: 'five-of-a-kind', name: 'Five of a kind', shortName: '5 of a kind', pays: 16 },
  { type: HandType.StraightFlush, name: 'Straight flush', shortName: 'Str. flush', pays: 10 },
  { type: HandType.FourOfAKind, name: 'Four of a kind', shortName: '4 of a kind', pays: 4 },
  { type: HandType.FullHouse, name: 'Full house', pays: 4 },
  { type: HandType.Flush, name: 'Flush', pays: 3 },
  { type: HandType.Straight, name: 'Straight', pays: 2 },
  { type: HandType.ThreeOfAKind, name: 'Three of a kind', shortName: '3 of a kind', pays: 1 },
];

export const DEUCES_WILD: Variant = {
  title: 'DEUCES WILD',
  steps: [
    'Set your wager.',
    'Deal, and hold the cards you want to keep. Twos are wild.',
    'Draw the rest, for five hands at once.',
  ],
  help: [
    'You get five cards. The ones you hold are held in all five hands, and then each hand draws ' +
      'the rest from a deck of its own.',
    "Your wager is on each hand, so a deal costs five times that. Every hand pays what's in the " +
      "table times the wager. There's no dealer to beat.",
    'Tap a card to hold it, or press its number. Do it again to let it go.',
    'Every two is wild, and counts as whatever card helps the most. That makes good hands so ' +
      'common that nothing under three of a kind pays.',
    'The payouts include your wager, so 1x only gets back what was on that hand. The big one is a royal flush ' +
      'without any deuces in it.',
    'A good rule of thumb: never throw away a deuce. Without one, hold anything that pays, but ' +
      'break up a straight or a flush for four cards to a royal flush. With nothing yet, hold ' +
      'four cards to a flush, then two pair or one, then four to an open straight. A pair of aces ' +
      'is no better than a pair of threes.',
    'Played perfectly, the machine pays back about 99.7% of what goes in. More than half of ' +
      'all hands pay nothing, though, so expect some dry spells.',
  ],
  payTable: {
    headings: ['Your hand', 'Pays'],
    rows: PAYS.map(({ name, pays }) => [name, `${pays}x`]),
  },
  storageKey: 'deuces',
  houseScores: [
    { name: 'TWO', chips: 42_220, hands: 820 },
    { name: 'WLD', chips: 22_000, hands: 520 },
    { name: 'DUE', chips: 12_000, hands: 320 },
    { name: 'ZWO', chips: 8200, hands: 260 },
    { name: 'DOS', chips: 5200, hands: 200 },
    { name: 'CPU', chips: 4000, hands: 130 },
    { name: 'NSU', chips: 3200, hands: 90 },
    { name: 'BIL', chips: 2200, hands: 50 },
    { name: 'TOO', chips: 1520, hands: 20 },
    { name: 'DRY', chips: 1120, hands: 5 },
  ],
  payFor: (cards) => {
    const { type } = rankDeuces(cards);
    return PAYS.find((row) => row.type === type);
  },
  counts: countsInDeuces,
  describe: (cards) => describeDeuces(rankDeuces(cards)),
};
