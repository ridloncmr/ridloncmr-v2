import { Card, rankName, rankPlural } from '../casino/cards';

/** Hand types from worst to best, so they can be compared. */
export enum HandType {
  HighCard,
  Pair,
  TwoPair,
  ThreeOfAKind,
  Straight,
  Flush,
  FullHouse,
  FourOfAKind,
  StraightFlush,
  RoyalFlush,
}

export interface Hand {
  type: HandType;
  /** What decides between two hands of the same type, most important first. */
  ranks: number[];
}

/** The best hand of up to five cards. With fewer than five there are no straights or flushes. */
export function bestHand(cards: readonly Card[]): Hand {
  if (cards.length <= 5) return rankHand(cards);
  // Leave out one card at a time until five are left
  return cards
    .map((_, index) => bestHand(cards.filter((_, other) => other !== index)))
    .reduce((best, hand) => (compareHands(hand, best) > 0 ? hand : best));
}

/** Positive if the first hand wins, negative if the second does, 0 for a tie. */
export function compareHands(a: Hand, b: Hand): number {
  if (a.type !== b.type) return a.type - b.type;
  const decider = a.ranks.findIndex((rank, index) => rank !== b.ranks[index]);
  return decider === -1 ? 0 : a.ranks[decider] - b.ranks[decider];
}

export function describeHand({ type, ranks }: Hand): string {
  const [first, second] = ranks;
  switch (type) {
    case HandType.HighCard:
      return `${rankName(first)} high`;
    case HandType.Pair:
      return `Pair of ${rankPlural(first)}`;
    case HandType.TwoPair:
      return `Two pair, ${rankPlural(first)} and ${rankPlural(second)}`;
    case HandType.ThreeOfAKind:
      return `Three ${rankPlural(first)}`;
    case HandType.Straight:
      return `${rankName(first)}-high straight`;
    case HandType.Flush:
      return `${rankName(first)}-high flush`;
    case HandType.FullHouse:
      return `Full house, ${rankPlural(first)} over ${rankPlural(second)}`;
    case HandType.FourOfAKind:
      return `Four ${rankPlural(first)}`;
    case HandType.StraightFlush:
      return `${rankName(first)}-high straight flush`;
    case HandType.RoyalFlush:
      return 'Royal flush';
  }
}

function rankHand(cards: readonly Card[]): Hand {
  const counts = new Map<number, number>();
  for (const { rank } of cards) counts.set(rank, (counts.get(rank) ?? 0) + 1);

  // Bigger groups first, then higher ranks
  const groups = [...counts].sort(([a, countA], [b, countB]) => countB - countA || b - a);
  const ranks = groups.map(([rank]) => rank);
  const [most, next] = groups.map(([, count]) => count);

  const isFlush = cards.length === 5 && cards.every(({ suit }) => suit === cards[0].suit);
  const straightHigh = findStraight(ranks);

  if (straightHigh) {
    if (!isFlush) return { type: HandType.Straight, ranks: [straightHigh] };
    const type = straightHigh === 14 ? HandType.RoyalFlush : HandType.StraightFlush;
    return { type, ranks: [straightHigh] };
  }
  if (most === 4) return { type: HandType.FourOfAKind, ranks };
  if (most === 3 && next === 2) return { type: HandType.FullHouse, ranks };
  if (isFlush) return { type: HandType.Flush, ranks };
  if (most === 3) return { type: HandType.ThreeOfAKind, ranks };
  if (most === 2) return { type: next === 2 ? HandType.TwoPair : HandType.Pair, ranks };
  return { type: HandType.HighCard, ranks };
}

/** The high card of a straight, given different ranks from high to low. */
function findStraight(ranks: number[]): number | undefined {
  if (ranks.length !== 5) return undefined;
  if (ranks[0] - ranks[4] === 4) return ranks[0];
  return ranks.join() === '14,5,4,3,2' ? 5 : undefined; // the ace plays low
}
