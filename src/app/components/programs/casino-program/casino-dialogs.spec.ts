import { Type, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import * as blackjack from '../blackjack-program/blackjack-game';
import { BlackjackProgramComponent } from '../blackjack-program/blackjack-program.component';
import { parseCards } from '../casino/parse-cards';
import { CasinoFloorComponent } from './casino-floor.component';
import { CasinoProgramComponent } from './casino-program.component';
import { Run, VAULT } from './casino-run';
import { CASINO_DEV } from './casino-run.service';
import { Drawing, Prize } from './drawing';
import { newPerk, PERK_IDS, PerkId } from './perks';

const saved = () => JSON.parse(localStorage.getItem('casino')!);
const perks = (...ids: PerkId[]) => ids.map((id) => newPerk(id, 1000));
const WIN = 'Th Ts 9h 8s';
const LOSS = '9h 8s Th Ts';

describe('trinkets in casino.exe', () => {
  let isDev = false;
  let isStill = true;
  beforeEach(() => {
    localStorage.clear();
    isDev = false;
    isStill = true;
    TestBed.configureTestingModule({ providers: [{ provide: CASINO_DEV, useFactory: () => isDev }] });
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: isStill && query.includes('reduced-motion'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function setup() {
    const fixture = TestBed.createComponent(CasinoProgramComponent);
    const element: HTMLElement = fixture.nativeElement;
    document.body.append(element);
    TestBed.tick();
    const { casino } = fixture.componentInstance as unknown as {
      casino: { run: { (): Run | undefined; set(run: Run): void } };
    };
    const find = <T>(type: Type<unknown>) =>
      fixture.debugElement.query(By.directive(type)).componentInstance as T;
    const page = {
      element,
      find,
      run: () => casino.run()!,
      close: () => fixture.destroy(),
      text: () => element.textContent!.replace(/\s+/g, ' '),
      dialog: () => element.querySelector('dialog')?.textContent!.replace(/\s+/g, ' '),
      press: (...keys: string[]) => {
        for (const key of keys) {
          document.dispatchEvent(new KeyboardEvent('keydown', { key }));
          TestBed.tick();
        }
      },
      click: (selector: string) => {
        element.querySelector<HTMLElement>(selector)!.click();
        TestBed.tick();
      },
      wait: (time: number) => {
        for (let left = time; left > 0; left -= 20) {
          vi.advanceTimersByTime(20);
          TestBed.tick();
        }
      },
      change: (changes: Partial<Run>) => {
        casino.run.set({ ...casino.run()!, ...changes });
        TestBed.tick();
      },
      walkIn: (changes: Partial<Run> = {}) => {
        page.press('n');
        element.querySelector('form')!.dispatchEvent(new Event('submit'));
        page.change({ hot: 'keno', visits: [], ...changes });
      },
      hold: (winner: Drawing['winner'], prize: Prize, more: Partial<Run> = {}) => {
        const held = { round: 48, prize, tickets: { you: 17, earl: 6, barb: 5, vince: 8, sal: 4 }, winner };
        page.change({ ...more, raffle: { ...page.run().raffle, held } });
      },
      /** Deals at blackjack and stands, without waiting for the payout. */
      deal: (cards: string, time = 0) => {
        const { session } = find<{ session: { game(): blackjack.Game; update(g: blackjack.Game): void } }>(
          BlackjackProgramComponent,
        );
        const shoe = [...parseCards(cards), ...Array(70).fill(parseCards('2h')[0])];
        session.update({ ...session.game(), shoe });
        page.press('d', 's');
        page.wait(time);
      },
    };
    return page;
  }

  it('always shows two pockets, with what is in them', () => {
    const { element, walkIn, change } = setup();
    walkIn();
    const pockets = () =>
      [...element.querySelectorAll('.pockets .list > *')].map((box) => box.getAttribute('aria-label') ?? box.textContent);
    expect(pockets()).toEqual(['-empty-', '-empty-']);
    change({ trinkets: ['raccoon', 'applause'], streak: 3 });
    expect(pockets()).toEqual(['Coat Raccoon', 'Applause Sign x3']);
    expect(element.querySelector('.pockets .icon')!.textContent).toContain('(#o.o#)');
    change({ trinkets: ['raccoon'], loan: { id: 'pig', back: 40 } });
    expect(pockets()).toEqual(['Coat Raccoon', '-lent-']);
  });

  it('makes room for one of everything with cargo shorts, and keeps it all without them', () => {
    const all = perks(...PERK_IDS.filter((id) => id !== 'mystery'));
    const { element, walkIn, change } = setup();
    walkIn({ trinkets: ['shorts'], perks: all.slice(0, 2) });
    const count = (selector: string) => element.querySelectorAll(`.items ${selector}`).length;
    expect([count('button'), count('.empty')]).toEqual([2, 1]);
    change({ perks: all.slice(0, 3) });
    expect([count('button'), count('.empty'), count('.row-end')]).toEqual([3, 3, 1]);
    change({ perks: all });
    expect([count('button'), count('.empty'), count('.row-end')]).toEqual([11, 0, 3]);
    expect(element.querySelector('.items')!.classList).toContain('three-wide');
    change({ trinkets: [] });
    expect(count('button')).toBe(11);
    // The tooltip isn't in the part that scrolls
    element.querySelector<HTMLElement>('.items button')!.click();
    TestBed.tick();
    expect(element.querySelector('.items [role=tooltip]')!.closest('.list')).toBeNull();
  });

  it('sells and removes trinkets at the stand, even when it is closed', () => {
    const { text, run, walkIn, press, click } = setup();
    walkIn({ role: 'ghost', trinkets: ['watch', 'socks'], stock: [] });
    press('8', '8');
    expect(text()).toContain('looking right through you');
    click('[aria-label="Sell for 50, Stopped Watch"]');
    expect(run()).toMatchObject({ chips: 1050, trinkets: ['socks'] });
    click('[aria-label^="Remove for"]');
    expect(run()).toMatchObject({ trinkets: [], night: { hasSpent: true } });
  });

  it('does not let the stand sell to a raccoon', () => {
    const { text, run, walkIn, press } = setup();
    walkIn({ trinkets: ['raccoon'] });
    press('8', '8');
    expect(text()).toContain('Not with that in your coat');
    press('1', 'r');
    expect(run().chips).toBe(1000);
    expect(text()).toContain('Sell for 50');
  });

  it('blends at the stand too', () => {
    const { dialog, walkIn, press, click } = setup();
    walkIn({ trinkets: ['blender'], perks: perks('nachos', 'espresso') });
    press('8', '8');
    click('app-concessions .about + button');
    expect(dialog()).toContain('In: nothing yet');
  });

  it('blends two snacks of the same tier', () => {
    const { run, dialog, walkIn, press, click } = setup();
    walkIn({ trinkets: ['blender'], perks: perks('nachos', 'cone', 'espresso') });
    click('.pockets button');
    expect(dialog()).toContain('Uncommon[1] Nachos x3[2] Espresso x1');
    press('1', '3');
    expect(dialog()).toContain('In: Nachos Out: something Rare');
    press('escape');
    expect(run().perks).toHaveLength(3);
    expect(dialog()).toBeUndefined();
    click('.pockets button');
    press('1', '2');
    expect(dialog()).toContain('In: Nachos + Espresso');
    press('2', '2', 'Enter');
    expect(dialog()).toContain('Out comes:');
    expect(run().perks).toHaveLength(2);
    press('Enter');
    expect(dialog()).toBeUndefined();
    click('.pockets button');
    if (run().perks[0].id === 'cone') press('escape');
  });

  it('says so when there is nothing to blend, and stays shut in the middle of a hand', () => {
    const { dialog, walkIn, press, click } = setup();
    walkIn({ trinkets: ['blender'], perks: perks('nachos', 'corndog') });
    click('.pockets button');
    expect(dialog()).toContain('It needs two of a kind. So do you.');
    press('Escape', '1', '1', 'd');
    click('.pockets button');
    expect(dialog()).toBeUndefined();
  });

  it('keeps you in your seat with handcuffs, until you lose enough', () => {
    const { run, text, walkIn, press, deal, wait } = setup();
    walkIn({ trinkets: ['handcuffs'], chips: 200 });
    press('3', '3');
    expect(text()).toContain('[L]eave table (3 losses left)');
    press('l');
    expect(run().at).toBe('blackjack');
    for (let i = 0; i < 3; i++) {
      deal(LOSS);
      wait(3000);
    }
    expect(text()).toContain('[L]eave table ');
    press('l');
    expect(run().at).toBeUndefined();
  });

  it('warns you about the pig at the cashier', () => {
    const { text, walkIn, press } = setup();
    walkIn({ trinkets: ['pig'], pig: 640, hands: 3 });
    press('9', '9');
    expect(text()).toContain('640 chips');
  });

  describe('someone on the floor', () => {
    function setupFloor(changes: Partial<Run>) {
      const page = setup();
      page.walkIn({ rounds: 21, ...changes });
      return page;
    }
    const here = (who: 'drunk' | 'bathroom' | 'vince', items: Run['trinkets'] = []) => [{ who, at: 20, items }];

    it('is a button that opens what they have', () => {
      const { run, dialog, element, click, press } = setupFloor({ visits: here('drunk', ['watch', 'shorts']) });
      const drunk = element.querySelector('.offer')!;
      expect(drunk.textContent).toBe('D!');
      expect(drunk.getAttribute('aria-label')).toContain('The Drunk');
      click('.offer');
      expect(dialog()).toContain('[2] Cargo Shorts');
      press('escape');
      expect(element.querySelector('.offer')).not.toBeNull();
      click('.offer');
      press('2');
      expect(run()).toMatchObject({ chips: 900, trinkets: ['shorts'] });
      expect(run().at).toBeUndefined();
      expect(dialog()).toBeUndefined();
      expect(element.querySelector('.offer')).toBeNull();
    });

    it('stays put, and is reached with the arrow keys too', () => {
      const { find, press, dialog } = setupFloor({ visits: here('drunk', ['watch', 'shorts']) });
      const floor = find<{
        position: WritableSignal<{ x: number; y: number }>;
        patrons: WritableSignal<{ id: string; x: number; y: number }[]>;
      }>(CasinoFloorComponent);
      vi.spyOn(Math, 'random').mockReturnValue(0);
      floor.patrons.update((all) =>
        all.map((patron, i) => (patron.id === 'drunk' ? { ...patron, x: 22, y: 26 } : { ...patron, x: 30 + i, y: 20 })),
      );
      press('ArrowLeft', 'ArrowLeft');
      expect(floor.patrons().find(({ id }) => id === 'drunk')).toMatchObject({ x: 22, y: 26 });
      expect(dialog()).toBeUndefined();
      press('ArrowLeft');
      vi.restoreAllMocks();
      expect(dialog()).toContain('Stopped Watch');
      // Everything is for the dialog now
      const { x } = floor.position();
      press('ArrowLeft', '3', '3');
      expect(floor.position().x).toBe(x);
    });

    it('has you give something up when your pockets are full', () => {
      const { run, dialog, click, press } = setupFloor({
        visits: here('bathroom', ['socks']),
        trinkets: ['watch', 'pig'],
      });
      click('.bathroom');
      press('Enter');
      expect(dialog()).toContain('What do you leave behind?');
      expect(dialog()).not.toContain('Haunted');
      press('Escape');
      expect(dialog()).toContain('Pick it up');
      press('Enter', '1');
      expect(run().trinkets).toEqual(['pig', 'socks']);
    });

    it('is only behind the bathroom door sometimes', () => {
      const { find, text, dialog, element, click, change, press } = setupFloor({});
      const door = element.querySelector('.bathroom')!;
      expect(door.textContent).toBe('/');
      expect(door.getAttribute('aria-label')).toBe('Bathroom door');
      expect(door.classList).toContain('occupied');
      expect(element.querySelector('.humming')).toBeNull();
      click('.bathroom');
      expect(dialog()).toBeUndefined();
      expect(text()).toContain('Occupied. It’s been occupied since 2007.');
      expect(element.querySelector('app-casino-floor')).not.toBeNull();
      // You're standing outside, so walking into it does the same
      const floor = find<{ position: () => { x: number; y: number } }>(CasinoFloorComponent);
      expect(floor.position()).toEqual({ x: 1, y: 17 });
      change({ visits: here('bathroom', ['socks']) });
      expect(element.querySelector('.humming')!.textContent).toBe('!');
      expect(door.classList).not.toContain('occupied');
      press('ArrowLeft');
      expect(dialog()).toContain('between you and the sink');
      press('Enter');
      expect(element.querySelector('.humming')).toBeNull();
      expect(floor.position()).toEqual({ x: 1, y: 17 });
    });

    it('has the Drunk wait outside the bathroom', () => {
      const { find } = setupFloor({ visits: here('drunk', ['watch', 'shorts']) });
      const floor = find<{ patrons: () => { id: string; x: number; y: number }[] }>(CasinoFloorComponent);
      const { x, y } = floor.patrons().find(({ id }) => id === 'drunk')!;
      expect(x - 1 + Math.abs(y - 17)).toBeLessThanOrEqual(4);
    });

    it('lends to Vince, who comes back', () => {
      const { run, dialog, click, press, change } = setupFloor({ visits: here('vince'), trinkets: ['pig'], pig: 50 });
      click('.offer');
      expect(dialog()).toContain('Whatever’s in the pig goes with it');
      press('1', 'Enter');
      expect(run()).toMatchObject({ trinkets: [], pig: 0, loan: { id: 'pig', back: 33 } });
      change({ loan: { id: 'pig', back: 33, items: ['socks'] } });
      click('.offer');
      expect(dialog()).toContain('Unwashed Socks (cursed)');
      press('Enter');
      expect(run()).toMatchObject({ trinkets: ['socks'], loan: undefined });
      change({ loan: { id: 'pig', back: 33, items: [] } });
      click('.offer');
      expect(dialog()).toContain('“What trinket?”');
    });

    it('makes a deal, once Sal has thought about it', () => {
      const { run, dialog, click, press, wait } = setupFloor({
        deal: { who: 'sal', prize: { type: 'snack', id: 'pie' }, price: 100 },
      });
      click('.offer');
      expect(dialog()).toContain('He’s still thinking');
      press('Enter');
      expect(run().chips).toBe(1000);
      wait(4100);
      expect(dialog()).toContain('The price is 100 chips.');
      press('Enter');
      expect(run()).toMatchObject({ chips: 900, perks: [{ id: 'pie' }], deal: undefined });
    });

    it('gets word to you at the table', () => {
      const { text, walkIn, press, deal, wait } = setup();
      walkIn({ visits: [{ who: 'drunk', at: 1 }] });
      press('3', '3');
      deal(LOSS);
      expect(text()).toContain('He’s leaning on a plant.');
      wait(5100);
      expect(text()).not.toContain('He’s leaning on a plant.');
    });
  });

  describe('a drawing', () => {
    it('waits for the payout, holds up the next hand, and pays at the table for good', () => {
      isStill = false;
      const { run, dialog, text, walkIn, press, deal, wait } = setup();
      walkIn({ rounds: 23, raffle: { left: ['chips'], next: { type: 'chips' }, tickets: 5000 } });
      press('3', '3');
      deal(WIN);
      expect(run().raffle.held).toMatchObject({ tickets: { you: 5000 } });
      const { chips } = run();
      expect(dialog()).toBeUndefined();
      press('d', 'm'); // would cut the payout short
      expect(run().chips).toBe(chips);
      expect(dialog()).toBeUndefined();
      for (let i = 0; i < 400 && !dialog(); i++) wait(20);
      // An early win can earn a title, and that goes first
      expect(dialog()).toContain('10 PM drawing');
      expect(dialog()).not.toContain('>>>');
      press('Enter');
      expect(dialog()).toContain('>>> YOU <<<');
      press('Enter');
      expect(run().chips).toBe(chips + 255);
      expect(text()).toContain(`Bankroll ${(chips + 255).toLocaleString('en-US')}`);
      deal(LOSS, 8000);
      expect(run().chips).toBe(chips + 245);
      press('l');
      expect(run()).toMatchObject({ chips: chips + 245, at: undefined });
      expect(saved().run.chips).toBe(chips + 245);
    });

    it('spins through the names, then lands on the winner', () => {
      isStill = false;
      const { element, dialog, walkIn, hold, wait } = setup();
      walkIn();
      hold('barb', { type: 'trinket', id: 'raccoon' });
      const seen = new Set<string>();
      for (let i = 0; i < 400 && !dialog()!.includes('>>>'); i++) {
        seen.add(element.querySelector('.lit')!.textContent!);
        wait(20);
      }
      expect(seen.size).toBe(5);
      expect(element.querySelector('.lit')!.textContent).toContain('Barb');
      expect(dialog()).toContain('it’s got little hands');
      expect(dialog()).toContain('Midnight drawing');
    });

    it('has the same winner after a reload, and pays once', () => {
      const first = setup();
      first.walkIn();
      first.hold('you', { type: 'chips', amount: 250 });
      expect(first.dialog()).toContain('>>> YOU <<<');
      first.change({});
      first.press('q');
      localStorage.setItem('casino', JSON.stringify({ ...saved(), run: first.run() }));
      first.close();
      const second = setup();
      expect(second.dialog()).toBeUndefined();
      second.press('c');
      expect(second.dialog()).toContain('>>> YOU <<<');
      second.press('Enter');
      expect(saved().run.chips).toBe(1250);
      second.close();
      const third = setup();
      third.press('c');
      expect(third.dialog()).toBeUndefined();
      expect(third.run().chips).toBe(1250);
    });

    it('lets you swap for a prize, and not lose it to a stray key', () => {
      const { run, dialog, walkIn, hold, press } = setup();
      walkIn({ perks: perks('nachos', 'cone', 'espresso') });
      hold('you', { type: 'snack', id: 'fries' });
      press('Escape', 'Enter');
      expect(dialog()).toContain('What do you leave behind?');
      press('2');
      expect(run().perks.map(({ id }) => id)).toEqual(['nachos', 'espresso', 'fries']);
      hold('you', { type: 'trinket', id: 'watch' }, { trinkets: ['pig', 'socks'] });
      expect(dialog()).toContain('Both of your pockets are cursed');
      press('Enter');
      expect(run().trinkets).toEqual(['pig', 'socks']);
    });

    it('puts a winner with a deal on the floor', () => {
      const { run, element, walkIn, hold, press } = setup();
      walkIn();
      hold('earl', { type: 'trinket', id: 'watch' });
      press('Enter');
      expect(run().deal).toMatchObject({ who: 'earl', price: 100 });
      expect(element.querySelector('.offer')!.textContent).toBe('E!');
      hold('earl', { type: 'chips', amount: 250 });
      press('Enter');
      expect(element.querySelector('.offer')).toBeNull();
      expect(element.querySelector('.log')!.textContent).toContain('It’s due.');
    });

    it('can be tested in development, on the floor and at a table', () => {
      isDev = true;
      const { run, dialog, element, walkIn, press, deal, wait, text } = setup();
      press('~');
      walkIn();
      const { raffle } = run();
      expect(text()).toContain('Drawing');
      press('~');
      expect(dialog()).toContain('drawing');
      press('Enter');
      expect(run().trinkets).toHaveLength(1);
      expect(run().raffle).toEqual(raffle);
      press('~', 'Enter');
      expect(element.querySelector('.offer')!.textContent).toBe('E!');
      press('3', '3');
      deal(LOSS, 8000);
      press('d', '~');
      expect(dialog()).toBeUndefined();
      press('s');
      wait(8000);
      expect(dialog()).toContain('BARB');
    });

    it('can not be tested anywhere else', () => {
      const { run, dialog, text, walkIn, press } = setup();
      walkIn();
      press('~');
      expect(dialog()).toBeUndefined();
      expect(run().raffle.held).toBeUndefined();
      expect(text()).not.toContain('Drawing');
    });
  });

  it('ends the night when the vault is empty, at the table or not', () => {
    const { element, text, walkIn, press, deal } = setup();
    walkIn({ chips: VAULT - 5, rounds: 30 });
    press('3', '3');
    deal(WIN, 8000);
    expect(text()).toContain('You broke the bank!');
    press('c');
    expect(text()).toContain('YOU BANKRUPTED THE CASINO');
    expect(text()).toContain('It isn’t 4 AM yet');
    expect(saved().scores[0].chips).toBe(VAULT);
    press('c');
    expect(element.querySelector('app-casino-leaderboard')).not.toBeNull();
  });

  it('ends the night on the floor too', () => {
    const { text, walkIn, press, hold } = setup();
    walkIn({ chips: VAULT - 100, rounds: 30 });
    hold('you', { type: 'chips', amount: 250 });
    press('Enter');
    expect(text()).toContain('YOU BANKRUPTED THE CASINO');
    expect(saved().run).toBeUndefined();
  });
});
