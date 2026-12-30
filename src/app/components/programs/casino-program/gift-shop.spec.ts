import { Type, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import * as blackjack from '../blackjack-program/blackjack-game';
import { BlackjackProgramComponent } from '../blackjack-program/blackjack-program.component';
import { parseCards } from '../casino/parse-cards';
import { CasinoFloorComponent } from './casino-floor.component';
import { CasinoProgramComponent } from './casino-program.component';
import { Run } from './casino-run';
import { CASINO_DEV } from './casino-run.service';
import { DOT_LAUGHING, LOCKED_IN, SHOP_FIRST_VISIT } from './flavor';
import { NARROW_FLOOR, Point, SHORT_FLOOR, WIDE_FLOOR } from './floor-map';
import { GiftShopComponent } from './gift-shop.component';
import { newPerk, PerkId } from './perks';
import { Skills } from './skills';

const TEN_DOWN: Skills = { warmup: 3, goodseat: 2, coolhead: 3, smoke: 1, doubletime: 1 };

describe('the gift shop', () => {
  let isStill = true;
  let screen = 'narrow';
  beforeEach(() => {
    localStorage.clear();
    isStill = true;
    screen = 'narrow';
    TestBed.configureTestingModule({ providers: [{ provide: CASINO_DEV, useValue: false }] });
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduced-motion')
        ? isStill
        : screen === (query.includes('max-height') ? 'short' : 'wide'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.restoreAllMocks();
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
    const page = {
      element,
      find: <T>(type: Type<unknown>) =>
        fixture.debugElement.query(By.directive(type)).componentInstance as T,
      run: () => casino.run()!,
      close: () => fixture.destroy(),
      text: () => element.textContent!.replace(/\s+/g, ' '),
      dialog: () => element.querySelector('dialog')?.textContent!.replace(/\s+/g, ' '),
      said: () => element.querySelector('app-gift-shop p')!.textContent,
      has: (selector: string) => !!element.querySelector(selector),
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
        for (let left = time; left > 0; left -= 50) {
          vi.advanceTimersByTime(50);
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
        page.change({ hot: 'keno', nextHot: 'slots', visits: [], ...changes });
      },
      deal: (cards: string) => {
        const { session } = page.find<{
          session: { game(): blackjack.Game; update(g: blackjack.Game): void };
        }>(BlackjackProgramComponent);
        const shoe = [...parseCards(cards), ...Array(70).fill(parseCards('2h')[0])];
        session.update({ ...session.game(), shoe });
        page.press('d', 's');
        page.wait(8000);
      },
    };
    return page;
  }
  type Page = ReturnType<typeof setup>;
  const floorOf = (page: Page) =>
    page.find<{
      position: WritableSignal<Point>;
      patrons: WritableSignal<(Point & { id: string; name: string })[]>;
    }>(CasinoFloorComponent);

  it.each([
    ['wide', WIDE_FLOOR],
    ['short', SHORT_FLOOR],
    ['narrow', NARROW_FLOOR],
  ])('has two plain doors to it on the %s map, that you can click or walk into', (name, map) => {
    screen = name;
    const page = setup();
    page.walkIn();
    expect(page.element.querySelector('.map pre')!.textContent).toBe(map.carpet);
    const doors = [...page.element.querySelectorAll('.wall-door')];
    expect(doors.map((door) => door.textContent)).toEqual(['/', '/']);
    expect(doors.map((door) => door.getAttribute('title'))).toEqual([null, null]);
    for (const door of doors) expect(door.getAttribute('aria-label')).toBeTruthy();
    // Nothing gives them away in the help, either
    page.press('h');
    expect(page.element.querySelector('.panel')!.textContent).not.toMatch(/gift|shop|bathroom|front door|wall/i);

    page.press('ArrowDown');
    expect(page.has('app-gift-shop')).toBe(true);
    page.press('b');
    expect(floorOf(page).position()).toEqual(map.entrance);
    page.click('[aria-label="Front door"]');
    expect(page.has('app-gift-shop')).toBe(true);
    page.press('ArrowUp');
    expect(page.has('app-casino-floor')).toBe(true);

    page.click('.bathroom');
    expect(floorOf(page).position()).toEqual(map.bathroom.outside);
    expect(page.text()).toContain('It’s been occupied since 2007');
    page.change({ visits: [{ who: 'bathroom', at: 0, items: ['socks'] }] });
    page.press('ArrowLeft');
    expect(page.dialog()).toContain('between you and the sink');
  });

  it('walks there first when it can, unless you ask twice', () => {
    isStill = false;
    const page = setup();
    page.walkIn();
    page.press('ArrowUp', 'ArrowUp', 'ArrowUp');
    page.click('[aria-label="Front door"]');
    expect(page.has('app-gift-shop')).toBe(false);
    page.wait(200);
    expect(page.has('app-gift-shop')).toBe(true);
    page.press('ArrowUp');
    page.press('ArrowUp', 'ArrowUp', 'ArrowUp');
    page.click('[aria-label="Front door"]');
    page.click('[aria-label="Front door"]');
    expect(page.has('app-gift-shop')).toBe(true);
  });

  it('only opens at the slash, whatever the gap looks like', () => {
    const page = setup();
    page.walkIn();
    page.press('ArrowLeft', 'ArrowDown');
    expect(page.has('app-casino-floor')).toBe(true);
    page.press('ArrowRight', 'ArrowDown');
    expect(page.has('app-gift-shop')).toBe(true);
  });

  it('swings the doors, but not with reduced motion', () => {
    const still = setup();
    still.walkIn();
    expect(still.has('.swings')).toBe(false);
    still.press('ArrowDown');
    expect(still.has('.wall-door')).toBe(true);
    expect(still.has('.swings')).toBe(false);
    still.close();
    isStill = false;
    const moving = setup();
    moving.press('n');
    moving.element.querySelector('form')!.dispatchEvent(new Event('submit'));
    TestBed.tick();
    expect(moving.element.querySelectorAll('.swings')).toHaveLength(2);
  });

  it('shines brighter when you can afford something, and strangely when something is in the bathroom', () => {
    const page = setup();
    page.walkIn();
    const [shop, bathroom] = page.element.querySelectorAll('app-door-light');
    expect(shop.children.length).toBeGreaterThan(5);
    expect(shop.classList).toContain('bright');
    page.change({ chips: 30 }); // not even at half price
    expect(shop.classList).not.toContain('bright');
    expect(bathroom.classList).not.toContain('cursed');
    page.change({ visits: [{ who: 'bathroom', at: 0, items: ['socks'] }] });
    expect(bathroom.classList).toContain('cursed');
  });

  it('locks behind you, and does not remember being a way out', () => {
    const page = setup();
    page.walkIn();
    expect(page.text()).toContain(LOCKED_IN);
    page.press('ArrowDown');
    expect(page.said()).toBe(SHOP_FIRST_VISIT);
    page.press('ArrowLeft', 'ArrowUp');
    expect(page.said()).toContain('It’s 40 chips');
    page.press('ArrowRight', 'ArrowUp');
    expect(page.has('app-casino-floor')).toBe(true);
    page.press('ArrowDown');
    expect(page.said()).not.toBe(SHOP_FIRST_VISIT);
    page.change({ rounds: 60 });
    page.press('ArrowLeft', 'ArrowUp');
    expect(page.said()).toContain('marked down to 10 chips');
    expect(page.run().chips).toBe(1000);
  });

  it('does not let the floor hear its keys', () => {
    const page = setup();
    page.walkIn();
    page.press('ArrowDown', '9');
    expect(page.has('app-gift-shop')).toBe(true);
    page.press('2');
    expect(page.dialog()).toContain('The Buffet');
    expect(page.run().at).toBeUndefined();
    page.press('b');
    expect(page.dialog()).toContain('The Buffet');
    page.press('Escape', 'b');
    expect(page.has('app-casino-floor')).toBe(true);
  });

  it('has Dot, who laughs at refunds until after you leave', () => {
    const page = setup();
    page.walkIn();
    page.press('ArrowDown');
    page.click('.dot');
    expect(page.said()).toBeTruthy();
    page.click('.dot');
    expect(page.said()).toContain('refunds');
    page.click('.dot');
    page.click('.dot');
    expect(page.said()).toContain('for customers only');
    page.press('b');
    expect(page.text()).toContain(DOT_LAUGHING);
    page.press('ArrowDown', 'b');
    expect(page.text().split(DOT_LAUGHING)).toHaveLength(2);
  });

  it('shows what a skill does first, and sells it second', () => {
    const page = setup();
    page.walkIn();
    page.press('ArrowDown');
    page.click('[aria-label^="T-shirts"]');
    expect(page.dialog()).toContain('Points: 0 of 15');
    expect(page.dialog()).toContain('Next: 50');
    page.press('Enter'); // nothing is picked yet
    expect(page.run().skills).toEqual({});
    page.press('1');
    expect(page.dialog()).toContain('wins pay 5% extra');
    expect(page.run()).toMatchObject({ skills: {}, chips: 1000 });
    page.press('Enter');
    expect(page.run()).toMatchObject({ skills: { warmup: 1 }, chips: 950 });
    expect(page.dialog()).toContain('Next: 10%.');
    expect(page.dialog()).toContain('Next: 60');
    page.press('3', 'Enter');
    expect(page.dialog()).toContain('Spend 2 more points in here first');
    page.press('7');
    expect(page.dialog()).toContain('The hot table is wherever you sit');
    expect(page.run().chips).toBe(950);
    page.press('1', 'Enter', 'Enter', 'Enter');
    expect(page.run().skills).toEqual({ warmup: 3 });
    expect(page.dialog()).toContain('all there is of it');
    page.press('Escape');
    expect(page.has('[aria-label="T-shirts: The Heater, 3 points"]')).toBe(true);
    page.press('b');
    expect(page.text()).toContain('You bought: Warm Up 3/3.');
    // It's still there after a visit
    expect(JSON.parse(localStorage.getItem('casino')!).run.skills).toEqual({ warmup: 3 });
  });

  it('goes from one tree to the next', () => {
    const page = setup();
    page.walkIn({ chips: 400 });
    page.press('ArrowDown', '1', 'ArrowRight');
    expect(page.dialog()).toContain('The Buffet[<] The Heater');
    page.press('ArrowRight');
    expect(page.dialog()).toContain('Next: 25 (half price)');
    page.press('ArrowRight', 'ArrowLeft', '1', 'Enter');
    expect(page.run()).toMatchObject({ skills: { thickskin: 1 }, chips: 375 });
  });

  it('makes a fuss over a big one, which sets the whole floor on fire', () => {
    const page = setup();
    page.walkIn({ chips: 5000, skills: TEN_DOWN });
    expect(page.element.querySelectorAll('.block.hot')).toHaveLength(1);
    expect(page.text()).toContain('Hot: Keno, then Slots');
    page.press('ArrowDown', '1', '7');
    expect(page.has('app-casino-confetti')).toBe(false);
    page.press('Enter');
    expect(page.has('app-casino-confetti')).toBe(true);
    page.press('Escape', 'b');
    expect(page.text()).toContain('Hot: you');
    expect(page.text()).not.toContain('* HOT *');
    expect(page.has('.block.hot')).toBe(false);
    expect(page.element.querySelector('.sheet .who')!.textContent).toContain('ON FIRE');
  });

  it('lists your skills on the menu and in the help at the tables, but only sells them there', () => {
    const page = setup();
    page.walkIn({ skills: TEN_DOWN });
    page.press('k');
    const panel = () => page.element.querySelector('.panel')!.textContent!.replace(/\s+/g, ' ');
    expect(panel()).toContain('You’ve spent 10 of 15 points');
    expect(panel()).toContain('ROCK BOTTOM 0/1');
    expect(page.element.querySelectorAll('.panel button')).toHaveLength(0);
    page.press('3', '3');
    expect(page.has('app-blackjack-program')).toBe(true);
    expect(page.element.querySelector('.status')!.textContent).not.toContain('Warm Up');
    page.press('h');
    expect(panel()).toContain('Warm Up 3/3.');
  });

  it('counts wins anywhere as hot ones when you are on fire, and says so at the table', () => {
    const page = setup();
    page.walkIn({ skills: { ...TEN_DOWN, onfire: 1 }, streak: 3, rounds: 11 });
    page.press('3', '3');
    expect(page.text()).toContain('ON FIRE');
    page.deal('Th Ts 9h 8s');
    const { career, run } = JSON.parse(localStorage.getItem('casino')!);
    expect(career.hotWins).toBe(1);
    expect(run.hot).toBe('keno');
    page.press('l');
    expect(page.text()).toContain('ON FIRE +');
    expect(page.text()).not.toContain('Keno is running hot.');
  });

  it('gives a pack rat with an extra hand a tray of five', () => {
    const ids: PerkId[] = ['pretzel', 'corndog', 'cone', 'pie'];
    const page = setup();
    page.walkIn({
      role: 'packrat',
      skills: { bigbites: 3, extrahand: 1 },
      perks: ids.map((id) => newPerk(id, 1000)),
    });
    const items = page.element.querySelector('.items')!;
    expect(items.classList).toContain('three-wide');
    expect(items.querySelectorAll('button')).toHaveLength(4);
    expect(items.querySelectorAll('.empty')).toHaveLength(1);
  });

  describe('someone who has to go', () => {
    const glyphs = (page: Page) => [...page.element.querySelectorAll('.patron')].map((patron) => patron.textContent);

    it('goes into the bathroom and comes back out', () => {
      isStill = false;
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const page = setup();
      page.walkIn();
      const floor = floorOf(page);
      floor.patrons.update((all) => all.map((patron, i) => ({ ...patron, x: 2 + i, y: 17 })));
      TestBed.tick();
      expect(glyphs(page)).toContain('E');
      page.wait(20 * 350 + 1500);
      expect(glyphs(page)).not.toContain('E');
      expect(glyphs(page)).toHaveLength(3);
      page.wait(4000);
      expect(glyphs(page)).toHaveLength(4);
      page.close();
    });

    it('is never someone who has something for you', () => {
      isStill = false;
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const page = setup();
      page.walkIn({ deal: { who: 'earl', prize: { type: 'snack', id: 'pie' }, price: 50 } });
      const start = floorOf(page).patrons().find(({ id }) => id === 'earl');
      for (let i = 0; i < 60; i++) {
        page.wait(500);
        expect(glyphs(page)).toContain('E!');
      }
      const { x, y } = floorOf(page).patrons().find(({ id }) => id === 'earl')!;
      expect({ x, y }).toEqual({ x: start!.x, y: start!.y });
      page.close();
    });

    it('stays put with reduced motion', () => {
      const page = setup();
      page.walkIn();
      const before = floorOf(page).patrons();
      page.wait(40_000);
      expect(floorOf(page).patrons()).toBe(before);
    });
  });

  it('walks up to a display you click, and to the wall', () => {
    isStill = false;
    const page = setup();
    page.walkIn();
    page.press('ArrowDown');
    const shop = page.find<{ position: () => Point }>(GiftShopComponent);
    page.click('[aria-label^="Self-help"]');
    expect(page.dialog()).toBeUndefined();
    page.wait(600);
    expect(page.dialog()).toContain('The Spiral');
    page.press('Escape');
    const map = page.element.querySelector<HTMLElement>('app-gift-shop .map')!;
    map.getBoundingClientRect = () => new DOMRect(0, 0, 470, 200);
    map.dispatchEvent(new MouseEvent('click', { clientX: 465, clientY: 130, bubbles: true }));
    page.wait(600);
    expect(shop.position()).toEqual({ x: 45, y: 6 });
    expect(page.said()).toContain('painted on the wall');
  });
});
