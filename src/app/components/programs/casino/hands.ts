import { Card } from './cards';

/** A poker hand. Each game has its own types, numbered from worst to best. */
export interface RankedHand<Type extends number> {
  type: Type;
  /** What decides between two hands of the same type, most important first. */
  ranks: number[];
}

/** Positive if the first hand wins, negative if the second does, 0 for a tie. */
export function compareHands<Type extends number>(
  a: RankedHand<Type>,
  b: RankedHand<Type>,
): number {
  if (a.type !== b.type) return a.type - b.type;
  const decider = a.ranks.findIndex((rank, index) => rank !== b.ranks[index]);
  return decider === -1 ? 0 : a.ranks[decider] - b.ranks[decider];
}

/** The different ranks in a hand and how many there are of each. Bigger groups first, then higher ranks. */
export function groupByRank(cards: readonly Card[]): { ranks: number[]; counts: number[] } {
  const counts = new Map<number, number>();
  for (const { rank } of cards) counts.set(rank, (counts.get(rank) ?? 0) + 1);
  const groups = [...counts].sort(([a, countA], [b, countB]) => countB - countA || b - a);
  return { ranks: groups.map(([rank]) => rank), counts: groups.map(([, count]) => count) };
}

export function isOneSuit(cards: readonly Card[]): boolean {
  return cards.every(({ suit }) => suit === cards[0].suit);
}
