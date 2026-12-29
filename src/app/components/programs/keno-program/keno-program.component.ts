import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, signal, untracked } from '@angular/core';
import { BaseProgramComponent } from '../base-program.component';
import { CasinoPayoutComponent } from '../casino/casino-payout.component';
import { Action, betAction, HandResult, maxAction } from '../casino/casino-rules';
import { CasinoSession } from '../casino/casino-session';
import { CasinoShellComponent } from '../casino/casino-shell.component';
import { LowerBetDirective } from '../casino/lower-bet.directive';
import * as keno from './keno-game';
import { ALL_PAYS, HELP, HOUSE_SCORES, payTable, STEPS, times, TOP_PRIZES } from './keno-rules';
import { DrawnBall, KenoTubeComponent, RollingBall } from './keno-tube.component';

/** How many steps a ball takes down the tube, which is also how many are in there at once. */
const TUBE_STEPS = 4;
const LAST_STEP = keno.BALLS + TUBE_STEPS;
/** In milliseconds. One ball lands on every step. */
const STEP_TIME = 270;
/** For the last few balls, when one more hit would pay well. */
const SUSPENSE_TIME = 700;
const SUSPENSE_BALLS = 3;
/** What it has to pay to be worth the wait, times the wager. */
const SUSPENSE_PRIZE = 10;
/** After the last ball, before the payout. */
const FINAL_PAUSE = 400;
/** How long the wager shows as it's taken. The stylesheet hides it just before that. */
const COST_TIME = 900;

const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

@Component({
  selector: 'app-keno-program',
  imports: [CasinoPayoutComponent, CasinoShellComponent, DecimalPipe, KenoTubeComponent, LowerBetDirective],
  templateUrl: './keno-program.component.html',
  styleUrl: './keno-program.component.scss',
})
export class KenoProgramComponent extends BaseProgramComponent {
  protected readonly session: CasinoSession<keno.Game> = new CasinoSession(
    {
      title: 'KENO',
      steps: STEPS,
      help: HELP,
      payTable: TOP_PRIZES,
      fullPayTable: ALL_PAYS,
      livePayTable: ({ picks, drawn }) =>
        picks.length ? payTable(picks.length, drawn.length ? this.hits() : undefined) : undefined,
      storageKey: 'keno',
      houseScores: HOUSE_SCORES,
      handName: 'draw',
      newGame: keno.newGame,
      nextRun: keno.nextRun,
      extra: keno.toSave,
      isBetting: ({ phase }) => phase === 'betting',
      isBroke: keno.isBroke,
      hint: (game) => this.describeNextStep(game),
      actions: (game) => this.actions(game),
      result: describeResult,
    },
    () => this.exitProgram(),
  );
  protected readonly game = this.session.game;
  private readonly isDrawing = computed(() => this.game().phase === 'drawing');

  /** How far along the draw is. Every ball in the tube moves once per step. */
  private readonly step = signal(0);
  /** The numbers that are out so far, in order. */
  private readonly shown = computed(() => {
    const { drawn } = this.game();
    return this.isDrawing() ? drawn.slice(0, Math.max(0, this.step() - TUBE_STEPS)) : drawn;
  });
  protected readonly hits = computed(() => keno.countHits(this.game().picks, this.shown()));
  protected readonly pays = computed(() =>
    times(keno.payFor(this.game().picks.length, this.hits())),
  );
  /** What one more hit would pay, if that's worth slowing down for. */
  private readonly suspense = computed(() => {
    const left = keno.BALLS - this.shown().length;
    if (!this.isDrawing() || !left || left > SUSPENSE_BALLS) return 0;
    const next = keno.payFor(this.game().picks.length, this.hits() + 1);
    return next >= SUSPENSE_PRIZE ? next : 0;
  });
  protected readonly stepTime = computed(() => (this.suspense() ? SUSPENSE_TIME : STEP_TIME));

  protected readonly rolling = computed((): RollingBall[] => {
    if (!this.isDrawing()) return [];
    const step = this.step();
    return Array.from({ length: keno.BALLS }, (_, id) => ({
      id,
      progress: (step - id) / TUBE_STEPS,
    })).filter(({ progress }) => progress >= 0 && progress <= 1);
  });
  protected readonly latest = computed((): DrawnBall[] => {
    const { picks } = this.game();
    return this.shown().slice(-1).map((number) => ({ number, isHit: picks.includes(number) }));
  });

  protected readonly cells = computed(() => {
    const { picks, result } = this.game();
    const shown = new Set(this.shown());
    return Array.from({ length: keno.NUMBERS }, (_, i) => {
      const number = i + 1;
      const isPicked = picks.includes(number);
      const isDrawn = shown.has(number);
      return {
        number,
        isPicked,
        isDrawn,
        isHit: isPicked && isDrawn,
        /** Picked, but it never came. */
        isCracked: isPicked && !isDrawn && !!result,
        label: `${number}${isDrawn ? (isPicked ? ', hit' : ', drawn') : ''}`,
      };
    });
  });
  protected readonly maxPicks = keno.MAX_PICKS;
  protected readonly isFull = computed(() => this.game().picks.length === keno.MAX_PICKS);
  /** The one number that Tab stops at. The arrow keys move it. */
  protected readonly focused = signal(1);

