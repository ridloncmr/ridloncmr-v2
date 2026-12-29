import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CommandService } from '../../../core/services/command.service';
import { TerminalBrandingComponent } from './terminal-branding.component';

describe('TerminalBrandingComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [{ provide: CommandService, useValue: { isGlitching: signal(false) } }],
    });
  });

  function setup() {
    const element: HTMLElement = TestBed.createComponent(TerminalBrandingComponent).nativeElement;
    TestBed.tick();
    return {
      element,
      button: element.querySelector('button')!,
      isCollapsed: () => !!element.querySelector('.collapsed'),
    };
  }

  it('collapses to the name and back', () => {
    const { button, isCollapsed } = setup();
    expect(isCollapsed()).toBe(false);
    button.click();
    TestBed.tick();
    expect(isCollapsed()).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    button.click();
    TestBed.tick();
    expect(isCollapsed()).toBe(false);
  });

  it('stays collapsed on the next visit', () => {
    setup().button.click();
    const { element, isCollapsed } = setup();
    expect(isCollapsed()).toBe(true);
    expect(element.querySelector('.animated')).toBeNull();
  });
});
