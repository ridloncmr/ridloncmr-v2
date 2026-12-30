import { DecimalPipe } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { BaseProgramComponent } from '../base-program.component';
import { Card } from '../casino/cards';
import { CardSlot, CasinoHandComponent, emptySlots, HandEffect } from '../casino/casino-hand.component';
import { CasinoPayoutComponent } from '../casino/casino-payout.component';
import { Action, betAction, BetResult, HandResult, maxAction } from '../casino/casino-rules';
import { CasinoSession } from '../casino/casino-session';
import { CasinoShellComponent } from '../casino/casino-shell.component';
import { CasinoSpotComponent } from '../casino/casino-spot.component';
import * as blackjack from './blackjack-game';
import { handValue, isBust, isTwoCard21 } from './blackjack-hand';
import { HELP, HOUSE_SCORES, PAY_TABLE, STEPS } from './blackjack-rules';

/** How long Double does nothing after a deal, since they share a key. */
const DOUBLE_DELAY = 350;
/** How long the insurance shows as it's taken. Its animation hides it just before that. */
const PREMIUM_TIME = 900;

@Component({
  selector: 'app-blackjack-program',
  imports: [
    CasinoHandComponent,
    CasinoPayoutComponent,
    CasinoShellComponent,
    CasinoSpotComponent,
    DecimalPipe,
  ],
  templateUrl: './blackjack-program.component.html',
  styleUrl: './blackjack-program.component.scss',
})
export class BlackjackProgramComponent extends BaseProgramComponent {
  protected readonly session = new CasinoSession<blackjack.Game>(
    {
      title: 'BLACKJACK',
      steps: STEPS,
      help: HELP,
      payTable: PAY_TABLE,
      storageKey: 'blackjack',
      houseScores: HOUSE_SCORES,
      newGame: blackjack.newGame,
      isBetting: ({ phase }) => phase === 'betting',
      isBroke: blackjack.isBroke,
      hint: describeNextStep,
      actions: (game) => this.actions(game),
      result: (game) => describeResult(game),
    },
    () => this.exitProgram(),
  );
  private readonly game = this.session.game;
  private dealtAt = -Infinity;

  protected readonly shoeSize = blackjack.SHOE_SIZE;
  protected readonly smallestCut = blackjack.SMALLEST_CUT;
  /** How many cards to cut off the top. */
  protected readonly cutAt = signal(blackjack.SHOE_SIZE / 2);
  protected readonly isCutting = computed(() => this.game().phase === 'cutting');
  private readonly cutSlider = viewChild<ElementRef<HTMLInputElement>>('cutSlider');

  /** How far through the shoe it is. */
  protected readonly shoe = computed(() => {
    const game = this.game();
    if (game.phase === 'betting' && blackjack.needsCut(game)) return 'shuffle next deal';
    return `${game.shoe.length} cards left`;
  });

  protected readonly dealerCards = computed((): readonly CardSlot[] => {
    const { dealer, phase } = this.game();
    if (!dealer.length) return emptySlots(2);
    return phase === 'betting' ? dealer : [dealer[0], 'hidden'];
  });
  protected readonly dealerTotal = computed(() => {
    const { dealer, phase } = this.game();
    if (!dealer.length) return '';
    return describeTotal(phase === 'betting' ? dealer : dealer.slice(0, 1));
  });

  /** How the insurance turned out, if there was any. */
  protected readonly insurance = computed(() => {
    const { insurance, dealer } = this.game();
    if (!insurance) return undefined;
    const isWon = isTwoCard21(dealer);
    const text = `Insurance ${isWon ? 'won' : 'lost'} (${insurance.toLocaleString('en-US')})`;
    return { text, isWon };
  });

  /** Whether the insurance is on its way off each bet. */
  protected readonly isInsuring = signal(false);

