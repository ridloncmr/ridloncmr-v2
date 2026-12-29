import { Result } from './holdem-game';

/** What one bet won or lost, popping in over its spot. */
export interface PayoutChip {
  bet: 'ante' | 'blind' | 'play' | 'trips';
  amount: number;
  /** Trips going against the rest of the hand. It holds back, then crashes into the subtotal. */
  opposed: boolean;
}

/**
 * The steps of the payout, in order. The bets pop in, then smash together into the total. When Trips
 * goes the other way, the rest make a subtotal first and Trips clashes with it.
 */
export type PayoutStage = 'pop' | 'smash' | 'subtotal' | 'clash' | 'total' | 'bank';

export interface Payout {
  stage: PayoutStage;
  chips: PayoutChip[];
  subtotal: number;
  total: number;
  /** How big a deal the total is next to the ante, from 0 to 1. */
  power: number;
  /** The bankroll on show, which trails the real one. */
  bankroll: number;
  /** How far up to move everything, in pixels, so the buttons under the table don't cover it. */
  lift: number;
  /** From where the total lands to the bankroll, in pixels. */
  bankX: number;
  bankY: number;
}

/** Time between one bet popping in and the next. Matches the stylesheet. */
const POP_GAP = 140;

export function startPayout(result: Result, ante: number, chipsAfter: number): Payout {
  const { total, trips } = result;
  const subtotal = total - trips;
  const chips: PayoutChip[] = (['ante', 'blind', 'play', 'trips'] as const)
    .filter((bet) => !(bet === 'play' && result.outcome === 'fold') && !(bet === 'trips' && !trips))
    .map((bet) => ({
      bet,
      amount: result[bet],
      opposed: bet === 'trips' && trips * subtotal < 0,
    }));
  return {
    stage: 'pop',
    chips,
    subtotal,
    total,
    // Losing or winning one ante barely registers. A royal flush's 500 to 1 maxes it out.
    power: Math.min(1, Math.log10(1 + Math.abs(total) / ante) / 2.7),
    bankroll: chipsAfter - total,
    lift: 0,
    bankX: 0,
    bankY: 0,
  };
}

/** When each stage starts, in milliseconds. The payout is over at `end`. */
export function payoutTimeline({ chips }: Payout): { stages: [PayoutStage, number][]; end: number } {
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
