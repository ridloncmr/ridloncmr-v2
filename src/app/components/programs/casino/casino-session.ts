import { computed, DestroyRef, inject, signal, WritableSignal } from '@angular/core';
import { EndedRun } from './casino-busted.component';
import { BankedRun } from './casino-leaderboard.component';
import { SMALLEST_BET } from './bets';
import { applyExtra, Payout, payoutTimeline, startPayout } from './casino-payout';
import { Action, CasinoGame, CasinoRules, Extra, HandResult, STARTING_CHIPS } from './casino-rules';
import { CasinoSeat } from './casino-seat';
import { addRound, NO_STATS, RunStats } from './casino-stats';
import { addScore, leaderboard, load, save, Score } from './casino-storage';

const BROKE_MESSAGES = [
  'The house thanks you for your generous donation.',
  'Have you considered a career in web development?',
  "The dealer is putting you down as a dependent on this year's taxes.",
  'Your chips are in a better place now. Our place.',
  'sudo can give you root access. It cannot give you luck.',
];

export function brokeMessage(): string {
  return BROKE_MESSAGES[Math.floor(Math.random() * BROKE_MESSAGES.length)];
}

/** The first thing to come off the total, in games that took it before the hand. */
const WAGER = { name: 'Wager', label: '', color: 'var(--color-text-subtle)' };

/** How long the table takes to switch off. Matches the stylesheet. */
const CLOSING_TIME = 450;

/**
 * Someone playing a casino game: their chips, their scores, and which screen they're on. A run lasts
 * from the first chips until you go broke, start over, or bank what you have as your score.
 *
 * Create it along with the component for the game, and give it to an `app-casino-shell`.
 *
 * In casino.exe there's a seat, which holds the chips instead. The run belongs to the casino then, so
 * all you can do here is play and leave.
 */
export class CasinoSession<Game extends CasinoGame> {
  readonly seat = inject(CasinoSeat, { optional: true });
  readonly game: WritableSignal<Game>;
  /** Your own. The board mixes them in with the house's. */
  private readonly scores: WritableSignal<Score[]>;
  readonly board = computed(() =>
    leaderboard(this.rules.houseScores, this.scores()).map((score) => ({
      ...score,
      mine: this.scores().includes(score),
    })),
  );
  /** What you last signed a score with. */
  private name: string;

  /** What to call one hand. */
  readonly handName: string;

  /** False on the start screen. */
  readonly started = signal(false);
  /** What it's asking you to confirm. Both end the run. */
  readonly confirming = signal<'restart' | 'bank' | undefined>(undefined);
  /** The run that just ended, while its summary is on screen. */
  readonly ended = signal<EndedRun | undefined>(undefined);
  /** The table is switching off to make way for the leaderboard. */
  readonly closing = signal(false);
  /** The run that was just banked, while the leaderboard is on screen. */
  readonly banked = signal<BankedRun | undefined>(undefined);
  /** Whether the leaderboard has finished its show. */
  readonly boardDone = signal(false);
  readonly panel = signal<'help' | 'scores' | undefined>(undefined);

  /** The payout playing out on the table. It's only for show: the chips have already moved. */
  readonly payout = signal<Payout | undefined>(undefined);
  /** What the casino did to the last hand's total. */
  private readonly extras = signal<Extra[]>([]);
  /** The chips before the hand, to tell what it won or lost. */
  private chipsBefore: number;
  /** How many hands there were when the last one ended. */
  private settledHands: number;
  /** How the run is going. Missing for one that started before these were counted, or if there's a seat. */
  private stats?: RunStats;
  private payoutTimers: ReturnType<typeof setTimeout>[] = [];
  readonly bankroll = computed(() => this.payout()?.bankroll ?? this.game().chips);

