import { WritableSignal } from '@angular/core';
import { Point, RoomMap } from './floor-map';

/** In milliseconds, for each step when you click somewhere. */
const STEP_TIME = 20;

/** Gets you around a room a step at a time, to wherever you clicked. */
export class RoomWalk<Goal> {
  private walk?: { timer: ReturnType<typeof setInterval>; goal?: Goal };

  constructor(
    private readonly map: () => Pick<RoomMap, 'findPath'>,
    private readonly position: WritableSignal<Point>,
  ) {}

  get isWalking(): boolean {
    return !!this.walk;
  }

  /** Walks up to a door, then does whatever you went there for. Asking twice skips the walk. */
  goTo(goal: Goal, outside: Point, arrive: () => void): void {
    const isImpatient = this.walk?.goal === goal;
    this.stop();
    const path = this.map().findPath(this.position(), outside);
    if (isImpatient || !path.length || prefersReducedMotion()) {
      this.position.set(outside);
      arrive();
      return;
    }
    this.follow(path, (next) => this.position.set(next), arrive, goal);
  }

  follow(path: Point[], move: (next: Point) => void, arrive: () => void, goal?: Goal): void {
    this.stop();
    const timer = setInterval(() => {
      const next = path.shift();
      if (next) return move(next);
      this.stop();
      arrive();
    }, STEP_TIME);
    this.walk = { timer, goal };
  }

  stop(): void {
    clearInterval(this.walk?.timer);
    this.walk = undefined;
  }
}

/** Where a click was on the map, in characters. The middle of one is half way to the next. */
export function pointAt(
  { width, height }: Pick<RoomMap, 'width' | 'height'>,
  element: HTMLElement,
  { clientX, clientY }: MouseEvent,
): Point {
  const box = element.getBoundingClientRect();
  return { x: ((clientX - box.left) * width) / box.width, y: ((clientY - box.top) * height) / box.height };
}

/** Which of these is closest to a click, and how far from it, in pixels. */
export function closestTo(
  { width, height }: Pick<RoomMap, 'width' | 'height'>,
  element: HTMLElement,
  { clientX, clientY }: MouseEvent,
  points: readonly Point[],
): { point: Point; distance: number } {
  const box = element.getBoundingClientRect();
  return points
    .map((point) => ({
      point,
      distance: Math.hypot(
        box.left + ((point.x + 0.5) * box.width) / width - clientX,
        box.top + ((point.y + 0.5) * box.height) / height - clientY,
      ),
    }))
    .reduce((best, other) => (other.distance < best.distance ? other : best));
}

export function prefersReducedMotion(): boolean {
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
