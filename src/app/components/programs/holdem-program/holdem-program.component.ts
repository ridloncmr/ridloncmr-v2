import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { BaseProgramComponent } from '../base-program.component';
import * as holdem from './holdem-game';
import { addScore, load, save, Score } from './holdem-storage';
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
  isRed: boolean;
  isEmpty?: boolean;
}

const HIDDEN_CARD: CardView = { name: 'face down', rank: '', suit: '', isRed: false };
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
  imports: [NgTemplateOutlet],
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
  protected readonly scores = signal(this.saved.scores);
  /** False on the start screen. */
  protected readonly started = signal(false);
  /** Asking whether to give up the current run. */
  protected readonly confirming = signal(false);
  /** The most chips ever held, in this run or a scored one. */
  protected readonly lifetimeHigh = computed(() =>
    Math.max(this.game().peak, this.scores()[0]?.peak ?? 0),
  );
  /** The run that just ended, while its summary is on screen. */
  protected readonly ended = signal<(Score & { place: number; message: string }) | undefined>(
    undefined,
  );
  protected readonly startingChips = holdem.STARTING_CHIPS;
  protected readonly canSetBets = computed(
    () => this.game().phase === 'betting' && !holdem.isBroke(this.game()) && !this.confirming(),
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
        (trips > 0 ? ` Trips pays ${this.signed(trips)} either way.` : ''),
    }[game.phase];
  });
  protected readonly headline = computed(() => {
    const { result } = this.game();
    if (!result) return '';
    const { outcome, total } = result;
    const start = { win: 'You win', lose: 'Dealer wins', tie: 'Push', fold: 'You fold' }[outcome];
    return `${start}. ${total ? `${this.signed(total)} chips.` : 'You break even.'}`;
  });
  protected readonly payouts = computed(() => {
    const { result } = this.game();
    if (!result) return '';
    const bets = [`Ante ${this.signed(result.ante)}`, `Blind ${this.signed(result.blind)}`];
    if (result.outcome !== 'fold') bets.push(`Play ${this.signed(result.play)}`);
    if (result.trips) bets.push(`Trips ${this.signed(result.trips)}`);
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
    if (this.confirming()) {
      return [
        { key: 'y', label: 'Yes', run: () => this.startOver() },
        { key: 'n', label: 'No', run: () => this.confirming.set(false) },
      ];
    }
    if (this.ended()) return [newGame];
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
      run: () => this.update(holdem.bet(game, multiple)),
    }));
    // You can only fold once you can't check
    const isRiver = game.phase === 'river';
    const check = { key: 'c', label: 'Check', run: () => this.update(holdem.check(game)) };
    const fold = { key: 'f', label: 'Fold', run: () => this.update(holdem.fold(game)) };
    return [
      ...bets,
      { ...check, disabled: isRiver, hidden: isRiver, startsRow: true },
      { ...fold, disabled: !isRiver, hidden: !isRiver },
    ];
  });
  /** Whether the table's own buttons cover every action, so wide screens need no others. */
  protected readonly playing = computed(
    () =>
      this.started() && !this.ended() && !this.confirming() && !holdem.isBroke(this.game()),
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
  protected readonly menu = computed<Action[]>(() => [
    { key: 'h', label: 'Help', run: () => this.toggle('help') },
    // They're already on screen when a run ends
    ...(this.ended() ? [] : [{ key: 's', label: 'Scores', run: () => this.toggle('scores') }]),
    ...(this.started() && !this.ended()
      ? [{ key: 'r', label: 'Restart', run: () => this.askToStartOver() }]
      : []),
    { key: 'q', label: 'Quit', run: () => this.exitProgram() },
  ]);

  constructor() {
    super();
    // The page closed after the last hand of a run, or in the middle of it
    if (holdem.isBroke(this.game())) this.goBroke();
  }

  protected handleKey(event: KeyboardEvent): void {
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

  private signed(chips: number): string {
    return (chips > 0 ? '+' : '') + this.format(chips);
  }

  private toggle(panel: 'help' | 'scores'): void {
    this.panel.update((open) => (open === panel ? undefined : panel));
    // It opens under the table, which can fill the screen
    afterNextRender(() => this.element.querySelector('.panel')?.scrollIntoView?.(), {
      injector: this.injector,
    });
  }

  private update(game: holdem.Game): void {
    this.game.set(game);
    save(game, this.scores());
  }

  private goBroke(): void {
    const { peak, hands } = this.game();
    const { scores, place } = addScore(this.scores(), { peak, hands });
    this.scores.set(scores);
    const message = BROKE_MESSAGES[Math.floor(Math.random() * BROKE_MESSAGES.length)];
    this.ended.set({ peak, hands, place, message });
    this.panel.set(undefined); // the summary has the scores
    this.update(holdem.newGame());
  }

  /** Checks first, unless there's nothing to lose. */
  private askToStartOver(): void {
    if (this.game().hands) this.confirming.set(true);
    else this.startOver();
  }

  /** Scores the current run, if it has one, and deals in with fresh chips. */
  private startOver(): void {
    const { peak, hands } = this.game();
    if (hands) this.scores.set(addScore(this.scores(), { peak, hands }).scores);
    this.update(holdem.newGame());
    this.started.set(true);
    this.confirming.set(false);
    this.ended.set(undefined);
    this.panel.set(undefined);
  }
}

function viewCard({ rank, suit }: Card): CardView {
  return {
    name: `${rankName(rank)} of ${SUIT_NAMES[suit]}`,
    rank: rankLabel(rank),
    suit: suit + '\uFE0E', // keeps phones from drawing it as an emoji
    isRed: suit === '♥' || suit === '♦',
  };
}

function emptySlots(count: number): CardView[] {
  return Array<CardView>(count).fill(EMPTY_SLOT);
}

function odds(pays: number | undefined): string {
  if (!pays) return '-';
  return Number.isInteger(pays) ? `${pays}:1` : `${pays * 2}:2`;
}
