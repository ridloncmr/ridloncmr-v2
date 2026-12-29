import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { escapeHtml } from '../../../core/command-data';
import { CommandService } from '../../../core/services/command.service';

@Component({
  selector: 'app-terminal-prompt',
  imports: [FormField],
  templateUrl: './terminal-prompt.component.html',
  styleUrl: './terminal-prompt.component.scss',
  host: {
    '(document:keydown)': 'finishPrinting()',
    '(document:selectionchange)': 'updateCaret()',
  },
})
export class TerminalPromptComponent {
  private readonly commandService = inject(CommandService);
  private readonly injector = inject(Injector);

  private readonly terminalInput =
    viewChild.required<ElementRef<HTMLInputElement>>('terminalInput');
  private readonly suggestionElement = viewChild<ElementRef<HTMLElement>>('suggestionElement');

  protected readonly prompt = this.commandService.prompt;
  protected readonly outputHistory = this.commandService.outputHistory;

  protected readonly isAskingPassword = this.commandService.isAskingPassword;

  private readonly commandInput = signal('');
  protected readonly commandField = form(this.commandInput);

  /** Covers a password as it's typed. */
  protected readonly mask = computed(() =>
    this.isAskingPassword() ? '*'.repeat(this.commandInput().length) : '',
  );

  private readonly options = computed(() =>
    this.commandService.getCompletions(this.commandInput()),
  );
  // What Tab is cycling through, and what it last filled in. Editing the line ends the cycle.
  private cycle?: { options: string[]; index: number; filled: string };
  // How far back the arrow keys have gone, and the unfinished line to come back to
  private recall = { steps: 0, draft: '' };

  /** The rest of the first match, shown as a hint of what Tab will fill in. */
  protected readonly inlineSuggestion = computed(() => {
    const input = this.commandInput();
    const [match] = this.options();
    const continues = match?.toLowerCase().startsWith(input.toLowerCase());
    return continues ? match.slice(input.length) : '';
  });

  /** Where the block cursor is. Nothing while text is selected. */
  private readonly caret = signal<{ index: number; left: number } | undefined>({ index: 0, left: 0 });
  // A new object each time, so that the cursor is redrawn and its blink starts over
  protected readonly caretBlocks = computed(() => {
    const caret = this.caret();
    if (!caret) return [];
    const letter = (this.mask() || this.commandInput())[caret.index] ?? this.inlineSuggestion()[0] ?? ' ';
    return [{ left: caret.left, letter }];
  });

  private printing: Animation[] = [];

  constructor() {
    this.focusInput();

    // Line the suggestion up with the end of the typed text
    afterRenderEffect({
      earlyRead: () =>
        measureTextWidth(this.commandInput(), this.terminalInput().nativeElement),
      write: (textWidth) => {
        const element = this.suggestionElement()?.nativeElement;
        if (element) element.style.paddingLeft = `${textWidth() + 1}px`;
      },
    });
  }

  /** Fills in the next match, or the previous one, like the Windows command prompt. */
  protected handleTab(event: Event, step: 1 | -1): void {
    const input = this.commandInput();
    if (!input.trim()) return; // nothing to complete, so let Tab reach the buttons
    event.preventDefault();

    if (this.cycle?.filled !== input) {
      this.cycle = { options: this.options(), index: step === 1 ? -1 : 0, filled: input };
    }
    const { options, index } = this.cycle;
    if (!options.length) return;

    const next = (index + step + options.length) % options.length;
    const filled = options[next];
    // With a single match there's nothing to cycle, so the next Tab completes what follows it
    this.cycle = options.length > 1 ? { options, index: next, filled } : undefined;
    this.setInput(filled);
  }

  /** Steps through earlier commands: 1 for older, -1 for newer. */
  protected handleRecall(event: Event, step: 1 | -1): void {
    event.preventDefault(); // the arrows would move the cursor to the ends of the line
    if (this.isAskingPassword()) return;
    const history = this.commandService.commandHistory();
    const steps = this.recall.steps + step;
    if (steps < 0 || steps > history.length) return;

    if (this.recall.steps === 0) this.recall.draft = this.commandInput();
    this.recall.steps = steps;
    this.setInput(steps ? history[history.length - steps] : this.recall.draft);
    this.terminalInput().nativeElement.scrollIntoView({ block: 'nearest' });
  }

  /** Ctrl+C abandons the line, unless there's selected text to copy. */
  protected handleCancel(event: Event): void {
    const { selectionStart, selectionEnd } = this.terminalInput().nativeElement;
    if (selectionStart !== selectionEnd || hasSelectedText()) return;

    event.preventDefault();
    this.showOutputFrom(this.outputHistory().length);
    const line = this.mask() || escapeHtml(this.commandInput());
    this.commandService.printTrustedHtml(`${this.prompt()} ${line}^C`);
    this.commandService.cancelPassword();
    this.clearLine();
  }

