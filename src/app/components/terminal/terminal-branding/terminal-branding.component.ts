import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, interval } from 'rxjs';
import { CommandService } from '../../../core/services/command.service';
import { readFlag, saveFlag } from '../../../core/stored-flag';

const NAME = 'christian ridlon';

const STORAGE_KEY = 'header-collapsed';

const SUBSTITUTIONS: Partial<Record<string, string[]>> = {
  i: ['1', '!'],
  o: ['0'],
  e: ['3'],
  a: ['4', '@'],
  s: ['5', '$'],
  t: ['7'],
  c: ['(', '{'],
  l: ['|', '1'],
  m: ['^^', 'nn'],
  r: ['Я'],
};

@Component({
  selector: 'app-terminal-branding',
  templateUrl: './terminal-branding.component.html',
  styleUrl: './terminal-branding.component.scss',
})
export class TerminalBrandingComponent {
  private readonly commandService = inject(CommandService);

  protected readonly glitchedLetters = signal<readonly string[]>([...NAME]);
  protected readonly isGlitching = signal(false);
  /** Leaves only the name, for more room below. Remembered between visits. */
  protected readonly isCollapsed = signal(readFlag(STORAGE_KEY));
  /** Off until the first click, so a page load doesn't replay the collapse. */
  protected readonly isAnimated = signal(false);

  constructor() {
    // Glitch every 3-8 seconds, for 800ms
    interval(Math.random() * 5000 + 3000)
      .pipe(
        filter(() => this.commandService.isGlitching()),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.isGlitching.set(true);
        this.animateLetterGlitch();
        setTimeout(() => this.isGlitching.set(false), 800);
      });
  }

  protected toggleCollapse(): void {
    this.isAnimated.set(true);
    this.isCollapsed.update((collapsed) => !collapsed);
    saveFlag(STORAGE_KEY, this.isCollapsed());
  }

  private animateLetterGlitch(): void {
    [...NAME].forEach((letter, index) => {
      const flicker = setInterval(() => {
        const replacements = SUBSTITUTIONS[letter];
        this.setLetter(
          index,
          replacements && Math.random() > 0.3
            ? replacements[Math.floor(Math.random() * replacements.length)]
            : letter,
        );
      }, 50);

      // Each letter settles back at its own time
      setTimeout(() => {
        clearInterval(flicker);
        this.setLetter(index, letter);
      }, Math.random() * 500 + 100);
    });
  }

  private setLetter(index: number, letter: string): void {
    this.glitchedLetters.update((letters) => letters.map((old, i) => (i === index ? letter : old)));
  }
}
