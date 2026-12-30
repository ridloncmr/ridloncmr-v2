import { computed, Directive } from '@angular/core';
import { BaseProgramComponent } from '../base-program.component';
import { Card } from '../casino/cards';
import { CardSlot, emptySlots, HandEffect } from '../casino/casino-hand.component';
import { signed } from '../casino/casino-payout';
import { Action, betAction, HandResult, maxAction } from '../casino/casino-rules';
import { CasinoSession } from '../casino/casino-session';
import * as videoPoker from './video-poker-game';

const WAGER_LABEL = `Wager x${videoPoker.HAND_COUNT}`;

/** Such as +4.9K. The small hands have no room for more, and the result has the exact amount. */
const SHORT_AMOUNT = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});

/** One video poker machine. Every variant extends it, and shares its template and styles. */
@Directive()
export abstract class VideoPokerComponent extends BaseProgramComponent {
  protected readonly session: CasinoSession<videoPoker.Game>;

  protected readonly cards = computed<readonly CardSlot[]>(() => {
    const { cards, drawn } = this.session.game();
    return drawn[0] ?? (cards.length ? cards : emptySlots(videoPoker.HAND_SIZE));
  });
  protected readonly description = computed(() => {
    const { cards, drawn } = this.session.game();
    if (!cards.length) return '';
    const payout = this.payouts()[0];
    const won = payout === undefined ? '' : payout ? signed(payout) : 'even';
    return `${this.variant.describe(drawn[0] ?? cards)} ${won}`.trim();
  });
  /** What each winning hand came out ahead, once the payout is done showing it. */
  private readonly payouts = computed((): (number | undefined)[] => {
    const { result } = this.session.game();
    if (!result || this.session.payout()) return [];
    return netAmounts(result).map((amount, i) => (result.won[i] ? amount : undefined));
  });
  protected readonly outcome = computed(() => this.describeOutcome(this.session.game().drawn[0]));
  /** The hands that only join in for the draw. Until then they show the cards you're holding. */
  protected readonly otherHands = computed(() => {
    const { cards, held, drawn } = this.session.game();
    const waiting = cards.length
      ? cards.map((card, i): CardSlot => (held.includes(i) ? card : 'hidden'))
      : emptySlots(videoPoker.HAND_SIZE);
    return Array.from({ length: videoPoker.HAND_COUNT - 1 }, (_, i) => {
      const final = drawn[i + 1];
      const payout = this.payouts()[i + 1];
      return {
        spot: spotName(i + 1),
        cards: final ?? waiting,
        payout: payout === undefined ? '' : payout ? SHORT_AMOUNT.format(payout) : 'even',
        ...this.describeOutcome(final),
      };
    });
  });
  protected readonly mainSpot = spotName(0);
  protected readonly wagerLabel = WAGER_LABEL;
  protected readonly canHold = computed(
    () => this.session.playing() && this.session.game().phase === 'holding',
  );

  protected readonly raiseWager = () =>
    this.session.update(videoPoker.raiseWager(this.session.game()));
  protected readonly lowerWager = () =>
    this.session.update(videoPoker.lowerWager(this.session.game()));
  protected readonly toggleHold = (position: number) =>
    this.session.update(videoPoker.toggleHold(this.session.game(), position));

  constructor(private readonly variant: videoPoker.Variant) {
    super();
    const { title, steps, help, payTable, storageKey, houseScores } = variant;
    this.session = new CasinoSession<videoPoker.Game>(
      {
        title,
        steps,
        help,
        payTable,
        storageKey,
        houseScores,
        newGame: videoPoker.newGame,
        extra: videoPoker.toSave,
        isBetting: ({ phase }) => phase === 'betting',
        isBroke: videoPoker.isBroke,
        hint: describeNextStep,
        actions: (game) => this.actions(game),
        result: (game) => this.describeResult(game),
      },
      () => this.exitProgram(),
    );
  }

  /** How a hand looks after the draw. The cards that won rise, and a hand without any breaks. */
  private describeOutcome(cards?: readonly Card[]) {
    const pay = cards && this.variant.payFor(cards);
    const effect: HandEffect | undefined = cards && !pay ? 'broken' : undefined;
    return {
      // Something has to hold the line's height
      win: pay ? (pay.shortName ?? pay.name) : '\u00A0',
      effect,
      raised: pay
        ? cards.flatMap((card, i) => (this.variant.counts(card, cards) ? [i] : []))
        : [],
    };
  }

  private actions(game: videoPoker.Game): Action[] {
    if (game.phase === 'betting') {
      const max = videoPoker.maxWager(game);
      return [
        { ...betAction('Wager', game.wager, this.raiseWager, this.lowerWager), label: WAGER_LABEL },
        maxAction(game.wager, max.wager, () => this.session.update(max)),
        {
          key: 'd',
          label: 'Deal',
          isGuarded: true,
          run: () => this.session.update(videoPoker.deal(game)),
        },
      ];
    }
    return [
      ...game.cards.map((_, position) => ({
        key: String(position + 1),
        label: `Hold ${position + 1}`,
        isKeyOnly: true,
        run: () => this.toggleHold(position),
      })),
      { key: 'd', label: 'Draw', isGuarded: true, run: () => this.draw(game) },
      ...this.session.redealActions(() => this.session.update(videoPoker.redeal(game))),
    ];
  }

  private draw(game: videoPoker.Game): void {
    const drawn = videoPoker.draw(game, this.variant.payFor);
    this.session.finishHand(drawn, drawn.result!.stake);
  }

  private describeResult({ result, drawn }: videoPoker.Game): HandResult | undefined {
    if (!result) return undefined;
    const { stake, total } = result;
    return {
      outcome: total >= 5 * stake ? 'Big win' : 'You win',
      bets: netAmounts(result).map((amount, i) => ({ name: spotName(i), amount })),
      total,
      lastHand: `Your last hand: ${this.variant.describe(drawn[0])}.`,
      isQuiet: total <= 0,
    };
  }
}

/** What each hand came out ahead or behind, with its share of the wager taken off. */
function netAmounts({ won, stake }: NonNullable<videoPoker.Game['result']>): number[] {
  return won.map((amount) => amount - stake / won.length);
}

/** Where what a hand won or lost pops up. */
function spotName(hand: number): string {
  return `Hand ${hand + 1}`;
}

function describeNextStep(game: videoPoker.Game): string {
  const { phase, held, result } = game;
  if (phase === 'holding') {
    if (!held.length) return 'Hold the cards you want to keep, then draw.';
    const drawing = videoPoker.HAND_SIZE - held.length;
    if (!drawing) return 'Holding all five cards. Draw to finish.';
    return `Holding ${held.length}, drawing ${drawing}.`;
  }
  if (videoPoker.isBroke(game)) return 'That was your last hand.';
  if (!result) return 'Set your wager for each hand, then deal.';
  if (result.total > 0) return 'Deal again.';
  if (!result.total) return 'You get your wager back. Deal again.';
  const paid = result.stake + result.total;
  return paid ? `Paid ${paid.toLocaleString('en-US')} back. Deal again.` : 'No win. Deal again.';
}
