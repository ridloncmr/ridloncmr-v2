import { Card } from '../casino/cards';

const ACE = 14;

/** Aces count as 11 until that would go over 21. The total is soft while one still does. */
export function handValue(cards: readonly Card[]): { total: number; isSoft: boolean } {
  let total = cards.reduce((sum, card) => sum + cardValue(card), 0);
  let highAces = cards.filter(({ rank }) => rank === ACE).length;
  while (total > 21 && highAces) {
    total -= 10;
    highAces--;
  }
  return { total, isSoft: highAces > 0 };
}

export function cardValue({ rank }: Card): number {
  return rank === ACE ? 11 : Math.min(rank, 10);
}

export function isAce({ rank }: Card): boolean {
  return rank === ACE;
}

export function isBust(cards: readonly Card[]): boolean {
  return handValue(cards).total > 21;
}

/** 21 with two cards. It isn't a blackjack when it comes from a split, which this can't tell. */
export function isTwoCard21(cards: readonly Card[]): boolean {
  return cards.length === 2 && handValue(cards).total === 21;
}
