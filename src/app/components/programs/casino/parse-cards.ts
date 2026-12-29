import { Card, Suit } from './cards';

const SUITS: Record<string, Suit> = { s: '♠', h: '♥', d: '♦', c: '♣' };

/** For tests: 'As Td 9c' is the ace of spades, ten of diamonds and nine of clubs. */
export function parseCards(text: string): Card[] {
  return text
    .split(' ')
    .map((card) => ({ rank: '23456789TJQKA'.indexOf(card[0]) + 2, suit: SUITS[card[1]] }));
}
