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
const STORAGE_KEY = 'sudo';

/** Who the visitor is signed in as. The way to become root is on the screen the whole time. */
@Service()
export class SudoService {
  /** Seven random digits, new on every page load. Also the sudo password. */
  readonly sessionId = String(Math.floor(1_000_000 + Math.random() * 9_000_000));

  // Lasts until the tab closes, so refreshing doesn't close a program that needs root
  private readonly unlocked = signal(wasUnlocked());
  readonly isRoot = this.unlocked.asReadonly();
  readonly userName = computed(() => (this.unlocked() ? 'root' : 'guest'));

  private failures = 0;

  canRun(program: string): boolean {
    return this.unlocked() || !ROOT_PROGRAMS.includes(program);
  }

  /** Unlocks root if the password is right. Otherwise returns how many tries have failed so far. */
  tryPassword(password: string): 'granted' | number {
    if (password.trim() !== this.sessionId) return ++this.failures;
    this.unlocked.set(true);
    try {
      sessionStorage.setItem(STORAGE_KEY, 'root');
    } catch {
      // Storage can be blocked. Root still lasts until the page closes.
    }
    return 'granted';
  }
}

function wasUnlocked(): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === 'root';
  } catch {
    return false;
  }
}