  /** Whether there's a run on the table. */
  readonly inRun = computed(() => this.started() && !this.ended() && !this.banked());
  /** Whether the table is taking bets or playing a hand, with nothing in the way. */
  readonly playing = computed(() => this.inRun() && !this.closing() && !this.confirming());
  readonly canSetBets = computed(
    () =>
      this.playing() &&
      !this.seat?.isOver() &&
      !this.seat?.isOnHold() &&
      this.rules.isBetting(this.game()) &&
      !this.rules.isBroke(this.game()),
  );
  /** While your score is on its way to the board, the keys are for your name. */
  private readonly banking = computed(
    () => this.closing() || (!!this.banked() && !this.boardDone()),
  );
  readonly hint = computed(() => {
    const game = this.game();
    if (this.seat && this.rules.isBetting(game)) {
      if (this.seat.isOver()) return 'The vault is empty. You broke the bank!';
      if (this.rules.isBroke(game) && game.chips >= SMALLEST_BET) {
        return "You can't cover the minimum here. Try another table.";
      }
    }
    return this.rules.hint(game);
  });
  readonly result = computed((): HandResult | undefined => {
    const result = this.rules.result(this.game());
    const extras = this.extras();
    if (!result || !extras.length) return result;
    return {
      ...result,
      extras,
      total: result.total + sum(extras),
      // Worth announcing, even if the hand wasn't
      isQuiet: false,
      outcome: result.isQuiet ? describeExtras(extras) : result.outcome,
    };
  });

  /** The main buttons. */
  readonly actions = computed<Action[]>(() => {
    const game = this.game();
    const newGame = { key: 'n', label: 'New game', run: () => this.askToStartOver() };
    if (this.banking()) return [];
    const confirming = this.confirming();
    if (confirming) {
      const run = () => (confirming === 'bank' ? this.bankScore() : this.startOver());
      return [
        { key: 'y', label: 'Yes', run },
        { key: 'n', label: 'No', run: () => this.confirming.set(undefined) },
      ];
    }
    if (this.ended() || this.banked()) return [newGame];
    if (!this.started()) {
      const resume = { key: 'c', label: 'Continue', run: () => this.started.set(true) };
      return game.hands ? [resume, newGame] : [newGame];
    }
    if (this.seat && this.rules.isBetting(game) && (this.seat.isOver() || this.rules.isBroke(game))) {
      return [{ key: 'c', label: 'Continue', run: () => this.leave() }];
    }
    if (this.seat?.isOnHold() && this.rules.isBetting(game)) {
      return this.rules.actions(game).map((action) => ({ ...action, disabled: true }));
    }
    if (this.rules.isBroke(game)) {
      return [{ key: 'c', label: 'Continue', run: () => this.goBroke() }];
    }
    return this.rules.actions(game);
  });
  readonly menu = computed<Action[]>(() => {
    const quit = { key: 'q', label: 'Quit', run: this.quit };
    if (this.banking()) return [quit];
    const game = this.game();
    // The game's own keys come first, such as H for hit rather than help
    const taken = new Set(this.actions().map(({ key }) => key));
    // Only between hands, and only once there's something to show for it
    if (this.seat) {
      const locked = this.seat.locked();
      return [
        { key: 'h', label: 'Help', run: () => this.toggle('help') },
        {
          key: 'l',
          label: locked ? `Leave table (${locked})` : 'Leave table',
          disabled: !!locked || !this.rules.isBetting(game),
          run: () => this.leave(),
        },
      ].map((item) => (taken.has(item.key) ? { ...item, key: '' } : item));
    }
    const canBank = this.rules.isBetting(game) && game.hands > 0 && !this.rules.isBroke(game);
    return [
      ...(this.inRun()
        ? [{ key: 'b', label: 'Bank', disabled: !canBank, run: () => this.confirm('bank') }]
        : []),
      { key: 'h', label: 'Help', run: () => this.toggle('help') },
      { key: 's', label: 'Scores', run: () => this.toggle('scores') },
      ...(this.inRun()
        ? [{ key: 'r', label: 'Restart', run: () => this.askToStartOver() }]
        : []),
      quit,
    ].map((item) => (taken.has(item.key) ? { ...item, key: '' } : item));
  });

