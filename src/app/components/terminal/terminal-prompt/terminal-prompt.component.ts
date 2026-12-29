import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  linkedSignal,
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
    '(document:keydown.tab)': 'handleTab($event)',
    '(document:keydown.enter)': 'handleEnter($event)',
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

  private readonly commandInput = signal('');
  protected readonly commandField = form(this.commandInput);

  // Both start over whenever the input changes. Accepting a suggestion clears the list.
  private readonly suggestions = linkedSignal(() =>
    this.commandService.getAutoCompleteOptions(this.commandInput()),
  );
  private readonly suggestionIndex = linkedSignal({
    source: this.suggestions,
    computation: () => 0,
  });

  /** The part of the current suggestion that hasn't been typed yet. */
  protected readonly inlineSuggestion = computed(() => {
    const [, ...args] = this.commandInput().trim().split(' ');
    const lastWord = args.at(-1) ?? '';
    return this.suggestions()[this.suggestionIndex()]?.slice(lastWord.length) ?? '';
  });

  constructor() {
    this.focusInput();

    // Line the suggestion up with the end of the typed text
    afterRenderEffect({
      earlyRead: () => {
        const input = this.commandInput();
        const text = input.includes(' ') ? input : `${input} `; // same as applySuggestion
        return measureTextWidth(text, this.terminalInput().nativeElement);
      },
      write: (textWidth) => {
        const element = this.suggestionElement()?.nativeElement;
        if (element) element.style.paddingLeft = `${textWidth() + 1}px`;
      },
    });
  }

  protected handleTab(event: Event): void {
    event.preventDefault();

    const { length } = this.suggestions();
    if (length === 1) {
      this.applySuggestion();
    } else if (length > 1) {
      this.suggestionIndex.update((index) => (index + 1) % length);
    }
  }

  protected handleEnter(event: Event): void {
    if (this.inlineSuggestion()) {
      event.preventDefault();
      this.applySuggestion();
    }
    this.handleCommand();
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
    }
    this.focusInput();
  }

  // Waits for the render so that focusing also scrolls past any new output
  protected focusInput(): void {
    afterNextRender(() => this.terminalInput().nativeElement.focus(), {
      injector: this.injector,
    });
  }

  private applySuggestion(): void {
    const suggestion = this.inlineSuggestion();
    if (!suggestion) return;

    const input = this.commandInput();
    this.setInput(input.includes(' ') ? input + suggestion : `${input} ${suggestion}`);
    this.suggestions.set([]);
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
