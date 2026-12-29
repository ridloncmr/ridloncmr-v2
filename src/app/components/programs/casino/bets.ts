// Every bet is a multiple of 10, so a 3 to 2 payout never needs half a chip
export const BET_SIZES = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000];
export const SMALLEST_BET = BET_SIZES[0];

/** The next size up, or 0 if you can't afford it. */
export function raiseBet(bet: number, canAfford: (size: number) => boolean): number {
  const next = BET_SIZES.find((size) => size > bet);
  return next && canAfford(next) ? next : 0;
}

/** The next size down, or 0 below the smallest. */
export function lowerBet(bet: number): number {
  return BET_SIZES.filter((size) => size < bet).at(-1) ?? 0;
}

/** The largest size you can afford. It never lowers a bet you already have. */
export function maxBet(bet: number, canAfford: (size: number) => boolean): number {
  return Math.max(bet, largestBet(Infinity, canAfford));
}

/** The largest size you can afford, up to a limit. */
export function largestBet(limit: number, canAfford: (size: number) => boolean): number {
  return BET_SIZES.filter((size) => size <= limit && canAfford(size)).at(-1) ?? SMALLEST_BET;
}

/** Such as 3:1 or 3:2, or a dash if it doesn't pay. */
export function odds(pays: number | undefined): string {
  if (!pays) return '-';
  return Number.isInteger(pays) ? `${pays}:1` : `${pays * 2}:2`;
}
