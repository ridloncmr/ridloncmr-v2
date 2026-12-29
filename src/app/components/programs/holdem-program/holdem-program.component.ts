import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { BaseProgramComponent } from '../base-program.component';
import { EndedRun, HoldemBustedComponent } from './holdem-busted.component';
import * as holdem from './holdem-game';
import { BankedRun, HoldemLeaderboardComponent } from './holdem-leaderboard.component';
import { Payout, payoutTimeline, signed, startPayout } from './holdem-payout';
import { HoldemPayoutComponent } from './holdem-payout.component';
import { addScore, leaderboard, load, save, Score } from './holdem-storage';
import { bestHand, Card, describeHand, HandType, rankLabel, rankName } from './poker';

interface Action {
  key: string;
  label: string;
  disabled?: boolean;
  /** Out of sight until it applies. It keeps its place, so a double tap on Check can't hit Fold. */
  hidden?: boolean;
  /** Starts a row of its own in the bar on small screens. */
  startsRow?: boolean;
  run: () => void;
}

interface CardView {
  /** For screen readers. */
  name: string;
  rank: string;
  suit: string;
  /** Each suit has its own color. */
  suitName: string;
  isEmpty?: boolean;
}

const HIDDEN_CARD: CardView = { name: 'face down', rank: '', suit: '', suitName: '' };
/** Marks where a card will go, before the first deal. */
const EMPTY_SLOT: CardView = { ...HIDDEN_CARD, name: 'no card yet', isEmpty: true };
const SUIT_NAMES = { '♠': 'spades', '♥': 'hearts', '♦': 'diamonds', '♣': 'clubs' };

const BROKE_MESSAGES = [
  'The house thanks you for your generous donation.',
  'Have you considered a career in web development?',
  "The dealer is putting you down as a dependent on this year's taxes.",
  'Your chips are in a better place now. Our place.',
  'sudo can give you root access. It cannot give you luck.',
];

const HAND_NAMES: Partial<Record<HandType, string>> = {
  [HandType.RoyalFlush]: 'Royal flush',
  [HandType.StraightFlush]: 'Straight flush',
  [HandType.FourOfAKind]: 'Four of a kind',
  [HandType.FullHouse]: 'Full house',
  [HandType.Flush]: 'Flush',
  [HandType.Straight]: 'Straight',
  [HandType.ThreeOfAKind]: 'Three of a kind',
};

@Component({
  selector: 'app-holdem-program',
  imports: [
    HoldemBustedComponent,
    HoldemLeaderboardComponent,
    HoldemPayoutComponent,
    NgTemplateOutlet,
  ],
  templateUrl: './holdem-program.component.html',
  styleUrl: './holdem-program.component.scss',
  host: { '(document:keydown)': 'handleKey($event)' },
})
export class HoldemProgramComponent extends BaseProgramComponent {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly saved = load();
  protected readonly game = signal(
    holdem.newGame(this.saved.chips, this.saved.peak, this.saved.hands),
  );
  /** Your own. The board mixes them in with the house's. */
  private readonly scores = signal(this.saved.scores);
  protected readonly board = computed(() =>
    leaderboard(this.scores()).map((score) => ({ ...score, mine: this.scores().includes(score) })),
  );
  private readonly high = signal(this.saved.high);
  private name = this.saved.name;
  /** The payout playing out on the table. It's only for show: the chips have already moved. */
  protected readonly payout = signal<Payout | undefined>(undefined);
  private payoutTimers: ReturnType<typeof setTimeout>[] = [];
  /** False on the start screen. */
  protected readonly started = signal(false);
  /** What it's asking you to confirm. Both end the run. */
  protected readonly confirming = signal<'restart' | 'bank' | undefined>(undefined);
  /** The most chips ever held, banked or not. It waits for the payout too. */
  protected readonly lifetimeHigh = computed(() =>
    Math.max(this.payout() ? this.previousHigh : this.high(), this.bankroll()),
  );
  private previousHigh = 0;
  protected readonly bankroll = computed(() => this.payout()?.bankroll ?? this.game().chips);
  /** The run that just ended, while its summary is on screen. */
  protected readonly ended = signal<EndedRun | undefined>(undefined);
  /** The table is switching off to make way for the leaderboard. */
  protected readonly closing = signal(false);
  /** The run that was just banked, while the leaderboard is on screen. */
  protected readonly banked = signal<BankedRun | undefined>(undefined);
  /** Whether the leaderboard has finished its show. */
  protected readonly boardDone = signal(false);
  /** Whether there's a run on the table. */
  protected readonly inRun = computed(() => this.started() && !this.ended() && !this.banked());
  /** While your score is on its way to the board, the keys are for your name. */
  private readonly banking = computed(() => this.closing() || (!!this.banked() && !this.boardDone()));
  protected readonly startingChips = holdem.STARTING_CHIPS;
  protected readonly canSetBets = computed(
    () => this.game().phase === 'betting' && !holdem.isBroke(this.game()) && !this.confirming() && !this.closing(),
  );
  protected readonly panel = signal<'help' | 'scores' | undefined>(undefined);

