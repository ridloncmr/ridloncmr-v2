import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, computed, input } from '@angular/core';
import { Card, rankLabel, rankName, Suit } from './cards';

/** A card to show, one that's face down, or an empty slot that marks where one will go. */
export type CardSlot = Card | 'hidden' | 'empty';

/**
 * What happened to a hand:
 * - `broken`: every card snaps in half, since it's beyond saving
 * - `pounded`: the cards hit the table once, like a gavel, since it's final
 * - `folded`: the cards flip over and slide away. Pass them as `hidden`.
 * - `revealed`: they flip back
 * - `arriving`: they're dealt one by one. `--first` says how many cards other hands get before it.
 * - `swept`: they leave the table
 */
export type HandEffect = 'broken' | 'pounded' | 'folded' | 'revealed' | 'arriving' | 'swept';

/** In characters. */
const CARD_WIDTH = 5;
/** Enough of a covered card to read its rank. */
const NARROWEST_STEP = 2;

const SUIT_NAMES: Record<Suit, string> = {
  '♠': 'spades',
  '♥': 'hearts',
  '♦': 'diamonds',
  '♣': 'clubs',
};

/** Someone's cards, under their name. */
@Component({
  selector: 'app-casino-hand',
  imports: [NgTemplateOutlet],
  templateUrl: './casino-hand.component.html',
  styleUrl: './casino-hand.component.scss',
  host: { '[class.stacked]': 'stacked()', '[style.--step.ch]': 'step()' },
})
export class CasinoHandComponent {
  readonly name = input.required<string>();
  readonly cards = input.required<readonly CardSlot[]>();
  /** What the cards make, beside the name. */
  readonly description = input('');
  /** Keeps the name above the cards on phones too, for hands that sit side by side. */
  readonly stacked = input(false, { transform: booleanAttribute });
  /** In characters. Cards overlap when there are too many to fit. */
  readonly maxWidth = input(Infinity);
  readonly effect = input<HandEffect>();
  /** Cards from this position on slide in as they're dealt. */
  readonly slidesFrom = input(Infinity);
  /** Cards that were face down flip as they turn over. */
  readonly flips = input(false, { transform: booleanAttribute });
  /** The positions of cards that slide up, to stand out from the rest. */
  readonly raised = input<readonly number[]>([]);
  /** The same, but down. */
  readonly lowered = input<readonly number[]>([]);
  /** Snaps the cards in half like `broken` does, along with any other effect. */
  readonly isCracked = input(false);
  /** The positions of cards that light up, for the ones that matter most. */
  readonly lit = input<readonly number[]>([]);
  /** Turns the last card on its side, like the one you get for doubling. */
  readonly isLastSideways = input(false);

  /** Keeps a card, or lets it go. Makes every card a button, for games that let you choose. */
  readonly toggleHold = input<(position: number) => void>();
  /** Whether you can choose right now. */
  readonly canHold = input(false);
  /** The positions of the cards that are being kept. */
  readonly held = input<readonly number[]>([]);

  protected readonly views = computed(() => this.cards().map(viewCard));
  protected readonly isBroken = computed(() => this.isCracked() || this.effect() === 'broken');
  /** From the edge of one card to the next. */
  protected readonly step = computed(() => {
    const room = (this.maxWidth() - CARD_WIDTH) / Math.max(1, this.cards().length - 1);
    return Math.max(NARROWEST_STEP, Math.min(CARD_WIDTH, Math.floor(room)));
  });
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
