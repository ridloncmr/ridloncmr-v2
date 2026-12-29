import { DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

/** How long to hold before it counts, and between one step and the next. */
const HOLD_TIME = 450;
const REPEAT_TIME = 300;

/**
 * Lowers a bet when you right-click its button or hold it down. Holding on keeps going. The click that
 * ends a hold is swallowed, or it would raise the bet again.
 */
@Directive({
  selector: 'button[appLowerBet]',
  host: {
    // Or holding it selects the text, or opens the phone's own menu
    '[style.user-select]': "appLowerBet() ? 'none' : null",
    '[style.-webkit-user-select]': "appLowerBet() ? 'none' : null",
    '[style.-webkit-touch-callout]': "appLowerBet() ? 'none' : null",
    '[attr.title]': "appLowerBet() ? 'Right-click or hold to lower' : null",
    '(pointerdown)': 'press($event)',
    '(pointerup)': 'release()',
    '(pointerleave)': 'release()',
    '(pointercancel)': 'release()',
    '(contextmenu)': 'openMenu($event)',
  },
})
export class LowerBetDirective {
  /** Does nothing without one. */
  readonly appLowerBet = input<(() => void) | undefined>();

  private readonly button = inject<ElementRef<HTMLButtonElement>>(ElementRef).nativeElement;
  private timer?: ReturnType<typeof setTimeout>;
  /** The last press was a long one. */
  private wasHeld = false;
  private isTouching = false;

  constructor() {
    // Before the button's own listener. A click from the keyboard has no detail, and always counts.
    this.button.addEventListener(
      'click',
      (event) => {
        if (this.wasHeld && event.detail) event.stopImmediatePropagation();
        this.wasHeld = false;
      },
      { capture: true },
    );
    inject(DestroyRef).onDestroy(() => this.release());
  }

  protected press({ button, pointerType }: PointerEvent): void {
    this.release();
    this.wasHeld = false;
    this.isTouching = pointerType === 'touch';
    if (button || !this.appLowerBet()) return;
    this.timer = setTimeout(() => this.hold(), HOLD_TIME);
  }

  protected release(): void {
    clearTimeout(this.timer);
    this.isTouching = false;
  }

  protected openMenu(event: Event): void {
    if (!this.appLowerBet()) return;
    event.preventDefault();
    // Touch screens open it after a long press too, which already counted
    if (!this.isTouching && !this.wasHeld) this.appLowerBet()?.();
  }

  private hold(): void {
    if (this.button.disabled) return;
    this.wasHeld = true;
    this.appLowerBet()?.();
    this.timer = setTimeout(() => this.hold(), REPEAT_TIME);
  }
}
