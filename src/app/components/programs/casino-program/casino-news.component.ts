import { Component, computed, effect, inject } from '@angular/core';
import { SwipeAwayDirective } from '../casino/swipe-away.directive';
import { CasinoConfettiComponent } from './casino-confetti.component';
import { CasinoRunService } from './casino-run.service';
import { TITLES } from './titles';

/** How long you get to read about it, in milliseconds. */
const NEWS_TIME = 7000;
/** For a toast you dismissed to get off the screen. Matches the stylesheet. */
const LEAVE_TIME = 200;

/** The same, for someone who's looking for you. */
const CALL_TIME = 5000;

/**
 * A title you just earned, with confetti, or word from the floor while you're at a table. If there are a
 * few, they take turns.
 */
@Component({
  selector: 'app-casino-news',
  imports: [CasinoConfettiComponent, SwipeAwayDirective],
  template: `
    @for (title of news(); track title.id) {
      <app-casino-confetti />
      <div class="toast" appSwipeAway (swipedAway)="dismiss()">
        <b>New title: The {{ title.name }}</b>
        <div>{{ title.effect }}</div>
        <button type="button" aria-label="Dismiss">x</button>
      </div>
    }
    @for (call of call(); track call) {
      <div class="toast call" appSwipeAway (swipedAway)="dismissCall()">
        <div>{{ call }}</div>
        <button type="button" aria-label="Dismiss">x</button>
      </div>
    }
  `,
  styleUrl: './casino-news.component.scss',
  host: { role: 'status' },
})
export class CasinoNewsComponent {
  private readonly casino = inject(CasinoRunService);

  /** Only the first. A list, so the next one starts over with its own toast. */
  protected readonly news = computed(() =>
    this.casino
      .news()
      .slice(0, 1)
      .map((id) => ({ id, ...TITLES[id] })),
  );
  /** You can see it for yourself on the floor. */
  protected readonly call = computed(() =>
    this.casino.run()?.at && !this.casino.news().length ? this.casino.calls().slice(0, 1) : [],
  );
  private leaving?: ReturnType<typeof setTimeout>;
  private leavingCall?: ReturnType<typeof setTimeout>;

  constructor() {
    effect((onCleanup) => {
      if (!this.casino.news().length) return;
      const timer = setTimeout(() => this.casino.dismissNews(), NEWS_TIME);
      onCleanup(() => {
        clearTimeout(timer);
        clearTimeout(this.leaving);
      });
    });
    effect((onCleanup) => {
      if (!this.call().length) return;
      const timer = setTimeout(() => this.casino.dismissCall(), CALL_TIME);
      onCleanup(() => {
        clearTimeout(timer);
        clearTimeout(this.leavingCall);
      });
    });
  }

  protected dismiss(): void {
    this.leaving = setTimeout(() => this.casino.dismissNews(), LEAVE_TIME);
  }

  protected dismissCall(): void {
    this.leavingCall = setTimeout(() => this.casino.dismissCall(), LEAVE_TIME);
  }
}
