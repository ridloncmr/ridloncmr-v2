import { Component, computed, effect, signal } from '@angular/core';
import { BaseProgramComponent } from '../base-program.component';
import { CardSlot, CasinoHandComponent, emptySlots, HandEffect } from '../casino/casino-hand.component';
import { CasinoPayoutComponent } from '../casino/casino-payout.component';
import { Action, betAction, BetResult, HandResult, maxAction } from '../casino/casino-rules';
import { CasinoSession } from '../casino/casino-session';
import { CasinoShellComponent } from '../casino/casino-shell.component';
import { CasinoSweep } from '../casino/casino-sweep';
import { CasinoSpotComponent } from '../casino/casino-spot.component';
import * as threeCard from './three-card-game';
import { describeHand, rankHand } from './three-card-hand';
import { HELP, HOUSE_SCORES, PAY_TABLE, STEPS } from './three-card-rules';

/** In milliseconds, before each of the dealer's cards turns over, then before the payout. */
const PAUSES = [350, 350, 650, 350];

@Component({
  selector: 'app-three-card-program',
  imports: [
    CasinoHandComponent,
    CasinoPayoutComponent,
    CasinoShellComponent,
    CasinoSpotComponent,
  ],
  templateUrl: './three-card-program.component.html',
  styleUrl: './three-card-program.component.scss',
})
export class ThreeCardProgramComponent extends BaseProgramComponent {
  /** How many of the dealer's cards have turned over in the showdown. */
  private readonly turned = signal(0);

  protected readonly session: CasinoSession<threeCard.Game> = new CasinoSession(
    {
      title: '3-CARD POKER',
      steps: STEPS,
      help: HELP,
      payTable: PAY_TABLE,
      storageKey: 'three-card',
      houseScores: HOUSE_SCORES,
      newGame: threeCard.newGame,
      isBetting: ({ phase }) => phase === 'betting',
      isBroke: threeCard.isBroke,
      hint: ({ phase }) =>
        ({
          betting: 'Set your bets, then deal.',
          playing: 'Match your ante to play, or fold.',
          showdown: this.turned() < 2 ? 'The dealer has...' : 'And the last card...',
        })[phase],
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
    threeCard.clearTable,
  );
  /** What both hands do as they come and go. */
  protected readonly tableEffect = computed((): HandEffect | undefined => {
    if (this.sweep.isActive()) return 'swept';
    return this.game().phase === 'playing' ? 'arriving' : undefined;
  });

  protected readonly outcome = computed(() => this.game().result?.outcome);
  /** All three cards always count, so the whole winning hand lights up. In a push that's both. */
  protected readonly lit = computed(() => {
    const outcome = this.outcome();
    const all = [0, 1, 2];
    return {
      player: outcome === 'win' || outcome === 'tie' ? all : [],
      dealer: outcome === 'lose' || outcome === 'tie' ? all : [],
    };
  });

  protected readonly playerCards = computed(() => {
    const { player } = this.game();
    if (!player.length) return emptySlots(3);
    return this.foldEffect() === 'folded' ? player.map((): CardSlot => 'hidden') : player;
  });
  /** A hand you folded stays face down until the payout is over, then shows what it was. */
  protected readonly foldEffect = computed((): HandEffect | undefined => {
    if (this.game().result?.outcome !== 'fold') return undefined;
    return this.session.payout() ? 'folded' : 'revealed';
  });
  protected readonly dealerCards = computed(() => {
    const { dealer, phase } = this.game();
    if (!dealer.length) return emptySlots(3);
    const shown = { betting: 3, playing: 0, showdown: this.turned() }[phase];
    return dealer.map((card, i): CardSlot => (i < shown ? card : 'hidden'));
  });
  protected readonly playerHand = computed(() => {
    const { player } = this.game();
    return player.length ? describeHand(rankHand(player)) : '';
  });
  protected readonly dealerHand = computed(() => {
    const { result } = this.game();
    if (!result) return '';
    return describeHand(result.dealer) + (result.dealerQualifies ? '' : " (doesn't qualify)");
  });

  protected readonly raiseAnte = () => this.sweep.changeBet(threeCard.raiseAnte(this.game()));
  protected readonly raisePairPlus = () =>
    this.sweep.changeBet(threeCard.raisePairPlus(this.game()));

  protected readonly lowerAnte = () => this.sweep.changeBet(threeCard.lowerAnte(this.game()));
  protected readonly lowerPairPlus = () =>
    this.sweep.changeBet(threeCard.lowerPairPlus(this.game()));

  constructor() {
    super();
    // Turns the dealer's cards over one at a time, then pays. It waits while you're asked about starting over.
    effect((onCleanup) => {
      if (!this.session.playing() || this.game().phase !== 'showdown') return;
      const turned = this.turned();
      const timer = setTimeout(
        () => (turned === 3 ? this.showDown() : this.turned.set(turned + 1)),
        PAUSES[turned],
      );
      onCleanup(() => clearTimeout(timer));
    });
  }

  private play(game: threeCard.Game): void {
    this.turned.set(0);
    this.session.update(threeCard.play(game));
  }

  private showDown(): void {
    const game = this.game();
    this.session.finishHand(threeCard.showDown(game), game.ante);
  }

  private actions(game: threeCard.Game): Action[] {
    const { phase, ante, pairPlus } = game;
    if (phase === 'betting') {
      const max = threeCard.maxAnte(game);
      return [
        betAction('Ante', ante, this.raiseAnte, this.lowerAnte),
        betAction('Pair Plus', pairPlus, this.raisePairPlus, this.lowerPairPlus),
        maxAction(ante, max.ante, () => this.sweep.changeBet(max)),
        {
          key: 'd',
          label: 'Deal',
          run: () =>
            this.sweep.deal(() => this.session.update(threeCard.deal(this.game()))),
        },
      ];
    }
    if (phase === 'showdown') {
      return [{ key: 's', label: 'Skip', run: () => this.showDown() }];
    }
    return [
      {
        key: 'p',
        label: 'Play',
        cost: ante.toLocaleString('en-US'),
        run: () => this.play(game),
      },
      {
        key: 'f',
        label: 'Fold',
        startsRow: true,
        run: () => this.session.finishHand(threeCard.fold(game), ante),
      },
      ...this.session.redealActions(() => this.session.update(threeCard.redeal(game))),
    ];
  }
}

function describeResult(result: threeCard.Result): HandResult {
  const { outcome, ante, play, bonus, pairPlus, total, dealer } = result;
  const folded = outcome === 'fold';
  const bets: BetResult[] = [{ name: 'Ante', amount: ante }];
  if (!folded) bets.push({ name: 'Play', amount: play });
  if (bonus) bets.push({ name: 'Bonus', amount: bonus, isSide: true });
  if (pairPlus) bets.push({ name: 'Pair Plus', amount: pairPlus, isSide: true });
  return {
    outcome: { win: 'You win', lose: 'Dealer wins', tie: 'Push', fold: 'You fold' }[outcome],
    bets,
    total,
    lastHand: folded
      ? 'You folded away your last chips.'
      : `Finished off by the dealer's ${describeHand(dealer)}.`,
  };
}