  protected readonly playerCards = computed(() => {
    const { player } = this.game();
    return player.length ? player.map(viewCard) : emptySlots(2);
  });
  protected readonly dealerCards = computed(() => {
    const { dealer, phase } = this.game();
    if (!dealer.length) return emptySlots(2);
    return dealer.map((card) => (phase === 'betting' ? viewCard(card) : HIDDEN_CARD));
  });
  protected readonly boardCards = computed(() => {
    const { board } = this.game();
    if (!board.length) return emptySlots(5);
    const shown = holdem.boardShown(this.game());
    return board.map((card, i) => (i < shown ? viewCard(card) : HIDDEN_CARD));
  });

  /** What you're holding so far. */
  protected readonly playerHand = computed(() => {
    const game = this.game();
    if (!game.player.length) return '';
    const board = game.board.slice(0, holdem.boardShown(game));
    return describeHand(bestHand([...game.player, ...board]));
  });
  protected readonly dealerHand = computed(() => {
    const { result } = this.game();
    if (!result) return '';
    return describeHand(result.dealer) + (result.dealerQualifies ? '' : " (doesn't qualify)");
  });

  /** What to do next. */
  protected readonly hint = computed(() => {
    const game = this.game();
    const trips = game.phase === 'river' ? holdem.tripsPayout(game) : 0;
    return {
      betting: 'Set your bets, then deal.',
      preflop: 'Play now, or check to see 3 cards.',
      flop: 'Play now, or check to see 2 more.',
      river:
        'Last chance: play or fold.' +
        (trips > 0 ? ` Trips pays ${signed(trips)} either way.` : ''),
    }[game.phase];
  });
  protected readonly headline = computed(() => {
    const { result } = this.game();
    if (!result) return '';
    const { outcome, total } = result;
    const start = { win: 'You win', lose: 'Dealer wins', tie: 'Push', fold: 'You fold' }[outcome];
    return `${start}. ${total ? `${signed(total)} chips.` : 'You break even.'}`;
  });
  protected readonly payouts = computed(() => {
    const { result } = this.game();
    if (!result) return '';
    const bets = [`Ante ${signed(result.ante)}`, `Blind ${signed(result.blind)}`];
    if (result.outcome !== 'fold') bets.push(`Play ${signed(result.play)}`);
    if (result.trips) bets.push(`Trips ${signed(result.trips)}`);
    return bets.join('  ');
  });

  protected readonly payTable = Object.entries(HAND_NAMES)
    .map(([type, name]) => ({ type: Number(type) as HandType, name }))
    .sort((a, b) => b.type - a.type)
    .map(({ type, name }) => ({
      name,
      blind: odds(holdem.BLIND_PAYS[type]),
      trips: odds(holdem.TRIPS_PAYS[type]),
    }));

