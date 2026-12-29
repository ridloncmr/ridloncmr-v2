import { PayTable } from '../casino/casino-rules';
import { Score } from '../casino/casino-storage';
import { EXTRA_SPINS, FREE_SPINS, JACKPOT_PRIZES, MATCH_PRIZES, MAX_FREE_SPINS } from './slots-game';
import { ART, JACKPOTS, PAY_SYMBOLS, PAYS } from './slots-symbols';

export const STEPS = [
  'Set your wager.',
  'Spin.',
  'Line up symbols on neighboring reels, starting from the left.',
];

const starts = JACKPOTS.map((jackpot) => {
  const amount = JACKPOT_PRIZES[jackpot].start.toLocaleString('en-US');
  return `${jackpot.toUpperCase()} at ${amount}x`;
});

export const HELP = [
  'Three or more of a symbol on neighboring reels pay, in any row, as long as they start on the ' +
    'first reel. That makes 1,024 ways to win, and every one of them pays the amount in the table ' +
    'times your wager.',
  'WILD! stands in for any symbol that pays. It lands on reels 2, 3 and 4.',
  'Some wilds carry a jackpot. Land one as part of a win, then pick 1 of 3 tiles. One hides the ' +
    'jackpot, and the others are smaller prizes.',
  `The jackpots start at these amounts, times your wager: ${starts.join(', ')}. They grow with ` +
    'every spin until you win them, even from one run to the next. Each wager has its own set.',
  `FREE SPINS on 3, 4 or 5 reels win ${list(FREE_SPINS)} free spins. Wilds that land on a free ` +
    `spin lock in place until the last one. Hit it again for ${list(EXTRA_SPINS)} more, up to ` +
    `${MAX_FREE_SPINS} in all.`,
  'MATCH on reels 1, 3 and 5 starts the match game. Flip tiles until two of them match, and that ' +
    `prize is yours: anything from ${MATCH_PRIZES[0]}x to ${MATCH_PRIZES.at(-1)}x your wager.`,
  'Over the long run the machine pays back about 99% of what goes in. The house keeps the rest.',
];

export const PAY_TABLE: PayTable = {
  headings: ['Reels', '3', '4', '5'],
  rows: PAY_SYMBOLS.map((symbol) => [
    // Half of it is enough to tell them apart
    ART[symbol].split('\n')[symbol === 'lenny' || symbol === 'semicolon' ? 1 : 0].trim(),
    ...PAYS[symbol].map((tenths) => `${tenths / 10}x`),
  ]),
  colors: PAY_SYMBOLS.map((symbol) => `var(--color-symbol-${symbol})`),
  // The same colors as on the reels
  bonuses: [
    {
      name: 'WILD!',
      color: 'var(--color-accent)',
      text: 'Stands in for any symbol above.',
    },
    {
      name: 'WILD! + jackpot',
      color: 'var(--color-symbol-jackpot)',
      text: 'Land it in a win to pick 1 of 3 tiles. One is the jackpot, the others pay less.',
    },
    {
      name: 'FREE SPINS',
      color: 'var(--color-success)',
      text:
        `3, 4 or 5 anywhere win ${list(FREE_SPINS)} free spins. Wilds lock in place, and ` +
        'landing 3 more adds spins.',
    },
    {
      name: 'MATCH',
      color: 'var(--color-accent-alt)',
      text:
        'On reels 1, 3 and 5, flip tiles until two match. ' +
        `Pays ${MATCH_PRIZES[0]}x to ${MATCH_PRIZES.at(-1)}x.`,
    },
  ],
};

export const HOUSE_SCORES: Score[] = [
  { name: 'LUX', chips: 77_700, hands: 777 },
  { name: 'BAR', chips: 32_000, hands: 512 },
  { name: 'ROM', chips: 16_000, hands: 404 },
  { name: 'RAM', chips: 8000, hands: 256 },
  { name: 'DOS', chips: 5500, hands: 192 },
  { name: 'NUL', chips: 4000, hands: 128 },
  { name: 'SYS', chips: 3000, hands: 96 },
  { name: 'TMP', chips: 2200, hands: 64 },
  { name: 'BIN', chips: 1600, hands: 32 },
  { name: 'EOF', chips: 1200, hands: 8 },
];

function list([three, four, five]: number[]): string {
  return `${three}, ${four} or ${five}`;
}
