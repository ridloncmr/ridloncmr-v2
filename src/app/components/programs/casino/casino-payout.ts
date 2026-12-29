import { BetResult, Extra, HandResult } from './casino-rules';

/** What one bet won or lost, popping in over its spot. */
export interface PayoutChip extends BetResult {
  /** A side bet going against the rest of the hand. It holds back, then crashes into the subtotal. */
  opposed: boolean;
}

/**
 * The steps of the payout, in order. The bets pop in, then smash together into the total. When a side
 * bet goes the other way, the rest make a subtotal first and the side bet clashes with it.
 *
 * In casino.exe, each extra then shows up and hits the total, which goes back to `total` with more in
 * it. Only the last one goes to the bank.
 */
export type PayoutStage = 'pop' | 'smash' | 'subtotal' | 'clash' | 'total' | 'extra' | 'bank';

export interface Payout {
  stage: PayoutStage;
  chips: PayoutChip[];
  subtotal: number;
  /** With the extras that hit it so far. */
  total: number;
  extras: readonly Extra[];
  /** How many of them hit the total. */
  applied: number;
  /** What the power is measured against. */
  stake: number;
  /** The game added the bets up by itself, so it starts from the total. */
  isCounted: boolean;
  /** The total is less than it cost to play. */
  isPartial: boolean;
  /** How big a deal the total is next to the main bet, from 0 to 1. */
  power: number;
  /** The bankroll on show, which trails the real one. */
  bankroll: number;
}

/** Time between one bet popping in and the next. Matches the stylesheet. */
const POP_GAP = 140;

/** For an extra to show up and hit the total, then for the total to sink in. */
const EXTRA_TIME = 1300;
/** Any more than fit in this go faster. */
const ALL_EXTRAS_TIME = 4500;

/**
 * The stake is the main bet, which the size of the total is measured against. The bankroll is what was
 * on show when the hand ended, with the bets already taken out.
 */
export function startPayout(
  { bets, total: finalTotal, extras = [], isPartial = false }: HandResult,
  stake: number,
  bankroll: number,
  isCounted = false,
): Payout {
  const total = finalTotal - sum(extras);
  const main = sum(bets.filter(({ isSide }) => !isSide));
  const chips = bets.map((bet) => ({ ...bet, opposed: !!bet.isSide && bet.amount * main < 0 }));
  const subtotal = total - sum(chips.filter(({ opposed }) => opposed));
  return {
    stage: isCounted ? 'total' : 'pop',
    isCounted,
    chips,
    subtotal,
    total,
    extras,
    applied: 0,
    stake,
    isPartial,
    power: payoutPower(total, stake),
    bankroll,
  };
}

/** Lands the next extra on the total. */
export function applyExtra(payout: Payout): Payout {
  const { extras, applied, stake } = payout;
  const total = payout.total + extras[applied].amount;
  const power = payoutPower(total, stake);
  return { ...payout, stage: 'total', total, power, applied: applied + 1, isPartial: false };
}

/** From one extra to the next. The first part is the extra itself, and the rest is the new total. */
export function extraTimes({ extras }: Pick<Payout, 'extras'>): { hit: number; next: number } {
  const next = Math.min(EXTRA_TIME, ALL_EXTRAS_TIME / Math.max(1, extras.length));
  return { hit: next * 0.6, next };
}

/** Losing or winning just the stake barely registers. 500 to 1 maxes it out. */
export function payoutPower(total: number, stake: number): number {
  return Math.min(1, Math.log10(1 + Math.abs(total) / stake) / 2.7);
}

/** When each stage starts, in milliseconds. The payout is over at `end`. */
export function payoutTimeline({ chips, extras, isCounted }: Payout): {
  stages: [PayoutStage, number][];
  end: number;
} {
  const { hit, next } = extraTimes({ extras });
  /** The extras, then the bank, once the total has landed. */
  const finish = (total: number): [PayoutStage, number][] => [
    ...extras.flatMap((_, i): [PayoutStage, number][] => [
      ['extra', total + i * next],
      ['total', total + i * next + hit],
    ]),
    ['bank', total + extras.length * next],
  ];
  if (isCounted) return { stages: finish(700), end: 1150 + extras.length * next };
  const smash = chips.length * POP_GAP + 250;
  const stages: [PayoutStage, number][] = [['smash', smash]];
  let total = smash + 200;
  if (chips.some(({ opposed }) => opposed)) {
    stages.push(['subtotal', total], ['clash', total + 400]);
    total += 600;
  }
  const bank = total + 600;
  stages.push(['total', total], ...finish(bank));
  return { stages, end: bank + extras.length * next + 450 };
}

export function signed(chips: number): string {
  return (chips > 0 ? '+' : '') + chips.toLocaleString('en-US');
}

function sum(bets: readonly { amount: number }[]): number {
  return bets.reduce((total, { amount }) => total + amount, 0);
}
