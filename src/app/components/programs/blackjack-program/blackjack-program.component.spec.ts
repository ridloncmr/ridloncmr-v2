import { TestBed } from '@angular/core/testing';
import { BlackjackProgramComponent } from './blackjack-program.component';
import * as blackjack from './blackjack-game';
import { parseCards } from '../casino/parse-cards';

describe('BlackjackProgramComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  function setup() {
    const fixture = TestBed.createComponent(BlackjackProgramComponent);
    const element: HTMLElement = fixture.nativeElement;
    TestBed.tick();
    return {
      close: () => fixture.destroy(),
      element,
      text: () => element.textContent!.replace(/\s+/g, ' '),
      labels: (bar: string) =>
        [...element.querySelectorAll(`${bar} button`)].map((button) =>
          button.textContent!.replace(/\s+/g, ' ').trim(),
        ),
      press: (keys: string) => {
        for (const key of keys) {
          document.dispatchEvent(new KeyboardEvent('keydown', { key }));
          TestBed.tick();
        }
      },
      /** Puts chosen cards on the table. */
      rig: (text: string, handCount: 1 | 2 = 1) => {
        const { session } = fixture.componentInstance as unknown as {
          session: { update(game: blackjack.Game): void };
        };
        const shoe = parseCards(text);
        session.update(blackjack.deal({ ...blackjack.newGame(), handCount, shoe }));
        TestBed.tick();
      },
      wait: (time: number) => {
        vi.advanceTimersByTime(time);
        TestBed.tick();
      },
    };
  }

  it('sets the bets for one hand or two', () => {
    const { element, labels, press } = setup();
    const spots = () => [...element.querySelectorAll('.spot')].map((spot) => spot.textContent);
    press('n');
    expect(labels('.bar')).toEqual(['[W]ager (10)', '[T]wo hands', '[D]eal']);
    press('tw');
    expect(spots()).toEqual(['20', '20']);
    press('t');
    expect(spots()).toEqual(['20']);
  });

  it("gives the game's keys to hit and stand, and leaves the menu clickable", () => {
    const { text, labels, press, rig } = setup();
    press('n');
    expect(labels('.menu')).toContain('[H]elp');
    rig('2s 3h Td 7c 4d 5s');
    expect(labels('.bar')).toEqual([
      '[H]it',
      '[S]tand',
      '[U] Surrender',
      '[D]ouble (10)',
      '[P] Split (10)',
    ]);
    expect(labels('.menu')).toEqual(['[B]ank', 'Help', 'Scores', '[R]estart', '[Q]uit']);
    press('h');
    expect(text()).toContain('You 9');
    expect(text()).not.toContain('Face cards are worth 10');
  });

  it('splits, plays each hand and adds them up', () => {
    const { element, text, press, rig, wait } = setup();
    press('n');
    rig('8s 8h Td 7c Ks 2d');
    expect(text()).toContain('Hit or stand?');
    press('p');
    expect(text()).toContain('Hand 1: hit or stand?');
    expect(element.querySelectorAll('.active')).toHaveLength(1);
    press('ss');
    wait(3000);
    expect(text()).toContain('Split decision. You break even.');
    expect(text()).toContain('Hand 1 +10 Hand 2 -10');
    expect(JSON.parse(localStorage.getItem('blackjack')!)).toMatchObject({ chips: 1000, hands: 1 });
  });

  it('offers insurance, then settles it with the hand', () => {
    const { text, labels, press, rig, wait } = setup();
    press('n');
    rig('Ts 9h Ad 7c');
    expect(text()).toContain('The dealer shows an ace. Insurance?');
    expect(labels('.bar')).toEqual(['[I]nsurance (5)', '[N]o thanks']);
    press('i');
    expect(text()).toContain('Insurance lost (5)');
    press('s');
    wait(3000);
    expect(text()).toContain('You win. +5 chips.');
    expect(text()).toContain('Wager +10 Insurance -5');
  });

  it('breaks even when insured against a blackjack', () => {
    const { text, press, rig, wait } = setup();
    press('n');
    rig('Ts 9h Ad Kc');
    press('i');
    wait(3000);
    expect(text()).toContain('Dealer wins. You break even.');
    expect(text()).toContain('Insurance won (5)');
  });

  it('has you cut the cards after a shuffle', () => {
    const { element, text, labels, press } = setup();
    press('n');
    expect(text()).toContain('shuffle next deal');
    press('d');
    expect(labels('.bar')).toEqual(['[C]ut']);
    const slider = element.querySelector<HTMLInputElement>('input[type=range]')!;
    expect(slider.value).toBe('52');
    slider.value = '30';
    slider.dispatchEvent(new Event('input'));
    TestBed.tick();
    expect(text()).toContain('30 from the top');
    // The slider has the focus, and the keys still work
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true }));
    TestBed.tick();
    expect(element.querySelector('input')).toBeNull();
    expect(text()).toMatch(/\d+ cards left/);
  });

  it('keeps the shoe when you refresh, even in the middle of a hand', () => {
    const first = setup();
    first.press('n');
    first.rig('Ts 9h Td 8c As Kh 5d 6c' + ' 2c'.repeat(60));
    first.close();
    const second = setup();
    second.press('c');
    expect(second.text()).toContain('64 cards left');
    second.press('d');
    second.wait(3000);
    expect(second.text()).toContain('Blackjack. +15 chips.');
  });

  it("doesn't turn the button you dealt with into another", () => {
    const { element, press, rig } = setup();
    press('n');
    rig('Ts 9h Td 8c Ts 6h Td 7c' + ' 2c'.repeat(60));
    press('s');
    const button = element.querySelector<HTMLButtonElement>('.bar button:last-of-type')!;
    expect(button.textContent).toContain('[D]eal');
    button.click();
    TestBed.tick();
    expect(element.textContent).toContain('Surrender');
    expect(element.contains(button)).toBe(false);
  });

  it('surrenders', () => {
    const { text, press, rig, wait } = setup();
    press('n');
    rig('Ts 6h Td 7c');
    press('u');
    wait(3000);
    expect(text()).toContain('You surrender. -5 chips.');
    expect(text()).toContain('You Gave up');
  });

  it("doesn't double when you press D twice to deal", () => {
    const { press, rig, wait } = setup();
    const stored = () => JSON.parse(localStorage.getItem('blackjack')!).chips;
    press('n');
    rig('Ts 9h Td 8c' + ' 2c'.repeat(60));
    press('s');
    expect(stored()).toBe(1010);
    press('dd'); // enough cards left to skip the cut
    expect(stored()).toBe(1000);
    wait(400);
    press('d');
    expect(stored()).not.toBe(1000);
  });
});
