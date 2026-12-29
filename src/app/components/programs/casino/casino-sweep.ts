import { computed, effect, signal } from '@angular/core';
import { CasinoGame } from './casino-rules';
import { CasinoSession } from './casino-session';

/** How long the cards take to leave. Matches the stylesheet for hands. */
const SWEEP_TIME = 250;

/**
 * Clears the last hand off the table before the next one. The cards need the `swept` effect while it's
 * active. Create it along with the component for the game.
 */
export class CasinoSweep<Game extends CasinoGame> {
  /** What to do once the table is clear. */
  private readonly next = signal<(() => void) | undefined>(undefined);
  readonly isActive = computed(() => !!this.next());

  constructor(
    private readonly session: CasinoSession<Game>,
    private readonly hasCards: (game: Game) => boolean,
    clearTable: (game: Game) => Game,
  ) {
    effect((onCleanup) => {
      const next = this.next();
      if (!next) return;
      // Stopped by a question, such as whether to start over
      if (!session.playing()) return this.next.set(undefined);
      const timer = setTimeout(() => {
        session.update(clearTable(session.game()));
        this.next.set(undefined);
        next();
      }, SWEEP_TIME);
      onCleanup(() => clearTimeout(timer));
    });
  }

  /** Clears the table, then deals. Right away if there's nothing to clear. */
  deal(deal: () => void): void {
    this.start(deal);
  }

  /** Changes a bet, which means the last hand is over and done with. */
  changeBet(game: Game): void {
    this.session.update(game);
    if (!this.isActive()) this.start(() => {});
  }

  private start(next: () => void): void {
    const game = this.session.game();
    if (!this.hasCards(game)) return next();
    this.session.update(game); // cuts the payout short
    this.next.set(next);
  }
}
