import { Card, rankName, rankPlural } from '../casino/cards';
import { groupByRank, isOneSuit, RankedHand } from '../casino/hands';

/** Hand types from worst to best. With three cards, a straight is rarer than a flush. */
export enum HandType {
  HighCard,
  Pair,
  Flush,
  Straight,
  ThreeOfAKind,
  StraightFlush,
}

export type Hand = RankedHand<HandType>;

export function rankHand(cards: readonly Card[]): Hand {
  const { ranks, counts } = groupByRank(cards);
  if (counts[0] === 3) return { type: HandType.ThreeOfAKind, ranks };
  if (counts[0] === 2) return { type: HandType.Pair, ranks };

  const isFlush = isOneSuit(cards);
  const straightHigh = findStraight(ranks);
  if (straightHigh) {
    return { type: isFlush ? HandType.StraightFlush : HandType.Straight, ranks: [straightHigh] };
  }
  return { type: isFlush ? HandType.Flush : HandType.HighCard, ranks };
}

export function describeHand({ type, ranks: [first] }: Hand): string {
  switch (type) {
    case HandType.HighCard:
      return `${rankName(first)} high`;
    case HandType.Pair:
      return `Pair of ${rankPlural(first)}`;
    case HandType.Flush:
      return `${rankName(first)}-high flush`;
    case HandType.Straight:
      return `${rankName(first)}-high straight`;
    case HandType.ThreeOfAKind:
      return `Three ${rankPlural(first)}`;
    case HandType.StraightFlush:
      return `${rankName(first)}-high straight flush`;
  }
}

/** The high card of a straight, given three different ranks from high to low. */
function findStraight(ranks: number[]): number | undefined {
  if (ranks[0] - ranks[2] === 2) return ranks[0];
  return ranks.join() === '14,3,2' ? 3 : undefined; // the ace plays low
}
