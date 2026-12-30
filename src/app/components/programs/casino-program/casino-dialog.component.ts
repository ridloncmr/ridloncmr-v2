import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { Action, buttonText } from '../casino/casino-rules';

/** Something to pick, with a number key while there are any left. */
export interface Choice {
  id: string;
  label: string;
  /** Drawn in characters, beside the rest. */
  icon?: string;
  /** What it does. */
  detail?: string;
  /** A CSS color. */
  color?: string;
  /** Goes over the first one of each group. */
  group?: string;
  groupColor?: string;
  isPicked?: boolean;
  disabled?: boolean;
  run: () => void;
}

/** What to call the keys that aren't on the button. */
const KEY_NAMES: Record<string, string> = { enter: 'Enter', escape: 'Esc' };

/**
 * The frame around everything that pops up in casino.exe, with its title, choices and buttons. While it's
 * open it takes every key, and nothing behind it can be clicked. What it's about goes inside.
 */
@Component({
  selector: 'app-casino-dialog',
  template: `
    <dialog
      #dialog
      tabindex="-1"
      aria-labelledby="casino-dialog-heading"
      (cancel)="$event.preventDefault(); press('escape')"
      (close)="reopen()"
    >
      <h2 id="casino-dialog-heading">{{ heading() }}</h2>
      <ng-content />
      @if (choices().length) {
        <div class="choices">
          @for (choice of choices(); track choice.id) {
            @if (choice.group && choice.group !== choices()[$index - 1]?.group) {
              <div class="group" [style.color]="choice.groupColor">{{ choice.group }}</div>
            }
            <button
              type="button"
              class="choice"
              [class.picked]="choice.isPicked"
              [attr.aria-pressed]="choice.isPicked ?? null"
              [disabled]="choice.disabled"
              (click)="click($event, choice.run)"
            >
              @if (choice.icon) {
                <span class="icon" aria-hidden="true" [style.color]="choice.color">{{ choice.icon }}</span>
              }
              <span>
                <b [style.color]="choice.color">{{ $index < 9 ? '[' + ($index + 1) + '] ' : '' }}{{ choice.label }}</b>
                @if (choice.detail) {
                  <span class="detail">{{ choice.detail }}</span>
                }
              </span>
            </button>
          }
        </div>
      }
      <div class="buttons">
        @for (action of actions(); track action.key) {
          <button type="button" [disabled]="action.disabled" (click)="click($event, action.run)">{{ textFor(action) }}</button>
        }
      </div>
    </dialog>
  `,
  styleUrl: './casino-dialog.component.scss',
})
export class CasinoDialogComponent {
  readonly heading = input.required<string>();
  readonly choices = input<readonly Choice[]>([]);
  /** The buttons at the bottom. The keys can be `enter` and `escape` too. */
  readonly actions = input<readonly Action[]>([]);
  /** For buttons that are part of what goes inside. The keys can be arrows, such as `arrowleft`. */
  readonly keys = input<readonly Action[]>([]);

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly element = computed(() => this.dialog().nativeElement);
  private isGone = false;

  constructor() {
    const before = document.activeElement;
    // Before anything else hears it, since games and the floor listen on the document
    const listener = (event: KeyboardEvent) => this.handleKey(event);
    window.addEventListener('keydown', listener, true);
    afterNextRender(() => this.show());
    inject(DestroyRef).onDestroy(() => {
      this.isGone = true;
      window.removeEventListener('keydown', listener, true);
      this.element().close?.();
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    });
  }

  private show(): void {
    const element = this.element();
    // Not every browser has these, and neither do the tests
    if (element.showModal) element.showModal();
    else element.setAttribute('open', '');
    element.focus({ preventScroll: true });
  }

  /** Some browsers close it on the second Esc, whatever you say. */
  protected reopen(): void {
    if (!this.isGone) this.show();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    event.stopImmediatePropagation();
    const key = event.key.toLowerCase();
    const { activeElement } = document;
    // They press themselves
    const isOnButton = activeElement instanceof HTMLButtonElement && this.element().contains(activeElement);
    if ((key === 'enter' || key === ' ') && isOnButton) {
      if (event.repeat) event.preventDefault();
      return;
    }
    if (key === 'escape') event.preventDefault();
    if (event.repeat) return;
    if (/^[1-9]$/.test(key) && this.choices().length) {
      const choice = this.choices()[Number(key) - 1];
      if (choice && !choice.disabled) choice.run();
    } else this.press(key);
  }

  protected press(key: string): void {
    const actions = this.actions();
    // Esc is as good as OK when that's all there is
    const isOnlyWay = key === 'escape' && actions.length === 1 && actions[0].key === 'enter';
    const action = [...actions, ...this.keys()].find((action) => action.key === key || isOnlyWay);
    if (action && !action.disabled) action.run();
  }

  /** For the buttons inside, too. */
  click({ detail }: MouseEvent, run: () => void): void {
    run();
    // So Enter goes on to confirm, instead of clicking the same thing again
    if (detail) this.element().focus({ preventScroll: true });
  }

  protected textFor(action: Action): string {
    const name = KEY_NAMES[action.key];
    return name ? `[${name}] ${action.label}` : buttonText(action);
  }
}
