import { Component, computed, effect, signal } from '@angular/core';
import { BaseProgramComponent } from '../base-program.component';
import { Card } from '../casino/cards';
import { CardSlot, CasinoHandComponent, emptySlots, HandEffect } from '../casino/casino-hand.component';
import { signed } from '../casino/casino-payout';
import { CasinoPayoutComponent } from '../casino/casino-payout.component';
import { Action, betAction, BetResult, HandResult, maxAction } from '../casino/casino-rules';
import { CasinoSession } from '../casino/casino-session';
import { CasinoShellComponent } from '../casino/casino-shell.component';
import { CasinoSweep } from '../casino/casino-sweep';
import { CasinoSpotComponent } from '../casino/casino-spot.component';
import * as holdem from './holdem-game';
import { HELP, HOUSE_SCORES, PAY_TABLE, STEPS } from './holdem-rules';
import { bestFive, bestHand, describeHand } from '../casino/poker';

const BOARD_CARDS = 5;
/** With the dealer's two. */
const ALL_CARDS = 7;

/** In milliseconds, before each card turns over. The board's five come first, then the dealer's two. */
const SHOWDOWN_PAUSES = [350, 130, 130, 600, 550, 600, 250];
/** Quicker after a check, since there's still a decision to make. */
const CHECK_PAUSES = [150, 130, 130, 150, 300];
/** Between the last card and the payout. */
const PAYOUT_PAUSE = 350;

@Component({
  selector: 'app-holdem-program',
  imports: [
    CasinoHandComponent,
    CasinoPayoutComponent,
    CasinoShellComponent,
    CasinoSpotComponent,
  ],
  templateUrl: './holdem-program.component.html',
  styleUrl: './holdem-program.component.scss',
})
export class HoldemProgramComponent extends BaseProgramComponent {
  /** How many cards have turned over this hand: the board's five, then the dealer's two. */
  private readonly turned = signal(0);

  protected readonly session: CasinoSession<holdem.Game> = new CasinoSession(
    {
      title: "ULTIMATE TEXAS HOLD'EM",
      steps: STEPS,
      help: HELP,
      payTable: PAY_TABLE,
      storageKey: 'holdem',
      houseScores: HOUSE_SCORES,
      newGame: holdem.newGame,
      isBetting: ({ phase }) => phase === 'betting',
      isBroke: holdem.isBroke,
      hint: (game) => (this.isTurning() ? describeTurn(this.turned()) : describeNextStep(game)),
      actions: (game) => this.actions(game),
      // Not while it's on its way off the table
      result: ({ result }) =>
        result && !this.sweep.isActive() ? describeResult(result) : undefined,
    },
    () => this.exitProgram(),
  );
  protected readonly game = this.session.game;
  private readonly sweep = new CasinoSweep(
    this.session,
    ({ player }) => player.length > 0,
    holdem.clearTable,
  );
  /** What every hand does as it comes and goes. */
  protected readonly tableEffect = computed((): HandEffect | undefined => {
    if (this.sweep.isActive()) return 'swept';
    return this.game().phase === 'preflop' ? 'arriving' : undefined;
  });

  /** How many cards can be face up by now. */
  private readonly shown = computed(() => {
    const game = this.game();
    return game.phase === 'showdown' ? ALL_CARDS : holdem.boardShown(game);
  });
  /** Whether there are cards on their way over, or a payout. */
  private readonly isTurning = computed(() => {
    const { phase } = this.game();
    return phase === 'showdown' || (phase !== 'betting' && this.turned() < this.shown());
  });
  private readonly boardShown = computed(() =>
    this.game().phase === 'betting' ? BOARD_CARDS : Math.min(this.turned(), BOARD_CARDS),
  );

  protected readonly playerCards = computed(() => {
    const { player } = this.game();
    if (!player.length) return emptySlots(2);
    return this.foldEffect() === 'folded' ? player.map((): CardSlot => 'hidden') : player;
  });
  /** A hand you folded stays face down until the payout is over, then shows what it was. */
  protected readonly foldEffect = computed((): HandEffect | undefined => {
    if (this.game().result?.outcome !== 'fold') return undefined;
    return this.session.payout() ? 'folded' : 'revealed';
  });
  protected readonly dealerCards = computed(() => {
    const { dealer, phase } = this.game();
    if (!dealer.length) return emptySlots(2);
    const shown = phase === 'betting' ? 2 : this.turned() - BOARD_CARDS;
    return dealer.map((card, i): CardSlot => (i < shown ? card : 'hidden'));
  });
  protected readonly boardCards = computed(() => {
    const { board } = this.game();
    if (!board.length) return emptySlots(5);
    return board.map((card, i): CardSlot => (i < this.boardShown() ? card : 'hidden'));
  });

  /** The cards that won. In a push that's both hands' best five, which can share the whole board. */
  private readonly bestCards = computed((): readonly Card[] => {
    const { result, player, dealer, board } = this.game();
    if (!result || result.outcome === 'fold') return [];
    return [
      ...(result.outcome === 'lose' ? [] : bestFive([...player, ...board])),
      ...(result.outcome === 'win' ? [] : bestFive([...dealer, ...board])),
    ];
  });
  protected readonly lit = computed(() => {
    const { player, dealer, board } = this.game();
    const best = this.bestCards();
    const find = (cards: readonly Card[]) =>
      cards.flatMap((card, i) => (best.includes(card) ? [i] : []));
    return { player: find(player), dealer: find(dealer), board: find(board) };
  });
  /** The winning cards on the board slide toward whoever won. */
  protected readonly slide = computed((): { up: number[]; down: number[] } => {
    const outcome = this.game().result?.outcome;
    const { board } = this.lit();
    return { up: outcome === 'lose' ? board : [], down: outcome === 'win' ? board : [] };
  });

