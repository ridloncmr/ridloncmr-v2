import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { BaseProgramComponent } from '../base-program.component';
import * as holdem from './holdem-game';
import { addScore, load, save, Score } from './holdem-storage';
import { bestHand, Card, describeHand, HandType, rankLabel, rankName } from './poker';

interface Action {
  key: string;
  label: string;
  disabled?: boolean;
  run: () => void;
}

interface CardView {
  /** For screen readers. */
  name: string;
  rank: string;
  suit: string;
  isRed: boolean;
}

const HIDDEN_CARD: CardView = { name: 'face down', rank: '', suit: '', isRed: false };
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
  private readonly saved = load();
  protected readonly game = signal(
    holdem.newGame(this.saved.chips, this.saved.peak, this.saved.hands),
  );
  protected readonly scores = signal(this.saved.scores);
  /** The run that just ended, while its summary is on screen. */
  protected readonly ended = signal<(Score & { place: number; message: string }) | undefined>(
    undefined,
  );
  protected readonly panel = signal<'help' | 'scores' | undefined>(undefined);

  protected readonly playerCards = computed(() => this.game().player.map(viewCard));
  protected readonly dealerCards = computed(() => {
    const { dealer, phase } = this.game();
    return dealer.map((card) => (phase === 'betting' ? viewCard(card) : HIDDEN_CARD));
  });
  protected readonly boardCards = computed(() => {
    const shown = holdem.boardShown(this.game());
    return this.game().board.map((card, i) => (i < shown ? viewCard(card) : HIDDEN_CARD));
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
    if (this.ended()) return [{ key: 'n', label: 'New game', run: () => this.restart() }];
    if (holdem.isBroke(game)) {
      return [{ key: 'c', label: 'Continue', run: () => this.goBroke() }];
    }
    if (game.phase === 'betting') {
      return [
        { key: 'd', label: 'Deal', run: () => this.update(holdem.deal(game)) },
        { key: 'a', label: 'Ante', run: () => this.update(holdem.raiseAnte(game)) },
        { key: 't', label: 'Trips', run: () => this.update(holdem.raiseTrips(game)) },
      ];
    }

    const bets = holdem.playOptions(game).map((multiple) => ({
      key: String(multiple),
      label: `Bet ${multiple}x (${this.format(multiple * game.ante)})`,
      disabled: multiple * game.ante > game.chips,
      run: () => this.update(holdem.bet(game, multiple)),
    }));
    const pass =
      game.phase === 'river'
        ? { key: 'f', label: 'Fold', run: () => this.update(holdem.fold(game)) }
        : { key: 'c', label: 'Check', run: () => this.update(holdem.check(game)) };
    return [...bets, pass];
  });
  protected readonly menu = computed<Action[]>(() => [
    { key: 'h', label: 'Help', run: () => this.toggle('help') },
    // They're already on screen when a run ends
    ...(this.ended() ? [] : [{ key: 's', label: 'Scores', run: () => this.toggle('scores') }]),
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

  /** `[D]eal`, or `[4] Bet 4x` when the label doesn't start with its key. */
  protected buttonText({ key, label }: Action): string {
    const upperKey = key.toUpperCase();
    return `[${upperKey}]${label.startsWith(upperKey) ? label.slice(1) : ` ${label}`}`;
  }

  protected format(chips: number): string {
    return chips.toLocaleString('en-US');
  }

  private signed(chips: number): string {
    return (chips > 0 ? '+' : '') + this.format(chips);
  }

  private toggle(panel: 'help' | 'scores'): void {
    this.panel.update((open) => (open === panel ? undefined : panel));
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

  private restart(): void {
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

function odds(pays: number | undefined): string {
  if (!pays) return '-';
  return Number.isInteger(pays) ? `${pays}:1` : `${pays * 2}:2`;
}
