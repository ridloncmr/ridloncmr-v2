import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, signal, untracked } from '@angular/core';
import { BaseProgramComponent } from '../base-program.component';
import { CasinoPayoutComponent } from '../casino/casino-payout.component';
import { Action, betAction, BetResult, HandResult } from '../casino/casino-rules';
import { CasinoSession } from '../casino/casino-session';
import { CasinoShellComponent } from '../casino/casino-shell.component';
import * as slots from './slots-game';
import { cellId, countSymbol, drawReels, findWins, Grid, REELS, ROWS } from './slots-reels';
import { HELP, HOUSE_SCORES, PAY_TABLE, STEPS } from './slots-rules';
import { ART, isWild, JACKPOTS, PAY_SYMBOLS, SlotSymbol } from './slots-symbols';

/** In milliseconds. */
const FIRST_STOP = 450;
const STOP_GAP = 180;
/** Added to each reel that could still win the free spins. */
const SUSPENSE = 600;
const SCROLL_TIME = 80;
/** Between free spins. Longer after a win, to see what it was. */
const FREE_SPIN_GAP = 600;
const FREE_WIN_GAP = 1300;
/** How long the wager shows as it's taken. The stylesheet hides it just before that. */
const COST_TIME = 900;

const PART_NAMES: Record<keyof slots.Round['won'], string> = {
  reels: 'Reels',
  free: 'Free spins',
  match: 'Match game',
  mini: 'Mini',
  minor: 'Minor',
  major: 'Major',
  grand: 'Grand',
};
/** Where each reel's share of the payout pops up. The jackpots have their own spots. */
const REEL_SPOTS = [null, PART_NAMES.reels, PART_NAMES.match, PART_NAMES.free, null];

@Component({
  selector: 'app-slots-program',
  imports: [CasinoPayoutComponent, CasinoShellComponent, DecimalPipe],
  templateUrl: './slots-program.component.html',
  styleUrl: './slots-program.component.scss',
})
export class SlotsProgramComponent extends BaseProgramComponent {
  protected readonly session = new CasinoSession<slots.Game>(
    {
      title: 'SLOTS',
      steps: STEPS,
      help: HELP,
      payTable: PAY_TABLE,
      storageKey: 'slots',
      houseScores: HOUSE_SCORES,
      handName: 'spin',
      newGame: slots.newGame,
      nextRun: slots.nextRun,
      extra: slots.toSave,
      isBetting: ({ phase }) => phase === 'betting',
      isBroke: slots.isBroke,
      hint: describeNextStep,
      actions: (game) => this.actions(game),
      result: (game) => describeResult(game),
    },
    () => this.exitProgram(),
  );
  protected readonly game = this.session.game;

  /** How many reels have come to a stop, from the left. */
  private readonly stopped = signal(REELS);
  /** What's going by on the ones that haven't. */
  private readonly blur = signal<Grid>([]);

  /** The wager that was just taken, on its way off the screen. */
  protected readonly cost = signal<{ spin: number; amount: number } | undefined>(undefined);

  protected readonly art = ART;
  /** The line down the side of each reel. */
  protected readonly edge = '+\n|\n|\n'.repeat(ROWS) + '+';
  protected readonly won = computed(() => slots.amountWon(this.game()));
  protected readonly jackpots = computed(() => {
    const { jackpots, wager } = this.game();
    return JACKPOTS.map((id) => ({
      id,
      name: PART_NAMES[id],
      amount: Math.floor(jackpots[wager][id]),
    }));
  });

  protected readonly reels = computed(() => {
    const { grid, phase, round, result } = this.game();
    const isSpinning = phase === 'spinning';
    const winning = new Set(!isSpinning && (round || result) ? findWins(grid).cells : []);
    const locked = new Set(round?.free?.locked);
    const blur = this.blur();
    return grid.map((symbols, reel) => {
      const isMoving = isSpinning && reel >= this.stopped();
      return {
        spot: REEL_SPOTS[reel],
        cells: symbols.map((symbol, row) => {
          const id = cellId(reel, row);
          const isBlurred = isMoving && !locked.has(id);
          return {
            symbol: isBlurred ? (blur[reel]?.[row] ?? symbol) : symbol,
            isBlurred,
            isWin: winning.has(id),
            // Only while there's a win to set apart, and never the bonus symbols
            isDim: winning.size > 0 && !winning.has(id) && isPaying(symbol),
          };
        }),
      };
    });
  });
  protected readonly reelsLabel = computed(() => {
    const { grid, phase } = this.game();
    if (phase === 'spinning') return 'The reels are spinning';
    return grid.map((symbols, reel) => `Reel ${reel + 1}: ${symbols.join(', ')}`).join('. ');
  });

