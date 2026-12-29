import { TestBed } from '@angular/core/testing';
import * as keno from './keno-game';
import { KenoProgramComponent } from './keno-program.component';

/** 1 to 20, unless some of them should be something else. */
const balls = (changes: Record<number, number> = {}) =>
  Array.from({ length: keno.BALLS }, (_, i) => changes[i + 1] ?? i + 1);

describe('KenoProgramComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  function setup() {
    const fixture = TestBed.createComponent(KenoProgramComponent);
    const element: HTMLElement = fixture.nativeElement;
    const { session } = fixture.componentInstance as unknown as {
      session: { game(): keno.Game; update(game: keno.Game): void };
    };
    TestBed.tick();
    const cells = () => [...element.querySelectorAll<HTMLButtonElement>('.cell')];
    const press = (keys: string) => {
      for (const key of keys) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key }));
        TestBed.tick();
      }
    };
    return {
      element,
      press,
      close: () => fixture.destroy(),
      game: () => session.game(),
      text: () => element.textContent!.replace(/\s+/g, ' '),
      count: (selector: string) => element.querySelectorAll(selector).length,
      litRow: () => element.querySelector('aside .won')?.textContent,
      pick: (...numbers: number[]) => {
        for (const number of numbers) cells()[number - 1].click();
        TestBed.tick();
      },
      /** Draws, and has these come out. */
      draw: (drawn: number[]) => {
        press('d');
        session.update({ ...session.game(), drawn });
        TestBed.tick();
      },
      wait: (time: number) => {
        // In small steps, since each ball starts the clock for the next
        for (let left = time; left > 0; left -= 10) {
          vi.advanceTimersByTime(Math.min(left, 10));
          TestBed.tick();
        }
      },
    };
  }

  it('needs a number before it draws', () => {
    const { game, text, press, pick, count } = setup();
    press('n');
    expect(text()).toContain('Pick 1 to 10 numbers.');
    press('d');
    expect(game().phase).toBe('betting');
    pick(7, 8);
    expect(count('.picked')).toBe(2);
    pick(7);
    expect(game().picks).toEqual([8]);
    press('p');
    expect(game().picks).toHaveLength(1);
    press('c');
    expect(game().picks).toEqual([]);
  });

  it('shows the pay table for as many numbers as you picked', () => {
    const { element, press, pick } = setup();
    const table = () => element.querySelector('aside table')!.textContent;
    press('n');
    expect(table()).toContain('Top prize');
    pick(1, 2, 3);
    expect(table()).toContain('Hits of 3');
    expect(table()).toContain('48x');
  });

  it('lists every payout in the help, before and during a run', () => {
    const { element, press } = setup();
    const rows = () =>
      [...element.querySelectorAll('.panel tr')].map((row) =>
        [...row.children].map((cell) => cell.textContent),
      );
    press('h');
    expect(rows()[0]).toEqual(['Hits', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    expect(rows()[1]).toEqual(['0', '-', '-', '-', '-', '-', '-', '-', '-', '-', '3']);
    expect(rows()[6]).toEqual(['5', '', '', '', '', '700', '75', '25', '18', '7', '3']);
    expect(rows()[11].at(-1)).toBe('50,000');
    press('n');
    press('h');
    expect(rows()).toHaveLength(12);
  });

  it('rolls the balls out one at a time, then pays', () => {
    const { game, text, press, pick, draw, wait, count, litRow } = setup();
    press('n');
    pick(1, 2, 80);
    draw(balls());
    expect(text()).toContain('Bankroll 990');
    expect(count('.drawn')).toBe(0);
    wait(270 * 5);
    expect(count('.drawn')).toBe(1);
    expect(count('.track .ball')).toBeGreaterThan(3);
    expect(litRow()).toBeUndefined();
    wait(270);
    expect(count('.hit.cell')).toBe(2);
    expect(litRow()).toBe('22x');
    pick(50); // locked
    expect(game().picks).toHaveLength(3);
    expect(count('.cracked')).toBe(0);
    wait(8000);
    expect(game()).toMatchObject({ phase: 'betting', chips: 1010 });
    expect(count('.cell.drawn')).toBe(20);
    expect(count('.cracked')).toBe(1);
    wait(2000);
    expect(text()).toContain('Bankroll 1,010');
    expect(text()).toContain('You win. +20 chips.');
    expect(text()).toContain('Hit 2 of 3. Paid 20. Draw again.');

    pick(80); // clears the board
    expect(count('.drawn')).toBe(0);
    expect(game().picks).toEqual([1, 2]);
  });

  it('slows down for the last balls when one more would pay well', () => {
    const time = (...picks: number[]) => {
      localStorage.clear();
      const { game, text, press, pick, draw, wait, close } = setup();
      press('n');
      pick(...picks);
      draw(balls());
      let taken = 0;
      let isTense = false;
      while (game().phase === 'drawing') {
        wait(10);
        taken += 10;
        isTense ||= text().includes('One more hit pays 48x!');
      }
      close();
      return { taken, isTense };
    };
    const calm = time(1, 70, 80);
    const tense = time(1, 2, 80);
    expect(calm.isTense).toBe(false);
    expect(tense.isTense).toBe(true);
    expect(calm.taken).toBeLessThan(8000);
    expect(tense.taken).toBeGreaterThan(calm.taken + 1000);
    expect(tense.taken).toBeLessThan(9000);
  });

  it('skips to the end, without a fuss over a loss', () => {
    const { element, game, text, press, pick, draw, wait, count } = setup();
    press('n');
    pick(79, 80);
    draw(balls());
    press('d');
    expect(game()).toMatchObject({ phase: 'betting', chips: 990 });
    expect(count('.cell.drawn')).toBe(20);
    expect(count('.cracked')).toBe(2);
    expect(count('.chip')).toBe(0);
    expect(element.querySelector('app-casino-result')).toBeNull();
    expect(text()).toContain('Hit 0 of 2. No win. Draw again.');
    press('d'); // too soon, so it was meant for the skip
    expect(game()).toMatchObject({ phase: 'betting', chips: 990 });
    wait(400);
    press('d'); // the same numbers again
    expect(game()).toMatchObject({ phase: 'drawing', picks: [79, 80] });
    expect(count('.cell.drawn')).toBe(0);
  });

  it('does not buy another draw if you skip just after it ends', () => {
    const { game, press, pick, draw, wait } = setup();
    press('n');
    pick(79, 80);
    draw(balls());
    while (game().phase === 'drawing') wait(10);
    wait(200);
    press('d');
    expect(game()).toMatchObject({ phase: 'betting', chips: 990 });
    wait(200);
    press('d');
    expect(game().phase).toBe('drawing');
  });

  it('waits while it asks whether to start over', () => {
    const { game, press, pick, draw, wait, count } = setup();
    press('n');
    pick(1);
    draw(balls());
    wait(270 * 7);
    const out = count('.cell.drawn');
    press('r');
    wait(10_000);
    expect(count('.cell.drawn')).toBe(out);
    press('n');
    wait(10_000);
    expect(game().phase).toBe('betting');
    press('dry');
    expect(game()).toMatchObject({ phase: 'betting', chips: 1000, hands: 0, picks: [1] });
  });

  it('still counts if you leave in the middle', () => {
    const first = setup();
    first.press('n');
    first.pick(1, 2);
    first.draw(balls());
    first.wait(1000);
    first.close();
    const second = setup();
    expect(second.text()).toContain('You have 990 chips after 1 draw.');
    second.press('c');
    second.wait(10_000);
    expect(second.game()).toMatchObject({ phase: 'betting', chips: 990 + 155 });
    // It still knows what the draw cost
    expect(JSON.parse(localStorage.getItem('keno')!).stats).toEqual({
      rounds: 1,
      wins: 1,
      wagered: 10,
      biggestWin: 145,
    });
  });

  it('moves around the board with the arrow keys', () => {
    const { element, press } = setup();
    press('n');
    const board = element.querySelector<HTMLElement>('.board')!;
    board.style.gridTemplateColumns = Array(10).fill('1px').join(' ');
    const arrow = (key: string) => {
      board.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      TestBed.tick();
      return element.querySelector('.cell[tabindex="0"]')!.textContent!.trim();
    };
    expect(arrow('ArrowLeft')).toBe('1');
    expect(arrow('ArrowRight')).toBe('2');
    expect(arrow('ArrowDown')).toBe('12');
    expect(arrow('ArrowUp')).toBe('2');
  });
});
