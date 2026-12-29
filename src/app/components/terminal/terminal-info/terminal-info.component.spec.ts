import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { CommandService } from '../../../core/services/command.service';
import { TerminalInfoComponent } from './terminal-info.component';

describe('TerminalInfoComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        { provide: CommandService, useValue: { isGlitching: signal(false) } },
        provideRouter([{ path: '**', children: [] }]),
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  function setup() {
    const fixture = TestBed.createComponent(TerminalInfoComponent);
    const element: HTMLElement = fixture.nativeElement;
    TestBed.tick();
    return {
      element,
      advance: async (ms: number) => {
        await vi.advanceTimersByTimeAsync(ms);
        TestBed.tick();
      },
      click: () => {
        element.querySelector<HTMLElement>('.info-container')!.click();
        TestBed.tick();
      },
    };
  }

  it('boots, then types out the system info', async () => {
    const { element, advance } = setup();
    await advance(1500);
    expect(element.querySelectorAll('.scroll-in')).toHaveLength(2);

    await advance(11_000 + 3500 + 100);
    expect(element.querySelector('.boot-sequence')).toBeNull();
    expect(element.querySelector('.typing-text')?.textContent).toBe('Gl');

    await advance(20_000);
    expect(element.querySelector('.typing-text')?.textContent).toBe('Glitched Out OS v1.6');
    expect(element.querySelector('.cursor')).toBeNull();
  });

  it('gets out of the way while a program runs', async () => {
    const { element, advance } = setup();
    const router = TestBed.inject(Router);
    router.navigateByUrl('/');
    await advance(100);
    expect(element.hidden).toBe(false);
    router.navigateByUrl('/program?executable=holdem.exe');
    await advance(100);
    expect(element.hidden).toBe(true);

    router.navigateByUrl('/');
    await advance(100);
    expect(element.hidden).toBe(false);
    expect(element.querySelector('.collapsed')).toBeNull();
  });

  it('copies the session ID when clicked, without opening the panel', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const { element, advance, click } = setup();
    click();
    const button = element.querySelector('button')!;
    const sessionId = button.textContent!;
    expect(sessionId).toMatch(/^\d{7}$/);

    button.click();
    await advance(0);
    expect(writeText).toHaveBeenCalledWith(sessionId);
    expect(button.textContent).toBe('Copied!');
    expect(element.querySelector('.collapsed')).not.toBeNull();
    await advance(1500);
    expect(button.textContent).toBe(sessionId);
    vi.unstubAllGlobals();
  });

  it('starts collapsed if it was left that way, without the animation', () => {
    const first = setup();
    first.click();
    expect(first.element.querySelector('.collapsed.animated')).not.toBeNull();

    const { element } = setup();
    expect(element.querySelector('.collapsed-line')).not.toBeNull();
    expect(element.querySelector('.animated')).toBeNull();
  });

  it('skips the intro when collapsed', async () => {
    const { element, advance, click } = setup();
    await advance(1500);
    click();
    expect(element.querySelector('.collapsed-line')?.textContent).toContain('Glitched Out OS v1.6');

    click();
    await advance(40_000);
    expect(element.querySelector('.typing-text')?.textContent).toBe('Glitched Out OS v1.6');
  });
});