  /** The bonus game on screen, if there is one. */
  protected readonly board = computed(() => {
    const game = this.game();
    const board = game.round?.board;
    if (!board) return undefined;
    const isDone = slots.isBoardDone(game);
    const tiles = board.tiles.map((tile, i) => {
      const isChosen = board.type === 'pick' ? board.picked === i : board.flipped.includes(i);
      // Once it's over, show what the rest were hiding
      const isOpen = isChosen || isDone;
      const label = tile === 'jackpot' && board.type === 'pick' ? board.jackpot.toUpperCase() : `${tile}x`;
      return {
        label: isOpen ? label : `Tile ${i + 1}, face down`,
        text: isOpen ? label : board.type === 'pick' ? String(i + 1) : '?',
        isOpen,
        isChosen,
        isWin: isDone && isChosen && (board.type === 'pick' || Number(tile) * game.wager === board.prize),
        // Each prize has a color, like the symbols, so pairs are easy to spot
        color: isOpen ? tileColor(tile) : '',
      };
    });
    return { type: board.type, isDone, tiles };
  });

  protected readonly raiseWager = () => this.session.update(slots.raiseWager(this.game()));

  constructor() {
    super();
    effect((onCleanup) => {
      if (!this.cost()) return;
      const timer = setTimeout(() => this.cost.set(undefined), COST_TIME);
      onCleanup(() => clearTimeout(timer));
    });
    // Everything that happens by itself. It stops when you leave the table, and picks up when you're back.
    effect((onCleanup) => {
      if (!this.session.inRun()) return;
      const { phase, round, grid } = this.game();
      const timers: ReturnType<typeof setTimeout>[] = [];
      onCleanup(() => timers.forEach((timer) => clearTimeout(timer)));

      if (phase === 'spinning') {
        this.stopped.set(0);
        this.blur.set(drawReels(Math.random));
        const stops = stopTimes(grid);
        if (!prefersReducedMotion()) timers.push(setInterval(() => this.scroll(), SCROLL_TIME));
        stops.forEach((time, reel) => {
          timers.push(setTimeout(() => this.stopped.set(reel + 1), time));
        });
        timers.push(setTimeout(() => this.settle(), stops.at(-1)! + 150));
      } else if (phase === 'free' && round!.free!.played) {
        const gap = findWins(grid).pays ? FREE_WIN_GAP : FREE_SPIN_GAP;
        timers.push(setTimeout(() => this.spin(), gap));
      }
    });
  }

  protected choose(index: number): void {
    this.session.update(slots.chooseTile(this.game(), index));
  }

  private actions(game: slots.Game): Action[] {
    if (game.phase === 'bonus') {
      return [
        {
          key: 'p',
          label: 'Play bonus',
          run: () => this.session.update(slots.openBonus(game)),
        },
      ];
    }

    if (game.phase === 'board') {
      const board = game.round!.board!;
      if (slots.isBoardDone(game)) {
        return [{ key: 'c', label: 'Continue', run: () => this.advance(slots.closeBoard(game)) }];
      }
      if (board.type === 'pick') {
        return board.tiles.map((_, i) => ({
          key: String(i + 1),
          label: `Tile ${i + 1}`,
          hasSpot: true,
          run: () => this.choose(i),
        }));
      }
      // It's all luck, so this is as good as choosing
      return [{ key: 'f', label: 'Flip any', run: () => this.flipAny(board) }];
    }

    // The same two all the way through, so they stay put
    const run = game.phase === 'spinning' ? () => this.settle() : () => this.spin();
    return [
      { ...betAction('Wager', game.wager, this.raiseWager), disabled: game.phase !== 'betting' },
      { key: 's', label: 'Spin', startsRow: true, run },
    ];
  }

