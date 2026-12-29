import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BlackjackProgramComponent } from '../blackjack-program/blackjack-program.component';
import { HoldemProgramComponent } from '../holdem-program/holdem-program.component';
import { SlotsProgramComponent } from '../slots-program/slots-program.component';
import { ThreeCardProgramComponent } from '../three-card-program/three-card-program.component';
import { DeucesProgramComponent } from '../video-poker-program/deuces-program.component';
import { JacksProgramComponent } from '../video-poker-program/jacks-program.component';

describe('lowering a bet', () => {
  beforeEach(() => localStorage.clear());

  // How holding works is up to the directive, which the Hold'em tests cover
  it.each<[string, Type<unknown>, string, string]>([
    ["Hold'em", HoldemProgramComponent, 'Trips', '0'],
    ["Hold'em", HoldemProgramComponent, 'Ante', '10'],
    ['3-card poker', ThreeCardProgramComponent, 'Pair Plus', '0'],
    ['3-card poker', ThreeCardProgramComponent, 'Ante', '10'],
    ['blackjack', BlackjackProgramComponent, 'Wager', '10'],
    ['Jacks or Better', JacksProgramComponent, 'Wager', '10'],
    ['Deuces Wild', DeucesProgramComponent, 'Wager', '10'],
    ['slots', SlotsProgramComponent, 'Wager', '10'],
  ])('works in %s, on the table and in the bar', (_, program, bet, lowest) => {
    const element: HTMLElement = TestBed.createComponent(program).nativeElement;
    TestBed.tick();
    const press = (key: string) => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key }));
      TestBed.tick();
    };
    const spot = () => element.querySelector(`button[data-bet="${bet}"]`)!;
    const amount = () => spot().textContent!.match(/[\d,]+/)![0];
    const lower = (button: Element) => {
      button.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      TestBed.tick();
    };
    press('n');
    const start = amount();
    const key = bet[0].toLowerCase();
    press(key);
    const one = amount();
    press(key);
    expect(new Set([start, one, amount()]).size).toBe(3);

    lower(spot());
    expect(amount()).toBe(one);
    const button = [...element.querySelectorAll('.bar button')].find((button) =>
      button.textContent!.trim().startsWith(`[${bet[0]}]${bet.slice(1)}`),
    )!;
    lower(button);
    expect(amount()).toBe(start);
    lower(spot());
    expect(amount()).toBe(lowest); // it stops there, rather than going around
  });
});
