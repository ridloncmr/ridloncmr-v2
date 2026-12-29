import { computed, Service, signal } from '@angular/core';

const ROOT_PROGRAMS = [
  'holdem.exe',
  '3card.exe',
  'blackjack.exe',
  'slots.exe',
  'jacks.exe',
  'deuces.exe',
  'keno.exe',
];
/** Being root isn't enough for these. */
const SUPER_PROGRAMS = ['casino.exe'];
const STORAGE_KEY = 'sudo';

type Level = 'guest' | 'root' | 'super-root';

/** Who the visitor is signed in as. The way to become root is on the screen the whole time. */
@Service()
export class SudoService {
  /** Seven random digits, new on every page load. Also the sudo password. */
  readonly sessionId = String(Math.floor(1_000_000 + Math.random() * 9_000_000));

  // Lasts until the tab closes, so refreshing doesn't close a program that needs root
  private readonly level = signal(readLevel());
  readonly isRoot = computed(() => this.level() !== 'guest');
  readonly isSuper = computed(() => this.level() === 'super-root');
  readonly userName = this.level.asReadonly();

  private failures = 0;
  private denials = 0;

  canRun(program: string): boolean {
    if (SUPER_PROGRAMS.includes(program)) return this.isSuper();
    return this.isRoot() || !ROOT_PROGRAMS.includes(program);
  }

  /** Counts another time that root wasn't enough. */
  countDenial(): number {
    return ++this.denials;
  }

  becomeSuper(): void {
    this.setLevel('super-root');
  }

  /** Unlocks root if the password is right. Otherwise returns how many tries have failed so far. */
  tryPassword(password: string): 'granted' | number {
    if (password.trim() !== this.sessionId) return ++this.failures;
    this.setLevel('root');
    return 'granted';
  }

  private setLevel(level: Level): void {
    this.level.set(level);
    try {
      sessionStorage.setItem(STORAGE_KEY, level);
    } catch {
      // Storage can be blocked. It still lasts until the page closes.
    }
  }
}

function readLevel(): Level {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    return stored === 'root' || stored === 'super-root' ? stored : 'guest';
  } catch {
    return 'guest';
  }
}
