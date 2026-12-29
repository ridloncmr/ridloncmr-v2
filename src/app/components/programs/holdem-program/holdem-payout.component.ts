import { Component, computed, input } from '@angular/core';
import { Payout, signed } from './holdem-payout';

/** The numbers that pop up over the bets and smash together into the total. */
@Component({
  selector: 'app-holdem-payout',
  template: `
    @for (sum of sums(); track sum.amount) {
      <span
        class="chip sum"
        [class.gain]="sum.amount > 0"
        [class.loss]="sum.amount < 0"
        [class.leaving]="payout().stage === 'bank'"
        >{{ sum.text }}</span
      >
    }
    @for (chip of chips(); track chip.bet) {
      <span
        [class]="'chip on-' + chip.bet"
        [class.gain]="chip.amount > 0"
        [class.loss]="chip.amount < 0"
        [class.leaving]="chip.leaving"
        [style.--order]="chip.order"
        >{{ chip.text }}</span
      >
    }
  `,
  styleUrl: './holdem-payout.component.scss',
  host: {
    '[style.--lift.px]': 'payout().lift',
    '[style.--bank-x.px]': 'payout().bankX',
    '[style.--bank-y.px]': 'payout().bankY',
  },
})
export class HoldemPayoutComponent {
  readonly payout = input.required<Payout>();

  private readonly landed = computed(() => ['total', 'bank'].includes(this.payout().stage));

  /** The bets still on their way to the middle. */
  protected readonly chips = computed(() => {
    const { stage, chips } = this.payout();
    if (this.landed()) return [];
    const merged = stage === 'subtotal' || stage === 'clash';
    return chips
      .map((chip, order) => ({
        ...chip,
        order,
        text: chip.amount ? signed(chip.amount) : 'push',
        leaving: stage === (chip.opposed ? 'clash' : 'smash'),
      }))
      .filter(({ opposed }) => opposed || !merged);
  });

  /** What has landed in the middle, if anything has. A list, so a new amount slams in again. */
  protected readonly sums = computed(() => {
    const { stage, subtotal, total } = this.payout();
    if (stage === 'pop' || stage === 'smash') return [];
    const amount = this.landed() ? total : subtotal;
    return [{ amount, text: amount ? signed(amount) : 'even' }];
  });
}
