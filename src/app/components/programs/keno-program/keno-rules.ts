import { PayTable } from '../casino/casino-rules';
import { Score } from '../casino/casino-storage';
import { BALLS, MAX_PICKS, NUMBERS, PAYS, QUICK_PICKS } from './keno-game';

export const STEPS = [
  `Pick 1 to ${MAX_PICKS} numbers.`,
  'Set your wager, then draw.',
  `Hope they're among the ${BALLS} balls that roll out.`,
];

export const HELP = [
  `The machine draws ${BALLS} of the ${NUMBERS} numbers. The more of yours it draws, the more you ` +
    'win. What each number of hits pays depends on how many numbers you picked.',
  'Click a number to pick it, and again to take it back. Pick any swaps your numbers for as many ' +
    `random ones, or picks ${QUICK_PICKS} if you have none. On a keyboard, the arrow keys move ` +
    'around the board.',
  'Your numbers stay for the next draw, until you change them.',
  `Pick ${MAX_PICKS} and miss them all, and that pays too.`,
  'The numbers are decided as soon as you draw, so skipping the show changes nothing.',
  'Over the long run the machine pays back 93 to 95% of what goes in, however many you pick.',
  'The chart below has every payout, times your wager. Find how many numbers you picked along the top, ' +
    'and how many of them hit down the side.',
];

const COUNTS = Object.keys(PAYS).map(Number);

/** The best each number of picks can do, for before you've picked any. */
export const TOP_PRIZES: PayTable = {
  headings: ['Picks', 'Top prize'],
  rows: COUNTS.map((picks) => [String(picks), times(Math.max(...Object.values(PAYS[picks])))]),
};

/** Every payout there is: a row for each number of hits, and a column for each number of picks. */
export const ALL_PAYS: PayTable = {
  headings: ['Hits', ...COUNTS.map(String)],
  rows: [0, ...COUNTS].map((hits) => [
    String(hits),
    ...COUNTS.map((picks) => PAYS[picks][hits]?.toLocaleString('en-US') ?? (hits > picks ? '' : '-')),
  ]),
};

/** What this many picks can win, with the row for the hits so far lit up. */
export function payTable(picks: number, hits?: number): PayTable {
  const pays = Object.entries(PAYS[picks]);
  return {
    headings: [`Hits of ${picks}`, 'Pays'],
    rows: pays.map(([hits, pay]) => [hits, times(pay)]),
    litRow: pays.findIndex(([row]) => Number(row) === hits),
  };
}

export function times(pay: number): string {
  return `${pay.toLocaleString('en-US')}x`;
}

export const HOUSE_SCORES: Score[] = [
  { name: 'LOT', chips: 80_000, hands: 800 },
  { name: 'TUB', chips: 35_000, hands: 420 },
  { name: 'ORB', chips: 18_000, hands: 300 },
  { name: 'RNG', chips: 9000, hands: 210 },
  { name: 'PNG', chips: 6000, hands: 160 },
  { name: 'SET', chips: 4200, hands: 120 },
  { name: 'MOD', chips: 3000, hands: 80 },
  { name: 'INT', chips: 2200, hands: 48 },
  { name: 'NAN', chips: 1600, hands: 20 },
  { name: 'NIL', chips: 1200, hands: 5 },
];
