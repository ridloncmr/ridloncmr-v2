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
    expect(hidden()).toBe(3); // yours, until the payout is over
    vi.advanceTimersByTime(3000);
    TestBed.tick();
    expect(hidden()).toBe(0);
    expect(text()).toContain('You fold. -30 chips.');
    expect(text()).toContain('Ante -20 Pair Plus -10');
    expect(JSON.parse(localStorage.getItem('three-card')!)).toMatchObject({ chips: 970, hands: 1 });
    expect(JSON.parse(localStorage.getItem('holdem')!)).toMatchObject({ chips: 5000 });
  });

  it("turns the dealer's cards over one at a time when you play, then pays", () => {
    const { element, text, hidden, press } = setup();
    const wait = (time: number) => {
      vi.advanceTimersByTime(time);
      TestBed.tick();
    };
    press('ndp');
    expect(hidden()).toBe(3);
    // Taken right away, so leaving now can't save it
    expect(JSON.parse(localStorage.getItem('three-card')!)).toMatchObject({ chips: 980 });
    wait(600);
    expect(hidden()).toBe(2);
    wait(600);
    expect(hidden()).toBe(1);
    expect(text()).toContain('And the last card...');
    wait(1000);
    expect(hidden()).toBe(0);
    expect(element.querySelector('.chip')).toBeNull();
    wait(500);
    expect(element.querySelector('.chip')).not.toBeNull();
    press('d');
    expect(element.querySelectorAll('.swept')).toHaveLength(2);
    wait(300);
    expect(element.querySelectorAll('.arriving')).toHaveLength(2);
    press('p');
    expect(hidden()).toBe(3);
    press('s');
    expect(hidden()).toBe(0);
    expect(element.querySelector('.chip')).not.toBeNull();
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
