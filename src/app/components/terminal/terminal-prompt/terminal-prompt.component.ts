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
})
export class TerminalPromptComponent {
  private readonly commandService = inject(CommandService);
  private readonly injector = inject(Injector);

  private readonly terminalInput =
    viewChild.required<ElementRef<HTMLInputElement>>('terminalInput');
  private readonly suggestionElement = viewChild<ElementRef<HTMLElement>>('suggestionElement');

  protected readonly prompt = this.commandService.prompt;
  protected readonly outputHistory = this.commandService.outputHistory;

  private readonly commandInput = signal('');
  protected readonly commandField = form(this.commandInput);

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
    const history = this.commandService.commandHistory();
    const steps = this.recall.steps + step;
    if (steps < 0 || steps > history.length) return;

    if (this.recall.steps === 0) this.recall.draft = this.commandInput();
    this.recall.steps = steps;
    this.setInput(steps ? history[history.length - steps] : this.recall.draft);
    this.terminalInput().nativeElement.scrollIntoView({ block: 'nearest' });
  }

  protected handleCommand(): void {
    const command = this.commandInput();
    if (command.trim()) {
      this.showOutputFrom(this.outputHistory().length);
      this.run(command);
      this.setInput('');
      this.cycle = undefined;
      this.recall = { steps: 0, draft: '' };
    }
    this.focusInput();
  }

  protected handleClick(event: Event): void {
    const link = (event.target as Element).closest<HTMLElement>('[data-command]');
    if (!link) return this.focusInput();

    const { command = '', path } = link.dataset;
    this.showOutputFrom(this.outputHistory().length);
    if (path !== undefined) this.commandService.goTo(path.split('/').filter(Boolean));
    this.run(command);
    if (command.startsWith('cd ')) this.run('dir'); // show what's there, to keep browsing

    // Focusing would open the keyboard over the output on a touch screen
    if (!window.matchMedia?.('(pointer: coarse)').matches) this.focusInput();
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
  }
}

function measureTextWidth(text: string, element: HTMLElement): number {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return 0;

  const { fontSize, fontFamily } = getComputedStyle(element);
  context.font = `${fontSize} ${fontFamily}`;
  return context.measureText(text).width;
}
