import { Component, computed, input } from '@angular/core';
import { Card, rankLabel, rankName, Suit } from './cards';

/** A card to show, one that's face down, or an empty slot that marks where one will go. */
export type CardSlot = Card | 'hidden' | 'empty';

const SUIT_NAMES: Record<Suit, string> = {
  '♠': 'spades',
  '♥': 'hearts',
  '♦': 'diamonds',
  '♣': 'clubs',
};

/** Someone's cards, under their name. */
@Component({
  selector: 'app-casino-hand',
  templateUrl: './casino-hand.component.html',
  styleUrl: './casino-hand.component.scss',
})
export class CasinoHandComponent {
  readonly name = input.required<string>();
  readonly cards = input.required<readonly CardSlot[]>();
  /** What the cards make, beside the name. */
  readonly description = input('');

  protected readonly views = computed(() => this.cards().map(viewCard));
}

export function emptySlots(count: number): CardSlot[] {
  return Array<CardSlot>(count).fill('empty');
}

function viewCard(card: CardSlot) {
  if (card === 'hidden') return { label: 'face down', rank: '', suit: '', className: '' };
  if (card === 'empty') return { label: 'no card yet', rank: '', suit: '', className: 'empty' };
  const suitName = SUIT_NAMES[card.suit];
  return {
    label: `${rankName(card.rank)} of ${suitName}`,
    rank: rankLabel(card.rank),
    suit: card.suit + '\uFE0E', // keeps phones from drawing it as an emoji
    className: suitName, // each suit has its own color
  };
}
