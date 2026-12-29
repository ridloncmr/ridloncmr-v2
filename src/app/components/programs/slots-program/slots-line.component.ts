import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { Line } from './slots-reels';
import { glyph } from './slots-symbols';

/** What one symbol won, on the bottom edge of the reels. The element it's in has to be positioned. */
@Component({
  selector: 'app-slots-line',
  imports: [DecimalPipe],
  template: `
    <b [style.color]="color()">{{ glyph() }}</b> x{{ line().reels }},
    @if (way(); as way) {
      way {{ way | number }} of {{ line().ways | number }}:
    } @else {
      {{ line().ways | number }} {{ line().ways === 1 ? 'way' : 'ways' }}:
    }
    <b class="amount">+{{ amount() | number }}</b>
  `,
  styles: `
    :host {
      position: absolute;
      bottom: 0;
      left: 50%;
      padding: 0 1ch;
      background: var(--color-bg);
      white-space: nowrap;
      translate: -50%;
    }

    .amount {
      color: var(--color-success);
    }
  `,
  host: { 'aria-hidden': 'true' }, // the label on the reels says the same
})
export class SlotsLineComponent {
  readonly line = input.required<Line>();
  /** Which of its ways this is, if it isn't all of them. */
  readonly way = input<number>();
  /** In chips. */
  readonly amount = input.required<number>();

  protected readonly glyph = computed(() => glyph(this.line().symbol));
  protected readonly color = computed(() => `var(--color-symbol-${this.line().symbol})`);
}
