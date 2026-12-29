import { TestBed } from '@angular/core/testing';
import { parseCards } from '../casino/parse-cards';
import { JacksProgramComponent } from './jacks-program.component';

describe('JacksProgramComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  function setup(cards?: string) {
    if (cards) {
      const extra = { phase: 'holding', wager: 20, cards: parseCards(cards), held: [] };
      const saved = { chips: 900, peak: 1000, hands: 5, extra };
      localStorage.setItem('jacks', JSON.stringify(saved));
    }
    const element: HTMLElement = TestBed.createComponent(JacksProgramComponent).nativeElement;
    TestBed.tick();
    const cardButtons = () => [...element.querySelectorAll<HTMLButtonElement>('.holdable')];
    /** The cards in the hands that only join in for the draw. */
    const others = () =>
      [...element.querySelectorAll('.others app-casino-hand')].map((hand) =>
        [...hand.querySelectorAll('.card')].map((card) => card.getAttribute('aria-label')),
      );
    return {
      others,
      element,
      cardButtons,
      labels: () => cardButtons().map((button) => button.getAttribute('aria-label')),
      text: () => element.textContent!.replace(/\s+/g, ' '),
      press: (keys: string) => {
        for (const key of keys) {
          document.dispatchEvent(new KeyboardEvent('keydown', { key }));
          TestBed.tick();
        }
      },
    };
  }

  it('deals, holds and draws with the keyboard', () => {
    const { text, press, labels, cardButtons } = setup();
    press('nwd');
    expect(text()).toContain('Bankroll 900');
    const before = labels();
    press('134');
    press('3');
    expect(text()).toContain('Holding 2, drawing 3.');
    vi.advanceTimersByTime(400);
    press('d');
    const after = labels();
    expect([after[0], after[3]]).toEqual([before[0], before[3]]);
    for (const position of [1, 2, 4]) expect(before).not.toContain(after[position]);
    expect(cardButtons().every(({ disabled }) => disabled)).toBe(true);
  });

  it('holds a card when you click it, without a button in the bar', () => {
    const { element, text, press, cardButtons } = setup('Ks Kh Kd Kc 2s');
    press('c');
    expect(text()).not.toContain('Hold 1');
    cardButtons()[0].click();
    TestBed.tick();
    expect(cardButtons()[0].getAttribute('aria-pressed')).toBe('true');
    expect(element.querySelectorAll('.held')).toHaveLength(1);
    cardButtons()[0].click();
    TestBed.tick();
    expect(element.querySelectorAll('.held')).toHaveLength(0);
  });

  it('holds the same cards in all five hands', () => {
    const { press, others } = setup('Ks Kh Kd 4c 2s');
    press('c13');
    const waiting = ['King of spades', 'face down', 'King of diamonds', 'face down', 'face down'];
    expect(others()).toEqual(Array(4).fill(waiting));
    press('d');
    for (const cards of others()) {
      expect([cards[0], cards[2]]).toEqual([waiting[0], waiting[2]]);
      expect(cards).not.toContain('face down');
    }
  });

  it('pays for the hands you finish with', () => {
    const { text, press } = setup('Ks Kh Kd Kc 2s');
    press('c1234d');
    vi.advanceTimersByTime(4000);
    TestBed.tick();
    expect(text()).toContain('Four Kings');
    expect(text()).toContain('Big win. +2,400 chips.');
    expect(text()).toContain('Bankroll 3,400');
  });

  it.each([
    ['Ks 9h 7d 4c 2s', '-20', '-100', 'Bankroll 900', 'No win. Deal again.'],
    ['Ks Kh Kd 4c 2s', '+40', '+200', 'Bankroll 1,200', 'You win. +200 chips.'],
  ])('shows what each hand did with %s', (cards, each, total, bankroll, message) => {
    const { element, text, press } = setup(cards);
    const chips = () => [...element.querySelectorAll('.chip')].map((chip) => chip.textContent);
    press('c12345d');
    expect(chips()).toEqual(Array(5).fill(each));
    vi.advanceTimersByTime(1200);
    TestBed.tick();
    expect(chips()).toEqual([total]);
    vi.advanceTimersByTime(4000);
    TestBed.tick();
    expect(text()).toContain(bankroll);
    expect(text()).toContain(message);
  });

  it('does not draw when you double tap the deal, or deal when you double tap the draw', () => {
    const { text, press } = setup();
    press('ndd');
    expect(text()).toContain('Hold the cards you want to keep');
    vi.advanceTimersByTime(400);
    press('dd');
    expect(text()).toContain('[D]eal');
    vi.advanceTimersByTime(400);
    press('d');
    expect(text()).toContain('Hold the cards you want to keep');
  });

  it('keeps what each hand won next to its name after the payout', () => {
    const { element, press } = setup('Ks Kh Kd 4c 2s');
    const names = () =>
      [...element.querySelectorAll('.hand')].map((hand) => hand.textContent!.trim());
    press('c12345d');
    expect(names()[0]).toBe('3 of a kind');
    vi.advanceTimersByTime(5000);
    TestBed.tick();
    expect(names()).toEqual([...Array(4).fill('3 of a kind +40'), 'You Three Kings +40']);
  });

  it('shortens big payouts on the small hands only', () => {
    const extra = { phase: 'holding', wager: 2000, cards: parseCards('Ks Kh Kd 4c 2s'), held: [] };
    localStorage.setItem('jacks', JSON.stringify({ chips: 0, peak: 10_000, hands: 5, extra }));
    const { element, press } = setup();
    press('c12345d');
    vi.advanceTimersByTime(5000);
    TestBed.tick();
    const names = [...element.querySelectorAll('.hand')].map((hand) => hand.textContent!.trim());
    expect(names).toEqual([...Array(4).fill('3 of a kind +4K'), 'You Three Kings +4,000']);
  });

  it('bets the most you can afford on all five hands', () => {
    const { text, press } = setup();
    press('nm');
    expect(text()).toContain('[W]ager x5 (200)');
  });

  it('raises the cards that won, and breaks the hands that did not', () => {
    const { element, press } = setup('Ks 9h Kd 4c 2s');
    const hands = () => [...element.querySelectorAll('app-casino-hand')];
    const raised = () => hands().map((hand) => hand.querySelectorAll('.raised').length);
    press('c12345');
    expect(raised()).toEqual([0, 0, 0, 0, 0]);
    press('d');
    expect(raised()).toEqual([2, 2, 2, 2, 2]);
    expect(element.querySelector('.broken')).toBeNull();
    vi.advanceTimersByTime(400);
    press('d');
    expect(raised()).toEqual([0, 0, 0, 0, 0]);
  });

  it('breaks all five when they all lose', () => {
    const { element, press } = setup('Ts Th 9d 4c 2s'); // a pair, but too low to pay
    press('c12345d');
    expect(element.querySelectorAll('.broken')).toHaveLength(5);
    expect(element.querySelector('.raised')).toBeNull();
    vi.advanceTimersByTime(400);
    press('d');
    expect(element.querySelector('.broken')).toBeNull();
  });

  it('gives the wager back for a high pair', () => {
    const { text, press } = setup('Ks Kh 7d 4c 2s');
    press('c12345d');
    vi.advanceTimersByTime(4000);
    TestBed.tick();
    expect(text()).toContain('You get your wager back. Deal again.');
    expect(text()).toContain('Bankroll 1,000');
  });
});