  /** The wager that was just taken, on its way off the screen. */
  protected readonly cost = signal<{ draw: number; amount: number } | undefined>(undefined);

  protected readonly raiseWager = () => this.session.update(keno.raiseWager(this.game()));
  protected readonly lowerWager = () => this.session.update(keno.lowerWager(this.game()));

  constructor() {
    super();
    effect((onCleanup) => {
      if (!this.cost()) return;
      const timer = setTimeout(() => this.cost.set(undefined), COST_TIME);
      onCleanup(() => clearTimeout(timer));
    });
    // Rolls the balls. It waits while you're asked something, or away from the table.
    effect((onCleanup) => {
      if (!this.session.playing() || !this.isDrawing()) return;
      const step = this.step();
      const isDone = step >= LAST_STEP;
      const timer = setTimeout(
        () => (isDone || prefersReducedMotion() ? this.settle() : this.step.set(step + 1)),
        isDone ? FINAL_PAUSE : this.stepTime(),
      );
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected toggle(number: number): void {
    this.focused.set(number);
    if (this.session.canSetBets()) this.session.update(keno.togglePick(this.game(), number));
  }

  protected moveFocus(event: KeyboardEvent): void {
    if (!ARROWS.includes(event.key)) return;
    event.preventDefault(); // or the page scrolls
    const board = event.currentTarget as HTMLElement;
    const columns = getComputedStyle(board).gridTemplateColumns.split(' ').length;
    const move = [-1, 1, -columns, columns][ARROWS.indexOf(event.key)];
    const next = this.focused() + move;
    if (next < 1 || next > keno.NUMBERS) return;
    this.focused.set(next);
    board.querySelectorAll<HTMLElement>('.cell')[next - 1].focus();
  }

  private actions(game: keno.Game): Action[] {
    const isDrawing = game.phase === 'drawing';
    const max = isDrawing ? game : keno.maxWager(game);
    // The same ones all the way through, so they stay put
    return [
      { ...betAction('Wager', game.wager, this.raiseWager, this.lowerWager), disabled: isDrawing },
      {
        key: 'p',
        label: 'Pick any',
        disabled: isDrawing,
        run: () => this.session.update(keno.quickPick(game)),
      },
      maxAction(game.wager, max.wager, () => this.session.update(max)),
      {
        key: 'c',
        label: 'Clear',
        disabled: isDrawing || !game.picks.length,
        run: () => this.session.update(keno.clearPicks(game)),
      },
      {
        key: 'd',
        label: isDrawing ? 'Skip' : 'Draw',
        disabled: !game.picks.length,
        isGuarded: !isDrawing, // skipping a moment too late would bet on another draw
        run: () => (isDrawing ? this.settle() : this.draw()),
      },
    ];
  }

  private draw(): void {
    const { wager } = this.game();
    this.step.set(0); // so the new numbers can't show before the balls start to roll
    this.session.update(keno.draw(this.game()));
    this.cost.set({ draw: this.game().hands, amount: wager });
  }

  /** Shows whatever is left, and pays. Only a win gets a show, since the wager is already gone. */
  private settle(): void {
    const game = keno.settle(this.game());
    const { won, wager } = game.result!;
    if (won) this.session.finishHand(game, wager, true);
    else this.session.update(game);
  }

  private describeNextStep(game: keno.Game): string {
    const { phase, picks, result } = game;
    if (phase === 'drawing') {
      const prize = this.suspense();
      return prize ? `One more hit pays ${times(prize)}!` : 'Good luck.';
    }
    if (result) {
      const { hits, won } = result;
      const isEven = won === result.wager;
      const paid = isEven ? 'You break even.' : won ? `Paid ${won.toLocaleString('en-US')}.` : 'No win.';
      const next = keno.isBroke(game) ? 'That was your last draw.' : 'Draw again.';
      return `Hit ${hits} of ${picks.length}. ${paid} ${next}`;
    }
    if (keno.isBroke(game)) return 'That was your last draw.';
    if (!picks.length) return `Pick 1 to ${keno.MAX_PICKS} numbers.`;
    if (picks.length === keno.MAX_PICKS) return `That's all ${keno.MAX_PICKS}. Draw when you're ready.`;
    return `${picks.length} picked. Add more, or draw.`;
  }
}

function describeResult({ result }: keno.Game): HandResult | undefined {
  if (!result) return undefined;
  const { wager, hits, won } = result;
  return {
    outcome: won >= 20 * wager ? 'Big win' : 'You win',
    bets: [{ name: `${hits} ${hits === 1 ? 'hit' : 'hits'}`, amount: won }],
    // The wager was taken when the balls started, so this is only what came back. If that's just the
    // wager, it's not a win.
    total: won === wager ? 0 : won,
    lastHand: 'Finished off by twenty ping-pong balls.',
    isQuiet: won <= wager,
  };
}

function prefersReducedMotion(): boolean {
  return !!untracked(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}
