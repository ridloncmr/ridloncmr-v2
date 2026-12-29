import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { extraTimes, Payout, signed } from './casino-payout';
import { CasinoShellComponent } from './casino-shell.component';

interface Offset {
  x: number;
  y: number;
}

/**
 * The numbers that pop up over the bets and smash together into the total. That happens in the middle
 * of the element it's in, which has to be positioned. Each number finds its spot by name.
 */
@Component({
  selector: 'app-casino-payout',
  template: `
    @for (sum of sums(); track sum.amount) {
      <span
        class="chip sum"
        [class.gain]="sum.amount > 0"
        [class.partial]="payout().isPartial"
        [class.loss]="sum.amount < 0"
        [class.leaving]="payout().stage === 'bank'"
        [style.background]="sum.color"
        >{{ sum.text }}</span
      >
    }
    @for (extra of extra(); track extra.name) {
      <span class="extra" [style.background]="extra.color" [style.--time.ms]="extra.time">
        <span class="extra-name">{{ extra.name }}</span>
        <span class="extra-label">{{ extra.label || extra.amount }}</span>
        @if (extra.label) {
          <span>{{ extra.amount }}</span>
        }
      </span>
    }
    @for (chip of chips(); track chip.name) {
      <span
        class="chip"
        [class.gain]="chip.amount > 0"
        [class.partial]="payout().isPartial"
        [class.loss]="chip.amount < 0"
        [class.leaving]="chip.leaving"
        [style.--order]="chip.order"
        [style.--x.px]="spots()[chip.name]?.x"
        [style.--y.px]="spots()[chip.name]?.y"
        >{{ chip.text }}</span
      >
    }
  `,
  styleUrl: './casino-payout.component.scss',
  host: {
    'aria-hidden': 'true', // the result says the same thing
    '[style.--lift.px]': 'lift()',
    '[style.--bank-x.px]': 'bank().x',
    '[style.--bank-y.px]': 'bank().y',
  },
})
export class CasinoPayoutComponent {
  readonly payout = input.required<Payout>();

  private readonly shell = inject(CasinoShellComponent);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** From the middle to each bet's spot. One that isn't on screen goes just above the middle. */
  protected readonly spots = signal<Partial<Record<string, Offset>>>({});
  /** How far up to move everything, so the buttons under the table don't cover it. */
  protected readonly lift = signal(0);
  /** From where the total lands to the bankroll, or to the buttons if they cover it. */
  protected readonly bank = signal<Offset>({ x: 0, y: 0 });
  private readonly stage = computed(() => this.payout().stage);

  private readonly landed = computed(() => ['total', 'extra', 'bank'].includes(this.payout().stage));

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
    const { stage, subtotal, total, extras, applied, chips } = this.payout();
    if (stage === 'pop' || stage === 'smash') return [];
    const amount = this.landed() ? total : subtotal;
    const text = amount ? signed(amount) : chips.length || applied ? 'even' : 'no win';
    // The color of whatever hit it last
    return [{ amount, text, color: extras[applied - 1]?.color }];
  });

  /** The one that's about to hit the total. */
  protected readonly extra = computed(() => {
    const payout = this.payout();
    if (payout.stage !== 'extra') return [];
    const extra = payout.extras[payout.applied];
    return [{ ...extra, amount: signed(extra.amount), time: extraTimes(payout).hit }];
  });

  constructor() {
    // The buttons change when the hand ends, so measure once they have
    afterNextRender(() => {
      const middle = this.element.getBoundingClientRect();
      const room = 40; // half the height of the biggest total
      this.lift.set(Math.max(0, middle.y + room - this.shell.controlsTop()));

      const names = this.payout().chips.map(({ name }) => name);
      this.spots.set(
        Object.fromEntries(names.map((name) => [name, offset(middle, this.shell.findSpot(name))])),
      );
    });

    effect(() => {
      if (this.stage() !== 'bank') return;
      const from = this.element.getBoundingClientRect();
      const { x, y } = offset(from, this.shell.findBankroll()) ?? { x: 0, y: 0 };
      this.bank.set({ x, y: Math.min(y, this.shell.controlsTop() - from.y) });
    });
  }
}

/** To the middle of an element, unless it's hidden. */
function offset(from: DOMRect, to: Element | null): Offset | undefined {
  const rect = to?.getBoundingClientRect();
  if (!rect?.width) return undefined;
  return { x: rect.x + rect.width / 2 - from.x, y: rect.y + rect.height / 2 - from.y };
}
