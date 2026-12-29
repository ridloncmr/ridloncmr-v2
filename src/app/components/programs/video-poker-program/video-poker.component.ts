import { computed, Directive } from '@angular/core';
import { BaseProgramComponent } from '../base-program.component';
import { CardSlot, emptySlots } from '../casino/casino-hand.component';
import { Action, betAction, HandResult } from '../casino/casino-rules';
import { CasinoSession } from '../casino/casino-session';
import * as videoPoker from './video-poker-game';

const WAGER_LABEL = `Wager x${videoPoker.HAND_COUNT}`;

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
    return cards.length ? this.variant.describe(drawn[0] ?? cards) : '';
  });
  /** The hands that only join in for the draw. Until then they show the cards you're holding. */
  protected readonly otherHands = computed(() => {
    const { cards, held, drawn } = this.session.game();
    const waiting = cards.length
      ? cards.map((card, i): CardSlot => (held.includes(i) ? card : 'hidden'))
      : emptySlots(videoPoker.HAND_SIZE);
    return Array.from({ length: videoPoker.HAND_COUNT - 1 }, (_, i) => {
      const final = drawn[i + 1];
      return {
        spot: spotName(i + 1),
        cards: final ?? waiting,
        // Something has to hold the line's height
        win: (final && this.variant.payFor(final)?.name) || '\u00A0',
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

  private actions(game: videoPoker.Game): Action[] {
    if (game.phase === 'betting') {
      return [
        { ...betAction('Wager', game.wager, this.raiseWager), label: WAGER_LABEL },
        {
          key: 'd',
          label: 'Deal',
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
      { key: 'd', label: 'Draw', run: () => this.draw(game) },
    ];
  }

  /** Only a draw that comes out ahead gets the whole show. Anything less would slow the game down. */
  private draw(game: videoPoker.Game): void {
    const drawn = videoPoker.draw(game, this.variant.payFor);
    const { total, stake } = drawn.result!;
    if (total > 0) this.session.finishHand(drawn, stake);
    else this.session.update(drawn);
  }

  private describeResult({ result, drawn }: videoPoker.Game): HandResult | undefined {
    if (!result) return undefined;
    const { won, stake, total } = result;
    return {
      outcome: total >= 5 * stake ? 'Big win' : 'You win',
      // The wager crashes into what the hands won
      bets: [
        ...won.flatMap((amount, i) => (amount ? [{ name: spotName(i), amount }] : [])),
        { name: 'Wager', amount: -stake, isSide: true },
      ],
      total,
      lastHand: `Your last hand: ${this.variant.describe(drawn[0])}.`,
      isQuiet: total <= 0,
    };
  }
}

/** Where a hand's winnings pop up. */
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
