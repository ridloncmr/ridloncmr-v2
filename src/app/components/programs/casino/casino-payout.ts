import { BetResult, HandResult } from './casino-rules';

/** What one bet won or lost, popping in over its spot. */
export interface PayoutChip extends BetResult {
  /** A side bet going against the rest of the hand. It holds back, then crashes into the subtotal. */
  opposed: boolean;
}

/**
 * The steps of the payout, in order. The bets pop in, then smash together into the total. When a side
 * bet goes the other way, the rest make a subtotal first and the side bet clashes with it.
 */
export type PayoutStage = 'pop' | 'smash' | 'subtotal' | 'clash' | 'total' | 'bank';

export interface Payout {
  stage: PayoutStage;
  chips: PayoutChip[];
  subtotal: number;
  total: number;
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

/** The stake is the main bet, which the size of the total is measured against. */
export function startPayout(
  { bets, total, isPartial = false }: HandResult,
  stake: number,
  chipsAfter: number,
  isCounted = false,
): Payout {
  const main = sum(bets.filter(({ isSide }) => !isSide));
  const chips = bets.map((bet) => ({ ...bet, opposed: !!bet.isSide && bet.amount * main < 0 }));
  const subtotal = total - sum(chips.filter(({ opposed }) => opposed));
  return {
    stage: isCounted ? 'total' : 'pop',
    isCounted,
    chips,
    subtotal,
    total,
    isPartial,
    power: payoutPower(total, stake),
    bankroll: chipsAfter - total,
  };
}

/** Losing or winning just the stake barely registers. 500 to 1 maxes it out. */
export function payoutPower(total: number, stake: number): number {
  return Math.min(1, Math.log10(1 + Math.abs(total) / stake) / 2.7);
}

/** When each stage starts, in milliseconds. The payout is over at `end`. */
export function payoutTimeline({ chips, isCounted }: Payout): {
  stages: [PayoutStage, number][];
  end: number;
} {
  if (isCounted) return { stages: [['bank', 700]], end: 1150 };
  const smash = chips.length * POP_GAP + 250;
  const stages: [PayoutStage, number][] = [['smash', smash]];
  let total = smash + 200;
  if (chips.some(({ opposed }) => opposed)) {
    stages.push(['subtotal', total], ['clash', total + 400]);
    total += 600;
  }
  const bank = total + 600;
  stages.push(['total', total], ['bank', bank]);
  return { stages, end: bank + 450 };
}

export function signed(chips: number): string {
  return (chips > 0 ? '+' : '') + chips.toLocaleString('en-US');
}

function sum(bets: BetResult[]): number {
  return bets.reduce((total, { amount }) => total + amount, 0);
}
