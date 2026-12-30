import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, signal, untracked } from '@angular/core';
import { BaseProgramComponent } from '../base-program.component';
import { CasinoPayoutComponent } from '../casino/casino-payout.component';
import { payoutPower, Payout } from '../casino/casino-payout';
import { Action, betAction, BetResult, HandResult, maxAction } from '../casino/casino-rules';
import { CasinoSession } from '../casino/casino-session';
import { CasinoShellComponent } from '../casino/casino-shell.component';
import { LowerBetDirective } from '../casino/lower-bet.directive';
import * as slots from './slots-game';
import { cellId, countSymbol, countWays, drawReels, findWins, Grid, Line, REELS, ROWS, Way } from './slots-reels';
import { SlotsLineComponent } from './slots-line.component';
import { HELP, HOUSE_SCORES, PAY_TABLE, STEPS } from './slots-rules';
import { ART, isWild, JACKPOTS, PAY_SYMBOLS, SlotSymbol } from './slots-symbols';

/** In milliseconds. */
const FIRST_STOP = 450;
const STOP_GAP = 180;
/** Added to each reel that could still win the free spins. */
const SUSPENSE = 600;
const SCROLL_TIME = 80;
/** Between free spins. */
const FREE_SPIN_GAP = 600;
/** After a win that wasn't counted up, to see what it was. */
const FREE_WIN_GAP = 1300;
/** For each way as a win is counted up. The more there are, the faster it goes. */
const SLOWEST_COUNT = 420;
const COUNT_TIME = 2600;
const MOST_COUNTED = 16;
/** On the last one. */
const COUNTED_PAUSE = 500;
/** How long the wager shows as it's taken. The stylesheet hides it just before that. */
const COST_TIME = 900;

/** Before the wins show one at a time, so the payout can finish. */
const FIRST_LINE = 1400;
const LINE_TIME = 1500;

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
  imports: [CasinoPayoutComponent, CasinoShellComponent, DecimalPipe, LowerBetDirective, SlotsLineComponent],
  templateUrl: './slots-program.component.html',
  styleUrl: './slots-program.component.scss',
})
export class SlotsProgramComponent extends BaseProgramComponent {
  /** A win being counted up. The game doesn't move on until it's done. */
  private readonly count = signal<{ ways: Way[]; index: number } | undefined>(undefined);
  private readonly isCounting = computed(() => !!this.count());

