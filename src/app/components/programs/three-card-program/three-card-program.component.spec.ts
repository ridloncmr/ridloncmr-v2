import { TestBed } from '@angular/core/testing';
import { parseCards } from '../casino/parse-cards';
import * as threeCard from './three-card-game';
import { ThreeCardProgramComponent } from './three-card-program.component';

describe('ThreeCardProgramComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  function setup() {
    const fixture = TestBed.createComponent(ThreeCardProgramComponent);
    const element: HTMLElement = fixture.nativeElement;
    TestBed.tick();
    return {
      /** Deals chosen cards: yours, then the dealer's. */
      rig: (text: string) => {
        const { session } = fixture.componentInstance as unknown as {
          session: { game(): threeCard.Game; update(game: threeCard.Game): void };
        };
        session.update(threeCard.deal(session.game(), parseCards(text)));
        TestBed.tick();
      },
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
    wait(350);
    expect(hidden()).toBe(2);
    wait(350);
    expect(hidden()).toBe(1);
    expect(text()).toContain('And the last card...');
    wait(650);
    expect(hidden()).toBe(0);
    expect(element.querySelector('.chip')).toBeNull();
    wait(350);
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

  it.each([
    ['you win', 'As Ah Kd Ks Kh 2d', 'ps', { lit: [0, 3], cracked: [3, 0] }],
    ['the dealer wins', 'Qs 8h 4d Ks Kh 2d', 'ps', { lit: [3, 0], cracked: [0, 3] }],
    ["the dealer doesn't qualify", '9s 5h 2d Js 8h 4d', 'ps', { lit: [0, 3], cracked: [3, 0] }],
    ['it is a push', 'Ks 8h 4d Kd 8c 4s', 'ps', { lit: [3, 3], cracked: [0, 0] }],
    ['you fold', 'Qs 8h 4d Ks Kh 2d', 'f', { lit: [0, 0], cracked: [0, 0] }],
  ])('lights the best hand and cracks the losing one when %s', (_, cards, keys, expected) => {
    const { element, press, rig } = setup();
    /** How many of the dealer's cards, then of yours. The second halves don't count. */
    const count = (name: string) =>
      [...element.querySelectorAll('app-casino-hand')].map(
        (hand) => hand.querySelectorAll(`.${name}:not(.bottom *)`).length,
      );
    press('n');
    rig(cards);
    expect({ lit: count('lit'), cracked: count('cracked') }).toEqual({ lit: [0, 0], cracked: [0, 0] });
    press(keys);
    expect({ lit: count('lit'), cracked: count('cracked') }).toEqual(expected);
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
