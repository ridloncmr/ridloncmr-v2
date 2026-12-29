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
      element,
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
    expect(text()).toContain('You start with 1,000 chips.');
    press('n');
    expect(text()).toContain('Bankroll 1,000');
    expect(text()).toContain('Set your bets, then deal.');

    press('d');
    expect(hidden()).toBe(7);
    expect(text()).toContain('[4] Play 4x (40)');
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
    press('n');
    press('d', { ctrlKey: true });
    press('d', { repeat: true });
    expect(hidden()).toBe(0);
    press('d21f');
    expect(hidden()).toBe(7);
  });

  it('hides deal, check and fold until they apply', () => {
    const { element, press } = setup();
    const hidden = (bar: string) =>
      [...element.querySelectorAll(`${bar} button.waiting`)].map((button) => button.textContent);
    press('n');
    expect(hidden('.field')).toEqual(['[C]heck', '[F]old']);
    press('d');
    expect(hidden('.field')).toEqual(['[D]eal', '[F]old']);
    expect(hidden('.bar')).toEqual(['[F]old']);
    press('fcc'); // the first key does nothing yet
    expect(hidden('.field')).toEqual(['[D]eal', '[C]heck']);
    expect(hidden('.bar')).toEqual(['[C]heck']);
  });

  it('plays a hand with the buttons on the table', () => {
    const { element, text, press } = setup();
    const enabled = () =>
      [...element.querySelectorAll<HTMLButtonElement>('.field button:enabled')].map((button) =>
        button.textContent!.trim(),
      );
    const click = (label: string) => {
      const buttons = [...element.querySelectorAll<HTMLButtonElement>('.field button')];
      buttons.find((button) => button.textContent!.trim() === label)!.click();
      TestBed.tick();
    };
    press('n');
    expect(enabled()).toEqual(['[D]eal']);
    expect(element.querySelector('.play.waiting')).not.toBeNull();
    click('[D]eal');
    expect(element.querySelector('.play.waiting')).toBeNull();
    expect(enabled()).toEqual(['[C]heck', '[4]x40', '[3]x30']);
    click('[C]heck');
    expect(enabled()).toEqual(['[C]heck', '[2]x20']);
    click('[C]heck');
    expect(enabled()).toEqual(['[F]old', '[1]x10']);
    press('r'); // waiting for an answer
    expect(enabled()).toEqual([]);
    press('n');
    click('[1]x10');
    expect(text()).toContain('Play');
    expect(enabled()).toEqual(['[D]eal']);
    expect(stored()).toMatchObject({ hands: 1 });
  });

  it("doesn't take a bet you can't cover", () => {
    const { hidden, press } = setup({ chips: 40, peak: 1000, hands: 5, scores: [] });
    press('cd43');
    expect(hidden()).toBe(7);
  });

  it('scores the run when you go broke, then starts over', () => {
    const { text, press } = setup({
      chips: 30,
      peak: 2500,
      hands: 41,
      scores: [{ peak: 1200, hands: 9 }],
    });
    press('cdccf');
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
    expect(text()).toContain('Bankroll 1,000');
    press('s');
    expect(text()).toContain('High scores');
  });

  it('scores a run that ended by leaving, once', () => {
    const { text } = setup({ chips: 10, peak: 1500, hands: 3, scores: [] });
    expect(text()).toContain('You peaked at 1,500');
    expect(stored().scores).toHaveLength(1);
    expect(setup().text()).toContain('You start with 1,000 chips.');
  });

  it('shows the pay table once, in the help until a game starts', () => {
    const { element, press } = setup();
    press('h');
    expect(element.querySelector('.panel')!.textContent).toMatch(/Flush\s*3:2\s*6:1/);
    expect(element.querySelector('aside')).toBeNull();
    press('n');
    expect(element.querySelector('aside')!.textContent).toMatch(/Flush\s*3:2\s*6:1/);
    expect(element.querySelectorAll('table')).toHaveLength(1);
  });

  it('continues a saved run', () => {
    const { text, press } = setup({
      chips: 1500,
      peak: 2000,
      hands: 7,
      scores: [{ peak: 3000, hands: 9 }],
    });
    expect(text()).toContain('You have 1,500 chips after 7 hands.');
    press('c');
    for (const stat of ['Bankroll 1,500', 'Lifetime high 3,000']) {
      expect(text()).toContain(stat);
    }
  });

  it('asks before giving up a run, then scores it', () => {
    const { text, press } = setup({ chips: 1500, peak: 2000, hands: 7, scores: [] });
    press('cr');
    expect(text()).toContain('Start over with 1,000 chips?');
    press('d'); // no dealing while it waits for an answer
    expect(stored()).toMatchObject({ hands: 7 });
    press('n');
    expect(text()).toContain('Bankroll 1,500');

    press('dry'); // in the middle of a hand
    expect(text()).toContain('Bankroll 1,000');
    expect(text()).toContain('Lifetime high 2,000');
    expect(stored()).toEqual({
      chips: 1000,
      peak: 1000,
      hands: 0,
      scores: [{ peak: 2000, hands: 8 }],
    });
  });

  it('raises the bets by clicking their spots, between hands', () => {
    const { element, text, press } = setup();
    press('n');
    const spots = () => [...element.querySelectorAll('.spot')].map((spot) => spot.textContent);
    const buttons = element.querySelectorAll<HTMLButtonElement>('button.spot');
    for (const button of buttons) button.click();
    TestBed.tick();
    expect(spots()).toEqual(['10', '20', '20']);
    press('d');
    for (const button of buttons) button.click();
    TestBed.tick();
    expect(spots()).toEqual(['10', '20', '20']);
    expect(text()).toContain('Bankroll 950');
  });

  it('starts over if the saved game is unreadable', () => {
    localStorage.setItem('holdem', '{oops');
    expect(setup().text()).toContain('You start with 1,000 chips.');
    expect(setup({ chips: 'lots', scores: [null, 5] }).text()).toContain(
      'You start with 1,000 chips.',
    );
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
