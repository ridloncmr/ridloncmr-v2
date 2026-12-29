import {
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { pick } from './casino-run';
import { CasinoRunService } from './casino-run.service';
import { DENIED, ENTER, PatronKind, PATRONS } from './flavor';
import * as map from './floor-map';

/** In milliseconds, for each step when you click a block. */
const STEP_TIME = 20;
/** Fits the big map with the log beside it. Matches the stylesheet. */
const WIDE_SCREEN = '(min-width: 1200px)';
/** How often a patron moves when you do. */
const WANDER_ODDS = 0.4;
/** How many steps you take before someone who talked to you has more to say. */
const CHAT_GAP = 25;

/** The casino as a map, with you on it. Click a block to walk there, or steer with the arrow keys. */
@Component({
  selector: 'app-casino-floor',
  templateUrl: './casino-floor.component.html',
  styleUrl: './casino-floor.component.scss',
  host: { '(document:keydown)': 'handleKey($event)' },
})
export class CasinoFloorComponent {
  protected readonly casino = inject(CasinoRunService);
  readonly entered = output<map.PlaceId>();

  private readonly logElement = viewChild.required<ElementRef<HTMLElement>>('log');
  private steps = 0;
  /** When each patron last talked, in steps. */
  private readonly chats = new Map<string, number>();
  private walk?: { timer: ReturnType<typeof setInterval>; id: map.PlaceId };

  /** Whether there's room for the big one. */
  private readonly isWide = signal(false);
  protected readonly map = computed(() => (this.isWide() ? map.WIDE_FLOOR : map.NARROW_FLOOR));
  /** Where you're standing: outside the last place you were in, or at the front door. */
  protected readonly position = linkedSignal(() => {
    const floor = this.map();
    const last = untracked(this.casino.lastPlace);
    return last ? floor.blockFor(last).outside : floor.entrance;
  });
  protected readonly patrons = linkedSignal(() => {
    const floor = this.map();
    const you = untracked(this.position);
    return PATRONS.map((patron) => ({ ...patron, ...randomSpot(floor, you) }));
  });
  protected readonly blocks = computed(() => {
    const { hot, chips, stock } = this.casino.run()!;
    return this.map().blocks.map((block) => {
      const { id, name, table } = block.place;
      const isHot = id === hot;
      const left = stock.filter(({ isSold }) => !isSold).length;
      const note = table
        ? isHot
          ? '* HOT *'
          : `${table.minimum} chips`
        : id === 'cashier'
          ? 'cash out'
          : left
            ? `${left} snack${left === 1 ? '' : 's'}`
            : 'sold out';
      const fill = ({ kind, text }: map.Part) => ({
        kind,
        text: kind === 'name' ? center(name.toUpperCase()) : kind === 'note' ? center(note) : text,
      });
      return {
        ...block,
        isHot,
        isShort: !!table && chips < table.minimum,
        label: `${name}, ${note}`,
        rows: block.rows.map(({ indent, parts }) => ({ indent, parts: parts.map(fill) })),
      };
    });
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => this.stopWalking());
    const query = window.matchMedia?.(WIDE_SCREEN);
    if (query) {
      const update = () => {
        this.stopWalking();
        this.isWide.set(query.matches);
      };
      update();
      query.addEventListener('change', update);
      destroyRef.onDestroy(() => query.removeEventListener('change', update));
    }
    afterRenderEffect(() => {
      this.casino.log();
      const log = this.logElement().nativeElement;
      log.scrollTop = log.scrollHeight;
    });
  }

  /** Walks there, then goes in. Asking twice skips the walk. */
  protected goTo(id: map.PlaceId): void {
    const isImpatient = this.walk?.id === id;
    this.stopWalking();
    const { place, outside } = this.map().blockFor(id);
    const path = this.map().findPath(this.position(), outside);
    if (isImpatient || !path.length || prefersReducedMotion()) {
      this.position.set(outside);
      this.enter(place);
      return;
    }
    const timer = setInterval(() => {
      const next = path.shift();
      if (next) return this.position.set(next);
      this.stopWalking();
      this.enter(place);
    }, STEP_TIME);
    this.walk = { timer, id };
  }

  protected handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = map.STEPS[event.key];
    if (step) {
      event.preventDefault(); // or the page scrolls
      this.stopWalking();
      this.step(step);
    } else if (!event.repeat && /^[1-9]$/.test(event.key)) {
      this.goTo(map.PLACES[Number(event.key) - 1].id);
    }
  }

  private step(step: map.Point): void {
    const from = this.position();
    const to = map.add(from, step);
    const patron = this.patrons().find((patron) => map.isSame(patron, to));
    const block = this.map().blockAt(to);
    if (block) return this.enter(block.place);
    if (!this.map().isOpen(to)) return;
    this.steps++;
    this.position.set(to);
    if (patron) this.squeezePast(patron, from);
    this.wander();
  }

  private enter(place: map.Place): void {
    const { id, table } = place;
    if (table && this.casino.run()!.chips < table.minimum) {
      this.casino.say(pick(DENIED).replace('%', String(table.minimum)));
      return;
    }
    const line = ENTER[id];
    if (line) this.casino.say(line);
    this.entered.emit(id);
  }

  /** You trade places, so nobody can block the way. They might have something to say about it. */
  private squeezePast({ name, lines }: PatronKind, from: map.Point): void {
    this.patrons.update((patrons) =>
      patrons.map((patron) => (patron.name === name ? { ...patron, ...from } : patron)),
    );
    if (this.steps - (this.chats.get(name) ?? -Infinity) < CHAT_GAP) return;
    this.chats.set(name, this.steps);
    this.casino.say(`${name}: ${pick(lines)}`, 'var(--color-accent-alt)');
  }

  /** Everyone else shuffles around as you do. */
  private wander(): void {
    this.patrons.update((patrons) =>
      patrons.reduce<typeof patrons>((moved, patron, i) => {
        const to = map.add(patron, pick(Object.values(map.STEPS)));
        const others = [...moved, ...patrons.slice(i + 1), this.position()];
        const canMove =
          Math.random() < WANDER_ODDS &&
          this.map().isOpen(to) &&
          !others.some((other) => map.isSame(other, to));
        return [...moved, canMove ? { ...patron, ...to } : patron];
      }, []),
    );
  }

  private stopWalking(): void {
    clearInterval(this.walk?.timer);
    this.walk = undefined;
  }
}

function center(text: string): string {
  const room = map.NAME_ROOM;
  const left = Math.floor((room - text.length) / 2);
  return text.padStart(text.length + left).padEnd(room);
}

/** Somewhere on the carpet that isn't right on top of you. */
function randomSpot(floor: map.FloorMap, you: map.Point): map.Point {
  return pick(floor.openSpots.filter(({ x, y }) => Math.abs(x - you.x) + Math.abs(y - you.y) > 3));
}

function prefersReducedMotion(): boolean {
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