  private spin(): void {
    this.stopped.set(0); // so the new symbols can't show before they start to move
    const { phase, wager } = this.game();
    this.session.update(slots.spin(this.game()));
    // Free spins don't take anything
    if (phase === 'betting') this.cost.set({ spin: this.game().hands, amount: wager });
  }

  /** Stops the reels, if they haven't already. */
  private settle(): void {
    this.stopped.set(REELS);
    this.advance(slots.settle(this.game()));
  }

  /** Only a round that pays gets a show. The rest already showed what they cost. */
  private advance(game: slots.Game): void {
    const { result } = game;
    if (result && slots.amountWon(game)) this.session.finishHand(game, result.wager);
    else this.session.update(game);
  }

  private flipAny({ tiles, flipped }: { tiles: readonly number[]; flipped: readonly number[] }): void {
    const left = tiles.flatMap((_, i) => (flipped.includes(i) ? [] : [i]));
    this.choose(left[Math.floor(Math.random() * left.length)]);
  }

  /** Moves the blur down a row. */
  private scroll(): void {
    const fresh = drawReels(Math.random);
    this.blur.update((blur) => blur.map((symbols, reel) => [fresh[reel][0], ...symbols.slice(0, -1)]));
  }
}

/** When each reel stops. The last ones take their time if two scatters are already in. */
function stopTimes(grid: Grid): number[] {
  if (prefersReducedMotion()) return grid.map(() => 0);
  let time = FIRST_STOP - STOP_GAP;
  return grid.map((_, reel) => {
    const scatters = countSymbol(grid.slice(0, reel), 'scatter');
    time += STOP_GAP + (scatters >= 2 ? SUSPENSE : 0);
    return time;
  });
}

function prefersReducedMotion(): boolean {
  return !!untracked(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

function isPaying(symbol: SlotSymbol): boolean {
  return !isWild(symbol) && symbol !== 'scatter' && symbol !== 'match';
}

function tileColor(tile: slots.PickTile): SlotSymbol {
  if (tile === 'jackpot') return 'grand';
  const index = slots.MATCH_PRIZES.indexOf(tile);
  return PAY_SYMBOLS[index < 0 ? 0 : index + 1];
}

function describeNextStep(game: slots.Game): string {
  const { phase, round, result } = game;
  if (phase === 'betting') {
    if (slots.isBroke(game)) return 'That was your last spin.';
    if (!result) return 'Set your wager, then spin.';
    const won = slots.amountWon(game);
    return won ? `Paid ${format(won)}. Spin again.` : 'No win. Spin again.';
  }
  const free = round!.free;
  if (phase === 'spinning') {
    return free?.played ? `Free spin ${free.played} of ${free.played + free.left}.` : 'Good luck.';
  }
  if (phase === 'free') {
    if (!free!.played) return `${free!.left} free spins! Wilds lock in place.`;
    return `Free spins left: ${free!.left}.`;
  }
  if (phase === 'bonus') {
    const [bonus] = round!.queue;
    if (bonus === 'match') return 'Match game! The first pair wins.';
    return `${bonus.toUpperCase()} on a wild! Pick 1 of 3 tiles.`;
  }

  const board = round!.board!;
  if (board.type === 'match') {
    if (!board.prize) return 'Flip tiles until two match.';
    return `Two ${board.prize / game.wager}x! You win ${format(board.prize)}.`;
  }
  const name = board.jackpot.toUpperCase();
  if (!board.prize) return `One of these is the ${name}.`;
  if (board.tiles[board.picked!] === 'jackpot') return `${name} JACKPOT! You win ${format(board.prize)}.`;
  return `Not the ${name}, but you win ${format(board.prize)}.`;
}

function describeResult({ result }: slots.Game): HandResult | undefined {
  if (!result) return undefined;
  const { won, wager, total } = result;
  const parts = Object.entries(won) as [keyof typeof won, number][];
  const bets: BetResult[] = parts.map(([part, amount]) => ({ name: PART_NAMES[part], amount }));
  return {
    outcome: total >= 20 * wager ? 'Big win' : 'You win',
    bets,
    // The wager was taken when the reels started, so this is only what came back
    total: total + wager,
    lastHand: 'Finished off by a one-armed bandit.',
    isQuiet: total <= 0,
    isPartial: total < 0,
  };
}

function format(chips: number): string {
  return chips.toLocaleString('en-US');
}
