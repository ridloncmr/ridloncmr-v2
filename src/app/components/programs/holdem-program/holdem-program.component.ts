import { Component, computed } from '@angular/core';
import { BaseProgramComponent } from '../base-program.component';
import { CardSlot, CasinoHandComponent, emptySlots } from '../casino/casino-hand.component';
import { signed } from '../casino/casino-payout';
import { CasinoPayoutComponent } from '../casino/casino-payout.component';
import { Action, BetResult, HandResult } from '../casino/casino-rules';
import { CasinoSession } from '../casino/casino-session';
import { CasinoShellComponent } from '../casino/casino-shell.component';
import { CasinoSpotComponent } from '../casino/casino-spot.component';
import * as holdem from './holdem-game';
import { HELP, HOUSE_SCORES, PAY_TABLE, STEPS } from './holdem-rules';
import { bestHand, describeHand } from './poker';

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
  protected readonly session = new CasinoSession<holdem.Game>(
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
      hint: describeNextStep,
      actions: (game) => this.actions(game),
      result: ({ result }) => result && describeResult(result),
    },
    () => this.exitProgram(),
  );
  protected readonly game = this.session.game;

  protected readonly playerCards = computed(() => {
    const { player } = this.game();
    return player.length ? player : emptySlots(2);
  });
  protected readonly dealerCards = computed(() => {
    const { dealer, phase } = this.game();
    if (!dealer.length) return emptySlots(2);
    return dealer.map((card): CardSlot => (phase === 'betting' ? card : 'hidden'));
  });
  protected readonly boardCards = computed(() => {
    const { board } = this.game();
    if (!board.length) return emptySlots(5);
    const shown = holdem.boardShown(this.game());
    return board.map((card, i): CardSlot => (i < shown ? card : 'hidden'));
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

  protected readonly raiseAnte = () => this.session.update(holdem.raiseAnte(this.game()));
  protected readonly raiseTrips = () => this.session.update(holdem.raiseTrips(this.game()));

  private actions(game: holdem.Game): Action[] {
    const { ante, trips, phase, chips } = game;
    if (phase === 'betting') {
      return [
        {
          key: 'a',
          label: 'Ante',
          cost: ante.toLocaleString('en-US'),
          hasSpot: true,
          run: this.raiseAnte,
        },
        {
          key: 't',
          label: 'Trips',
          cost: trips.toLocaleString('en-US'),
          hasSpot: true,
          run: this.raiseTrips,
        },
        {
          key: 'd',
          label: 'Deal',
          startsRow: true,
          run: () => this.session.update(holdem.deal(game)),
        },
      ];
    }

    const bets = holdem.playOptions(game).map((multiple) => ({
      key: String(multiple),
      label: `Play ${multiple}x`,
      cost: (multiple * ante).toLocaleString('en-US'),
      disabled: multiple * ante > chips,
      run: () => this.session.finishHand(holdem.bet(game, multiple), ante),
    }));
    // You can only fold once you can't check
    const last =
      phase === 'river'
        ? { key: 'f', label: 'Fold', run: () => this.session.finishHand(holdem.fold(game), ante) }
        : { key: 'c', label: 'Check', run: () => this.session.update(holdem.check(game)) };
    return [...bets, { ...last, startsRow: true }];
  }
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