  protected readonly session: CasinoSession<slots.Game> = new CasinoSession(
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
      hint: (game) => (this.count() ? 'Adding it up...' : describeNextStep(game)),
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
  protected readonly won = computed(
    () => slots.amountWon(this.game()) + (this.countTotal()?.total ?? 0),
  );
  protected readonly jackpots = computed(() => {
    const { jackpots, wager } = this.game();
    return JACKPOTS.map((id) => ({
      id,
      name: PART_NAMES[id],
      amount: Math.floor(jackpots[wager][id]),
    }));
  });

  /** The grid, while it's just sitting there. Free spins move on too soon to go over the wins. */
  private readonly restingGrid = computed(() => {
    const { grid, phase, round, result } = this.game();
    const isResting =
      phase === 'betting' ? !!result : phase === 'bonus' || (phase === 'free' && !round!.free!.played);
    return isResting ? grid : undefined;
  });
  private readonly lines = computed(() => {
    const grid = this.restingGrid();
    return grid ? findWins(grid).lines : [];
  });
  /** Which of the lines is on its own right now, if they aren't all showing. */
  private readonly lineIndex = signal<number | undefined>(undefined);
  protected readonly line = computed(() => {
    const count = this.count();
    if (count) {
      const { line, number, cells } = count.ways[count.index];
      const amount = this.lineAmount(line) / line.ways;
      return { ...line, cells, amount, way: line.ways > 1 ? number : undefined };
    }
    const line = this.lines()[this.lineIndex() ?? -1];
    return line && { ...line, amount: this.lineAmount(line), way: undefined };
  });
  /** What's been counted so far, which looks like the total of a payout. */
  protected readonly countTotal = computed((): Payout | undefined => {
    const count = this.count();
    if (!count) return undefined;
    const game = this.game();
    const total = (count.ways[count.index].total * game.wager) / 10;
    return {
      stage: 'total',
      chips: [],
      subtotal: 0,
      total,
      extras: [],
      applied: 0,
      stake: game.wager,
      isCounted: true,
      // Until it makes up for the wager, along with the rest of the round
      isPartial: slots.amountWon(game) + total < game.wager,
      power: payoutPower(total, game.wager),
      bankroll: game.chips,
    };
  });

  protected readonly reels = computed(() => {
    const { grid, phase, round, result } = this.game();
    const isSpinning = phase === 'spinning';
    const line = this.line();
    const winning = new Set(
      line?.cells ?? (!isSpinning && (round || result) ? findWins(grid).cells : []),
    );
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
            isDim:
              winning.size > 0 &&
              !winning.has(id) &&
              (isPaying(symbol) || (!!line && isWild(symbol))),
          };
        }),
      };
    });
  });
  protected readonly reelsLabel = computed(() => {
    const { grid, phase } = this.game();
    if (phase === 'spinning') return 'The reels are spinning';
    const reels = grid.map((symbols, reel) => `Reel ${reel + 1}: ${symbols.join(', ')}`);
    const wins = this.lines().map((line) => {
      const ways = `${line.ways} ${line.ways === 1 ? 'way' : 'ways'}`;
      return `${line.symbol} on ${line.reels} reels, ${ways}, wins ${format(this.lineAmount(line))}`;
    });
    return [...reels, ...wins].join('. ');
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
  protected readonly lowerWager = () => this.session.update(slots.lowerWager(this.game()));

  constructor() {
    super();
    effect((onCleanup) => {
      if (!this.cost()) return;
      const timer = setTimeout(() => this.cost.set(undefined), COST_TIME);
      onCleanup(() => clearTimeout(timer));
    });
    effect((onCleanup) => {
      const count = this.count();
      if (!count) return;
      // Starting over ends the round
      if (this.game().phase !== 'spinning') return this.count.set(undefined);
      if (!this.session.playing()) return;
      const { ways, index } = count;
      const isLast = index === ways.length - 1;
      const time = Math.min(SLOWEST_COUNT, COUNT_TIME / ways.length);
      const timer = setTimeout(
        () => (isLast ? this.settle() : this.count.set({ ways, index: index + 1 })),
        isLast ? COUNTED_PAUSE : time,
      );
      onCleanup(() => clearTimeout(timer));
    });
    // Goes over the wins one at a time, then all together, until the next spin
    effect((onCleanup) => {
      const { length } = this.lines();
      this.lineIndex.set(undefined);
      if (!length || !this.session.inRun()) return;
      const showNext = () => {
        this.lineIndex.update((index = -1) => (index + 1 < length ? index + 1 : undefined));
        // A single one can just stay
        if (length > 1) timer = setTimeout(showNext, LINE_TIME);
      };
      let timer = setTimeout(showNext, FIRST_LINE);
      onCleanup(() => clearTimeout(timer));
    });
    // Everything that happens by itself. It stops when you leave the table, and picks up when you're back.
    effect((onCleanup) => {
      if (!this.session.inRun() || this.isCounting()) return;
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
        const gap = prefersReducedMotion() && findWins(grid).pays ? FREE_WIN_GAP : FREE_SPIN_GAP;
        timers.push(setTimeout(() => this.spin(), gap));
      }
    });
  }

  /** What a line paid, in chips. */
  private lineAmount({ pays }: Line): number {
    const { round, result, wager } = this.game();
    // The wager can change once the round is over
    return (pays * (round ? wager : (result?.wager ?? wager))) / 10;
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

    // The same ones all the way through, so they stay put
    const isBetting = game.phase === 'betting';
    const max = isBetting ? slots.maxWager(game) : game;
    const run = game.phase === 'spinning' ? () => this.settle() : () => this.spin();
    return [
      { ...betAction('Wager', game.wager, this.raiseWager, this.lowerWager), disabled: !isBetting },
      maxAction(game.wager, max.wager, () => this.session.update(max)),
      // Stopping the reels a moment too late would bet on another spin
      { key: 's', label: this.isCounting() ? 'Skip' : 'Spin', isGuarded: isBetting, run },
    ];
  }

  private spin(): void {
    this.stopped.set(0); // so the new symbols can't show before they start to move
    const { phase, wager } = this.game();
    this.session.update(slots.spin(this.game()));
    // Free spins don't take anything
    if (phase === 'betting') this.cost.set({ spin: this.game().hands, amount: wager });
  }

  /** Stops the reels, if they haven't already, and counts up what they won. The second time it moves on. */
  private settle(): void {
    this.stopped.set(REELS);
    const { lines } = findWins(this.game().grid);
    if (lines.length && !this.isCounting() && !prefersReducedMotion()) {
      this.count.set({ ways: countWays(lines, MOST_COUNTED), index: 0 });
      return;
    }
    this.count.set(undefined);
    this.advance(slots.settle(this.game()));
  }

  /** Only a round that pays gets a show. The rest already showed what they cost. */
  private advance(game: slots.Game): void {
    const { result } = game;
    if (result && slots.amountWon(game)) {
      // Bonuses still have to be added to what the reels won
      // unless it all comes to nothing
      const isCounted =
        (Object.keys(result.won).join() === 'reels' || !result.total) && !prefersReducedMotion();
      this.session.finishHand(game, result.wager, isCounted);
    } else this.session.update(game);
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
    if (won && !result.total) return 'You break even. Spin again.';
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
  const { won, wager, total, hasJackpot } = result;
  const parts = Object.entries(won) as [keyof typeof won, number][];
  const bets: BetResult[] = parts.map(([part, amount]) => ({ name: PART_NAMES[part], amount }));
  return {
    outcome: total >= 20 * wager ? 'Big win' : 'You win',
    bets,
    // The wager was taken when the reels started, so this is only what came back. If that's just the
    // wager, it's not a win.
    total: total && total + wager,
    lastHand: 'Finished off by a one-armed bandit.',
    isQuiet: total <= 0,
    isJackpot: hasJackpot,
    isPartial: total < 0,
  };
}

function format(chips: number): string {
  return chips.toLocaleString('en-US');
}
