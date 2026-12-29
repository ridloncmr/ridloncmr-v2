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
    this.commandService.getAutoCompleteOptions(this.commandInput()),
  );
  // What Tab is cycling through, and what it last filled in. Editing the line ends the cycle.
  private cycle?: { options: string[]; index: number; filled: string };

  /** The rest of the first match, shown as a hint of what Tab will fill in. */
  protected readonly inlineSuggestion = computed(() => {
    const [, ...args] = this.commandInput().trim().split(' ');
    return this.options()[0]?.slice(args.join(' ').length) ?? '';
  });

  constructor() {
    this.focusInput();

    // Line the suggestion up with the end of the typed text
    afterRenderEffect({
      earlyRead: () => {
        const input = this.commandInput();
        const text = input.includes(' ') ? input : `${input} `; // Tab adds this space too
        return measureTextWidth(text, this.terminalInput().nativeElement);
      },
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
    const [commandName] = input.trim().split(' ');
    const filled = `${commandName} ${options[next]}`;
    this.cycle = { options, index: next, filled };
    this.setInput(filled);
  }

  protected handleCommand(): void {
    const command = this.commandInput();
    if (command.trim()) {
      const formattedCommand = escapeHtml(command)
        .replace(/\*\*(.*?)\*\*/g, '<b>$1</b>') // Bold
        .replace(/\*(.*?)\*/g, '<i>$1</i>'); // Italic

      this.commandService.printTrustedHtml(`${this.prompt()} ${formattedCommand}`);
      this.commandService.executeCommand(command);
      this.setInput('');
      this.cycle = undefined;
    }
    this.focusInput();
  }

  // Waits for the render so that focusing also scrolls past any new output
  protected focusInput(): void {
    afterNextRender(() => this.terminalInput().nativeElement.focus(), {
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
