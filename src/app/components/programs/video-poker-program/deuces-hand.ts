import { Card, rankPlural } from '../casino/cards';
import { groupByRank, isOneSuit } from '../casino/hands';
import { bestHand, describeHand, HandType, keyRanks } from '../casino/poker';

const DEUCE = 2;
const ACE = 14;

/** The hands that only exist when deuces are wild. A `HandType.RoyalFlush` has no deuces in it. */
export type WildHandType = 'four-deuces' | 'wild-royal' | 'five-of-a-kind';

export interface DeucesHand {
  type: HandType | WildHandType;
  /** The ranks that name it, most important first. */
  ranks: number[];
}

/** The best that five cards can be, with every deuce standing in for whatever helps most. */
export function rankDeuces(cards: readonly Card[]): DeucesHand {
  const naturals = cards.filter(({ rank }) => rank !== DEUCE);
  const wilds = cards.length - naturals.length;
  if (!wilds) return bestHand(cards);
  if (wilds === 4) return { type: 'four-deuces', ranks: [DEUCE] };

  const { ranks, counts } = groupByRank(naturals);
  const most = counts[0] + wilds;
  const isFlush = isOneSuit(naturals);
  const straightHigh = counts[0] === 1 ? findWildStraight(ranks) : undefined;

  if (isFlush && straightHigh === ACE) return { type: 'wild-royal', ranks: [ACE] };
  if (most === 5) return { type: 'five-of-a-kind', ranks };
  if (isFlush && straightHigh) return { type: HandType.StraightFlush, ranks: [straightHigh] };
  if (most === 4) return { type: HandType.FourOfAKind, ranks };
  // Two pairs and a deuce
  if (most === 3 && ranks.length === 2) return { type: HandType.FullHouse, ranks };
  if (isFlush) return { type: HandType.Flush, ranks: [ACE] }; // a deuce is the ace, if nothing else is
  if (straightHigh) return { type: HandType.Straight, ranks: [straightHigh] };
  return { type: most === 3 ? HandType.ThreeOfAKind : HandType.Pair, ranks };
}

export function describeDeuces({ type, ranks }: DeucesHand): string {
  switch (type) {
    case 'four-deuces':
      return 'Four deuces';
    case 'wild-royal':
      return 'Wild royal flush';
    case 'five-of-a-kind':
      return `Five ${rankPlural(ranks[0])}`;
    default:
      return describeHand({ type, ranks });
  }
}

/** Whether a card is part of what makes the hand. Deuces always are. */
export function countsInDeuces({ rank }: Card, cards: readonly Card[]): boolean {
  if (rank === DEUCE) return true;
  const { type, ranks } = rankDeuces(cards);
  if (type === 'four-deuces') return false;
  if (type === 'wild-royal' || type === 'five-of-a-kind') return true;
  return keyRanks({ type, ranks })?.includes(rank) ?? true;
}

/** The highest straight that different ranks fit in, with deuces to fill the gaps. */
function findWildStraight(ranks: number[]): number | undefined {
  for (let high = ACE; high >= 5; high--) {
    const fits = (rank: number) => rank <= high && rank > high - 5;
    // Under a five-high straight, the ace plays low
    if (ranks.every((rank) => fits(rank) || (high === 5 && rank === ACE))) return high;
  }
  return undefined;
}
