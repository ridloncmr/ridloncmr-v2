import {
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ActivePerk } from './casino-seat';

/** Such as "Nachos x3", the way it looks here. */
export function perkLabel(perk: ActivePerk): string {
  const tag = perkTag(perk);
  return tag ? `${perk.name} ${tag}` : perk.name;
}

function perkTag({ left, tag }: ActivePerk): string {
  return left ? `x${left}` : (tag ?? '');
}

/** How many share a row, when each has its own column. */
export function slotsPerRow(slots: number): number {
  // Two by two, or three across for anything bigger than that
  return slots === 4 ? 2 : Math.min(3, slots);
}

/** How many of them wrap before they start to scroll, where they aren't in columns. */
const MOST_LOOSE = 7;

/**
 * The perks in effect, by name. Hovering, focusing or tapping one says what it does and what it's
 * waiting for. The tooltip is as wide as the nearest positioned parent allows, and it's outside of the part
 * that scrolls, which would cut it off.
 */
@Component({
  selector: 'app-casino-perks',
  template: `
    <div #list class="list" (scroll)="countHidden()">
      @for (perk of perks(); track perk.name) {
        @if (slots() && !isBoxed() && !$first) {
          <span aria-hidden="true" [class.row-end]="$index % perRow() === 0">|</span>
        }
        <button
          type="button"
          [style.color]="perk.color"
          [style.--order]="$index"
          [class.opens]="!!perk.open"
          [attr.aria-label]="isBoxed() ? label(perk) : null"
          [attr.aria-describedby]="open() === perk.name ? 'perk-tooltip' : null"
          (pointerenter)="hover($event, perk.name)"
          (pointerleave)="hover($event)"
          (focus)="focus($event, perk)"
          (blur)="open.set(undefined)"
          (click)="click(perk)"
        >
          @if (isBoxed()) {
            <span class="icon">{{ perk.icon }}</span>
            @if (tag(perk); as tag) {
              <span class="tag">{{ tag }}</span>
            }
          } @else {
            <span class="name">{{ perk.name }}</span>
            @if (tag(perk); as tag) {
              <span class="tag">&nbsp;{{ tag }}</span>
            }
          }
        </button>
      }
      @for (slot of empty(); track slot) {
        @if (slot && !isBoxed()) {
          <span class="before-empty" aria-hidden="true" [class.row-end]="slot % perRow() === 0">|</span>
        }
        @let isLent = slot >= slots() - lent();
        <span class="empty" [class.lent]="isLent">{{ isLent ? '-lent-' : '-empty-' }}</span>
      }
    </div>
    @if (hidden()) {
      <div class="more" aria-hidden="true">v {{ hidden() }} more</div>
    }
    @if (opened(); as perk) {
      <div id="perk-tooltip" role="tooltip" [class.below]="isBelow()" [style.border-color]="perk.color">
        <!-- The name can be cut off in the row -->
        <b class="title" [style.color]="perk.color">{{ perk.name }}</b>
        <div class="type">{{ perk.type }}</div>
        <div>{{ perk.text }}</div>
        @if (perk.status) {
          <div>Waiting for: {{ perk.status }}</div>
        }
        @if (perk.note) {
          <div>{{ perk.note }}</div>
        }
      </div>
    }
  `,
  styleUrl: './casino-perks.component.scss',
  host: {
    '[class.in-columns]': 'slots()',
    '[class.boxed]': 'isBoxed()',
    '[class.in-rows]': 'slots() > perRow()',
    '[class.crowded]': '!slots() && perks().length > mostLoose',
    '(document:click)': 'closeOutside($event)',
  },
})
export class CasinoPerksComponent {
  readonly perks = input.required<readonly ActivePerk[]>();
  /** Opens the tooltip under the names, where there's no room over them. */
  readonly isBelow = input(false);
  /**
   * Gives each its own column, with this many in all. More than three take a few rows, with `--columns`
   * from the parent. Names that don't fit are cut off, but how many are left always shows.
   */
  readonly slots = input(0);
  /** How many of the empty ones belong to something you'll get back. */
  readonly lent = input(0);
  /** Shows each as an icon in a square box, with its tag under it. The tooltip has the name. */
  readonly isBoxed = input(false);
  protected readonly mostLoose = MOST_LOOSE;
  protected readonly tag = perkTag;
  protected readonly label = perkLabel;
  protected readonly perRow = computed(() => slotsPerRow(this.slots()));
  /** The positions that aren't taken, if there are slots. */
  protected readonly empty = computed(() =>
    Array.from({ length: this.slots() }, (_, i) => i).slice(this.perks().length),
  );

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly open = signal<string | undefined>(undefined);
  protected readonly opened = computed(() => this.perks().find(({ name }) => name === this.open()));

  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  /** How many are further down, if it scrolls. */
  protected readonly hidden = signal(0);

  constructor() {
    afterRenderEffect(() => {
      this.perks();
      this.countHidden();
    });
    // The tests don't have one
    if (typeof ResizeObserver === 'undefined') return;
    // The text shrinks to fit a moment after the list does
    const observer = new ResizeObserver(() => requestAnimationFrame(() => this.countHidden()));
    afterRenderEffect(() => observer.observe(this.list().nativeElement));
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  protected countHidden(): void {
    const list = this.list().nativeElement;
    const bottom = list.getBoundingClientRect().bottom;
    const isBelow = (button: Element) => {
      const { top, height } = button.getBoundingClientRect();
      return top + height / 2 > bottom;
    };
    const canScroll = list.scrollHeight > list.clientHeight + 1;
    this.hidden.set(canScroll ? [...list.querySelectorAll('button')].filter(isBelow).length : 0);
  }

  /** One that does something when you click it only explains itself to the keyboard, or it'd be in the way after. */
  protected focus({ target }: Event, perk: ActivePerk): void {
    if (!perk.open || (target as Element).matches(':focus-visible')) this.open.set(perk.name);
  }

  protected click(perk: ActivePerk): void {
    this.open.set(perk.open ? undefined : perk.name);
    perk.open?.();
  }

  /** Only for a mouse. A finger leaves as soon as it lifts, so tapping goes by the click. */
  protected hover({ pointerType }: PointerEvent, name?: string): void {
    if (pointerType === 'mouse') this.open.set(name);
  }

  // Not every phone takes the focus off a button when you tap somewhere else
  protected closeOutside({ target }: Event): void {
    if (!this.element.contains(target as Node)) this.open.set(undefined);
  }
}
