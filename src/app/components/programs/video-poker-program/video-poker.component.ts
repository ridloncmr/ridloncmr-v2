import { computed, Directive } from '@angular/core';
import { BaseProgramComponent } from '../base-program.component';
import { CardSlot, emptySlots } from '../casino/casino-hand.component';
import { Action, betAction, HandResult } from '../casino/casino-rules';
import { CasinoSession } from '../casino/casino-session';
import * as videoPoker from './video-poker-game';

/** One video poker machine. Every variant extends it, and shares its template and styles. */
@Directive()
export abstract class VideoPokerComponent extends BaseProgramComponent {
  protected readonly session: CasinoSession<videoPoker.Game>;

  protected readonly cards = computed<readonly CardSlot[]>(() => {
    const { cards } = this.session.game();
    return cards.length ? cards : emptySlots(videoPoker.HAND_SIZE);
  });
  protected readonly description = computed(() => {
    const { cards } = this.session.game();
    return cards.length ? this.variant.describe(cards) : '';
  });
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
        betAction('Wager', game.wager, this.raiseWager),
        {
          key: 'd',
          label: 'Deal',
          startsRow: true,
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

  /** Only a hand that comes out ahead gets the whole show. Anything less would slow the game down. */
  private draw(game: videoPoker.Game): void {
    const drawn = videoPoker.draw(game, this.variant.pays);
    const { total, wager } = drawn.result!;
    if (total > 0) this.session.finishHand(drawn, wager);
    else this.session.update(drawn);
  }

  private describeResult({ result, cards }: videoPoker.Game): HandResult | undefined {
    if (!result) return undefined;
    const { won, wager, total } = result;
    return {
      outcome: total >= 20 * wager ? 'Big win' : 'You win',
      // The wager crashes into what the hand won
      bets: [
        { name: 'Hand', amount: won },
        { name: 'Wager', amount: -wager, isSide: true },
      ],
      total,
      lastHand: `Your last hand: ${this.variant.describe(cards)}.`,
      isQuiet: total <= 0,
    };
  }
}

function describeNextStep(game: videoPoker.Game): string {
  const { phase, held, result } = game;
  if (phase === 'holding') {
    if (!held.length) return 'Hold the cards you want to keep, then draw.';
    const drawing = videoPoker.HAND_SIZE - held.length;
    if (!drawing) return 'Holding all five. Draw to finish.';
    return `Holding ${held.length}, drawing ${drawing}.`;
  }
  if (videoPoker.isBroke(game)) return 'That was your last hand.';
  if (!result) return 'Set your wager, then deal.';
  if (result.total > 0) return 'Deal again.';
  return result.won ? 'You get your wager back. Deal again.' : 'No win. Deal again.';
}