  /** Ctrl+L clears the screen but keeps the line. */
  protected handleClear(event: Event): void {
    event.preventDefault(); // browsers jump to the address bar
    this.commandService.clearHistory();
  }

  protected handleCommand(): void {
    const command = this.commandInput();
    if (command.trim()) {
      this.showOutputFrom(this.outputHistory().length);
      // Passwords stay out of the history. An empty one is ignored, since Enter arrives twice.
      if (this.isAskingPassword()) this.commandService.submitPassword(command);
      else this.run(command);
      this.clearLine();
    }
    this.focusInput();
  }

  protected handleClick(event: Event): void {
    const link = (event.target as Element).closest<HTMLElement>('[data-command]');
    if (!link) {
      if (!hasSelectedText()) this.focusInput(); // focusing would drop the selection
      return;
    }

    const { command = '', path } = link.dataset;
    if (this.isAskingPassword()) {
      this.commandService.cancelPassword();
      this.clearLine();
    }
    this.showOutputFrom(this.outputHistory().length);
    if (path !== undefined) this.commandService.goTo(path.split('/').filter(Boolean));
    this.run(command);
    if (command.startsWith('cd ')) this.run('dir'); // show what's there, to keep browsing

    if (this.isAskingPassword()) {
      // Right away, since iPhones only open the keyboard during the tap itself
      this.terminalInput().nativeElement.focus({ preventScroll: true });
      return;
    }
    // Focusing would open the keyboard over the output on a touch screen
    if (!window.matchMedia?.('(pointer: coarse)').matches) this.focusInput();
  }

  protected updateCaret(): void {
    const input = this.terminalInput().nativeElement;
    const index = input.selectionStart ?? 0;
    if (index !== input.selectionEnd) {
      this.caret.set(undefined);
      return;
    }
    const left = measureTextWidth(input.value.slice(0, index), input) - input.scrollLeft;
    this.caret.set({ index, left });
  }

  /** Any key skips to the end of output that's still printing. */
  protected finishPrinting(): void {
    this.printing.forEach((animation) => animation.finish());
    this.printing = [];
  }

  private clearLine(): void {
    this.setInput('');
    this.cycle = undefined;
    this.recall = { steps: 0, draft: '' };
  }

  private run(command: string): void {
    const formattedCommand = escapeHtml(command)
      .replace(/\*\*(.*?)\*\*/g, '<b>$1</b>') // Bold
      .replace(/\*(.*?)\*/g, '<i>$1</i>'); // Italic

    this.commandService.printTrustedHtml(`${this.prompt()} ${formattedCommand}`);
    this.commandService.remember(command.trim());
    this.commandService.executeCommand(command);
  }

  /** Scrolls to the prompt, or to the start of the new output if they don't both fit. */
  private showOutputFrom(index: number): void {
    afterNextRender(
      () => {
        const input = this.terminalInput().nativeElement;
        const lines = input.closest('.terminal-prompt-container')?.querySelectorAll('.output');
        input.scrollIntoView({ block: 'nearest' });
        lines?.[index]?.scrollIntoView({ block: 'nearest' });
        this.printing = [...(lines ?? [])].slice(index).flatMap((line) => printByLine(line) ?? []);
      },
      { injector: this.injector },
    );
  }

  // Waits for the render, since the input isn't there yet at first
  protected focusInput(): void {
    afterNextRender(() => this.terminalInput().nativeElement.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }

  // Writes the element too: if the signal returns to its last rendered value before the next
  // render (typing then Enter in one frame), the form binding sees no change and skips the DOM.
  private setInput(value: string): void {
    this.commandInput.set(value);
    this.terminalInput().nativeElement.value = value;
    this.updateCaret();
  }
}

function hasSelectedText(): boolean {
  return !!window.getSelection()?.toString();
}

/** Reveals output a line at a time. It's all there from the start, so nothing waits for this. */
function printByLine(element: Element): Animation | undefined {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;

  const count = Math.round(element.clientHeight / parseFloat(getComputedStyle(element).lineHeight));
  if (!(count > 1)) return undefined;
  return element.animate(
    { clipPath: ['inset(0 0 100% 0)', 'inset(0)'] },
    { duration: Math.min(count * 25, 300), easing: `steps(${count})` },
  );
}

function measureTextWidth(text: string, element: HTMLElement): number {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return 0;

  const { fontSize, fontFamily } = getComputedStyle(element);
  context.font = `${fontSize} ${fontFamily}`;
  return context.measureText(text).width;
}
