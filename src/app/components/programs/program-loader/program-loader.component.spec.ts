import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { CommandService } from '../../../core/services/command.service';
import { ProgramLoaderComponent } from './program-loader.component';

describe('ProgramLoaderComponent', () => {
  beforeEach(() => sessionStorage.clear());

  function open(executable: string) {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(ProgramLoaderComponent);
    fixture.componentRef.setInput('executable', executable);
    TestBed.tick();
    return { element: fixture.nativeElement as HTMLElement, navigate };
  }

  it('sends guests with a direct link back to the terminal', () => {
    const { element, navigate } = open('holdem.exe');
    expect(element.querySelector('app-holdem-program')).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/']);
    expect(TestBed.inject(CommandService).outputHistory().at(-2)).toContain('Access denied');
  });

  it('opens it for root', () => {
    const { sudo } = TestBed.inject(CommandService);
    sudo.tryPassword(sudo.sessionId);
    const { element, navigate } = open('holdem.exe');
    expect(element.querySelector('app-holdem-program')).not.toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('stays open for root after a refresh', () => {
    const { sudo } = TestBed.inject(CommandService);
    sudo.tryPassword(sudo.sessionId);
    TestBed.resetTestingModule(); // new services, as on a page load
    const { element, navigate } = open('holdem.exe');
    expect(element.querySelector('app-holdem-program')).not.toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });
});
