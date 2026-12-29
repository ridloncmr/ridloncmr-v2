import { TestBed } from '@angular/core/testing';
import { parseCards } from '../casino/parse-cards';
import { DeucesProgramComponent } from './deuces-program.component';

describe('DeucesProgramComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('pays for wild hands, on its own chips', () => {
    const extra = { phase: 'holding', wager: 20, cards: parseCards('2s 2h 2d 2c Ks'), held: [] };
    localStorage.setItem('deuces', JSON.stringify({ chips: 900, peak: 1000, hands: 5, extra }));
    const jacks = JSON.stringify({ chips: 5000, peak: 5000, hands: 9 });
    localStorage.setItem('jacks', jacks);

    const element: HTMLElement = TestBed.createComponent(DeucesProgramComponent).nativeElement;
    TestBed.tick();
    for (const key of 'c1234d') {
      document.dispatchEvent(new KeyboardEvent('keydown', { key }));
      TestBed.tick();
    }
    vi.advanceTimersByTime(4000);
    TestBed.tick();
    const text = element.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('*** DEUCES WILD ***');
    expect(text).toContain('Four deuces');
    expect(text).toContain('Big win. +19,900 chips.');
    expect(JSON.parse(localStorage.getItem('deuces')!)).toMatchObject({ chips: 20_900 });
    expect(localStorage.getItem('jacks')).toBe(jacks);
  });
});
