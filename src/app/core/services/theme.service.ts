import { computed, DOCUMENT, effect, inject, Service, signal } from '@angular/core';

export type Theme = 'light' | 'dark';
export type ThemePreference = Theme | 'system';

// Also read by the script in index.html, which sets the theme before the app loads
const STORAGE_KEY = 'theme';
const DEFAULT_PREFERENCE: ThemePreference = 'dark';

@Service()
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  // Missing in jsdom
  private readonly darkQuery = this.document.defaultView?.matchMedia?.(
    '(prefers-color-scheme: dark)',
  );
  private readonly systemPrefersDark = signal(this.darkQuery?.matches ?? false);
  private readonly storedPreference = signal<ThemePreference>(readPreference());

  /** What the visitor picked, or dark until they do. `system` follows their device. */
  readonly preference = this.storedPreference.asReadonly();

  /** The theme on screen. */
  readonly theme = computed<Theme>(() => {
    const preference = this.preference();
    if (preference !== 'system') return preference;
    return this.systemPrefersDark() ? 'dark' : 'light';
  });
  readonly oppositeTheme = computed<Theme>(() => (this.theme() === 'dark' ? 'light' : 'dark'));

  constructor() {
    this.darkQuery?.addEventListener('change', ({ matches }) =>
      this.systemPrefersDark.set(matches),
    );
    effect(() => {
      this.document.documentElement.dataset['theme'] = this.theme();
    });
  }

  setPreference(preference: ThemePreference): void {
    this.storedPreference.set(preference);
    try {
      localStorage.setItem(STORAGE_KEY, preference);
    } catch {
      // Storage can be blocked. The choice still applies until the page closes.
    }
  }
}

function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === 'light' || stored === 'dark' || stored === 'system'
      ? stored
      : DEFAULT_PREFERENCE;
  } catch {
    return DEFAULT_PREFERENCE;
  }
}
