import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { HoldemProgramComponent } from './holdem-program.component';
import { addScore } from './holdem-storage';

describe('HoldemProgramComponent', () => {
  beforeEach(() => localStorage.clear());

  function setup(saved?: object) {
    if (saved) localStorage.setItem('holdem', JSON.stringify(saved));
    const element: HTMLElement = TestBed.createComponent(HoldemProgramComponent).nativeElement;
    TestBed.tick();
    return {
      text: () => element.textContent!.replace(/\s+/g, ' '),
      hidden: () => element.querySelectorAll('[aria-label="face down"]').length,
      press: (keys: string, options?: KeyboardEventInit) => {
        for (const key of keys) {
          document.dispatchEvent(new KeyboardEvent('keydown', { key, ...options }));
          TestBed.tick();
        }
      },
    };
  }

  const stored = () => JSON.parse(localStorage.getItem('holdem')!);

  it('plays a hand with the keyboard', () => {
    const { text, hidden, press } = setup();
    expect(text()).toContain('Chips 1,000');

    press('d');
    expect(hidden()).toBe(7);
    expect(text()).toContain('[4] Bet 4x (40)');
    press('c');
    expect(hidden()).toBe(4);
    press('c');
    expect(hidden()).toBe(2);
    press('f');
    expect(hidden()).toBe(0);
    expect(text()).toContain('You fold. -20 chips.');
    expect(stored()).toMatchObject({ chips: 980, peak: 1000, hands: 1 });
  });

  it('ignores held keys, shortcuts and bets from other rounds', () => {
    const { hidden, press } = setup();
    press('d', { ctrlKey: true });
    press('d', { repeat: true });
    expect(hidden()).toBe(0);
    press('d21f');
    expect(hidden()).toBe(7);
  });

  it("doesn't take a bet you can't cover", () => {
    const { hidden, press } = setup({ chips: 40, peak: 1000, hands: 5, scores: [] });
    press('d43');
    expect(hidden()).toBe(7);
  });

  it('scores the run when you go broke, then starts over', () => {
    const { text, press } = setup({
      chips: 30,
      peak: 2500,
      hands: 41,
      scores: [{ peak: 1200, hands: 9 }],
    });
    press('dccf');
    expect(text()).toContain('You fold');
    expect(stored().scores).toHaveLength(1);

    press('c');
    expect(text()).toContain('You peaked at 2,500 chips and lasted 42 hands.');
    expect(text()).toContain('NEW HIGH SCORE');
    expect(stored()).toEqual({
      chips: 1000,
      peak: 1000,
      hands: 0,
      scores: [{ peak: 2500, hands: 42 }, { peak: 1200, hands: 9 }],
    });

    press('n');
    expect(text()).toContain('Chips 1,000');
    press('s');
    expect(text()).toContain('High scores');
  });

  it('scores a run that ended by leaving, once', () => {
    const { text } = setup({ chips: 10, peak: 1500, hands: 3, scores: [] });
    expect(text()).toContain('You peaked at 1,500');
    expect(stored().scores).toHaveLength(1);
    expect(setup().text()).toContain('Chips 1,000');
  });

  it('starts over if the saved game is unreadable', () => {
    localStorage.setItem('holdem', '{oops');
    expect(setup().text()).toContain('Chips 1,000');
    expect(setup({ chips: 'lots', scores: [null, 5] }).text()).toContain('Chips 1,000');
  });

  it('quits to the terminal', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    setup().press('q');
    expect(navigate).toHaveBeenCalledWith(['/']);
  });

  it('keeps the five best scores', () => {
    const scores = [5, 4, 3, 2, 1].map((peak) => ({ peak: peak * 1000, hands: 10 }));
    expect(addScore(scores, { peak: 3000, hands: 11 }).place).toBe(2);
    expect(addScore(scores, { peak: 5000, hands: 10 }).place).toBe(1);
    expect(addScore(scores, { peak: 500, hands: 99 })).toEqual({ scores, place: -1 });
  });
});