  protected readonly actions = computed<Action[]>(() => {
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
    if (holdem.isBroke(game)) {
      return [{ key: 'c', label: 'Continue', run: () => this.goBroke() }];
    }
    if (game.phase === 'betting') {
      return [
        { key: 'd', label: 'Deal', run: () => this.update(holdem.deal(game)) },
        { key: 'a', label: `Ante (${this.format(game.ante)})`, run: () => this.raiseAnte() },
        { key: 't', label: `Trips (${this.format(game.trips)})`, run: () => this.raiseTrips() },
      ];
    }

    const bets = holdem.playOptions(game).map((multiple) => ({
      key: String(multiple),
      label: `Play ${multiple}x (${this.format(multiple * game.ante)})`,
      disabled: multiple * game.ante > game.chips,
      run: () => this.finishHand(holdem.bet(game, multiple)),
    }));
    // You can only fold once you can't check
    const isRiver = game.phase === 'river';
    const check = { key: 'c', label: 'Check', run: () => this.update(holdem.check(game)) };
    const fold = { key: 'f', label: 'Fold', run: () => this.finishHand(holdem.fold(game)) };
    return [
      ...bets,
      { ...check, disabled: isRiver, hidden: isRiver, startsRow: true },
      { ...fold, disabled: !isRiver, hidden: !isRiver },
    ];
  });
  /** Whether the table's own buttons cover every action, so wide screens need no others. */
  protected readonly playing = computed(
    () =>
      this.inRun() && !this.closing() && !this.confirming() && !holdem.isBroke(this.game()),
  );
  /** The buttons beside the cards. Each has its own place. */
  protected readonly handButtons = computed(() =>
    ['Deal', 'Check', 'Fold'].map((label): Action => {
      const key = label[0].toLowerCase();
      const action = this.playing() && this.actions().find((action) => action.key === key);
      return action || { key, label, disabled: true, hidden: true, run: () => {} };
    }),
  );
  /** The Play bets under the ante and blind. Hidden between hands, when the next ones hold their space. */
  protected readonly playButtons = computed(() => {
    const game = this.game();
    const multiples = holdem.playOptions(
      game.phase === 'betting' ? { ...game, phase: 'preflop' } : game,
    );
    return multiples.map((multiple) => {
      const action =
        this.playing() && this.actions().find(({ key }) => key === String(multiple));
      return {
        multiple,
        cost: this.format(multiple * game.ante),
        disabled: !action || !!action.disabled,
        run: () => action && action.run(),
      };
    });
  });
  protected readonly menu = computed<Action[]>(() => {
    const quit = { key: 'q', label: 'Quit', run: () => this.exitProgram() };
    if (this.banking()) return [quit];
    const game = this.game();
    // Only between hands, and only once there's something to show for it
    const canBank = game.phase === 'betting' && game.hands > 0 && !holdem.isBroke(game);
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
    ];
  });

  constructor() {
    super();
    inject(DestroyRef).onDestroy(() => this.stopPayout());
    // The page closed after the last hand of a run, or in the middle of it
    if (holdem.isBroke(this.game())) this.goBroke();
  }

  protected handleKey(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement) return; // typing a name
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    const action = [...this.actions(), ...this.menu()].find((action) => action.key === key);
    if (action && !action.disabled) action.run();
  }

  /** `[D]eal`, or `[4] Play 4x` when the label doesn't start with its key. */
  protected buttonText({ key, label }: Action): string {
    const upperKey = key.toUpperCase();
    return `[${upperKey}]${label.startsWith(upperKey) ? label.slice(1) : ` ${label}`}`;
  }

  protected raiseAnte(): void {
    this.update(holdem.raiseAnte(this.game()));
  }

  protected raiseTrips(): void {
    this.update(holdem.raiseTrips(this.game()));
  }

  protected format(chips: number): string {
    return chips.toLocaleString('en-US');
  }

  private toggle(panel: 'help' | 'scores'): void {
    this.panel.update((open) => (open === panel ? undefined : panel));
    // It opens under the table, which can fill the screen
    afterNextRender(() => this.element.querySelector('.panel')?.scrollIntoView?.(), {
      injector: this.injector,
    });
  }

  /** Anything you do next cuts the payout short. */
  private update(game: holdem.Game): void {
    this.stopPayout();
    this.game.set(game);
    this.high.update((high) => Math.max(high, game.peak));
    this.save();
  }

  private save(game = this.game()): void {
    save(game, { scores: this.scores(), high: this.high(), name: this.name });
  }

  private finishHand(game: holdem.Game): void {
    const { ante } = this.game(); // the next ante can be smaller
    this.previousHigh = this.high();
    this.update(game);
    const payout = startPayout(game.result!, ante, game.chips);
    // The buttons change when the hand ends, so measure once they have
    afterNextRender(
      () => this.payout.update((payout) => payout && { ...payout, lift: this.lift() }),
      { injector: this.injector },
    );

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
          const target = stage === 'bank' ? this.bankOffset() : {};
          this.payout.update((payout) => payout && { ...payout, ...target, stage });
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

  /** On phones the buttons can cover the middle of the bets. */
  private lift(): number {
    const middle = this.element.querySelector('.equals')?.getBoundingClientRect();
    const controls = this.element.querySelector('.controls')?.getBoundingClientRect();
    if (!middle || !controls) return 0;
    const room = 40; // half the height of the biggest total
    return Math.max(0, middle.y + middle.height / 2 + room - controls.y);
  }

  /** How far the total has to go to land on the bankroll, or on the buttons if they cover it. */
  private bankOffset(): Pick<Payout, 'bankX' | 'bankY'> {
    const from = this.element.querySelector('app-holdem-payout')?.getBoundingClientRect();
    const to = this.element.querySelector('.bankroll')?.getBoundingClientRect();
    const controls = this.element.querySelector('.controls')?.getBoundingClientRect();
    if (!from || !to || !controls) return { bankX: 0, bankY: 0 };
    return {
      bankX: to.x + to.width / 2 - from.x,
      bankY: Math.min(to.y + to.height / 2, controls.y) - from.y,
    };
  }

  private goBroke(): void {
    const { peak, hands, result } = this.game();
    const message = BROKE_MESSAGES[Math.floor(Math.random() * BROKE_MESSAGES.length)];
    this.ended.set({ peak, hands, message, lastHand: describeLastHand(result) });
    this.panel.set(undefined);
    this.update(holdem.newGame());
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
    const board = leaderboard(this.scores());
    const { scores, place } = addScore(this.scores(), score);
    this.scores.set(scores);
    this.save(holdem.newGame()); // so leaving now can't lose it, or bank it twice

    this.confirming.set(undefined);
    this.panel.set(undefined);
    this.closing.set(true);
    this.payoutTimers = [
      setTimeout(() => {
        this.update(holdem.newGame());
        this.closing.set(false);
        this.boardDone.set(false);
        this.banked.set({ score, board, place });
      }, 450), // as long as the table takes to switch off
    ];
  }

  /** Puts your name on the score you just banked. */
  protected signScore(name: string): void {
    const banked = this.banked();
    if (!banked) return;
    this.name = name;
    this.scores.update((scores) =>
      scores.map((score) => (score === banked.score ? { ...score, name } : score)),
    );
    this.save();
  }

  /** Gives up the current run, if there is one, and deals in with fresh chips. */
  private startOver(): void {
    this.update(holdem.newGame());
    this.started.set(true);
    this.confirming.set(undefined);
    this.ended.set(undefined);
    this.banked.set(undefined);
    this.panel.set(undefined);
  }
}

/** What finished you off. Nothing if the page closed before the run was scored. */
function describeLastHand(result: holdem.Result | undefined): string {
  if (!result) return '';
  if (result.outcome === 'fold') return 'You folded away your last chips.';
  return `Finished off by the dealer's ${describeHand(result.dealer)}.`;
}

function viewCard({ rank, suit }: Card): CardView {
  return {
    name: `${rankName(rank)} of ${SUIT_NAMES[suit]}`,
    rank: rankLabel(rank),
    suit: suit + '\uFE0E', // keeps phones from drawing it as an emoji
    suitName: SUIT_NAMES[suit],
  };
}

function emptySlots(count: number): CardView[] {
  return Array<CardView>(count).fill(EMPTY_SLOT);
}

function odds(pays: number | undefined): string {
  if (!pays) return '-';
  return Number.isInteger(pays) ? `${pays}:1` : `${pays * 2}:2`;
}
