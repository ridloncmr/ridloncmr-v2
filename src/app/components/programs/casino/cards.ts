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

export function shuffledDeck(decks = 1): Card[] {
  const deck = Array.from({ length: decks }, () =>
    SUITS.flatMap((suit) => RANK_NAMES.map((_, index) => ({ rank: index + 2, suit }))),
  ).flat();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** Whether something from storage is a real card. */
export function isCard(value: unknown): value is Card {
  const { rank, suit } = (value ?? {}) as Partial<Card>;
  return Number.isInteger(rank) && rank! >= 2 && rank! <= 14 && SUITS.includes(suit!);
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
