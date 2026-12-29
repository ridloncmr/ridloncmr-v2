import { Card, rankName, rankPlural } from '../casino/cards';
import { compareHands, groupByRank, isOneSuit, RankedHand } from '../casino/hands';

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

export type Hand = RankedHand<HandType>;

/** The best hand of up to five cards. With fewer than five there are no straights or flushes. */
export function bestHand(cards: readonly Card[]): Hand {
  if (cards.length <= 5) return rankHand(cards);
  // Leave out one card at a time until five are left
  return cards
    .map((_, index) => bestHand(cards.filter((_, other) => other !== index)))
    .reduce((best, hand) => (compareHands(hand, best) > 0 ? hand : best));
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
  const { ranks, counts } = groupByRank(cards);
  const [most, next] = counts;
  const isFlush = cards.length === 5 && isOneSuit(cards);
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