  /** What's in front of the player: the hands, or where they'll go. */
  protected readonly hands = computed(() => {
    const { player, active, phase, handCount, wager } = this.game();
    const count = player.length || handCount;
    return Array.from({ length: count }, (_, i) => {
      const hand = player.at(i);
      return {
        name: spotName(i, count),
        title: count > 1 ? `Hand ${i + 1}` : 'You',
        id: hand?.id ?? i,
        cards: this.playerCards(hand),
        total: hand ? describeHand(hand) : '',
        effect: this.handEffect(hand),
        side: hand?.side ?? '',
        isDoubled: !!hand?.isDoubled,
        // A split hand gets its second card later than its first
        slidesFrom: hand?.isSplit ? 1 : 2,
        bet: hand?.bet ?? wager,
        isActive: phase === 'playing' && count > 1 && i === active,
      };
    });
  });
  /** Room for each hand, in characters. */
  protected readonly maxWidth = computed(() => (this.hands().length > 1 ? 13 : 30));

  protected readonly raiseWager = () => this.session.update(blackjack.raiseWager(this.game()));
  protected readonly lowerWager = () => this.session.update(blackjack.lowerWager(this.game()));

  constructor() {
    super();
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // More than two hands don't fit on a small phone, so follow the one in play, then go back to the dealer
    const inView = computed(() => {
      const { phase, active, player } = this.game();
      return phase === 'playing' && player.length > 2 ? `.player:nth-child(${active + 1})` : '.felt';
    });
    effect((onCleanup) => {
      if (!this.isInsuring()) return;
      const timer = setTimeout(() => this.isInsuring.set(false), PREMIUM_TIME);
      onCleanup(() => clearTimeout(timer));
    });
    // So the arrow keys move it right away
    afterRenderEffect(() => this.cutSlider()?.nativeElement.focus({ preventScroll: true }));
    afterRenderEffect(() => {
      element.querySelector(inView())?.scrollIntoView?.({ block: 'nearest' });
    });
  }

  private actions(game: blackjack.Game): Action[] {
    const redeal = () => {
      this.isInsuring.set(false);
      this.dealtAt = performance.now();
      this.play(blackjack.redeal(game));
    };
    const redeals = blackjack.canRedeal(game) ? this.session.redealActions(redeal) : [];
    if (game.phase === 'betting') {
      const isOne = game.handCount === 1;
      const max = blackjack.maxWager(game);
      return [
        betAction('Wager', game.wager, this.raiseWager, this.lowerWager),
        {
          key: 't',
          label: isOne ? 'Two hands' : 'To one hand',
          disabled: isOne && !blackjack.canPlayTwo(game),
          run: () => this.session.update(blackjack.switchHandCount(game)),
        },
        maxAction(game.wager, max.wager, () => this.session.update(max)),
        { key: 'd', label: 'Deal', isGuarded: true, run: () => this.deal(game) },
      ];
    }

    if (game.phase === 'cutting') {
      return [{ key: 'c', label: 'Cut', run: () => this.cut(game) }];
    }

    if (game.phase === 'insurance') {
      return [
        {
          key: 'i',
          label: 'Insurance',
          cost: blackjack.insuranceCost(game).toLocaleString('en-US'),
          run: () => this.insure(game),
        },
        { key: 'n', label: 'No thanks', run: () => this.play(blackjack.declineInsurance(game)) },
        ...redeals,
      ];
    }

    const cost = game.player[game.active].bet.toLocaleString('en-US');
    // Always all five, so they stay put from one card to the next
    return [
      { key: 'h', label: 'Hit', run: () => this.play(blackjack.hit(game)) },
      { key: 's', label: 'Stand', run: () => this.play(blackjack.stand(game)) },
      {
        key: 'u',
        label: 'Surrender',
        disabled: !blackjack.canSurrender(game),
        run: () => this.play(blackjack.surrender(game)),
      },
      {
        key: 'd',
        label: 'Double',
        cost,
        disabled: !blackjack.canDouble(game),
        startsRow: true,
        run: () => {
          if (performance.now() - this.dealtAt < DOUBLE_DELAY) return;
          this.play(blackjack.double(game));
        },
      },
      {
        key: 'p',
        label: 'Split',
        cost,
        disabled: !blackjack.canSplit(game),
        run: () => this.play(blackjack.split(game)),
      },
      ...redeals,
    ];
  }

  /** A hand you gave up stays face down until the round is over, then shows what it was. */
  private isFolded(): boolean {
    return this.game().phase === 'playing' || !!this.session.payout();
  }

