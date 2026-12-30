import { Directive, output, signal } from '@angular/core';

/** How far to drag it before letting go dismisses it, in pixels. */
const SWIPE_DISTANCE = 40;

/** Click a toast or swipe it off the screen to dismiss it. The `toast` mixin does the moving. */
@Directive({
  selector: '[appSwipeAway]',
  host: {
    '[class.dragging]': '!!start()',
    '[class.dismissed]': 'isDismissed()',
    '[style.--x.px]': 'drag().x',
    '[style.--y.px]': 'drag().y',
    '(click)': 'dismiss()',
    '(pointerdown)': 'grab($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'release()',
    '(pointercancel)': 'reset()',
  },
})
export class SwipeAwayDirective {
  readonly swipedAway = output();

  protected readonly isDismissed = signal(false);
  protected readonly start = signal<{ x: number; y: number } | undefined>(undefined);
  protected readonly drag = signal({ x: 0, y: 0 });

  /** Letting go of a swipe can count as a click too. */
  protected dismiss(): void {
    if (this.isDismissed()) return;
    this.isDismissed.set(true);
    this.swipedAway.emit();
  }

  protected grab({ clientX, clientY }: PointerEvent): void {
    this.start.set({ x: clientX, y: clientY });
  }

  protected move({ clientX, clientY }: PointerEvent): void {
    const start = this.start();
    // There's nowhere to swipe it down to
    if (start) this.drag.set({ x: clientX - start.x, y: Math.min(0, clientY - start.y) });
  }

  protected release(): void {
    const { x, y } = this.drag();
    if (Math.hypot(x, y) < SWIPE_DISTANCE) return this.reset();
    this.start.set(undefined);
    this.drag.set({ x: x * 4, y: y * 4 }); // keeps going the way it was thrown
    this.dismiss();
  }

  protected reset(): void {
    this.start.set(undefined);
    this.drag.set({ x: 0, y: 0 });
  }
}
