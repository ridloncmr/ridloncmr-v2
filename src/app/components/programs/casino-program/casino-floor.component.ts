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
import { CasinoPerksComponent } from '../casino/casino-perks.component';
import { CasinoTrayComponent } from '../casino/casino-tray.component';
import { closedFor, isOnFire, pick } from './casino-run';
import { CasinoRunService } from './casino-run.service';
import { DENIED, ENTER, OCCUPIED, PatronKind, PATRONS, VISITORS } from './flavor';
import { DoorLightComponent } from './door-light.component';
import * as map from './floor-map';
import { closestTo, prefersReducedMotion, RoomWalk } from './room-walk';

type Patron = PatronKind & map.Point;

/** The doors in the walls, which aren't on any list. */
type DoorId = 'shop' | 'bathroom';

/** Someone who had to go. */
interface BathroomTrip {
  id: PatronKind['id'];
  stage: 'going' | 'inside' | 'leaving';
  to: map.Point;
  /** How many more steps they'd take inside, or wait for you to get out of the way. */
  left: number;
}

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
/** For each step someone takes to the bathroom, in milliseconds. */
const TRIP_STEP_TIME = 350;
/** How many of those they put up with you being in the way. */
const TRIP_PATIENCE = 20;
/** How many steps you take before someone who talked to you has more to say. */
const CHAT_GAP = 25;
/**
 * The padding and lines around the trinkets and the snacks, in pixels. The extra makes up for the snacks
 * growing a little once they're wider, or they'd go back and forth.
 */
const ROOM_AROUND = 16;
const ROOM_TO_GROW = 16;

/**
 * The casino as a map, with you on it. Click a block, someone or the carpet to walk there, or steer with
 * the arrow keys.
 */
@Component({
  selector: 'app-casino-floor',
  imports: [CasinoPerksComponent, CasinoTrayComponent, DoorLightComponent],
  templateUrl: './casino-floor.component.html',
  styleUrl: './casino-floor.component.scss',
  host: { '(document:keydown)': 'handleKey($event)' },
})
export class CasinoFloorComponent {
  protected readonly casino = inject(CasinoRunService);
  readonly entered = output<map.PlaceId | 'shop'>();

  private readonly mapElement = viewChild.required<ElementRef<HTMLElement>>('floor');
  private readonly logElement = viewChild.required<ElementRef<HTMLElement>>('log');
  private readonly logBox = viewChild.required<ElementRef<HTMLElement>>('logBox');
  private readonly trinketsElement = viewChild.required<ElementRef<HTMLElement>>('trinkets');
  private readonly itemsElement = viewChild.required('items', { read: ElementRef<HTMLElement> });
  /** The snacks fit under the trinkets, instead of beside them. Only matters with the log under the map. */
  protected readonly isRoomy = signal(false);
  private steps = 0;
  /** When each patron last talked, in steps. */
  private readonly chats = new Map<string, number>();
  /** Whether the doors swing now and then. */
  protected readonly swings = !prefersReducedMotion();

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
  private readonly walk = new RoomWalk<map.PlaceId | DoorId>(this.map, this.position);
  private trip?: BathroomTrip;
  /** Steps until someone else has to go. */
  private untilTrip = rollTripGap();
  private readonly inBathroom = signal<PatronKind['id'] | undefined>(undefined);
  /** Everyone but whoever is in the bathroom, unless they have something for you after all. */
  protected readonly inSight = computed(() =>
    this.patrons().filter(({ id }) => id !== this.inBathroom() || this.casino.offers()[id]),
  );
  protected readonly blocks = computed(() => {
    const run = this.casino.run()!;
    const { hot, chips, stock } = run;
    return this.map().blocks.map((block) => {
      const { id, name, table } = block.place;
      const isHot = id === hot && !isOnFire(run);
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
        text:
          kind === 'name'
            ? map.center(name.toUpperCase(), text.length)
            : kind === 'note'
              ? map.center(note, text.length)
              : text,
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
    destroyRef.onDestroy(() => this.walk.stop());
    if (this.swings) {
      const timer = setInterval(() => this.moveTrip(), TRIP_STEP_TIME);
      destroyRef.onDestroy(() => clearInterval(timer));
    }
    const wide = window.matchMedia?.(WIDE_SCREEN);
    const short = window.matchMedia?.(SHORT_SCREEN);
    const update = () => {
      this.walk.stop();
      this.endTrip();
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
    const checkRoom = () => {
      const [box, trinkets, items] = [this.logBox(), this.trinketsElement(), this.itemsElement()].map(
        ({ nativeElement }) => nativeElement.offsetHeight,
      );
      const spare = box - trinkets - items - ROOM_AROUND;
      this.isRoomy.update((isRoomy) => spare >= (isRoomy ? 0 : ROOM_TO_GROW));
    };
    afterRenderEffect(() => {
      this.casino.snackSlots();
      this.casino.perks();
      this.map();
      checkRoom();
    });
    // What you're carrying can take some of its room. The tests don't have one of these.
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      checkRoom();
      showLatest();
    });
    afterRenderEffect(() => {
      for (const element of [this.logElement(), this.logBox(), this.trinketsElement(), this.itemsElement()]) {
        observer.observe(element.nativeElement);
      }
    });
    destroyRef.onDestroy(() => observer.disconnect());
  }

  /** Walks there, then goes in. */
  protected goTo(id: map.PlaceId): void {
    const { place, outside } = this.map().blockFor(id);
    this.walk.goTo(id, outside, () => this.enter(place));
  }

  /** Walks to a door in the wall, then tries it. */
  protected clickDoor(event: MouseEvent, id: DoorId): void {
    event.stopPropagation();
    this.press = undefined;
    this.walk.goTo(id, this.map()[id].outside, () => this.tryDoor(id));
  }

  private tryDoor(id: DoorId): void {
    if (id === 'shop') this.entered.emit('shop');
    else this.tryBathroom();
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
    if (isTouch && this.closestTo(press, this.inSight()).distance <= TOUCH_REACH_ON_BLOCK) return;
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
    const patron = this.closestTo(press, this.inSight());
    const isPatron = patron.distance <= (isMouse(event) ? MOUSE_REACH : TOUCH_REACH);
    this.walkToPoint(
      isPatron ? patron.point : this.closestTo(press, this.map().openSpots).point,
      isPatron,
    );
  }

  private closestTo(press: MouseEvent, points: readonly map.Point[]) {
    return closestTo(this.map(), this.mapElement().nativeElement, press, points);
  }

  private walkToPoint({ x, y }: map.Point, isPatron: boolean): void {
    this.walk.stop();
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
    this.walk.follow(path, move, () => this.wander());
  }

  protected handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.casino.dialog()) return;
    const step = map.STEPS[event.key];
    if (step) {
      event.preventDefault(); // or the page scrolls
      this.walk.stop();
      this.step(step);
    } else if (!event.repeat && /^[1-9]$/.test(event.key)) {
      this.goTo(map.PLACES[Number(event.key) - 1].id);
    }
  }

