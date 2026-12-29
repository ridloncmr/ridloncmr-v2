import { Type, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import * as blackjack from '../blackjack-program/blackjack-game';
import { BlackjackProgramComponent } from '../blackjack-program/blackjack-program.component';
import * as keno from '../keno-program/keno-game';
import { KenoProgramComponent } from '../keno-program/keno-program.component';
import { parseCards } from '../casino/parse-cards';
import { CasinoFloorComponent } from './casino-floor.component';
import { CasinoProgramComponent } from './casino-program.component';
import { Run } from './casino-run';
import { newPerk, PerkId } from './perks';

const saved = () => JSON.parse(localStorage.getItem('casino')!);

describe('CasinoProgramComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  function setup() {
    const fixture = TestBed.createComponent(CasinoProgramComponent);
    const element: HTMLElement = fixture.nativeElement;
    TestBed.tick();
    const { casino } = fixture.componentInstance as unknown as {
      casino: { run: { (): Run | undefined; set(run: Run): void } };
    };
    const page = {
      element,
      run: () => casino.run()!,
      find: (type: Type<unknown>) =>
        fixture.debugElement.query(By.directive(type)).componentInstance as unknown,
      close: () => fixture.destroy(),
      text: () => element.textContent!.replace(/\s+/g, ' '),
      has: (selector: string) => !!element.querySelector(selector),
      press: (...keys: string[]) => {
        for (const key of keys) {
          document.dispatchEvent(new KeyboardEvent('keydown', { key }));
          TestBed.tick();
        }
      },
      wait: (time: number) => {
        for (let left = time; left > 0; left -= 20) {
          vi.advanceTimersByTime(20);
          TestBed.tick();
        }
      },
      /** Walks in as the Regular, who doesn't get a random snack. */
      walkIn: (changes: Partial<Run> = {}) => {
        page.press('n');
        element.querySelector<HTMLInputElement>('[value=regular]')!.click();
        const name = element.querySelector<HTMLInputElement>('.name input')!;
        name.value = 'christian ridlon';
        element.querySelector('form')!.dispatchEvent(new Event('submit'));
        casino.run.set({ ...casino.run()!, hot: 'keno', ...changes });
        TestBed.tick();
      },
      sit: (key: string) => {
        page.press(key, key); // the second one skips the walk
      },
      /** Deals and stands at blackjack, with these cards: you, the dealer, the rest. */
      playBlackjack: (cards: string) => {
        const { session } = (
          fixture.debugElement.query(By.directive(BlackjackProgramComponent)).componentInstance
        ) as { session: { game(): blackjack.Game; update(g: blackjack.Game): void } };
        const shoe = [...parseCards(cards), ...Array(70).fill(parseCards('2h')[0])];
        session.update({ ...session.game(), shoe });
        page.press('d', 's');
        page.wait(8000);
      },
    };
    return page;
  }
  const perks = (...ids: PerkId[]) => ids.map((id) => newPerk(id, 1000));
  const WIN = 'Th Ts 9h 8s';
  const LOSS = '9h 8s Th Ts';

  it('starts a night with a name, and lists every game on the floor', () => {
    const { element, text, walkIn } = setup();
    walkIn();
    expect(text()).toContain('CHRISTIAN the Regular');
    expect(text()).toContain('Bankroll 1,000');
    expect(element.querySelectorAll('.block')).toHaveLength(9);
    expect(text()).toContain('* HOT *');
  });

  it('walks to a block you click, then goes in', () => {
    const { element, has, walkIn, wait } = setup();
    walkIn();
    element.querySelector<HTMLElement>('[aria-label^=Slots]')!.click();
    wait(60);
    expect(has('app-slots-program')).toBe(false);
    wait(2000);
    expect(has('app-slots-program')).toBe(true);
  });

  it('steers with the arrow keys, into doors but not walls', () => {
    const { has, walkIn, press } = setup();
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // nobody else moves
    walkIn();
    // Keno's door is on the slanted side of the bottom left corner
    press(...Array(8).fill('ArrowLeft'), ...Array(3).fill('ArrowUp'));
    expect(has('app-casino-floor')).toBe(true);
    press(...Array(3).fill('ArrowLeft'));
    vi.restoreAllMocks();
    expect(has('app-keno-program')).toBe(true);
  });

  it('lets you squeeze past people, who only talk once', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // they stay where they are
    const { element, find, walkIn, press } = setup();
    walkIn();
    const floor = find(CasinoFloorComponent) as unknown as {
      patrons: WritableSignal<{ name: string; x: number; y: number }[]>;
    };
    const you = () => Number(element.querySelector<HTMLElement>('.you')!.style.getPropertyValue('--x'));
    const start = you();
    const [earl, ...others] = floor.patrons();
    floor.patrons.set([{ ...earl, x: start - 1, y: 26 }, ...others.map((other) => ({ ...other, y: 1 }))]);
    const chats = () => element.querySelector('.log')!.textContent!.split('Earl:').length - 1;

    press('ArrowLeft');
    expect(you()).toBe(start - 1);
    expect(floor.patrons()[0].x).toBe(start); // traded places
    expect(chats()).toBe(1);
    press('ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft');
    expect(you()).toBe(start - 3);
    expect(chats()).toBe(1);
    vi.restoreAllMocks();
  });

  it('takes the chips from table to table', () => {
    const { text, run, walkIn, sit, playBlackjack, press, has } = setup();
    walkIn();
    sit('3');
    expect(text()).toContain('BLACKJACK');
    expect(text()).toContain('[L]eave table');
    for (const gone of ['ank', 'Restart', 'Scores', 'Quit']) {
      expect(text()).not.toContain(`]${gone}`);
    }
    playBlackjack(WIN);
    expect(run()).toMatchObject({ chips: 1010, hands: 1, rounds: 1 });
    press('l');
    expect(has('app-casino-floor')).toBe(true);
    expect(text()).toContain('8:05 PM Blackjack: +10.');
    expect(text()).toContain('8:05 PM (1/96)');
    expect(text()).toContain('30 chips');
    sit('1');
    expect(text()).toContain("TEXAS HOLD'EM");
    expect(text()).toContain('Bankroll 1,010');
    expect(localStorage.getItem('blackjack')).toBeNull(); // the game on its own is left alone
    expect(localStorage.getItem('holdem')).toBeNull();
  });

  it('cannot leave in the middle of a hand', () => {
    const { walkIn, sit, press, has } = setup();
    walkIn();
    sit('1');
    press('d', 'l');
    expect(has('app-holdem-program')).toBe(true);
  });

  it('adds what the perks pay to the chips and the payout', () => {
    const { text, run, walkIn, sit, playBlackjack } = setup();
    walkIn({ perks: perks('espresso', 'nachos'), hot: 'blackjack' });
    sit('3');
    expect(text()).toContain('HOT TABLE');
    expect(text()).toContain('Nachos x3');
    playBlackjack(WIN);
    expect(run().chips).toBe(1030); // 10, 5 for the hot table, then double
    expect(text()).toContain('You win. +30 chips.');
    expect(text()).not.toContain('Espresso x1');
    playBlackjack(LOSS);
    expect(run().chips).toBe(1025);
    expect(text()).toContain('Nachos half back +5');
    expect(text()).toContain('-5 chips.');
  });

  it('says what a perk is waiting for when you tap it', () => {
    const { element, text, walkIn } = setup();
    walkIn({ perks: perks('espresso') });
    expect(text()).not.toContain('Waiting for');
    element.querySelector<HTMLElement>('app-casino-perks button')!.click();
    TestBed.tick();
    expect(text()).toContain('Waiting for: next winYour next win pays double');
    element.querySelector<HTMLElement>('.title')!.click();
    TestBed.tick();
    expect(text()).not.toContain('Waiting for');
  });

  it('hits the total with each bonus in turn, once the wager is off it', () => {
    const { element, run, walkIn, sit, press, wait, find, text } = setup();
    walkIn({ perks: perks('espresso', 'corndog'), hot: 'slots' });
    sit('7');
    const { session } = find(KenoProgramComponent) as { session: { game(): keno.Game; update(g: keno.Game): void } };
    session.update({ ...session.game(), picks: [1, 2] });
    press('d');
    // Both hit, which pays 155 for a wager of 10
    session.update({ ...session.game(), drawn: Array.from({ length: 20 }, (_, i) => i + 1) });
    press('d');
    const seen: string[] = [];
    for (let i = 0; i < 400; i++) {
      wait(20);
      const now = [...element.querySelectorAll('app-casino-payout > :not(.leaving)')]
        .map((chip) => chip.textContent!.trim().replace(/\s+/g, ' '))
        .join(' < ');
      if (now && now !== seen.at(-1)) seen.push(now);
    }
    expect(seen).toEqual([
      '+155',
      '+155 < Wager-10',
      '+145',
      '+145 < Espressox2 max+65',
      '+210',
      '+210 < The Golden Corn Dogx10+1,890',
      '+2,100',
    ]);
    expect(run().chips).toBe(3100);
    expect(text()).toContain('You win. +2,100 chips.');
  });

  it('leaves the perks alone when keno only pays the wager back', () => {
    const { run, walkIn, sit, press, wait, find, text, element } = setup();
    walkIn({ perks: perks('espresso', 'nachos') });
    sit('7');
    const { session } = find(KenoProgramComponent) as { session: { game(): keno.Game; update(g: keno.Game): void } };
    session.update({ ...session.game(), picks: [1, 2, 79, 80] });
    press('d');
    session.update({ ...session.game(), drawn: Array.from({ length: 20 }, (_, i) => i + 1) });
    press('d');
    expect(element.querySelector('app-casino-payout')!.textContent).toBe('even');
    wait(3000);
    expect(run()).toMatchObject({ chips: 1000, perks: [{ left: 1 }, { left: 3 }] });
    expect(text()).toContain('You break even. Draw again.');
  });

  it('picks up a video poker hand where it left off, and still knows what it cost', () => {
    const first = setup();
    first.walkIn();
    first.sit('5');
    first.press('d');
    expect(first.run()).toMatchObject({ chips: 950, at: 'jacks', rounds: 0 });
    first.close();
    const second = setup();
    expect(second.text()).toContain('Welcome back, CHRISTIAN');
    second.press('c');
    expect(second.has('app-jacks-program')).toBe(true);
    second.press('d');
    expect(second.run().rounds).toBe(1);
    const { chips, streak } = second.run();
    expect(streak).toBe(chips > 1000 ? 1 : 0);
  });

  it('sends you to another table when you are short, and home when you are broke', () => {
    const { text, walkIn, sit, playBlackjack, press, has } = setup();
    walkIn({ chips: 20 });
    sit('5');
    expect(has('app-casino-floor')).toBe(true);
    expect(text()).toMatch(/minimum (here )?is 50/i);
    sit('3');
    playBlackjack(LOSS);
    playBlackjack(LOSS);
    expect(text()).toContain('[C]ontinue');
    press('c');
    expect(has('app-casino-busted')).toBe(true);
    expect(text()).toContain('peaked at 1,000 chips and lasted 2 hands');
    expect(text()).toMatch(/Biggest win\s*none\s*Chips wagered\s*20\s*Rounds played\s*2\s*Win rate\s*0%/);
    expect(saved().run).toBeUndefined();
    press('n');
    expect(has('form')).toBe(true);
  });

  it('goes bankrupt after 96 rounds, and puts you on the board', () => {
    const { text, walkIn, sit, playBlackjack, press, wait, has } = setup();
    walkIn({ chips: 5000, rounds: 95 });
    sit('3');
    playBlackjack(WIN);
    expect(text()).toContain('You broke the bank!');
    expect(text()).not.toContain('[D]eal');
    press('d');
    press('c');
    expect(text()).toContain('YOU BANKRUPTED THE CASINO');
    expect(has('app-casino-stats')).toBe(true);
    expect(saved().scores).toEqual([{ name: 'CHRISTIAN', chips: 5010, hands: 1 }]);
    press('c');
    expect(has('app-casino-leaderboard')).toBe(true);
    wait(6000);
    expect(text()).toContain('Nice run, CHRISTIAN.');
    expect(text()).toMatch(/Biggest win\s*\+10\s*Chips wagered\s*10\s*Rounds played\s*1\s*Win rate\s*100%/);
    expect(text()).toContain('[N]ew night');
  });

  it('cashes out at the cashier, but only once you have played', () => {
    const { text, walkIn, sit, press, run } = setup();
    walkIn({ chips: 3000 });
    sit('9');
    expect(text()).toContain("You haven’t bet anything");
    press('y');
    expect(run()).toBeDefined();
    press('b');
    expect(text()).toContain('CHRISTIAN the Regular');
  });

  it('banks what you cash out', () => {
    const { text, walkIn, sit, press, wait } = setup();
    walkIn({ chips: 3000, hands: 4 });
    sit('9');
    press('y');
    expect(saved().scores).toEqual([{ name: 'CHRISTIAN', chips: 3000, hands: 4 }]);
    expect(saved().run).toBeUndefined();
    wait(6000);
    expect(text()).toContain('Nice run, CHRISTIAN.');
  });

  it('sums up the whole night, from every table, when you cash out', () => {
    const { element, walkIn, sit, playBlackjack, press, wait, run } = setup();
    walkIn();
    sit('3');
    playBlackjack(WIN);
    playBlackjack(LOSS);
    press('l');
    sit('5');
    press('d');
    wait(400);
    press('d');
    wait(8000);
    const { stats, peak } = run();
    expect(stats).toMatchObject({ rounds: 3, wagered: 70 }); // 10, 10, and 5 hands of 10
    press('l');
    sit('9');
    press('y');
    wait(6000);
    const shown = [...element.querySelectorAll('app-casino-stats dd')].map((dd) => dd.textContent);
    expect(shown).toEqual([
      peak.toLocaleString('en-US'),
      `+${stats!.biggestWin.toLocaleString('en-US')}`,
      '70',
      '3',
      `${Math.round((100 * stats!.wins) / 3)}%`,
    ]);
  });

  it('sells snacks at concessions', () => {
    const { text, run, walkIn, sit, press } = setup();
    walkIn({
      stock: [
        { id: 'corndog', isSold: false },
        { id: 'nachos', isSold: false },
        { id: 'cone', isSold: false },
      ],
    });
    sit('8');
    expect(text()).toContain('Legendary');
    press('1');
    expect(run()).toMatchObject({ chips: 720, perks: [{ id: 'corndog' }] });
    press('b');
    expect(text()).toContain('You bought: The Golden Corn Dog (Legendary).');
  });

  describe('a new night', () => {
    /** Walks in again, and returns what's still there from the last night. */
    const again = (page: ReturnType<typeof setup>, role: string) => {
      page.press('n');
      page.element.querySelector<HTMLInputElement>(`[value=${role}]`)!.click();
      page.element.querySelector('form')!.dispatchEvent(new Event('submit'));
      TestBed.tick();
      const { chips, peak, hands, rounds, streak, restocks, perks } = page.run();
      return { chips, peak, hands, rounds, streak, restocks, perks: perks.map(({ id }) => id) };
    };
    const FRESH = { chips: 1000, peak: 1000, hands: 0, rounds: 0, streak: 0, restocks: 0, perks: [] };
    const used = { perks: perks('pie', 'cone', 'fries'), hands: 9, rounds: 9, streak: 2, restocks: 1 };

    it('starts clean after going broke', () => {
      const page = setup();
      page.walkIn({ ...used, perks: perks('cone', 'fries'), chips: 10 });
      page.sit('3');
      page.playBlackjack(LOSS);
      page.press('c');
      expect(again(page, 'regular')).toEqual(FRESH);
      expect(page.has('app-casino-perks button')).toBe(false);
    });

    it('starts clean after cashing out', () => {
      const page = setup();
      page.walkIn(used);
      page.sit('9');
      page.press('y');
      page.wait(6000);
      expect(again(page, 'regular')).toEqual(FRESH);
      expect(page.has('app-casino-perks button')).toBe(false);
    });

    it('starts clean after quitting in the middle of one', () => {
      const first = setup();
      first.walkIn(used);
      first.sit('3');
      first.close();
      const second = setup();
      expect(again(second, 'hustler')).toEqual(FRESH);
      expect(second.has('app-casino-perks button')).toBe(false);
    });

    it('gives a tourist one snack, whatever they had before', () => {
      const page = setup();
      page.walkIn(used);
      page.sit('9');
      page.press('y');
      page.wait(6000);
      expect(again(page, 'tourist').perks).toHaveLength(1);
    });
  });

  it('keeps the jackpots for the next night, but not the wager', () => {
    localStorage.setItem(
      'casino',
      JSON.stringify({ tables: { slots: { extra: { wager: 500, jackpots: { 10: { mini: 999 } } } } } }),
    );
    const { text, walkIn, sit } = setup();
    walkIn();
    sit('4');
    expect(text()).toContain('Mini999');
    expect(text()).toContain('[W]ager 10');
  });
});
