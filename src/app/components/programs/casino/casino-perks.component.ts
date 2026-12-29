import { Component, computed, ElementRef, inject, input, signal } from '@angular/core';
import { ActivePerk } from './casino-seat';

/** Such as "Nachos x3", the way it looks here. */
export function perkLabel({ name, left }: ActivePerk): string {
  return left ? `${name} x${left}` : name;
}

/**
 * The perks in effect, by name. Hovering, focusing or tapping one says what it does and what it's
 * waiting for. The tooltip is as wide as the nearest positioned parent allows.
 */
@Component({
  selector: 'app-casino-perks',
  template: `
    @for (perk of perks(); track perk.name) {
      @if (slots() && !$first) {
        <span aria-hidden="true">|</span>
      }
      <button
        type="button"
        [style.color]="perk.color"
        [style.--order]="$index"
        [attr.aria-describedby]="open() === perk.name ? 'perk-tooltip' : null"
        (pointerenter)="hover($event, perk.name)"
        (pointerleave)="hover($event)"
        (focus)="open.set(perk.name)"
        (blur)="open.set(undefined)"
        (click)="open.set(perk.name)"
      >
        <span class="name">{{ perk.name }}</span>
        @if (perk.left) {
          <span>&nbsp;x{{ perk.left }}</span>
        }
      </button>
      @if (open() === perk.name) {
        <div id="perk-tooltip" role="tooltip" [class.below]="isBelow()" [style.border-color]="perk.color">
          <!-- The name can be cut off in the row -->
          <b class="title" [style.color]="perk.color">{{ perk.name }}</b>
          <div>Waiting for: {{ perk.status }}</div>
          <div>{{ perk.text }}</div>
        </div>
      }
    }
    @for (slot of empty(); track slot) {
      @if (slot) {
        <span aria-hidden="true">|</span>
      }
      <span class="empty">-empty-</span>
    }
  `,
  styleUrl: './casino-perks.component.scss',
  host: { '[class.one-row]': 'slots()', '(document:click)': 'closeOutside($event)' },
})
export class CasinoPerksComponent {
  readonly perks = input.required<readonly ActivePerk[]>();
  /** Opens the tooltip under the names, where there's no room over them. */
  readonly isBelow = input(false);
  /**
   * Gives each its own column in a single row, with this many in all. Names that don't fit are cut off,
   * but how many are left always shows.
   */
  readonly slots = input(0);
  /** The positions that aren't taken, if there are slots. */
  protected readonly empty = computed(() =>
    Array.from({ length: this.slots() }, (_, i) => i).slice(this.perks().length),
  );

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly open = signal<string | undefined>(undefined);

  /** Only for a mouse. A finger leaves as soon as it lifts, so tapping goes by the click. */
  protected hover({ pointerType }: PointerEvent, name?: string): void {
    if (pointerType === 'mouse') this.open.set(name);
  }

  // Not every phone takes the focus off a button when you tap somewhere else
  protected closeOutside({ target }: Event): void {
    if (!this.element.contains(target as Node)) this.open.set(undefined);
  }
}
