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
import { CasinoPerksComponent } from './casino-perks.component';
import { CasinoResultComponent } from './casino-result.component';
import { CasinoTrayComponent } from './casino-tray.component';
import { Action, buttonText, CasinoGame, STARTING_CHIPS } from './casino-rules';
import { CasinoSession } from './casino-session';
import { LowerBetDirective } from './lower-bet.directive';

/** How long clicks do nothing after a step, so a double tap on Check can't hit Fold. */
const DOUBLE_TAP_TIME = 350;

/** The same, for a guarded action after its key or button did something else. */
const GUARD_TIME = 350;

interface Meaning {
  meaning: string;
  since: number;
}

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
    CasinoPerksComponent,
    CasinoResultComponent,
    CasinoTrayComponent,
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
  /** What each key does right now, and when it started doing that instead of something else. */
  private meanings = new Map<string, Meaning>();

  protected readonly startingChips = STARTING_CHIPS;
  protected readonly buttonText = buttonText;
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
    const { outcome, bets, total, extras } = result;
    return {
      total,
      extras,
      headline: `${outcome}. ${total ? `${signed(total)} chips.` : 'You break even.'}`,
      // A bet and its result stay on the same line
      payouts: bets
        .map(({ name, amount }) => `${name} ${signed(amount)}`.replaceAll(' ', '\u00A0'))
        .join('  '),
    };
  });

  constructor() {
    const injector = inject(Injector);
    // For when the game moves on by itself
    effect(() => this.updateMeanings());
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
    if (action && !action.disabled && !this.isTooSoon(action)) this.run(action);
  }

  private run(action: Action): void {
    action.run();
    this.updateMeanings(action.key);
  }

  /**
   * Notes which keys do something new. If that's because you pressed another one, you know what you're
   * doing, so there's no need to guard them.
   */
  private updateMeanings(pressed?: string): void {
    const actions = this.session().actions();
    this.meanings = new Map(
      actions.map((action): [string, Meaning] => {
        const { key } = action;
        const meaning = describeMeaning(action);
        const before = this.meanings.get(key);
        if (before?.meaning === meaning) return [key, before];
        const isSurprise = before && (pressed === undefined || pressed === key);
        return [key, { meaning, since: isSurprise ? performance.now() : -Infinity }];
      }),
    );
  }

  /** Whether it's likely a press that was meant for whatever was here a moment ago. */
  private isTooSoon(action: Action): boolean {
    if (!action.isGuarded) return false;
    const known = this.meanings.get(action.key);
    if (!known) return false;
    return (
      known.meaning !== describeMeaning(action) || performance.now() - known.since < GUARD_TIME
    );
  }

  protected click(action: Action): void {
    const now = performance.now();
    if (now - this.lastStep < DOUBLE_TAP_TIME || this.isTooSoon(action)) return;
    if (!action.hasSpot) this.lastStep = now; // bets go up a click at a time, as fast as you like
    this.run(action);
  }
}

/** The label alone can stay the same, such as when Spin goes from stopping the reels to betting. */
function describeMeaning({ label, isGuarded }: Action): string {
  return `${label} ${!!isGuarded}`;
}