  constructor(
    readonly rules: CasinoRules<Game>,
    private readonly quit: () => void,
  ) {
    const saved = this.seat?.open(rules.storageKey);
    const records = load(rules.storageKey);
    const { chips, peak, hands, shoe, extra, chipsBefore } = saved ?? records;
    const { scores, name } = saved ? { scores: [], name: '' } : records;
    this.stats = saved ? undefined : records.stats;
    this.game = signal(rules.newGame(chips, peak, hands, shoe, extra));
    this.handName = rules.handName ?? 'hand';
    this.scores = signal(scores);
    this.name = name;
    // Coming back in the middle of a hand, it still has to be settled
    const isBetting = rules.isBetting(this.game());
    this.chipsBefore = isBetting ? chips : (chipsBefore ?? chips);
    this.settledHands = isBetting ? hands : -1;
    if (this.seat) this.started.set(true);

    this.seat?.seat({
      isBusy: computed(() => !!this.payout() || !this.rules.isBetting(this.game())),
      setChips: (chips) => this.game.update((game) => ({ ...game, chips })),
    });
    inject(DestroyRef).onDestroy(() => {
      this.stopPayout();
      this.seat?.seat(undefined);
    });
    // The page closed after the last hand of a run, or in the middle of it
    if (!this.seat && rules.isBroke(this.game())) this.goBroke();
  }

  /** The button for a new hand with the same bets, if there's still one to be had at this table. */
  redealActions(redeal: () => void): Action[] {
    if (!this.seat?.canRedeal()) return [];
    const run = () => {
      this.seat!.useRedeal();
      redeal();
    };
    return [{ key: 'x', label: 'Redeal', isGuarded: true, run }];
  }

  /** Moves the game along. Anything you do next cuts the payout short. */
  update(game: Game): void {
    const { chips } = this.game();
    // There's nothing to add up in a hand the game didn't make a fuss over
    if (this.apply(game)) {
      this.playPayout(Math.max(SMALLEST_BET, this.chipsBefore - game.chips), chips, true);
    }
  }

  /** Returns whether the casino paid anything on top, which only happens when a hand ends. */
  private apply(game: Game): boolean {
    this.stopPayout();
    const before = this.game();
    if (this.rules.isBetting(before)) this.chipsBefore = before.chips;

    let extras = this.extras();
    let isOver = false;
    if (!this.rules.isBetting(game)) extras = [];
    else if (game.hands !== this.settledHands) {
      isOver = true;
      this.settledHands = game.hands;
      const result = this.rules.result(game);
      const staked = result?.staked ?? this.chipsBefore - before.chips;
      extras =
        this.seat?.finishRound(this.rules.storageKey, {
          chipsBefore: this.chipsBefore,
          chips: game.chips,
          staked,
          isJackpot: !!result?.isJackpot,
        }) ?? [];
      // Without a result it's a new run, not the end of a hand
      if (result && this.stats) {
        this.stats = addRound(this.stats, staked, game.chips - this.chipsBefore);
      }
      if (extras.length) {
        const chips = game.chips + sum(extras);
        const wager = result!.total - (game.chips - this.chipsBefore);
        // Some games count what came back, wager and all. The extras only go by what you won.
        if (wager) extras = [{ ...WAGER, amount: -wager }, ...extras];
        game = { ...game, chips, peak: Math.max(game.peak, chips) };
      }
    }
    this.extras.set(extras);
    this.game.set(game);
    this.save();
    return isOver && extras.length > 0;
  }

  /**
   * Ends a hand and plays its payout. The stake is what the main bet was, to tell a big win from a
   * small one. Leave out the adding up if the game has already done that.
   */
  finishHand(game: Game, stake: number, isCounted = false): void {
    const { chips } = this.game();
    this.apply(game);
    this.playPayout(stake, chips, isCounted);
  }

  /** Counts from the chips that were left while the bets were out, so a loss never looks like a win. */
  private playPayout(stake: number, chipsLeft: number, isCounted: boolean): void {
    const game = this.game();
    const gain = game.chips - chipsLeft;
    const payout = startPayout(this.result()!, stake, chipsLeft, isCounted);

    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      const final = payout.extras.reduce(applyExtra, payout);
      this.payout.set({ ...final, stage: 'total', bankroll: game.chips });
      this.payoutTimers = [setTimeout(() => this.payout.set(undefined), 1500)];
      return;
    }

