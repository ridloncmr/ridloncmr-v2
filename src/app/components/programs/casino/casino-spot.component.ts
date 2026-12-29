import { DecimalPipe } from '@angular/common';
import { booleanAttribute, Component, computed, input } from '@angular/core';
import { LowerBetDirective } from './lower-bet.directive';

/** A place on the table for one bet. The payout finds it by name. Its size is `--spot-size`. */
@Component({
  selector: 'app-casino-spot',
  imports: [DecimalPipe, LowerBetDirective],
  template: `
    @if (raise(); as raise) {
      <button
        type="button"
        class="spot"
        [attr.data-bet]="name()"
        [attr.aria-label]="name() + ' bet, ' + (amount() | number) + '. Raise'"
        [disabled]="disabled()"
        [appLowerBet]="lower()"
        (click)="raise()"
        >{{ amount() | number }}</button
      >
    } @else {
      <span class="spot" [attr.data-bet]="name()">{{ amount() ? (amount() | number) : '' }}</span>
    }
    <span class="name">{{ caption() }}</span>
  `,
  styleUrl: './casino-spot.component.scss',
  host: { class: 'bet', '[class.side]': 'isSide()' },
})
export class CasinoSpotComponent {
  readonly name = input.required<string>();
  readonly amount = input.required<number>();
  /** Shown in place of the name. */
  readonly label = input<string>();
  /** Raises the bet, if clicking the spot does that. Its key is the first letter of the label. */
  readonly raise = input<() => void>();
  /** Lowers it, by right-clicking or holding the spot. */
  readonly lower = input<() => void>();
  /** For a spot that can be clicked, but shares its key with something else. */
  readonly isKeyless = input(false, { transform: booleanAttribute });
  readonly disabled = input(false);
  /** Side bets get a diamond, with the name off to the right. */
  readonly isSide = input(false, { transform: booleanAttribute });

  protected readonly caption = computed(() => {
    const label = this.label() ?? this.name();
    return this.raise() && label && !this.isKeyless() ? `[${label[0]}]${label.slice(1)}` : label;
  });
}
