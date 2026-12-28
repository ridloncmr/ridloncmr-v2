import {
  afterRenderEffect,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval, take } from 'rxjs';
import {
  BruteForceAttempts,
  ErrorMessages,
  FakeCodeSnippets,
  HackingProcesses,
  IpScanResults,
  PasswordDumps,
} from '../../../data/program-data/hacker-data';
import { BaseProgramComponent } from '../base-program.component';

const COMPILE_STEP_MS = 250;

@Component({
  selector: 'app-hacker-program',
  templateUrl: './hacker-program.component.html',
  styleUrl: './hacker-program.component.scss',
  host: { '(document:keydown)': 'handleTyping($event)' },
})
export class HackerProgramComponent extends BaseProgramComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly outputContainer =
    viewChild.required<ElementRef<HTMLElement>>('outputContainer');

  protected readonly output = signal<readonly string[]>([
    'Initializing hacker.exe...',
    'Waiting for user input...',
    '\n',
  ]);
  protected readonly isCompiling = signal(false);

  // The snippet being "typed", and how much of it is on screen
  private activeFakeCode = '';
  private currentIndex = 0;
  private isTyping = false;

  constructor() {
    super();
    afterRenderEffect(() => {
      this.output();
      // The terminal around this program is what scrolls, so bring the last line into view
      const lastLine = this.outputContainer().nativeElement.lastElementChild;
      lastLine?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  protected handleTyping(event: KeyboardEvent): void {
    if (this.isCompiling()) return;

    if (event.key === 'Enter') {
      this.startCompilation();
    } else if (event.key.length === 1 && !event.ctrlKey) {
      this.typeCharacter();
    }
  }

  private typeCharacter(): void {
    if (!this.isTyping) {
      this.activeFakeCode = pickRandom(FakeCodeSnippets);
      this.currentIndex = 0;
      this.isTyping = true;
      this.print('');
    }

    if (this.currentIndex < this.activeFakeCode.length) {
      const character = this.activeFakeCode[this.currentIndex++];
      this.output.update((lines) => [...lines.slice(0, -1), lines[lines.length - 1] + character]);
    } else {
      this.isTyping = false;
    }
  }

  private startCompilation(): void {
    this.isCompiling.set(true);
    this.print('', '[Compiling...]');

    interval(COMPILE_STEP_MS)
      .pipe(take(HackingProcesses.length + 1), takeUntilDestroyed(this.destroyRef))
      .subscribe((step) => {
        if (step < HackingProcesses.length) {
          this.printCompileStep(step);
        } else {
          this.isCompiling.set(false);
          this.print('');
        }
      });
  }

  private printCompileStep(step: number): void {
    this.print(`  ${HackingProcesses[step]}`);
    if (Math.random() > 0.7) this.print(`  ${pickRandom(IpScanResults)}`);
    if (Math.random() > 0.6) this.print(`  ${pickRandom(BruteForceAttempts)}`);
    if (Math.random() > 0.8) this.print(`  ${pickRandom(ErrorMessages)}`);

    if (step === HackingProcesses.length - 1) {
      this.print(
        '',
        '[Execution Complete. System Compromised.]',
        `  ${pickRandom(PasswordDumps)}`,
        '',
      );
    }
  }

  private print(...lines: string[]): void {
    this.output.update((output) => [...output, ...lines]);
  }
}

function pickRandom(items: string[]): string {
  return items[Math.floor(Math.random() * items.length)];
}