  private step(step: map.Point): void {
    const to = map.add(this.position(), step);
    const block = this.map().blockAt(to);
    if (block) return this.enter(block.place);
    for (const id of ['shop', 'bathroom'] as const) {
      if (map.isSame(to, this.map()[id].door)) return this.tryDoor(id);
    }
    if (!this.map().isOpen(to)) return;
    this.moveTo(to);
    this.wander();
  }

  /** One step over the carpet. If it's to talk to someone, they always have something to say. */
  private moveTo(to: map.Point, isVisit = false, isPassing = false): void {
    const from = this.position();
    const patron = this.inSight().find((patron) => map.isSame(patron, to));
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
          patron.id !== this.trip?.id &&
          Math.random() < WANDER_ODDS &&
          this.map().isOpen(to) &&
          !others.some((other) => map.isSame(other, to));
        return [...moved, canMove ? { ...patron, ...to } : patron];
      }, []),
    );
  }

  /** Has someone go to the bathroom now and then, or takes whoever is on their way a step further. */
  private moveTrip(): void {
    // They stay put while you're walking up to them, or looking at something
    if (this.walk.isWalking || this.casino.dialog()) return;
    const { trip } = this;
    if (!trip) {
      if (--this.untilTrip > 0) return;
      const able = PATRONS.filter(({ id }) => !this.casino.offers()[id]);
      if (!able.length) return this.endTrip();
      const { outside } = this.map().bathroom;
      this.trip = { id: pick(able).id, stage: 'going', to: outside, left: TRIP_PATIENCE };
      return;
    }
    // Whoever has something for you waits where you can see them
    if (this.casino.offers()[trip.id]) return this.endTrip();
    const patron = this.patrons().find(({ id }) => id === trip.id)!;
    if (trip.stage === 'inside') {
      if (--trip.left > 0 || this.isTaken(patron, trip.id)) return;
      this.inBathroom.set(undefined);
      const others = [this.position(), ...this.patrons()];
      this.trip = { ...trip, stage: 'leaving', to: spotByBathroom(this.map(), others), left: TRIP_PATIENCE };
      return;
    }
    const [next] = this.map().findPath(patron, trip.to);
    if (!next) {
      if (trip.stage === 'leaving') return this.endTrip();
      this.inBathroom.set(trip.id);
      this.trip = { ...trip, stage: 'inside', left: 6 + Math.floor(Math.random() * 10) };
    } else if (map.isSame(next, this.position())) {
      if (--trip.left < 0) this.endTrip();
    } else {
      // They squeeze past each other, too
      const { x, y } = patron;
      this.patrons.update((patrons) =>
        patrons.map((other) =>
          other.id === trip.id ? { ...other, ...next } : map.isSame(other, next) ? { ...other, x, y } : other,
        ),
      );
    }
  }

  private isTaken(point: map.Point, except: PatronKind['id']): boolean {
    const others = this.patrons().filter(({ id }) => id !== except);
    return [this.position(), ...others].some((other) => map.isSame(other, point));
  }

  private endTrip(): void {
    this.trip = undefined;
    this.untilTrip = rollTripGap();
    this.inBathroom.set(undefined);
  }
}

/** How many steps go by between two trips to the bathroom. */
function rollTripGap(): number {
  return 20 + Math.floor(Math.random() * 50);
}

/** Browsers say what a click came from, but its type doesn't. */
function isMouse(event: MouseEvent): boolean {
  return (event as PointerEvent).pointerType === 'mouse';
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
