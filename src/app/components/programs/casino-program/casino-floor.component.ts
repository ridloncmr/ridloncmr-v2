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
import { CasinoPerksComponent, perkLabel, slotsPerRow } from '../casino/casino-perks.component';
import { ActivePerk } from '../casino/casino-seat';
import { closedFor, pick, traySize } from './casino-run';
import { CasinoRunService } from './casino-run.service';
import { DENIED, ENTER, OCCUPIED, PatronKind, PATRONS, VISITORS } from './flavor';
import * as map from './floor-map';
import { TRINKET_SLOTS } from './trinkets';

type Patron = PatronKind & map.Point;

/** In milliseconds, for each step when you click somewhere. */
const STEP_TIME = 20;
/** Fits the big map, with the log beside it or under it. In between, the log beside it needs the room. */
const WIDE_SCREEN = '(min-width: 1100px), (min-width: 560px) and (max-width: 899px)';
/** Where the tall map wouldn't fit, or would push the log off the screen. */
const SHORT_SCREEN =
  '(max-width: 1099px) and (max-height: 799px), (min-width: 480px) and (max-width: 559px) and (max-height: 999px)';
/** How often a patron moves when you do. */
const WANDER_ODDS = 0.4;
/** How close to someone a click has to be, in pixels. They're a lot smaller than a finger. */
const MOUSE_REACH = 8;
const TOUCH_REACH = 22;
/** The same, on top of a block. Any more would make the block hard to hit. */
const TOUCH_REACH_ON_BLOCK = 10;
/** The biggest tray without Cargo Shorts. */
const PACK_RAT_SIZE = 4;
/** How many steps you take before someone who talked to you has more to say. */
const CHAT_GAP = 25;

/**
 * The casino as a map, with you on it. Click a block, someone or the carpet to walk there, or steer with
 * the arrow keys.
 */
@Component({
  selector: 'app-casino-floor',
  imports: [CasinoPerksComponent],
  templateUrl: './casino-floor.component.html',
  styleUrl: './casino-floor.component.scss',
  host: { '(document:keydown)': 'handleKey($event)' },
})
export class CasinoFloorComponent {
  protected readonly casino = inject(CasinoRunService);
  readonly entered = output<map.PlaceId>();

  private readonly mapElement = viewChild.required<ElementRef<HTMLElement>>('floor');
  private readonly logElement = viewChild.required<ElementRef<HTMLElement>>('log');
  private steps = 0;
  /** When each patron last talked, in steps. */
  private readonly chats = new Map<string, number>();
  /** Where you're on your way to, if that's a block. */
  private walk?: { timer: ReturnType<typeof setInterval>; id?: map.PlaceId | 'bathroom' };

  /**
   * Where the last click began. Touch screens move the click itself onto the nearest button, which could
   * be a block when you were after someone beside it.
   */
  protected press?: MouseEvent;

