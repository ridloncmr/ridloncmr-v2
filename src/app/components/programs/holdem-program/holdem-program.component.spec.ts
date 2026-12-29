import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { parseCards } from '../casino/parse-cards';
import * as holdem from './holdem-game';
import { HoldemProgramComponent } from './holdem-program.component';

describe('HoldemProgramComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  /** In small steps, since each card starts the clock for the next. */
  const wait = (time: number) => {
    for (let left = time; left > 0; left -= 50) {
      vi.advanceTimersByTime(Math.min(left, 50));
      TestBed.tick();
    }
  };

  /** Such as "Kh". */
  const readCard = (card: Element) => {
    const [, rank, suit] = card.textContent!.match(/\|(\w+)\s*\|[^♠♥♦♣]*([♠♥♦♣])/)!;
    return rank + { '♠': 's', '♥': 'h', '♦': 'd', '♣': 'c' }[suit];
  };

  function setup(saved?: object) {
    if (saved) localStorage.setItem('holdem', JSON.stringify(saved));
    const fixture = TestBed.createComponent(HoldemProgramComponent);
    const element: HTMLElement = fixture.nativeElement;
    TestBed.tick();
    return {
      /** Deals chosen cards: yours, the dealer's, then the board. */
      rig: (text: string) => {
        const { session } = fixture.componentInstance as unknown as {
          session: { game(): holdem.Game; update(game: holdem.Game): void };
        };
        session.update(holdem.deal(session.game(), parseCards(text)));
        TestBed.tick();
      },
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
    wait(1000);
    expect(hidden()).toBe(4);
    press('c');
    wait(1000);
    expect(hidden()).toBe(2);
    press('f');
    expect(hidden()).toBe(2); // yours, until the payout is over
    wait(3000);
    expect(hidden()).toBe(0);
    expect(text()).toContain('You fold. -20 chips.');
    expect(stored()).toMatchObject({ chips: 980, peak: 1000, hands: 1 });
  });

  it('turns the cards over one at a time after a check', () => {
    const { hidden, text, press } = setup();
    press('ndc');
    expect(hidden()).toBe(7);
    expect(text()).toContain('Here comes the flop...');
    wait(250);
    expect(hidden()).toBe(6);
    wait(400);
    expect(hidden()).toBe(4);
    expect(text()).toContain('Play now, or check to see 2 more.');
    wait(5000); // the rest is up to you
    expect(hidden()).toBe(4);

    press('c');
    wait(250);
    expect(hidden()).toBe(3);
    expect(text()).toContain('The river...');
    wait(450);
    expect(hidden()).toBe(2);
    expect(text()).toContain('play or fold');
  });

  it('runs out the whole board after a bet, then the dealer, then pays', () => {
    const { element, hidden, text, press } = setup();
    press('nd4');
    expect(hidden()).toBe(7);
    // Taken right away, so leaving now can't save it
    expect(stored()).toMatchObject({ chips: 940, hands: 1 });
    const steps = [];
    for (let time = 0; time < 2700; time += 50) {
      wait(50);
      if (hidden() !== steps.at(-1)) steps.push(hidden());
    }
    expect(steps).toEqual([7, 6, 5, 4, 3, 2, 1, 0]);
    expect(text()).toContain('And the dealer has...');
    expect(element.querySelector('.chip')).toBeNull();
    wait(500);
    expect(element.querySelector('.chip')).not.toBeNull();
    expect(text()).toContain('[D]eal');
  });

  it.each([
    ['up to the dealer', 'Ks Kh Ad 4c As 7h 9d Jc 3s', '4', 'raised', ['As', '7h', '9d', 'Jc']],
    ['up without the jack', '2s 3h 9d 8c As Kh Qd Jc 9s', '4', 'raised', ['As', 'Kh', 'Qd', '9s']],
    ['down to you', 'As 4h Kd Qc Ad 7h 9d Jc 3s', '4', 'lowered', ['Ad', '7h', '9d', 'Jc']],
    ['down with only three', 'As Ah Kd Qc 2s 7h 9d Jc 3s', '4', 'lowered', ['7h', '9d', 'Jc']],
    ['nowhere for a push', '2s 3h 2d 3c As Kh Qd Jc Ts', '4', '', []],
    ['nowhere for a fold', 'Ks Kh Ad 4c As 7h 9d Jc 3s', 'ccf', '', []],
  ])('slides the board cards that won %s', (_, cards, keys, direction, five) => {
    const { element, press, rig } = setup();
    const moved = (name: string) =>
      [...element.querySelectorAll(`.${name}`)]
        .filter((card) => !card.closest('.bottom'))
        .map(readCard);
    press('n');
    rig(cards);
    press(keys);
    expect([...moved('raised'), ...moved('lowered')]).toEqual([]);
    wait(9000);
    expect(moved('raised')).toEqual(direction === 'raised' ? five : []);
    expect(moved('lowered')).toEqual(direction === 'lowered' ? five : []);
    press('d');
    wait(300);
    expect([...moved('raised'), ...moved('lowered')]).toEqual([]);
  });

  it.each([
    ['the dealer wins', 'Ks Kh Ad 4c As 7h 9d Jc 3s', '4', 'Ad As 7h 9d Jc', 'Ks Kh'],
    ['you win', 'As 4h Kd Qc Ad 7h 9d Jc 3s', '4', 'Ad 7h 9d Jc As', 'Kd Qc'],
    ['the board ties it', '2s 3h 2d 3c As Kh Qd Jc Ts', '4', 'As Kh Qd Jc Ts', ''],
    ['your cards tie', 'As 4h Ad 5c Kh Qd 9c 8s 2h', '4', 'Ad Kh Qd 9c 8s As', ''],
    ['you fold', 'Ks Kh Ad 4c As 7h 9d Jc 3s', 'ccf', '', ''],
  ])('lights the best cards and cracks the losing hand when %s', (_, cards, keys, lit, cracked) => {
    const { element, press, rig } = setup();
    // From the dealer down, without the second halves
    const find = (name: string) =>
      [...element.querySelectorAll(`.cards > .${name}`)]
        .filter((card) => !card.closest('.bottom'))
        .map(readCard)
        .join(' ');
    press('n');
    rig(cards);
    press(keys);
    expect([find('lit'), find('cracked')]).toEqual(['', '']);
    wait(9000);
    expect([find('lit').replace('10s', 'Ts'), find('cracked')]).toEqual([lit, cracked]);
    press('d'); // still cracked on the way out
    expect(find('cracked')).toBe(cracked);
    wait(300);
    expect([find('lit'), find('cracked')]).toEqual(['', '']);
  });

  it('sweeps the last hand off the table before the next one', () => {
    const { element, text, hidden, press } = setup();
    const effects = (name: string) => element.querySelectorAll(`.${name}`).length;
    const empty = () => element.querySelectorAll('[aria-label="no card yet"]').length;
    press('nd');
    expect(effects('arriving')).toBe(3); // nothing to sweep the first time
    press('ccf');
    wait(3000);
    expect(empty()).toBe(0); // it stays until you do something

    press('d');
    expect(effects('swept')).toBe(3);
    expect(text()).not.toContain('You fold');
    expect(stored()).toMatchObject({ hands: 1 });
    press('d'); // once is enough
    wait(300);
    expect(effects('swept')).toBe(0);
    expect(effects('arriving')).toBe(3);
    expect(hidden()).toBe(7);
    expect(stored()).toMatchObject({ hands: 2 });

    press('ccf');
    wait(3000);
    press('a'); // a new bet clears it too
    expect(effects('swept')).toBe(3);
    wait(300);
    expect(empty()).toBe(9);
    expect(element.querySelector('[data-bet="Ante"]')!.textContent).toBe('20');
    expect(text()).toContain('Set your bets, then deal.');
  });

  it("doesn't deal while you decide about starting over", () => {
    const { text, press } = setup();
    press('ndccf');
    wait(3000);
    press('dr');
    wait(1000);
    expect(text()).toContain('Start over with 1,000 chips?');
    press('n');
    wait(1000);
    expect(stored()).toMatchObject({ hands: 1 });
    expect(text()).toContain('[D]eal');
  });

  it('skips to the payout, or waits while you decide about starting over', () => {
    const { element, hidden, press } = setup();
    press('nd4');
    wait(400);
    expect(hidden()).toBe(6);
    press('r');
    wait(9000);
    expect(hidden()).toBe(6);
    press('n');
    press('s');
    expect(hidden()).toBe(0);
    expect(element.querySelector('.chip')).not.toBeNull();
    press('d');
    wait(300);
    expect(hidden()).toBe(7);
  });

  it('smashes the bets together before giving the result', () => {
    const { element, text, press } = setup();
    const chips = () => [...element.querySelectorAll('.chip')].map((chip) => chip.textContent);
    press('ndccf');
    expect(chips()).toEqual(['-10', '-10']);
    expect(text()).toContain('Bankroll 980'); // the bets are already gone
    expect(text()).not.toContain('You fold');
    expect(stored()).toMatchObject({ chips: 980 }); // saved right away

    wait(800);
    expect(chips()).toEqual(['-20']);
    wait(3000);
    expect(chips()).toEqual([]);
    expect(text()).toContain('You fold. -20 chips.');
    expect(text()).toContain('Bankroll 980');
  });

  it('cuts the payout short when you deal', () => {
    const { element, text, hidden, press } = setup();
    press('ndccfd');
    wait(300);
    expect(hidden()).toBe(7);
    expect(element.querySelector('.chip')).toBeNull();
    wait(3000);
    expect(text()).toContain('Bankroll 960');
  });

  it('swipes or clicks the result away', () => {
    const { element, press } = setup();
    const toast = () => element.querySelector<HTMLElement>('.outcome')!;
    const swipe = (distance: number) => {
      const at = (type: string, clientX: number) =>
        toast().dispatchEvent(new MouseEvent(type, { clientX }));
      at('pointerdown', 100);
      at('pointermove', 100 + distance);
      at('pointerup', 100 + distance);
      TestBed.tick();
    };
    press('ndccf');
    expect(toast()).toBeNull();
    wait(3000);
    swipe(20);
    expect(toast().classList).not.toContain('dismissed');
    swipe(-60);
    expect(toast().classList).toContain('dismissed');

    press('d');
    wait(300);
    press('ccf');
    wait(3000); // the next one is back
    expect(toast().classList).not.toContain('dismissed');
    toast().click();
    TestBed.tick();
    expect(toast().classList).toContain('dismissed');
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

  it('plays a hand with the buttons, ignoring double taps', () => {
    const { element, press } = setup();
    const labels = (bar = '.field') =>
      [...element.querySelectorAll(`${bar} button`)].map((button) =>
        button.textContent!.replace(/\s+/g, ' ').trim(),
      );
    const click = (index: number) => {
      element.querySelectorAll<HTMLButtonElement>('.field button')[index].click();
      TestBed.tick();
    };
    press('n');
    expect(labels()).toEqual(['[M]ax', '[D]eal']);
    expect(labels('.bar')).toEqual(['[A]nte (10)', '[T]rips (0)', '[M]ax', '[D]eal']);
    click(1);
    expect(labels()).toEqual(['[4] Play 4x (40)', '[3] Play 3x (30)', '[C]heck']);
    expect(labels('.bar')).toEqual(labels());
    wait(400);
    click(2);
    expect(labels()).toEqual(['[2] Play 2x (20)', '[C]heck']);
    wait(400);
    click(1);
    expect(labels()).toEqual(['[1] Play 1x (10)', '[F]old']);
    click(1); // the second tap on Check
    expect(labels()).toEqual(['[1] Play 1x (10)', '[F]old']);
    press('r'); // waiting for an answer
    expect(labels()).toEqual([]);
    press('n');
    wait(400);
    click(0);
    expect(labels()).toEqual(['[S]kip']);
    wait(400);
    click(0);
    expect(labels()).toEqual(['[M]ax', '[D]eal']);
    expect(element.querySelector('.play .spot')!.textContent).toBe('10');
    expect(stored()).toMatchObject({ hands: 1 });
  });

  it("doesn't take a bet you can't cover", () => {
    const { hidden, press } = setup({ chips: 40, peak: 1000, hands: 5, scores: [] });
    press('cd43');
    expect(hidden()).toBe(7);
  });

  it('scores nothing when you go broke, then starts over', () => {
    const mine = { name: 'CMR', chips: 1200, hands: 9 };
    const { element, text, press } = setup({
      chips: 30,
      peak: 2500,
      hands: 41,
      scores: [mine],
      name: 'CMR',
    });
    press('cdccf');
    wait(3000);
    expect(text()).toContain('You fold');

    press('c');
    expect(element.querySelector('[aria-label="Busted"]')).not.toBeNull();
    expect(text()).toContain('You folded away your last chips.');
    expect(text()).toContain('You peaked at 2,500 chips and lasted 42 hands.');
    expect(stored()).toMatchObject({
      chips: 1000,
      peak: 1000,
      hands: 0,
      scores: [mine],
      name: 'CMR',
    });

    press('n');
    expect(text()).toContain('Bankroll 1,000');
    press('s');
    expect(text()).toContain('High scores');
  });

  // Yours, the dealer's, then the board
  it.each([
    ['a loss', '2c 7d As Ah Ad Kc 9s 5h 3d', 940, 940],
    ['a win', 'As Ah 2c 7d Ad Kc 9s 5h 3d', 940, 1040],
  ])('never moves the bankroll the wrong way after %s', (_, cards, left, final) => {
    const { element, press, rig } = setup();
    const bankroll = () => Number(element.querySelector('.bankroll')!.textContent!.replace(',', ''));
    press('n');
    rig(cards);
    press('4');
    const seen = [bankroll()];
    for (let i = 0; i < 160; i++) {
      wait(50);
      if (bankroll() !== seen.at(-1)) seen.push(bankroll());
    }
    expect(seen[0]).toBe(left);
    expect(seen.at(-1)).toBe(final);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
  });

  it('sums up the run once you bank it', () => {
    const { element, press, rig } = setup();
    const stats = () =>
      [...element.querySelectorAll('app-casino-stats dd')].map((value) => value.textContent);
    press('n');
    rig('As Ah 2c 7d Ad Kc 9s 5h 3d');
    press('4');
    wait(8000);
    rig('2c 7d As Ah Ad Kc 9s 5h 3d');
    press('4');
    wait(8000);
    press('by');
    wait(6000);
    expect(stats()).toEqual(['1,040', '+40', '120', '2', '50%']);
    expect(stored().stats).toEqual({ rounds: 0, wins: 0, wagered: 0, biggestWin: 0 });
  });

  it('leaves out the summary for a run from before it was counted', () => {
    const { element, press } = setup({ chips: 1100, peak: 1100, hands: 2, scores: [] });
    press('cby');
    wait(6000);
    expect(element.querySelector('app-casino-leaderboard')).not.toBeNull();
    expect(element.querySelector('app-casino-stats')).toBeNull();
  });

  it('banks a score and signs it', () => {
    const { element, text, press } = setup({ chips: 5500, peak: 9000, hands: 7, scores: [] });
    press('cb');
    expect(text()).toContain('Bank 5,500 chips as your score?');
    press('y');
    // Saved before the show starts
    expect(stored()).toMatchObject({ chips: 1000, hands: 0, scores: [{ chips: 5500, hands: 7 }] });
    press('dn'); // no dealing or restarting on the way
    wait(500);
    expect(element.querySelector('.table')).toBeNull();

    wait(5000);
    const input = element.querySelector<HTMLInputElement>('input')!;
    expect(text()).toContain("You're #5!");
    expect(input.value).toBe('');
    input.value = 'q.r5x';
    input.dispatchEvent(new Event('input'));
    expect(input.value).toBe('QR5');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true }));
    element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    TestBed.tick();
    expect(stored()).toMatchObject({ name: 'QR5', scores: [{ name: 'QR5', chips: 5500 }] });
    expect(element.querySelector('input')).toBeNull();
    // BUM fell off the bottom
    expect([...element.querySelectorAll('li:not(.out) .who')].map((who) => who.textContent)).toEqual(
      expect.arrayContaining(['QR5', 'LOL']),
    );
    expect(element.querySelector('li.out')!.textContent).toContain('BUM');

    press('n');
    expect(text()).toContain('Bankroll 1,000');
  });

  it('womps when a score misses the board', () => {
    const { element, text, press } = setup({ chips: 1100, peak: 1100, hands: 2, scores: [] });
    press('cby');
    wait(500);
    wait(5000);
    expect(text()).toMatch(/Womp\s*womp/i);
    expect(element.querySelector('input')).toBeNull();
    expect(stored()).toMatchObject({ chips: 1000, scores: [] });
    press('n');
    expect(text()).toContain('Bankroll 1,000');
  });

  it('only banks between hands, once one is played', () => {
    const { text, press } = setup();
    press('nb');
    expect(text()).not.toContain('as your score?');
    press('db');
    expect(text()).not.toContain('as your score?');
    press('ccfb');
    expect(text()).toContain('Bank 980 chips as your score?');
    press('n');
    expect(text()).toContain('Bankroll 980');
  });

  it('ends a run that was left with no chips, once', () => {
    const { text } = setup({ chips: 10, peak: 1500, hands: 3, scores: [] });
    expect(text()).toContain('You peaked at 1,500');
    expect(stored().scores).toEqual([]);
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
    expect(text()).toContain('Bankroll 1,500');
  });

  it('asks before giving up a run, which scores nothing', () => {
    const { text, press } = setup({ chips: 1500, peak: 2000, hands: 7, scores: [] });
    press('cr');
    expect(text()).toContain('Start over with 1,000 chips?');
    press('d'); // no dealing while it waits for an answer
    expect(stored()).toMatchObject({ hands: 7 });
    press('n');
    expect(text()).toContain('Bankroll 1,500');

    press('dry'); // in the middle of a hand
    expect(text()).toContain('Bankroll 1,000');
    expect(stored()).toMatchObject({
      chips: 1000,
      peak: 1000,
      hands: 0,
      scores: [],
      name: 'YOU',
    });
  });

  it('raises the bets by clicking their spots, between hands', () => {
    const { element, text, press } = setup();
    press('n');
    const spots = () => [...element.querySelectorAll('.bet:not(.play) .spot')].map((spot) => spot.textContent);
    const buttons = element.querySelectorAll<HTMLButtonElement>('button.spot');
    // Trips once, then the ante from its own spot and from the blind's
    for (const button of buttons) button.click();
    TestBed.tick();
    expect(spots()).toEqual(['10', '50', '50']);
    press('d');
    for (const button of buttons) button.click();
    TestBed.tick();
    expect(spots()).toEqual(['10', '50', '50']);
    expect(text()).toContain('Bankroll 890');
  });

  describe('lowering a bet', () => {
    function table() {
      const { element, press, text } = setup();
      const spot = (name: string) =>
        element.querySelector<HTMLButtonElement>(`button[data-bet="${name}"]`)!;
      const send = (button: Element, type: string, init: PointerEventInit = {}) => {
        const event = new PointerEvent(type, { bubbles: true, cancelable: true, detail: 1, ...init });
        button.dispatchEvent(event);
        TestBed.tick();
        return event;
      };
      const bets = () => ['Trips', 'Ante', 'Blind'].map((name) => spot(name).textContent);
      press('naaattt');
      return { element, press, text, spot, send, bets };
    }

    it('goes down a size with a right click, on any of the three', () => {
      const { spot, send, bets } = table();
      expect(bets()).toEqual(['50', '100', '100']);
      expect(send(spot('Ante'), 'contextmenu').defaultPrevented).toBe(true);
      expect(bets()).toEqual(['50', '50', '50']);
      send(spot('Blind'), 'contextmenu');
      expect(bets()).toEqual(['50', '20', '20']);
      for (let i = 0; i < 5; i++) send(spot('Trips'), 'contextmenu');
      expect(bets()).toEqual(['0', '20', '20']);
    });

    it('goes down while you hold it, and swallows the click after', () => {
      const { spot, send, bets } = table();
      send(spot('Ante'), 'pointerdown', { pointerType: 'touch' });
      wait(400);
      expect(bets()[1]).toBe('100');
      wait(50);
      expect(bets()[1]).toBe('50');
      send(spot('Ante'), 'contextmenu'); // Android opens the menu as well
      wait(300);
      expect(bets()[1]).toBe('20');
      send(spot('Ante'), 'pointerup');
      send(spot('Ante'), 'contextmenu'); // Windows does it once you let go
      send(spot('Ante'), 'click');
      wait(1000);
      expect(bets()[1]).toBe('20');
      // A tap still raises it
      send(spot('Ante'), 'pointerdown', { pointerType: 'touch' });
      send(spot('Ante'), 'pointerup');
      send(spot('Ante'), 'click');
      expect(bets()[1]).toBe('50');
    });

    it('works on the buttons in the bar, but not on the others', () => {
      const { element, press, send, bets } = table();
      const button = (label: string) =>
        [...element.querySelectorAll('.bar button')].find((b) => b.textContent!.includes(label))!;
      send(button('[T]rips'), 'contextmenu');
      send(button('[A]nte'), 'contextmenu');
      expect(bets()).toEqual(['20', '50', '50']);
      expect(send(button('[D]eal'), 'contextmenu').defaultPrevented).toBe(false);
      press('d');
      send(element.querySelector('[data-bet="Ante"]')!, 'pointerdown');
      wait(1000);
      expect(bets()).toEqual(['20', '50', '50']); // too late once the cards are out
    });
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
});
