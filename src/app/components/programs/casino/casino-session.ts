import { computed, DestroyRef, inject, signal, WritableSignal } from '@angular/core';
import { EndedRun } from './casino-busted.component';
import { BankedRun } from './casino-leaderboard.component';
import { Payout, payoutTimeline, startPayout } from './casino-payout';
import { Action, CasinoGame, CasinoRules, STARTING_CHIPS } from './casino-rules';
import { addScore, leaderboard, load, save, Score } from './casino-storage';

const BROKE_MESSAGES = [
  'The house thanks you for your generous donation.',
  'Have you considered a career in web development?',
  "The dealer is putting you down as a dependent on this year's taxes.",
  'Your chips are in a better place now. Our place.',
  'sudo can give you root access. It cannot give you luck.',
];

/** How long the table takes to switch off. Matches the stylesheet. */
const CLOSING_TIME = 450;

/**
 * Someone playing a casino game: their chips, their scores, and which screen they're on. A run lasts
 * from the first chips until you go broke, start over, or bank what you have as your score.
 *
 * Create it along with the component for the game, and give it to an `app-casino-shell`.
 */
export class CasinoSession<Game extends CasinoGame> {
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
  private payoutTimers: ReturnType<typeof setTimeout>[] = [];
  readonly bankroll = computed(() => this.payout()?.bankroll ?? this.game().chips);

  /** Whether there's a run on the table. */
  readonly inRun = computed(() => this.started() && !this.ended() && !this.banked());
  /** Whether the table is taking bets or playing a hand, with nothing in the way. */
  readonly playing = computed(() => this.inRun() && !this.closing() && !this.confirming());
  readonly canSetBets = computed(
    () =>
      this.playing() && this.rules.isBetting(this.game()) && !this.rules.isBroke(this.game()),
  );
  /** While your score is on its way to the board, the keys are for your name. */
  private readonly banking = computed(
    () => this.closing() || (!!this.banked() && !this.boardDone()),
  );
  readonly hint = computed(() => this.rules.hint(this.game()));
  readonly result = computed(() => this.rules.result(this.game()));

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
    const { chips, peak, hands, shoe, extra, scores, name } = load(rules.storageKey);
    this.game = signal(rules.newGame(chips, peak, hands, shoe, extra));
    this.handName = rules.handName ?? 'hand';
    this.scores = signal(scores);
    this.name = name;

    inject(DestroyRef).onDestroy(() => this.stopPayout());
    // The page closed after the last hand of a run, or in the middle of it
    if (rules.isBroke(this.game())) this.goBroke();
  }

  /** Moves the game along. Anything you do next cuts the payout short. */
  update(game: Game): void {
    this.stopPayout();
    this.game.set(game);
    this.save();
  }

  /**
   * Ends a hand and plays its payout. The stake is what the main bet was, to tell a big win from a
   * small one. Leave out the adding up if the game has already done that.
   */
  finishHand(game: Game, stake: number, isCounted = false): void {
    this.update(game);
    const payout = startPayout(this.rules.result(game)!, stake, game.chips, isCounted);

    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.payout.set({ ...payout, stage: 'total', bankroll: game.chips });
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
          this.payout.update((payout) => payout && { ...payout, stage });
        }, time),
      ),
      // The bankroll counts up or down as the total reaches it
      ...Array.from({ length: ticks }, (_, i) =>
        setTimeout(
          () => {
            const left = Math.round(payout.total * (1 - (i + 1) / ticks));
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

  private save(game = this.game()): void {
    const records = { scores: this.scores(), name: this.name };
    save(this.rules.storageKey, game, records, this.rules.extra?.(game));
  }

  private goBroke(): void {
    const { peak, hands } = this.game();
    const message = BROKE_MESSAGES[Math.floor(Math.random() * BROKE_MESSAGES.length)];
    // Nothing to say about the last hand if the page closed before the run was over
    const lastHand = this.result()?.lastHand ?? '';
    this.ended.set({ peak, hands, handName: this.handName, message, lastHand });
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
    const { chips, hands } = this.game();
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
        this.banked.set({ score, board, place, handName: this.handName });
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

  private freshGame(): Game {
    return this.rules.nextRun?.(this.game()) ?? this.rules.newGame(STARTING_CHIPS);
  }
}
