import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
} from '@angular/core';
import { CasinoBonusesComponent } from './casino-bonuses.component';
import { CasinoBustedComponent } from './casino-busted.component';
import { CasinoLeaderboardComponent } from './casino-leaderboard.component';
import { signed } from './casino-payout';
import { CasinoResultComponent } from './casino-result.component';
import { Action, CasinoGame, STARTING_CHIPS } from './casino-rules';
import { CasinoSession } from './casino-session';
import { LowerBetDirective } from './lower-bet.directive';

/** How long clicks do nothing after a step, so a double tap on Check can't hit Fold. */
const DOUBLE_TAP_TIME = 350;

/**
 * Everything around a casino game: its title, buttons, menu, help, and the screens before and after a
 * run. The game's own content goes on the table, in two columns on wide screens: cards, then bets.
 */
@Component({
  selector: 'app-casino-shell',
  imports: [
    CasinoBonusesComponent,
    CasinoBustedComponent,
    CasinoLeaderboardComponent,
    CasinoResultComponent,
    DecimalPipe,
    LowerBetDirective,
    NgTemplateOutlet,
  ],
  templateUrl: './casino-shell.component.html',
  styleUrl: './casino-shell.component.scss',
  host: { '(document:keydown)': 'handleKey($event)' },
})
export class CasinoShellComponent<Game extends CasinoGame = CasinoGame> {
  readonly session = input.required<CasinoSession<Game>>();

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private lastStep = -Infinity;

  protected readonly startingChips = STARTING_CHIPS;
  protected readonly rules = computed(() => this.session().rules);
  protected readonly payTable = computed(() => {
    const { inRun, game } = this.session();
    const { payTable, livePayTable } = this.rules();
    return (inRun() && livePayTable?.(game())) || payTable;
  });
  protected readonly buttons = computed(() =>
    this.session()
      .actions()
      .filter(({ isKeyOnly }) => !isKeyOnly),
  );
  /** The buttons beside the cards on wide screens. The rest of the time they're under the table. */
  protected readonly tableButtons = computed(() => {
    return this.session().playing() ? this.buttons().filter(({ hasSpot }) => !hasSpot) : [];
  });
  protected readonly result = computed(() => {
    const result = this.session().result();
    if (!result || result.isQuiet) return undefined;
    const { outcome, bets, total } = result;
    return {
      total,
      headline: `${outcome}. ${total ? `${signed(total)} chips.` : 'You break even.'}`,
      // A bet and its result stay on the same line
      payouts: bets
        .map(({ name, amount }) => `${name} ${signed(amount)}`.replaceAll(' ', '\u00A0'))
        .join('  '),
    };
  });

  constructor() {
    const injector = inject(Injector);
    // Panels open under the table, which can fill the screen
    effect(() => {
      if (!this.session().panel()) return;
      afterNextRender(() => this.element.querySelector('.panel')?.scrollIntoView?.(), { injector });
    });
  }

  /** Where the payout has to stop, since the buttons can cover the table on phones. */
  controlsTop(): number {
    return this.element.querySelector('.controls')!.getBoundingClientRect().top;
  }

  findBankroll(): Element | null {
    return this.element.querySelector('.bankroll');
  }

  findSpot(bet: string): Element | null {
    return this.element.querySelector(`[data-bet="${bet}"]`);
  }

  protected handleKey(event: KeyboardEvent): void {
    const { target } = event;
    if (target instanceof HTMLInputElement && target.type !== 'range') return; // typing a name
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    const { actions, menu } = this.session();
    const action = [...actions(), ...menu()].find((action) => action.key === key);
    if (action && !action.disabled) action.run();
  }

  protected click(action: Action): void {
    const now = performance.now();
    if (now - this.lastStep < DOUBLE_TAP_TIME) return;
    if (!action.hasSpot) this.lastStep = now; // bets go up a click at a time, as fast as you like
    action.run();
  }

  /** `[D]eal`, or `[4] Play 4x` when the label doesn't start with its key. */
  protected buttonText({ key, label }: Action): string {
    if (!key) return label;
    const upperKey = key.toUpperCase();
    return `[${upperKey}]${label.startsWith(upperKey) ? label.slice(1) : ` ${label}`}`;
  }
}
