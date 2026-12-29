import { DecimalPipe } from '@angular/common';
import { booleanAttribute, Component, computed, input } from '@angular/core';

/** A place on the table for one bet. The payout finds it by name. Its size is `--spot-size`. */
@Component({
  selector: 'app-casino-spot',
  imports: [DecimalPipe],
  template: `
    @if (raise(); as raise) {
      <button
        type="button"
        class="spot"
        [attr.data-bet]="name()"
        [attr.aria-label]="name() + ' bet, ' + (amount() | number) + '. Raise'"
        [disabled]="disabled()"
        (click)="raise()"
        >{{ amount() | number }}</button
      >
    } @else {
      <span class="spot" [attr.data-bet]="name()">{{ amount() ? (amount() | number) : '' }}</span>
    }
    <span class="name">{{ label() }}</span>
  `,
  styleUrl: './casino-spot.component.scss',
  host: { class: 'bet', '[class.side]': 'isSide()' },
})
export class CasinoSpotComponent {
  readonly name = input.required<string>();
  readonly amount = input.required<number>();
  /** Raises the bet, if clicking the spot does that. Its key is the first letter of the name. */
  readonly raise = input<() => void>();
  readonly disabled = input(false);
  /** Side bets get a diamond, with the name off to the right. */
  readonly isSide = input(false, { transform: booleanAttribute });

  protected readonly label = computed(() => {
    const name = this.name();
    return this.raise() ? `[${name[0]}]${name.slice(1)}` : name;
  });
}