  /** What you're holding so far. */
  protected readonly playerHand = computed(() => {
    const { player, board } = this.game();
    if (!player.length) return '';
    return describeHand(bestHand([...player, ...board.slice(0, this.boardShown())]));
  });
  protected readonly dealerHand = computed(() => {
    const { result } = this.game();
    if (!result) return '';
    return describeHand(result.dealer) + (result.dealerQualifies ? '' : " (doesn't qualify)");
  });

  protected readonly raiseAnte = () => this.sweep.changeBet(holdem.raiseAnte(this.game()));
  protected readonly raiseTrips = () => this.sweep.changeBet(holdem.raiseTrips(this.game()));
  protected readonly lowerAnte = () => this.sweep.changeBet(holdem.lowerAnte(this.game()));
  protected readonly lowerTrips = () => this.sweep.changeBet(holdem.lowerTrips(this.game()));

  constructor() {
    super();
    // Turns the cards over one at a time, then pays. It waits while you're asked about starting over.
    effect((onCleanup) => {
      if (!this.session.playing() || !this.isTurning()) return;
      const { phase } = this.game();
      const turned = this.turned();
      const isLast = turned === ALL_CARDS;
      const pauses = phase === 'showdown' ? SHOWDOWN_PAUSES : CHECK_PAUSES;
      const timer = setTimeout(
        () => (isLast ? this.showDown() : this.turned.set(turned + 1)),
        isLast ? PAYOUT_PAUSE : pauses[turned],
      );
      onCleanup(() => clearTimeout(timer));
    });
  }

  private deal(): void {
    this.sweep.deal(() => {
      this.turned.set(0);
      this.session.update(holdem.deal(this.game()));
    });
  }

  /** Checks or bets. Any cards still turning over from the last check are done with that. */
  private moveOn(game: holdem.Game): void {
    this.turned.set(this.shown());
    this.session.update(game);
  }

  private showDown(): void {
    const game = this.game();
    this.session.finishHand(holdem.showDown(game), game.ante);
  }

  private actions(game: holdem.Game): Action[] {
    const { ante, trips, phase, chips } = game;
    if (phase === 'betting') {
      const max = holdem.maxAnte(game);
      return [
        betAction('Ante', ante, this.raiseAnte, this.lowerAnte),
        betAction('Trips', trips, this.raiseTrips, this.lowerTrips),
        maxAction(ante, max.ante, () => this.sweep.changeBet(max)),
        {
          key: 'd',
          label: 'Deal',
          run: () => this.deal(),
        },
      ];
    }

    if (phase === 'showdown') {
      return [{ key: 's', label: 'Skip', run: () => this.showDown() }];
    }

    const bets = holdem.playOptions(game).map((multiple) => ({
      key: String(multiple),
      label: `Play ${multiple}x`,
      cost: (multiple * ante).toLocaleString('en-US'),
      disabled: multiple * ante > chips,
      run: () => this.moveOn(holdem.bet(game, multiple)),
    }));
    // You can only fold once you can't check
    const last =
      phase === 'river'
        ? { key: 'f', label: 'Fold', run: () => this.session.finishHand(holdem.fold(game), ante) }
        : { key: 'c', label: 'Check', run: () => this.moveOn(holdem.check(game)) };
    const redeal = () => {
      this.turned.set(0);
      this.session.update(holdem.redeal(game));
    };
    return [...bets, { ...last, startsRow: true }, ...this.session.redealActions(redeal)];
  }
}

/** What's about to turn over. */
function describeTurn(turned: number): string {
  if (turned < 3) return 'Here comes the flop...';
  if (turned === 3) return 'The turn...';
  if (turned === 4) return 'The river...';
  return 'And the dealer has...';
}

function describeNextStep(game: holdem.Game): string {
  const trips = game.phase === 'river' ? holdem.tripsPayout(game) : 0;
  return {
    betting: 'Set your bets, then deal.',
    preflop: 'Play now, or check to see 3 cards.',
    flop: 'Play now, or check to see 2 more.',
    river:
      trips > 0
        ? `Play or fold. Trips pays ${signed(trips)} anyway.`
        : 'Last chance: play or fold.',
    showdown: '',
  }[game.phase];
}

function describeResult(result: holdem.Result): HandResult {
  const { outcome, ante, blind, play, trips, total, dealer } = result;
  const folded = outcome === 'fold';
  const bets: BetResult[] = [
    { name: 'Ante', amount: ante },
    { name: 'Blind', amount: blind },
  ];
  if (!folded) bets.push({ name: 'Play', amount: play });
  if (trips) bets.push({ name: 'Trips', amount: trips, isSide: true });
  return {
    outcome: { win: 'You win', lose: 'Dealer wins', tie: 'Push', fold: 'You fold' }[outcome],
    bets,
    total,
    lastHand: folded
      ? 'You folded away your last chips.'
      : `Finished off by the dealer's ${describeHand(dealer)}.`,
  };
}