  private playerCards(hand?: blackjack.PlayerHand): readonly CardSlot[] {
    if (!hand) return emptySlots(2);
    return hand.isSurrendered && this.isFolded() ? hand.cards.map(() => 'hidden') : hand.cards;
  }

  private handEffect(hand?: blackjack.PlayerHand): HandEffect | undefined {
    if (!hand) return undefined;
    if (hand.isSurrendered) return this.isFolded() ? 'folded' : 'revealed';
    if (isBust(hand.cards)) return 'broken';
    return hand.isStood ? 'pounded' : undefined;
  }

  private insure(game: blackjack.Game): void {
    const insured = blackjack.insure(game);
    // If it pays right away, the payout says it all
    this.isInsuring.set(!insured.result);
    this.play(insured);
  }

  /** The cards might have to be cut first. */
  private deal(game: blackjack.Game): void {
    if (blackjack.needsCut(game)) {
      this.cutAt.set(blackjack.SHOE_SIZE / 2);
      this.session.update(blackjack.shuffle(game));
      return;
    }
    this.dealtAt = performance.now();
    this.play(blackjack.deal(game));
  }

  private cut(game: blackjack.Game): void {
    this.dealtAt = performance.now();
    this.play(blackjack.cut(game, this.cutAt()));
  }

  /** Any card can end the round, even on the deal. */
  private play(game: blackjack.Game): void {
    if (game.result) this.session.finishHand(game, this.game().wager);
    else this.session.update(game);
  }
}

function spotName(index: number, count: number): string {
  return count > 1 ? `Hand ${index + 1}` : 'Wager';
}

function describeHand({ cards, isSplit, isSurrendered }: blackjack.PlayerHand): string {
  return isSurrendered ? 'Gave up' : describeTotal(cards, isSplit);
}

function describeTotal(cards: readonly Card[], isSplit = false): string {
  const { total, isSoft } = handValue(cards);
  if (total > 21) return `Bust, ${total}`;
  if (!isSplit && isTwoCard21(cards)) return 'Blackjack';
  return isSoft && total < 21 ? `Soft ${total}` : String(total);
}

function describeNextStep({ phase, player, active }: blackjack.Game): string {
  if (phase === 'betting') return 'Set your wager, then deal.';
  if (phase === 'cutting') return 'Slide to pick a spot, then cut.';
  if (phase === 'insurance') return 'The dealer shows an ace. Insurance?';
  return player.length > 1 ? `Hand ${active + 1}: hit or stand?` : 'Hit or stand?';
}

function describeResult({ result, dealer, player, insurance: insured }: blackjack.Game): HandResult | undefined {
  if (!result) return undefined;
  const { hands, insurance, total } = result;
  // A hand that goes against the first clashes with it
  const direction = hands.find(({ amount }) => amount)?.amount ?? 0;
  const bets: BetResult[] = hands.map(({ amount }, i) => ({
    name: spotName(i, hands.length),
    amount,
    isSide: amount * direction < 0,
  }));
  if (insurance) bets.push({ name: 'Insurance', amount: insurance, isSide: true });
  return {
    outcome: describeOutcome(result),
    bets,
    total,
    staked: player.reduce((sum, { bet }) => sum + bet, insured),
    lastHand: describeLoss(player, dealer),
  };
}

function describeLoss(player: readonly blackjack.PlayerHand[], dealer: readonly Card[]): string {
  if (player.some(({ cards }) => isBust(cards))) return 'You busted, in every sense.';
  // The dealer never had to play
  if (player.every(({ isSurrendered }) => isSurrendered)) return 'You surrendered. Unconditionally.';
  return `Finished off by the dealer's ${describeTotal(dealer).toLowerCase()}.`;
}

/** Leaves out the insurance, which doesn't change who won. */
function describeOutcome({ hands }: blackjack.Result): string {
  if (hands.length === 1) {
    return {
      blackjack: 'Blackjack',
      win: 'You win',
      push: 'Push',
      lose: 'Dealer wins',
      bust: 'You bust',
      surrender: 'You surrender',
    }[hands[0].outcome];
  }
  const total = hands.reduce((sum, { amount }) => sum + amount, 0);
  if (total) return total > 0 ? 'You win' : 'Dealer wins';
  return hands.some(({ amount }) => amount) ? 'Split decision' : 'Push';
}
