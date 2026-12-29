import { TestBed } from '@angular/core/testing';
import { ThreeCardProgramComponent } from './three-card-program.component';

describe('ThreeCardProgramComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  function setup() {
    const element: HTMLElement = TestBed.createComponent(ThreeCardProgramComponent).nativeElement;
    TestBed.tick();
    return {
      element,
      text: () => element.textContent!.replace(/\s+/g, ' '),
      hidden: () => element.querySelectorAll('[aria-label="face down"]').length,
      press: (keys: string) => {
        for (const key of keys) {
          document.dispatchEvent(new KeyboardEvent('keydown', { key }));
          TestBed.tick();
        }
      },
    };
  }

  it('plays a hand, on its own chips', () => {
    localStorage.setItem('holdem', JSON.stringify({ chips: 5000, peak: 5000, hands: 9 }));
    const { text, hidden, press } = setup();
    expect(text()).toContain('You start with 1,000 chips.');
    press('npad'); // Pair Plus, then the ante
    expect(hidden()).toBe(3);
    expect(text()).toContain('Bankroll 970');
    expect(text()).toContain('[P]lay (20)');
    press('f');
    expect(hidden()).toBe(0);
    vi.advanceTimersByTime(3000);
    TestBed.tick();
    expect(text()).toContain('You fold. -30 chips.');
    expect(text()).toContain('Ante -20 Pair Plus -10');
    expect(JSON.parse(localStorage.getItem('three-card')!)).toMatchObject({ chips: 970, hands: 1 });
    expect(JSON.parse(localStorage.getItem('holdem')!)).toMatchObject({ chips: 5000 });
  });

  it('matches the ante when you play', () => {
    const { element, press } = setup();
    press('nd');
    const spot = () => element.querySelector('[data-bet="Play"]')!.textContent;
    expect(spot()).toBe('');
    press('p');
    expect(spot()).toBe('10');
  });
});