    this.payout.set(payout);
    const { stages, end } = payoutTimeline(payout);
    const bankStart = stages.at(-1)![1];
    const ticks = 12;
    this.payoutTimers = [
      ...stages.map(([stage, time]) =>
        setTimeout(() => {
          this.payout.update((payout) => {
            if (payout?.stage === 'extra') return applyExtra(payout);
            return payout && { ...payout, stage };
          });
        }, time),
      ),
      // The bankroll counts up as the total reaches it, or down if the last move cost something
      ...Array.from({ length: ticks }, (_, i) =>
        setTimeout(
          () => {
            const left = Math.round(gain * (1 - (i + 1) / ticks));
            this.payout.update((payout) => payout && { ...payout, bankroll: game.chips - left });
          },
          bankStart + 150 + i * 25,
        ),
      ),
      setTimeout(() => this.payout.set(undefined), end),
    ];
  }

  private stopPayout(): void {
    this.payoutTimers.forEach(clearTimeout);
    this.payoutTimers = [];
    this.payout.set(undefined);
  }

  /** Puts your name on the score you just banked. */
  signScore(name: string): void {
    const banked = this.banked();
    if (!banked) return;
    this.name = name;
    this.scores.update((scores) =>
      scores.map((score) => (score === banked.score ? { ...score, name } : score)),
    );
    this.save();
  }

  private toggle(panel: 'help' | 'scores'): void {
    this.panel.update((open) => (open === panel ? undefined : panel));
  }

  /** Gets up from a table in casino.exe. */
  private leave(): void {
    this.stopPayout();
    this.seat?.leave(this.result()?.lastHand);
  }

  private save(game = this.game()): void {
    if (this.seat) {
      this.seat.save(this.rules.storageKey, game, this.chipsBefore, this.rules.extra?.(game));
      return;
    }
    const { stats, chipsBefore } = this;
    const records = { scores: this.scores(), name: this.name, stats, chipsBefore };
    save(this.rules.storageKey, game, records, this.rules.extra?.(game));
  }

  private goBroke(): void {
    const { peak, hands } = this.game();
    const message = brokeMessage();
    // Nothing to say about the last hand if the page closed before the run was over
    const lastHand = this.result()?.lastHand ?? '';
    this.ended.set({ peak, hands, handName: this.handName, message, lastHand, stats: this.stats });
    this.panel.set(undefined);
    this.update(this.freshGame());
  }

  private confirm(what: 'restart' | 'bank'): void {
    this.stopPayout();
    this.confirming.set(what);
  }

  /** Checks first, unless there's nothing to lose. */
  private askToStartOver(): void {
    if (this.game().hands) this.confirm('restart');
    else this.startOver();
  }

  /** Ends the run with the chips in hand as its score, then shows where that lands. */
  private bankScore(): void {
    const { chips, hands, peak } = this.game();
    const { stats } = this;
    const score: Score = { name: this.name, chips, hands };
    const board = leaderboard(this.rules.houseScores, this.scores());
    const { scores, place } = addScore(this.rules.houseScores, this.scores(), score);
    this.scores.set(scores);
    this.save(this.freshGame()); // so leaving now can't lose it, or bank it twice

    this.confirming.set(undefined);
    this.panel.set(undefined);
    this.closing.set(true);
    this.payoutTimers = [
      setTimeout(() => {
        this.update(this.freshGame());
        this.closing.set(false);
        this.boardDone.set(false);
        this.banked.set({ score, board, place, handName: this.handName, peak, stats });
      }, CLOSING_TIME),
    ];
  }

  /** Gives up the current run, if there is one, and deals in with fresh chips. */
  private startOver(): void {
    this.update(this.freshGame());
    this.started.set(true);
    this.confirming.set(undefined);
    this.ended.set(undefined);
    this.banked.set(undefined);
    this.panel.set(undefined);
  }

  /** For the next run, which starts its own stats. */
  private freshGame(): Game {
    this.stats = NO_STATS;
    return this.rules.nextRun?.(this.game()) ?? this.rules.newGame(STARTING_CHIPS);
  }
}

/** For a hand the game had nothing to say about. */
function describeExtras(extras: Extra[]): string {
  const added = sum(extras.filter(({ name }) => name !== WAGER.name));
  return added > 0 ? 'The casino chips in' : added < 0 ? 'The casino takes its share' : 'No win';
}

function sum(bets: { amount: number }[]): number {
  return bets.reduce((total, { amount }) => total + amount, 0);
}
