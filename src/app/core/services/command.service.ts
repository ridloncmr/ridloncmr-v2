import { computed, inject, Service, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { COMMANDS, commandLink, escapeHtml } from '../command-data';
import { FileNode } from '../models/file-node.model';
import { ContentService } from './content.service';
import { ThemeService } from './theme.service';

const HISTORY_KEY = 'terminal-history';
const HISTORY_LIMIT = 50;

// The names people should learn come first
const COMMAND_NAMES = [
  ...COMMANDS.map(({ name }) => name),
  ...COMMANDS.flatMap(({ aliases }) => aliases ?? []),
];

@Service()
export class CommandService {
  readonly router = inject(Router);
  readonly themeService = inject(ThemeService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly contentService = inject(ContentService);

  private readonly history = signal<readonly SafeHtml[]>([
    'Welcome to ridloncmr.com!',
    this.sanitizer.bypassSecurityTrustHtml(
      `Type <span class="terminal-highlight">${commandLink('gui', 'gui')}</span> to go to the User Interface`,
    ),
  ]);
  private readonly path = signal<readonly string[]>([]);
  private readonly glitching = signal(true);
  private readonly entered = signal<readonly string[]>(readHistory());

  /** Commands from this visit and earlier ones, oldest first. */
  readonly commandHistory = this.entered.asReadonly();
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
      const guess = COMMAND_NAMES.find((name) => isTypo(commandName, name));
      const hint = guess ? `. Did you mean ${commandLink(guess, guess)}?` : '';
      if (hint) this.printTrustedHtml(`Unknown command: ${escapeHtml(commandName)}${hint}`);
      else this.print(`Unknown command: ${escapeHtml(commandName)}`);
    }
  }

  /** Every way to finish the line, each as a whole line. */
  getCompletions(input: string): string[] {
    const [commandName, ...args] = input.trim().split(' ');
    const command = this.findCommand(commandName.toLowerCase());

    if (!command) {
      if (!commandName || /\s/.test(input.trimStart())) return [];
      return COMMAND_NAMES.filter((name) => name.startsWith(commandName.toLowerCase()));
    }
    // If only the command is typed, suggest all possible options
    const options = command.autoComplete?.(args.length ? args : [''], this.currentLocation()) ?? [];
    return options.map((option) => `${commandName} ${option}`);
  }

  /** Remembers a command for the up arrow. */
  remember(command: string): void {
    if (this.entered().at(-1) === command) return;
    this.entered.update((commands) => [...commands, command].slice(-HISTORY_LIMIT));
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(this.entered()));
    } catch {
      // Storage can be blocked. The history still lasts until the page closes.
    }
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

  goTo(path: readonly string[]): void {
    this.path.set(path);
  }

  setGlitchEffects(enabled: boolean): void {
    this.glitching.set(enabled);
  }

  private findCommand(name: string) {
    return COMMANDS.find((command) => command.name === name || command.aliases?.includes(name));
  }
}

function readHistory(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
    return Array.isArray(stored) ? stored.filter((command) => typeof command === 'string') : [];
  } catch {
    return [];
  }
}

/** One letter missing, extra or wrong, or two neighbors swapped. */
function isTypo(typed: string, name: string): boolean {
  let start = 0;
  while (start < name.length && typed[start] === name[start]) start++;
  const [a, b] = [typed.slice(start), name.slice(start)];
  return (
    a.slice(1) === b ||
    a === b.slice(1) ||
    a.slice(1) === b.slice(1) ||
    (a.slice(2) === b.slice(2) && a[0] === b[1] && a[1] === b[0])
  );
}
