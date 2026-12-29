export type Suit = '♠' | '♥' | '♦' | '♣';

export interface Card {
  /** 2 to 14, where 11 to 14 are jack, queen, king and ace. */
  rank: number;
  suit: Suit;
}

const SUITS: Suit[] = ['♠', '♥', '♦', '♣'];
const RANK_NAMES = [
  'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight',
  'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace',
];

export function shuffledDeck(): Card[] {
  const deck = SUITS.flatMap((suit) => RANK_NAMES.map((_, index) => ({ rank: index + 2, suit })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function rankLabel(rank: number): string {
  return { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[rank] ?? String(rank);
}

export function rankName(rank: number): string {
  return RANK_NAMES[rank - 2];
}

export function rankPlural(rank: number): string {
  return rankName(rank) + (rank === 6 ? 'es' : 's');
}
