import { TestBed } from '@angular/core/testing';
import * as slots from './slots-game';
import { Grid } from './slots-reels';
import { SlotsProgramComponent } from './slots-program.component';

const reel = (...symbols: Grid[number]) => symbols;
const REST: Grid = [
  reel('floppy', 'floppy', 'floppy', 'floppy'),
  reel('coffee', 'coffee', 'coffee', 'coffee'),
  reel('bug', 'bug', 'bug', 'bug'),
];
const LOSS: Grid = [reel('lenny', 'lenny', 'cpu', 'cpu'), reel('hash', 'hash', 'hash', 'hash'), ...REST];
const FREE: Grid = [0, 1, 2, 3, 4].map((i) =>
  reel(i < 3 ? 'scatter' : 'bug', ...LOSS[i].slice(1)),
);
const GRAND: Grid = [
  LOSS[0],
  reel('grand', 'hash', 'hash', 'hash'),
  reel('lenny', 'floppy', 'floppy', 'floppy'),
  ...REST.slice(1),
];

describe('SlotsProgramComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  function setup() {
    const fixture = TestBed.createComponent(SlotsProgramComponent);
    const element: HTMLElement = fixture.nativeElement;
    const { session } = fixture.componentInstance as unknown as {
      session: { game(): slots.Game; update(game: slots.Game): void };
    };
    TestBed.tick();
    return {
      session,
      close: () => fixture.destroy(),
      element,
      game: () => session.game(),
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
      /** Spins, and has the reels stop here. */
      spin: (grid: Grid) => {
        session.update({ ...slots.spin(session.game()), grid });
        TestBed.tick();
      },
      wait: (time: number) => {
        // In small steps, since each way that's counted starts the clock for the next
        for (let left = time; left > 0; left -= 50) {
          vi.advanceTimersByTime(Math.min(left, 50));
          TestBed.tick();
        }
      },
    };
  }

  it('spins, stops by itself, and says how it went without a fuss', () => {
    const { element, game, text, labels, press, spin, wait } = setup();
    press('nw');
    expect(labels('.bar')).toEqual(['[W]ager (20)', '[M]ax', '[S]pin']);
    expect(labels('.menu')).toContain('Scores'); // its key spins
    spin(LOSS);
    expect(game().phase).toBe('spinning');
    expect(element.querySelectorAll('.blurred').length).toBe(20);
    wait(2000);
    expect(game()).toMatchObject({ phase: 'betting', chips: 980, hands: 1 });
    expect(element.querySelectorAll('.blurred').length).toBe(0);
    expect(text()).toContain('No win. Spin again.');
    expect(element.querySelector('app-casino-result')).toBeNull();
  });

  it('shows the wager as it is taken, but not for free spins', () => {
    const { element, press, spin, wait } = setup();
    const cost = () => element.querySelector('.taken')?.textContent;
    press('n');
    expect(cost()).toBeUndefined();
    press('s');
    expect(cost()).toBe('-10');
    wait(1000);
    expect(cost()).toBeUndefined();

    press('ry');
    spin(FREE);
    wait(5000);
    press('s');
    expect(cost()).toBeUndefined();
  });

  it.each([
    [500, false],
    [5, true],
  ])('shows a win of %i', (won, isPartial) => {
    const { element, session, game, text, press, spin, wait } = setup();
    press('n');
    spin(LOSS);
    // As if a bonus had paid this much
    session.update({ ...game(), round: { ...game().round!, won: { match: won } } });
    press('s');
    const chip = element.querySelector('.chip')!;
    expect(chip.textContent).toBe(`+${won}`);
    expect(chip.classList.contains('partial')).toBe(isPartial);
    expect(text()).toContain('Bankroll 990'); // the wager is already gone
    wait(4000);
    expect(text()).toContain(`Bankroll ${(990 + won).toLocaleString('en-US')}`);
    expect(text()).toContain(isPartial ? 'Paid 5. Spin again.' : `+${won} chips.`);
    expect(!!element.querySelector('app-casino-result')).toBe(!isPartial);
  });

  it('goes over the wins one at a time until the next spin', () => {
    const { element, press, spin, wait } = setup();
    const line = () =>
      element.querySelector('app-slots-line')?.textContent!.replace(/\s+/g, ' ').trim();
    const lit = () => element.querySelectorAll('.cell.win').length;
    press('n');
    // Two bugs, one and two make 4 ways. The hash is on three reels once.
    spin([
      reel('bug', 'bug', 'hash', 'cpu'),
      reel('bug', 'hash', 'lenny', 'lenny'),
      reel('bug', 'bug', 'hash', 'floppy'),
      reel('coffee', 'coffee', 'coffee', 'coffee'),
      REST[2],
    ]);
    press('ss'); // stops the reels, then skips the counting
    expect(line()).toBeUndefined();
    expect(lit()).toBe(8); // all of them first
    wait(1400);
    expect(line()).toBe('\\o_o/ x3, 4 ways: +16');
    expect(lit()).toBe(5);
    press('w'); // a new wager doesn't change what this one won
    expect(line()).toBe('\\o_o/ x3, 4 ways: +16');
    wait(1500);
    expect(line()).toBe('#=# x3, 1 way: +1');
    expect(lit()).toBe(3);
    wait(1500);
    expect(line()).toBeUndefined();
    expect(lit()).toBe(8);
    wait(1500);
    expect(line()).toContain('4 ways');
    expect(element.querySelector('.reels')!.getAttribute('aria-label')).toContain(
      'bug on 3 reels, 4 ways, wins 16. hash on 3 reels, 1 way, wins 1',
    );
    press('s');
    expect(line()).toBeUndefined();
  });

  it('counts up every way before it pays', () => {
    const { element, game, text, press, spin, wait } = setup();
    const total = () => {
      const chip = element.querySelector('.chip');
      return chip && [chip.textContent, chip.classList.contains('partial') ? 'yellow' : 'green'].join();
    };
    press('n');
    spin([
      reel('bug', 'bug', 'hash', 'cpu'),
      reel('bug', 'hash', 'lenny', 'lenny'),
      reel('bug', 'bug', 'hash', 'floppy'),
      reel('coffee', 'coffee', 'coffee', 'coffee'),
      REST[2],
    ]);
    press('s');
    const seen: unknown[] = [];
    while (game().phase === 'spinning') {
      if (total() !== seen.at(-1)) {
        seen.push(total());
        expect(element.querySelectorAll('.cell.win')).toHaveLength(3); // one on each reel
      }
      expect(text()).toContain('Bankroll 990');
      wait(50);
    }
    // The hash first, then the four bugs. It's green once it covers the wager.
    expect(seen).toEqual(['+1,yellow', '+5,yellow', '+9,yellow', '+13,green', '+17,green']);
    expect(total()).toBe('+17,green');
    expect(text()).toContain('Bankroll 990');
    wait(1500);
    expect(total()).toBeNull();
    expect(text()).toContain('Bankroll 1,007');
    expect(text()).toContain('You win. +17 chips.');
  });

  it('starts the count over if you leave in the middle of it', () => {
    const first = setup();
    first.press('n');
    first.spin(GRAND);
    first.press('s');
    expect(first.text()).toContain('Adding it up...');
    first.close();
    const second = setup();
    second.press('c');
    second.wait(3000);
    expect(second.text()).toContain('GRAND on a wild!');
    expect(second.game().round!.won).toEqual({ reels: 20 });
  });

  it('skips the count when you press it, straight to the full win', () => {
    const { element, game, labels, press, spin } = setup();
    press('n');
    spin([
      reel('bug', 'bug', 'bug', 'bug'),
      reel('bug', 'bug', 'bug', 'bug'),
      reel('bug', 'bug', 'bug', 'bug'),
      ...REST.slice(0, 1),
      REST[1],
    ]);
    press('s');
    expect(labels('.bar')).toEqual(['[W]ager (10)', '[M]ax', '[S]kip']);
    expect(element.querySelector('.chip')!.textContent).toBe('+16'); // 64 ways, a few at a time
    press('s');
    expect(game()).toMatchObject({ phase: 'betting', chips: 990 + 256 });
    expect(element.querySelector('.chip')!.textContent).toBe('+256');
    expect(labels('.bar')).toEqual(['[W]ager (10)', '[M]ax', '[S]pin']);
  });

  it('explains the bonuses under the payouts', () => {
    const { element, press } = setup();
    press('n');
    const names = [...element.querySelectorAll('aside dt')].map((name) => name.textContent);
    expect(names).toEqual(['WILD!', 'WILD! + jackpot', 'FREE SPINS', 'MATCH']);
    expect(element.querySelector('aside')!.textContent).toContain('win 8, 10 or 12 free spins');
  });

  it('stops early when you press it again', () => {
    const { game, press, spin, wait } = setup();
    press('n');
    spin(LOSS);
    press('s');
    expect(game().phase).toBe('betting');
    press('s'); // too soon, so it was meant for the reels
    expect(game()).toMatchObject({ phase: 'betting', chips: 990 });
    wait(400);
    press('s');
    expect(game()).toMatchObject({ phase: 'spinning', chips: 980 });
  });

  it('pays a jackpot pick', () => {
    const { element, game, text, press, spin, wait } = setup();
    press('n');
    spin(GRAND);
    wait(3000);
    expect(text()).toContain('GRAND on a wild! Pick 1 of 3 tiles.');
    press('p');
    const tiles = element.querySelectorAll<HTMLButtonElement>('.tile');
    expect(tiles).toHaveLength(3);
    tiles[game().round!.board!.tiles.findIndex((tile) => tile === 'jackpot')].click();
    TestBed.tick();
    expect(text()).toContain('GRAND JACKPOT! You win 10,000.');
    press('c');
    wait(4000);
    expect(text()).toContain('Big win. +10,020 chips.');
    expect(text()).toContain('Reels +20 Grand +10,000');
  });

  it('plays the free spins by itself once you start them, and can be left halfway', async () => {
    const { close, game, text, press, spin, wait } = setup();
    press('n');
    spin(FREE);
    wait(5000);
    expect(text()).toContain('8 free spins! Wilds lock in place.');
    expect(game().round!.free!.played).toBe(0);
    press('s');
    expect(text()).toContain('Free spin 1 of 8.');
    vi.advanceTimersByTime(200);
    close();

    const again = setup();
    expect(again.text()).toContain('after 1 spin.');
    expect(again.game().round!.free!.played).toBe(1);
    again.press('c');
    for (let i = 0; i < 400 && again.game().phase !== 'betting'; i++) {
      again.wait(500);
      await Promise.resolve(); // or Angular takes this many updates in a row for an endless loop
      if (again.game().phase === 'bonus') again.press('p');
      if (again.game().phase === 'board') again.press('1fc');
    }
    expect(again.game()).toMatchObject({ phase: 'betting', hands: 1 });
  });

  it('keeps the jackpots in storage, growing until you win one', () => {
    const saved = () => JSON.parse(localStorage.getItem('slots')!).extra.jackpots[10];
    const first = setup();
    first.press('n');
    first.spin(LOSS);
    first.wait(2000);
    const grown = saved();
    expect(grown.mini).toBeGreaterThan(200);
    expect(grown.grand).toBeGreaterThan(10_000);

    // Starting over
    first.press('ry');
    expect(first.game()).toMatchObject({ chips: 1000, hands: 0 });
    expect(saved()).toEqual(grown);

    // Going broke, then closing the page
    const { session } = first;
    session.update({ ...first.game(), chips: 10 });
    first.spin(LOSS);
    first.wait(2000);
    first.press('c');
    expect(first.text()).toContain('lasted 1 spin.');
    first.close();
    const second = setup();
    expect(second.game().jackpots[10]).toEqual(saved());
    expect(saved().grand).toBeGreaterThan(grown.grand);

    // Winning one starts that one over, and leaves the rest
    second.press('n');
    second.spin(GRAND);
    second.wait(3000);
    const before = saved();
    second.press('p');
    const tile = second.game().round!.board!.tiles.findIndex((tile) => tile === 'jackpot');
    second.press(String(tile + 1));
    expect(saved()).toEqual({ ...before, grand: 10_000 });
  });

  it('flips tiles until two match', () => {
    const { element, game, text, press, spin, wait } = setup();
    press('n');
    spin(LOSS.map((symbols, i) => (i % 2 ? symbols : reel('match', ...symbols.slice(1)))));
    wait(2000);
    press('p');
    expect(element.querySelectorAll('.tile')).toHaveLength(12);
    press('fffffff'); // seven always has a pair
    expect(game().round!.board!.prize).toBeGreaterThan(0);
    expect(text()).toMatch(/Two \d+x! You win \d+\./);
  });
});
