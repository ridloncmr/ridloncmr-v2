import { Component, ElementRef, inject, input, signal } from '@angular/core';
import { ActivePerk } from './casino-seat';

/**
 * The perks in effect, by name. Hovering, focusing or tapping one says what it does and what it's
 * waiting for. The tooltip is as wide as the nearest positioned parent allows.
 */
@Component({
  selector: 'app-casino-perks',
  template: `
    @for (perk of perks(); track perk.name) {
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
        {{ perk.name }}{{ perk.left ? ' x' + perk.left : '' }}
      </button>
      @if (open() === perk.name) {
        <div id="perk-tooltip" role="tooltip" [class.below]="isBelow()" [style.border-color]="perk.color">
          <b [style.color]="perk.color">Waiting for: {{ perk.status }}</b>
          <div>{{ perk.text }}</div>
        </div>
      }
    }
  `,
  styleUrl: './casino-perks.component.scss',
  host: { '(document:click)': 'closeOutside($event)' },
})
export class CasinoPerksComponent {
  readonly perks = input.required<readonly ActivePerk[]>();
  /** Opens the tooltip under the names, where there's no room over them. */
  readonly isBelow = input(false);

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