  /** The one that fits the screen. */
  protected readonly map = signal(map.NARROW_FLOOR);
  /** Where you're standing: outside the last place you were in, or at the front door. */
  protected readonly position = linkedSignal(() => {
    const floor = this.map();
    const last = untracked(this.casino.lastPlace);
    return last ? floor.blockFor(last).outside : floor.entrance;
  });
  /** The regulars, and anyone who's only here for a while. */
  private readonly cast = computed(
    () => [...PATRONS, ...VISITORS.filter(({ id }) => this.casino.offers()[id])],
    { equal: (a, b) => a.length === b.length && a.every((patron, i) => patron === b[i]) },
  );
  protected readonly patrons = linkedSignal<{ floor: map.FloorMap; cast: PatronKind[] }, Patron[]>({
    source: () => ({ floor: this.map(), cast: this.cast() }),
    computation: ({ floor, cast }, previous) => {
      const you = untracked(this.position);
      // Nobody moves because someone else came in
      const before = previous?.source.floor === floor ? previous.value : [];
      return cast.map(
        (kind) =>
          before.find(({ id }) => id === kind.id) ?? {
            ...kind,
            ...(kind.id === 'drunk' ? spotByBathroom(floor, [you, ...before]) : randomSpot(floor, you)),
          },
      );
    },
  });
  protected readonly trinketSlots = TRINKET_SLOTS;
  /**
   * How many spots there are for snacks. With Cargo Shorts there's always an empty one in sight, for as long
   * as there's something left to put in it.
   */
  protected readonly slots = computed(() => {
    const run = this.casino.run()!;
    const size = traySize(run);
    const held = run.perks.length;
    const isBig = size > PACK_RAT_SIZE || held > PACK_RAT_SIZE;
    return Math.max(held, isBig ? Math.min(size, 3 * (Math.floor(held / 3) + 1)) : size);
  });
  protected readonly itemsPerRow = computed(() => slotsPerRow(this.slots()));
  /** How many characters a row of items takes, to make it fit. The columns are as wide as each other. */
  protected readonly itemsLength = computed(() => rowLength(this.casino.perks(), this.itemsPerRow()));
  protected readonly blocks = computed(() => {
    const run = this.casino.run()!;
    const { hot, chips, stock } = run;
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
          : closedFor(run)
            ? 'closed'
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
    const wide = window.matchMedia?.(WIDE_SCREEN);
    const short = window.matchMedia?.(SHORT_SCREEN);
    const update = () => {
      this.stopWalking();
      this.map.set(
        wide?.matches ? map.WIDE_FLOOR : short?.matches ? map.SHORT_FLOOR : map.NARROW_FLOOR,
      );
    };
    update();
    for (const query of [wide, short]) {
      query?.addEventListener('change', update);
      destroyRef.onDestroy(() => query?.removeEventListener('change', update));
    }
    const showLatest = () => {
      const log = this.logElement().nativeElement;
      log.scrollTop = log.scrollHeight;
    };
    afterRenderEffect(() => {
      this.casino.log();
      showLatest();
    });
    // What you're carrying can take some of its room. The tests don't have one of these.
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(showLatest);
    afterRenderEffect(() => observer.observe(this.logElement().nativeElement));
    destroyRef.onDestroy(() => observer.disconnect());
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
    this.follow(path, (next) => this.position.set(next), () => this.enter(place), id);
  }

  /** Walks to the bathroom, then tries the door. Asking twice skips the walk, like with the blocks. */
  protected clickBathroom(event: MouseEvent): void {
    event.stopPropagation();
    this.press = undefined;
    const isImpatient = this.walk?.id === 'bathroom';
    this.stopWalking();
    const { outside } = this.map().bathroom;
    const path = this.map().findPath(this.position(), outside);
    if (isImpatient || !path.length || prefersReducedMotion()) {
      this.position.set(outside);
      this.tryBathroom();
      return;
    }
    this.follow(path, (next) => this.position.set(next), () => this.tryBathroom(), 'bathroom');
  }

  /** You stay on the floor either way. Nobody has ever been seen going in. */
  private tryBathroom(): void {
    if (this.casino.offers().bathroom) this.casino.meet('bathroom');
    else this.casino.say(OCCUPIED);
  }

  /** Goes in, unless a finger was after someone standing next to it. */
  protected clickBlock(event: MouseEvent, id: map.PlaceId): void {
    // The keyboard clicks too, but not anywhere in particular
    const isTouch = event.detail > 0 && !isMouse(event);
    const press = this.press ?? event;
    if (isTouch && this.closestTo(press, this.patrons()).distance <= TOUCH_REACH_ON_BLOCK) return;
    event.stopPropagation();
    this.press = undefined;
    this.goTo(id);
  }

  /** Walks up to someone who has something for you. */
  protected clickPatron(event: MouseEvent, { x, y }: Patron): void {
    event.stopPropagation();
    this.press = undefined;
    this.walkToPoint({ x, y }, true);
  }

  /** Walks to the carpet you clicked, or up to someone for a chat. */
  protected walkTo(event: MouseEvent): void {
    const press = this.press ?? event;
    this.press = undefined;
    const patron = this.closestTo(press, this.patrons());
    const isPatron = patron.distance <= (isMouse(event) ? MOUSE_REACH : TOUCH_REACH);
    this.walkToPoint(
      isPatron ? patron.point : this.closestTo(press, this.map().openSpots).point,
      isPatron,
    );
  }

  private walkToPoint({ x, y }: map.Point, isPatron: boolean): void {
    this.stopWalking();
    const path = this.map().findPath(this.position(), { x, y });
    if (!path.length) return;
    const last = path.at(-1)!;
    const move = (next: map.Point) => {
      const isLast = map.isSame(next, last);
      this.moveTo(next, isPatron && isLast, !isLast);
    };
    if (prefersReducedMotion()) {
      this.position.set(path.at(-2) ?? this.position());
      move(last);
      this.wander();
      return;
    }
    // Everyone else waits until you're there, or they'd walk off before you could talk to them
    this.follow(path, move, () => this.wander());
  }

  /** Which of these is closest to a click, and how far from it, in pixels. */
  private closestTo({ clientX, clientY }: MouseEvent, points: readonly map.Point[]) {
    const floor = this.map();
    const { left, top, width, height } = this.mapElement().nativeElement.getBoundingClientRect();
    return points
      .map((point) => ({
        point,
        distance: Math.hypot(
          left + ((point.x + 0.5) * width) / floor.width - clientX,
          top + ((point.y + 0.5) * height) / floor.height - clientY,
        ),
      }))
      .reduce((best, other) => (other.distance < best.distance ? other : best));
  }

  /** Takes a step at a time, then does whatever you went there for. */
  private follow(
    path: map.Point[],
    move: (next: map.Point) => void,
    arrive: () => void,
    id?: map.PlaceId | 'bathroom',
  ): void {
    const timer = setInterval(() => {
      const next = path.shift();
      if (next) return move(next);
      this.stopWalking();
      arrive();
    }, STEP_TIME);
    this.walk = { timer, id };
  }

  protected handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.casino.dialog()) return;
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
    const to = map.add(this.position(), step);
    const block = this.map().blockAt(to);
    if (block) return this.enter(block.place);
    if (map.isSame(to, this.map().bathroom.door)) return this.tryBathroom();
    if (!this.map().isOpen(to)) return;
    this.moveTo(to);
    this.wander();
  }

  /** One step over the carpet. If it's to talk to someone, they always have something to say. */
  private moveTo(to: map.Point, isVisit = false, isPassing = false): void {
    const from = this.position();
    const patron = this.patrons().find((patron) => map.isSame(patron, to));
    this.steps++;
    this.position.set(to);
    if (!patron) return;
    const hasOffer = !isPassing && !!this.casino.offers()[patron.id];
    this.squeezePast(patron, from, isVisit, hasOffer);
    if (hasOffer) this.casino.meet(patron.id);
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
  private squeezePast({ name, lines }: PatronKind, from: map.Point, isVisit: boolean, isQuiet: boolean): void {
    this.patrons.update((patrons) =>
      patrons.map((patron) => (patron.name === name ? { ...patron, ...from } : patron)),
    );
    if (isQuiet) return;
    if (!isVisit && this.steps - (this.chats.get(name) ?? -Infinity) < CHAT_GAP) return;
    this.chats.set(name, this.steps);
    this.casino.say(`${name}: ${pick(lines)}`, 'var(--color-accent-alt)');
  }

  /** Everyone else shuffles around as you do, except for whoever is waiting for you. */
  private wander(): void {
    this.patrons.update((patrons) =>
      patrons.reduce<typeof patrons>((moved, patron, i) => {
        const to = map.add(patron, pick(Object.values(map.STEPS)));
        const others = [...moved, ...patrons.slice(i + 1), this.position()];
        const canMove =
          !this.casino.offers()[patron.id] &&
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

/** Browsers say what a click came from, but its type doesn't. */
function isMouse(event: MouseEvent): boolean {
  return (event as PointerEvent).pointerType === 'mouse';
}

/** How many characters a row takes, with columns as wide as the longest one. */
function rowLength(perks: readonly ActivePerk[], size: number): number {
  const longest = Math.max(0, ...perks.map((perk) => perkLabel(perk).length));
  return size * longest + (size - 1) * ' | '.length;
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

/** A few steps from the bathroom, without standing in front of the door or on anyone. */
function spotByBathroom(floor: map.FloorMap, others: readonly map.Point[]): map.Point {
  const { outside } = floor.bathroom;
  const spots = floor.openSpots.filter((spot) => {
    const distance = Math.abs(spot.x - outside.x) + Math.abs(spot.y - outside.y);
    return distance > 1 && distance <= 4 && !others.some((other) => map.isSame(other, spot));
  });
  return pick(spots);
}

function prefersReducedMotion(): boolean {
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
