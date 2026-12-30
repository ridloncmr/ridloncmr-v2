import { Component, input } from '@angular/core';
import { signed } from './casino-payout';
import { Extra } from './casino-rules';
import { SwipeAwayDirective } from './swipe-away.directive';

/**
 * How the last hand went, in a toast at the top. Under the table it would push everything around. Click it
 * or swipe it away. The content takes its place under the table.
 */
@Component({
  selector: 'app-casino-result',
  imports: [SwipeAwayDirective],
  template: `
    <div
      class="outcome"
      [class.won]="total() > 0"
      [class.lost]="total() < 0"
      appSwipeAway
    >
      <div class="headline">{{ headline() }}</div>
      <div class="payouts">
        <span>{{ payouts() }}</span>
        @for (extra of extras(); track extra.name) {
          <span [style.color]="extra.color">{{ extra.name }} {{ extra.label }} {{ signed(extra.amount) }}</span>
        }
      </div>
      <button type="button" aria-label="Dismiss">x</button>
    </div>
    <ng-content />
  `,
  styleUrl: './casino-result.component.scss',
})
export class CasinoResultComponent {
  readonly headline = input.required<string>();
  readonly payouts = input.required<string>();
  /** What the casino did on top of that. */
  readonly extras = input<readonly Extra[]>([]);
  /** Chips won or lost, for the color. */
  readonly total = input.required<number>();

  protected readonly signed = signed;
}
