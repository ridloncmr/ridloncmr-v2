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
  readonly disabled = input(false);
  /** Side bets get a diamond, with the name off to the right. */
  readonly isSide = input(false, { transform: booleanAttribute });

  protected readonly caption = computed(() => {
    const label = this.label() ?? this.name();
    return this.raise() && label ? `[${label[0]}]${label.slice(1)}` : label;
  });
}
