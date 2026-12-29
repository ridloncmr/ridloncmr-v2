import { Component, input, signal } from '@angular/core';
import { signed } from './casino-payout';
import { Extra } from './casino-rules';

/** How far to drag the toast before letting go dismisses it, in pixels. */
const SWIPE_DISTANCE = 40;

/**
 * How the last hand went. It sits under the table where there's room. On phones and in short windows
 * that would push the table around, so it's a toast at the top instead: click it or swipe it away.
 * The content takes its place under the table.
 */
@Component({
  selector: 'app-casino-result',
  template: `
    <div
      class="outcome"
      [class.won]="total() > 0"
      [class.lost]="total() < 0"
      [class.dragging]="!!start()"
      [class.dismissed]="dismissed()"
      [style.--x.px]="drag().x"
      [style.--y.px]="drag().y"
      (click)="dismissed.set(true)"
      (pointerdown)="grab($event)"
      (pointermove)="move($event)"
      (pointerup)="release()"
      (pointercancel)="reset()"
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
    <div class="instead"><ng-content /></div>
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
  /** Only hides the toast. */
  protected readonly dismissed = signal(false);
  protected readonly start = signal<{ x: number; y: number } | undefined>(undefined);
  protected readonly drag = signal({ x: 0, y: 0 });

  protected grab({ clientX, clientY }: PointerEvent): void {
    this.start.set({ x: clientX, y: clientY });
  }

  protected move({ clientX, clientY }: PointerEvent): void {
    const start = this.start();
    // There's nowhere to swipe it down to
    if (start) this.drag.set({ x: clientX - start.x, y: Math.min(0, clientY - start.y) });
  }

  protected release(): void {
    const { x, y } = this.drag();
    if (Math.hypot(x, y) < SWIPE_DISTANCE) return this.reset();
    this.start.set(undefined);
    this.drag.set({ x: x * 4, y: y * 4 }); // keeps going the way it was thrown
    this.dismissed.set(true);
  }

  protected reset(): void {
    this.start.set(undefined);
    this.drag.set({ x: 0, y: 0 });
  }
}
