import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  let systemPrefersDark: (matches: boolean) => void;

  beforeEach(() => {
    localStorage.clear();
    systemPrefersDark = () => {};
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: (_: string, listener: (event: { matches: boolean }) => void) => {
        systemPrefersDark = (matches) => listener({ matches });
      },
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  function setup() {
    const service = TestBed.inject(ThemeService);
    TestBed.tick();
    return service;
  }

  const themeOnPage = () => document.documentElement.dataset['theme'];

  it('starts dark, whatever the device prefers', () => {
    expect(setup().preference()).toBe('dark');
    expect(themeOnPage()).toBe('dark');
  });

  it('follows the device when the visitor picked that', () => {
    localStorage.setItem('theme', 'system');
    const service = setup();
    expect(themeOnPage()).toBe('light');

    systemPrefersDark(true);
    TestBed.tick();
    expect(themeOnPage()).toBe('dark');

    service.setPreference('light');
    TestBed.tick();
    expect(themeOnPage()).toBe('light');
    systemPrefersDark(true);
    TestBed.tick();
    expect(themeOnPage()).toBe('light');
  });

  it('remembers the choice', () => {
    localStorage.setItem('theme', 'light');
    expect(setup().theme()).toBe('light');
  });

  it('ignores a stored value it does not know', () => {
    localStorage.setItem('theme', 'banana');
    expect(setup().preference()).toBe('dark');
  });
});
