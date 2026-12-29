import { DecimalPipe } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RunStats } from './casino-stats';
import { CasinoStatsComponent } from './casino-stats.component';
import { cleanName, NAME_LENGTH, Score } from './casino-storage';

export interface BankedRun {
  score: Score;
  /** The board before this score. */
  board: Score[];
  /** Where the score lands, from 0, or -1 if it misses the board. */
  place: number;
  /** What one hand is called. */
  handName: string;
  /** The score already has its name, so there's no need to ask. */
  isSigned?: boolean;
  /** The most chips held. */
  peak: number;
  /** Missing for a run that started before these were counted. */
  stats?: RunStats;
}

/**
 * A score that makes the board climbs to its place, pushes the rest down and gets signed. One that
 * doesn't bumps against the bottom and drops off.
 */
type Stage = 'start' | 'climb' | 'push' | 'name' | 'bump' | 'done';

/** How many rows show at once. All of them would push the buttons off short screens. */
const ROWS_SHOWN = 6;

/** An arcade leaderboard, for a run that was just banked. */
@Component({
  selector: 'app-casino-leaderboard',
  imports: [CasinoStatsComponent, DecimalPipe],
  templateUrl: './casino-leaderboard.component.html',
  styleUrl: './casino-leaderboard.component.scss',
})
export class CasinoLeaderboardComponent implements OnInit {
  readonly run = input.required<BankedRun>();
  readonly named = output<string>();
  readonly finished = output<void>();

  private readonly injector = inject(Injector);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');
  private timers: ReturnType<typeof setTimeout>[] = [];

  protected readonly nameLength = NAME_LENGTH;
  protected readonly stage = signal<Stage>('start');
  /** Set once the score is signed. */
  protected readonly name = signal('');
  protected readonly missed = computed(() => this.run().place < 0);
  private readonly pushed = computed(
    () => !this.missed() && ['push', 'name', 'done'].includes(this.stage()),
  );

  /** The scores that were already there. Each slot is a row of the board, from the top. */
  protected readonly rows = computed(() => {
    const { board, place } = this.run();
    return board.map((score, i) => {
      const slot = this.pushed() && i >= place ? i + 1 : i;
      return { ...score, slot, out: slot >= board.length };
    });
  });
  /** Your score starts just under the board. */
  protected readonly mySlot = computed(() => {
    const { board, place } = this.run();
    return this.missed() || this.stage() === 'start' ? board.length : place;
  });
  protected readonly rowsShown = ROWS_SHOWN;
  /** The first row in view. */
  protected readonly scroll = computed(() => {
    // Under the last place there's a row for a score that's still climbing, or falling
    const settled = this.stage() === 'done' || this.stage() === 'name';
    const bottom = this.run().board.length + (settled ? 0 : 1) - ROWS_SHOWN;
    return Math.max(0, Math.min(bottom, this.mySlot() - 2));
  });
  /** Longer the further it has to go. */
  protected readonly climbTime = computed(() => {
    const { board, place } = this.run();
    return 500 + 150 * (board.length - place);
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.timers.forEach((timer) => clearTimeout(timer)));
  }

  ngOnInit(): void {
    if (this.run().isSigned) this.name.set(this.run().score.name);
    if (this.missed()) {
      this.at(900, () => this.stage.set('bump'));
      this.at(2000, () => this.finish());
      return;
    }
    const landed = 900 + this.climbTime();
    this.at(900, () => this.stage.set('climb'));
    this.at(landed + 250, () => this.stage.set('push'));
    this.at(landed + 1000, () => (this.run().isSigned ? this.finish() : this.askForName()));
  }

  protected clean(input: HTMLInputElement): void {
    input.value = cleanName(input.value);
  }

  protected sign(event: Event, name: string): void {
    event.preventDefault();
    this.name.set(cleanName(name) || this.run().score.name);
    this.named.emit(this.name());
    this.finish();
  }

  private askForName(): void {
    this.stage.set('name');
    // It starts blank, to show the cursor and the slots. Saving it blank signs with last time's name.
    afterNextRender(() => this.nameInput()?.nativeElement.focus(), { injector: this.injector });
  }

  private finish(): void {
    this.stage.set('done');
    this.finished.emit();
  }

  private at(time: number, run: () => void): void {
    this.timers.push(setTimeout(run, time));
  }
}
