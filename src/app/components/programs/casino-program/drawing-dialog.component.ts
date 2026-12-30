import { Component, computed, effect, inject, signal } from '@angular/core';
import { Action } from '../casino/casino-rules';
import { CasinoDialogComponent, Choice } from './casino-dialog.component';
import { CasinoRunService, drawingName, drawingTime, prizeName } from './casino-run.service';
import { dealFor, ENTRANT_IDS, nextDrawing } from './drawing';
import { ENTRANT_NAMES, RACCOON_LINE, WINNER_LINES, YOU_WIN_LINE } from './flavor';
import { snackChoice, trinketChoice } from './item-choices';
import { newPerk } from './perks';
import { Item, needsRoom, whyNotTrade } from './trades';
import { normalTrinkets } from './trinkets';

/** How many names light up before it lands on one, and for how long, in milliseconds. It slows down. */
const FLICKS = 22;
const FASTEST_FLICK = 60;
const SLOWEST_FLICK = 420;
/** The longest bar, in characters. */
const BAR_LENGTH = 17;

/** Shows who won a drawing, and hands you the prize if that's you. The winner was picked long before this. */
@Component({
  selector: 'app-drawing-dialog',
  imports: [CasinoDialogComponent],
  template: `
    <app-casino-dialog [heading]="heading()" [choices]="choices()" [actions]="actions()">
      <p>Tonight’s prize: <b [style.color]="prize().color">{{ prize().name }}</b></p>
      @if (prize().effect; as effect) {
        <p>{{ effect }}</p>
      }
      <div class="tickets">
        @for (row of rows(); track row.id) {
          <div class="row" [class.lit]="row.id === lit()">
            <span>{{ row.name }}</span>
            <span aria-hidden="true">{{ row.bar }}</span>
            <span>{{ row.count }}</span>
          </div>
        }
      </div>
      <div class="winner" role="status">
        @if (isDone()) {
          <div>&gt;&gt;&gt; <b>{{ winnerName() }}</b> &lt;&lt;&lt;</div>
          <p class="said">{{ line() }}</p>
          @if (deal(); as deal) {
            <p>{{ deal }}</p>
          }
          @if (problem(); as problem) {
            <p class="problem">{{ problem }}</p>
          } @else if (isFull()) {
            <p>You don’t have room for it. What do you leave behind? It’ll be gone.</p>
          }
        }
      </div>
      @if (isDone()) {
        <p>{{ next() }}</p>
      }
    </app-casino-dialog>
  `,
  styleUrls: ['./dialog-body.scss', './drawing-dialog.component.scss'],
  host: { '(click)': 'skip()' },
})
export class DrawingDialogComponent {
  private readonly casino = inject(CasinoRunService);
  private readonly run = computed(() => this.casino.run()!);
  /** It's gone from the run the moment it's settled, just before this is. */
  private readonly drawing = this.run().raffle.held!;

  private readonly flick = signal(prefersReducedMotion() ? FLICKS : 0);
  protected readonly isDone = computed(() => this.flick() >= FLICKS);
  /** Goes around the names, and ends on the winner. */
  protected readonly lit = computed(() => {
    const { length } = ENTRANT_IDS;
    const winner = ENTRANT_IDS.indexOf(this.drawing.winner);
    return ENTRANT_IDS[(((winner - FLICKS + this.flick()) % length) + length) % length];
  });

  private readonly isYours = this.drawing.winner === 'you';
  private readonly terms = { prize: this.drawing.prize };
  protected readonly heading = computed(() => drawingName(this.drawing.round));
  protected readonly winnerName = computed(() => ENTRANT_NAMES[this.drawing.winner].toUpperCase());
  protected readonly prize = computed(() => {
    const { prize } = this.drawing;
    const name = prizeName(prize);
    if (prize.type === 'chips') return { name, color: 'var(--color-success)' };
    const { color, detail } =
      prize.type === 'trinket' ? trinketChoice(prize.id) : snackChoice(this.run(), newPerk(prize.id, this.run().peak));
    return { name, color, effect: detail };
  });
  protected readonly rows = computed(() => {
    const { tickets } = this.drawing;
    const most = Math.max(...Object.values(tickets));
    return ENTRANT_IDS.map((id) => {
      const length = Math.ceil((tickets[id] / Math.max(most, BAR_LENGTH)) * BAR_LENGTH);
      return { id, name: ENTRANT_NAMES[id], count: tickets[id], bar: '#'.repeat(length) };
    });
  });
  protected readonly line = computed(() => {
    const { winner, prize } = this.drawing;
    if (winner === 'you') return YOU_WIN_LINE;
    const isRaccoon = winner === 'barb' && prize.type === 'trinket' && prize.id === 'raccoon';
    return `${ENTRANT_NAMES[winner]}: “${isRaccoon ? RACCOON_LINE : WINNER_LINES[winner][prize.type]}”`;
  });
  protected readonly deal = computed(() =>
    dealFor(this.drawing, this.run().peak)
      ? `${ENTRANT_NAMES[this.drawing.winner]} might part with it. Ask on the floor, before the next drawing.`
      : undefined,
  );
  protected readonly next = computed(() => {
    const { next } = this.run().raffle;
    const round = nextDrawing(this.run());
    if (!next || !round) return 'That was the last drawing of the night.';
    return `Next drawing: ${drawingTime(round)}. Prize: ${prizeName(next)}.`;
  });

  protected readonly problem = computed(() =>
    this.isYours ? whyNotTrade(this.run(), this.terms) : undefined,
  );
  protected readonly isFull = computed(() => this.isYours && needsRoom(this.run(), this.terms));

  protected readonly choices = computed((): Choice[] => {
    if (!this.isDone() || !this.isFull() || this.problem()) return [];
    const run = this.run();
    const drop = (item: Item) => () => this.casino.closeDrawing({ drop: item });
    return this.drawing.prize.type === 'snack'
      ? run.perks.map((perk) => ({ ...snackChoice(run, perk), run: drop(perk.id) }))
      : normalTrinkets(run).map((id) => ({ ...trinketChoice(id), run: drop(id) }));
  });
  protected readonly actions = computed((): Action[] => {
    if (!this.isDone()) return [{ key: 'enter', label: 'Skip', run: () => this.skip() }];
    const leave = () => this.casino.closeDrawing();
    if (!this.isYours || this.problem()) return [{ key: 'enter', label: 'OK', run: leave }];
    // Not with Esc, or a stray one could lose you the prize
    if (this.isFull()) return [{ key: 'n', label: 'No, leave it', run: leave }];
    return [{ key: 'enter', label: 'Take it', run: () => this.casino.closeDrawing({}) }];
  });

  constructor() {
    effect((onCleanup) => {
      const flick = this.flick();
      if (flick >= FLICKS) return;
      const time = FASTEST_FLICK + (SLOWEST_FLICK - FASTEST_FLICK) * (flick / FLICKS) ** 3;
      const timer = setTimeout(() => this.flick.set(flick + 1), time);
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected skip(): void {
    if (!this.isDone()) this.flick.set(FLICKS);
  }
}

function prefersReducedMotion(): boolean {
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
