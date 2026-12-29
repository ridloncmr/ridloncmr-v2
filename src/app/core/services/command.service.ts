import { computed, inject, Service, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { COMMANDS, commandLink, escapeHtml, findProgram } from '../command-data';
import { FileNode } from '../models/file-node.model';
import { readFlag, saveFlag } from '../stored-flag';
import { ContentService } from './content.service';
import { SudoService } from './sudo.service';
import { ThemeService } from './theme.service';

const HISTORY_KEY = 'terminal-history';
const HISTORY_LIMIT = 50;
const GLITCH_KEY = 'glitch';

// The names people should learn come first
const LISTED_COMMANDS = COMMANDS.filter(({ isHidden }) => !isHidden);
const COMMAND_NAMES = [
  ...LISTED_COMMANDS.map(({ name }) => name),
  ...LISTED_COMMANDS.flatMap(({ aliases }) => aliases ?? []),
];

interface PasswordRequest {
  prompt: string;
  submit: (password: string) => void;
}

@Service()
export class CommandService {
  readonly router = inject(Router);
  readonly themeService = inject(ThemeService);
  readonly sudo = inject(SudoService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly contentService = inject(ContentService);

  private readonly history = signal<readonly SafeHtml[]>([
    'Welcome to ridloncmr.com!',
    this.sanitizer.bypassSecurityTrustHtml(
      `Type <span class="terminal-highlight">${commandLink('gui', 'gui')}</span> to go to the User Interface, ` +
        `or try a command like <span class="terminal-highlight">${commandLink('dir', 'dir')}</span> to see what's hiding in here`,
    ),
  ]);
  private readonly path = signal<readonly string[]>([]);
  private readonly glitching = signal(readFlag(GLITCH_KEY, true));
  private readonly entered = signal<readonly string[]>(readHistory());

  /** Commands from this visit and earlier ones, oldest first. */
  readonly commandHistory = this.entered.asReadonly();
  readonly outputHistory = this.history.asReadonly();
  /** Ids of the folders leading to the current directory. */
  readonly currentPath = this.path.asReadonly();
  /** Components check this before each glitch burst. */
  readonly isGlitching = this.glitching.asReadonly();

  private readonly passwordRequest = signal<PasswordRequest | undefined>(undefined);
  /** Whether the next line is a password instead of a command. */
  readonly isAskingPassword = computed(() => !!this.passwordRequest());

  readonly prompt = computed(
    () => this.passwordRequest()?.prompt ?? `c:\\${this.path().join('\\')}>`,
  );

  executeCommand(input: string): void {
    if (!input.trim()) return;

    // `cd..` and `cd\` work without a space, as on Windows
    const [name, ...args] = input.trim().replace(/^cd(?=[.\\/])/i, 'cd ').split(' ');
    const commandName = name.toLowerCase();
    const command = this.findCommand(commandName);
    if (command) {
      command.execute(args, this);
    } else if (findProgram(commandName)) {
      this.executeCommand(`run ${commandName}`);
    } else {
      const guess = COMMAND_NAMES.find((name) => isTypo(commandName, name));
      const hint = guess ? `. Did you mean ${commandLink(guess, guess)}?` : '';
      if (hint) this.printTrustedHtml(`Unknown command: ${escapeHtml(commandName)}${hint}`);
      else this.print(`Unknown command: ${escapeHtml(commandName)}`);
    }
  }

  askPassword(prompt: string, submit: (password: string) => void): void {
    this.passwordRequest.set({ prompt, submit });
  }

  submitPassword(password: string): void {
    const request = this.passwordRequest();
    if (!request) return;
    this.print(`${request.prompt} ${'*'.repeat(password.length)}`);
    this.passwordRequest.set(undefined); // first, since submitting can ask again
    request.submit(password);
  }

  cancelPassword(): void {
    this.passwordRequest.set(undefined);
  }

  /** Every way to finish the line, each as a whole line. */
  getCompletions(input: string): string[] {
    if (this.isAskingPassword()) return [];
    const [, commandName, typed] = input.trim().match(/^(\S*)\s*(.*)$/)!;
    const command = this.findCommand(commandName.toLowerCase());

    if (!command) {
      if (!commandName || /\s/.test(input.trimStart())) return [];
      return COMMAND_NAMES.filter((name) => name.startsWith(commandName.toLowerCase()));
    }
    const options = command.autoComplete?.(typed, this) ?? [];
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

  /** What's in a folder, given the ids leading to it. */
  contentsOf(path: readonly string[]): FileNode[] {
    return path.reduce<FileNode[]>(
      (nodes, id) => nodes.find((node) => node.id === id && isFolder(node))?.children ?? [],
      this.contentService.fileSystem(),
    );
  }

  /** Follows a typed path such as `..\projects`, `/stories` or `c:\` to the ids of a folder. */
  findFolder(typed: string): readonly string[] | undefined {
    const fromRoot = /^(c:)?[\\/]/i.test(typed);
    let path = fromRoot ? [] : [...this.path()];
    for (const step of typed.replace(/^c:/i, '').split(/[\\/]/)) {
      if (step === '' || step === '.') continue;
      if (step === '..') {
        path = path.slice(0, -1);
        continue;
      }
      const name = step.toLowerCase();
      const folder = this.contentsOf(path).find(
        (node) =>
          isFolder(node) &&
          (node.id.toLowerCase() === name || node.fileName.toLowerCase() === name),
      );
      if (!folder) return undefined;
      path.push(folder.id);
    }
    return path;
  }

  /** Finds a file or image from a typed path. */
  findFile(typed: string): FileNode | undefined {
    const [folder, name] = splitPath(typed);
    const path = this.findFolder(folder);
    return (
      path &&
      this.contentsOf(path).find(
        ({ type, fileName }) =>
          (type === 'file' || type === 'image') && fileName.toLowerCase() === name.toLowerCase(),
      )
    );
  }

  /** Every way to finish a path. Folders end in a slash when they're only on the way to a file. */
  completePath(typed: string, types: FileNode['type'][]): string[] {
    const [folder, name] = splitPath(typed);
    const path = this.findFolder(folder);
    if (!path) return [];

    const slash = types.length > 1 ? (folder.at(-1) ?? '\\') : '';
    return this.contentsOf(path)
      .filter(({ type }) => types.includes(type))
      .map((node) => (isFolder(node) ? node.id + slash : node.fileName))
      .filter((option) => option.toLowerCase().startsWith(name.toLowerCase()))
      .map((option) => folder + option);
  }

  goTo(path: readonly string[]): void {
    this.path.set(path);
  }

  setGlitchEffects(enabled: boolean): void {
    this.glitching.set(enabled);
    saveFlag(GLITCH_KEY, enabled);
  }

  private findCommand(name: string) {
    return COMMANDS.find((command) => command.name === name || command.aliases?.includes(name));
  }
}

function isFolder({ type }: FileNode): boolean {
  return type === 'directory';
}

/** Splits `projects/ideas/Ideas.txt` into `projects/ideas/` and `Ideas.txt`. */
function splitPath(typed: string): [folder: string, name: string] {
  const end = Math.max(typed.lastIndexOf('/'), typed.lastIndexOf('\\')) + 1;
  return [typed.slice(0, end), typed.slice(end)];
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
