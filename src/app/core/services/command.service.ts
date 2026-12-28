import { computed, inject, Service, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { COMMANDS } from '../command-data';
import { FileNode } from '../models/file-node.model';
import { ContentService } from './content.service';
import { ThemeService } from './theme.service';

@Service()
export class CommandService {
  readonly router = inject(Router);
  readonly themeService = inject(ThemeService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly contentService = inject(ContentService);

  private readonly history = signal<readonly SafeHtml[]>([
    'Welcome to ridloncmr.com!',
    'Type <span class="terminal-highlight">gui</span> to go to the User Interface',
  ]);
  private readonly path = signal<readonly string[]>([]);
  private readonly glitching = signal(true);

  readonly outputHistory = this.history.asReadonly();
  /** Ids of the folders leading to the current directory. */
  readonly currentPath = this.path.asReadonly();
  /** Components check this before each glitch burst. */
  readonly isGlitching = this.glitching.asReadonly();

  readonly prompt = computed(() => `c:\\${this.path().join('\\')}>`);

  /** Contents of the current directory. */
  readonly currentLocation = computed(() =>
    this.path().reduce<FileNode[]>(
      (dir, sub) =>
        dir.find((item) => item.id === sub && item.type === 'directory')?.children ?? [],
      this.contentService.fileSystem(),
    ),
  );

  executeCommand(input: string): void {
    if (!input.trim()) return;

    const [commandName, ...args] = input.trim().toLowerCase().split(' ');
    const command = this.findCommand(commandName);
    if (command) {
      command.execute(args, this);
    } else {
      this.print(`Unknown command: ${commandName}`);
    }
  }

  getAutoCompleteOptions(input: string): string[] {
    const [commandName, ...args] = input.trim().split(' ');
    const command = this.findCommand(commandName.toLowerCase());

    // If only the command is typed, suggest all possible options
    return command?.autoComplete?.(args.length ? args : [''], this.currentLocation()) ?? [];
  }

  /** Adds a line to the terminal. Angular sanitizes any HTML in it. */
  print(line: string): void {
    this.history.update((lines) => [...lines, line]);
  }

  /** Adds HTML to the terminal without sanitizing it. */
  printTrustedHtml(html: string): void {
    const line = this.sanitizer.bypassSecurityTrustHtml(html);
    this.history.update((lines) => [...lines, line]);
  }

  clearHistory(): void {
    this.history.set([]);
  }

  enterDirectory(id: string): void {
    this.path.update((path) => [...path, id]);
  }

  leaveDirectory(): void {
    this.path.update((path) => path.slice(0, -1));
  }

  setGlitchEffects(enabled: boolean): void {
    this.glitching.set(enabled);
  }

  private findCommand(name: string) {
    return COMMANDS.find((command) => command.name.toLowerCase() === name);
  }
}
