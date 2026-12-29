import { Component, computed } from '@angular/core';
import { BaseProgramComponent } from '../base-program.component';
import { CardSlot, CasinoHandComponent, emptySlots } from '../casino/casino-hand.component';
import { CasinoPayoutComponent } from '../casino/casino-payout.component';
import { Action, betAction, BetResult, HandResult } from '../casino/casino-rules';
import { CasinoSession } from '../casino/casino-session';
import { CasinoShellComponent } from '../casino/casino-shell.component';
import { CasinoSpotComponent } from '../casino/casino-spot.component';
import * as threeCard from './three-card-game';
import { describeHand, rankHand } from './three-card-hand';
import { HELP, HOUSE_SCORES, PAY_TABLE, STEPS } from './three-card-rules';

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
  protected readonly session = new CasinoSession<threeCard.Game>(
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
        phase === 'betting' ? 'Set your bets, then deal.' : 'Match your ante to play, or fold.',
      actions: (game) => this.actions(game),
      result: ({ result }) => result && describeResult(result),
    },
    () => this.exitProgram(),
  );
  protected readonly game = this.session.game;

  protected readonly playerCards = computed(() => {
    const { player } = this.game();
    return player.length ? player : emptySlots(3);
  });
  protected readonly dealerCards = computed(() => {
    const { dealer, phase } = this.game();
    if (!dealer.length) return emptySlots(3);
    return dealer.map((card): CardSlot => (phase === 'betting' ? card : 'hidden'));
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

  protected readonly raiseAnte = () => this.session.update(threeCard.raiseAnte(this.game()));
  protected readonly raisePairPlus = () =>
    this.session.update(threeCard.raisePairPlus(this.game()));

  private actions(game: threeCard.Game): Action[] {
    const { phase, ante, pairPlus } = game;
    if (phase === 'betting') {
      return [
        betAction('Ante', ante, this.raiseAnte),
        betAction('Pair Plus', pairPlus, this.raisePairPlus),
        {
          key: 'd',
          label: 'Deal',
          startsRow: true,
          run: () => this.session.update(threeCard.deal(game)),
        },
      ];
    }
    return [
      {
        key: 'p',
        label: 'Play',
        cost: ante.toLocaleString('en-US'),
        run: () => this.session.finishHand(threeCard.play(game), ante),
      },
      {
        key: 'f',
        label: 'Fold',
        startsRow: true,
        run: () => this.session.finishHand(threeCard.fold(game), ante),
      },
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
