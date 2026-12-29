import { Card, rankName, rankPlural } from './cards';
import { compareHands, groupByRank, isOneSuit, RankedHand } from './hands';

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
  return rankHand(bestFive(cards));
}

/** The cards that make the best hand. If it can be made in different ways, the last cards come first. */
export function bestFive(cards: readonly Card[]): readonly Card[] {
  if (cards.length <= 5) return cards;
  // Leave out one card at a time until five are left
  return cards
    .map((_, index) => bestFive(cards.filter((_, other) => other !== index)))
    .reduce((best, five) => (compareHands(rankHand(five), rankHand(best)) > 0 ? five : best));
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

/** The ranks that make a hand what it is, without the kickers. Nothing if it takes all five cards. */
export function keyRanks({ type, ranks }: Hand): number[] | undefined {
  switch (type) {
    case HandType.HighCard:
    case HandType.Pair:
    case HandType.ThreeOfAKind:
    case HandType.FourOfAKind:
      return ranks.slice(0, 1);
    case HandType.TwoPair:
      return ranks.slice(0, 2);
    default:
      return undefined;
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
