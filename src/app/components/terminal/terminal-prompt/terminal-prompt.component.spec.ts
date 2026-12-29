import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FileNode } from '../../../core/models/file-node.model';
import { CommandService } from '../../../core/services/command.service';
import { ContentService } from '../../../core/services/content.service';
import { TerminalPromptComponent } from './terminal-prompt.component';

const folder = (id: string): FileNode => ({ id, fileName: id, type: 'directory' });

describe('TerminalPromptComponent', () => {
  let fixture: ComponentFixture<TerminalPromptComponent>;
  let element: HTMLElement;
  let input: HTMLInputElement;

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    // jsdom has no scrolling and no canvas
    Element.prototype.scrollIntoView = () => {};
    Element.prototype.animate ??= () => ({ finish: () => {} }) as Animation;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ContentService,
          useValue: { fileSystem: signal([folder('stories'), folder('projects')]) },
        },
      ],
    });
    fixture = TestBed.createComponent(TerminalPromptComponent);
    element = fixture.nativeElement;
    await fixture.whenStable();
    input = element.querySelector('input')!;
  });

  afterEach(() => vi.restoreAllMocks());

  async function type(text: string) {
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  async function press(key: string, shiftKey = false, ctrlKey = false) {
    const event = new KeyboardEvent('keydown', { key, shiftKey, ctrlKey, cancelable: true });
    input.dispatchEvent(event);
    await fixture.whenStable();
    return event;
  }

  const suggestion = () => element.querySelector('.suggestion-inline')?.textContent?.trim();

  it('completes the only match with Tab', async () => {
    await type('cd pro');
    expect(suggestion()).toBe('jects');
    await press('Tab');
    expect(input.value).toBe('cd projects');
    expect(suggestion()).toBeUndefined();
  });

  it('fills in each match in turn with Tab, then runs the one on the line with Enter', async () => {
    await type('cd');
    expect(suggestion()).toBe('stories');
    for (const name of ['stories', 'projects', 'stories']) {
      await press('Tab');
      expect(input.value).toBe(`cd ${name}`);
      expect(suggestion()).toBeUndefined();
    }

    await press('Enter');
    expect(TestBed.inject(CommandService).currentPath()).toEqual(['stories']);
    expect(element.querySelector('.prompt')?.textContent).toBe('c:\\stories>');
    expect(input.value).toBe('');
  });

  it('goes back through the matches with Shift+Tab', async () => {
    await type('cd');
    await press('Tab', true);
    expect(input.value).toBe('cd projects');
    await press('Tab', true);
    expect(input.value).toBe('cd stories');
    await press('Tab');
    expect(input.value).toBe('cd projects');
  });

  it('starts matching again after an edit', async () => {
    await type('cd');
    await press('Tab');
    await type('cd p');
    await press('Tab');
    expect(input.value).toBe('cd projects');
    await press('Tab');
    expect(input.value).toBe('cd projects');
  });

  it('completes a command, then what follows it', async () => {
    await type('ope');
    expect(suggestion()).toBe('n');
    await type('th');
    await press('Tab');
    expect(input.value).toBe('theme');
    await press('Tab');
    expect(input.value).toBe('theme light');
  });

  it('recalls earlier commands with the arrows and returns to the unfinished line', async () => {
    for (const command of ['glitch on', 'glitch off']) {
      await type(command);
      await press('Enter');
    }
    await type('th');
    const lines: string[] = [];
    for (const key of ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowDown']) {
      await press(key);
      lines.push(input.value);
    }
    expect(lines).toEqual(['glitch off', 'glitch on', 'glitch on', 'glitch off', 'th', 'th']);
  });

  it('opens a folder from a listing, even after moving elsewhere', async () => {
    await type('dir');
    await press('Enter');
    const link = (name: string) =>
      [...element.querySelectorAll<HTMLElement>('.terminal-link')].find(
        ({ textContent }) => textContent === name,
      )!;
    link('stories').click();
    await fixture.whenStable();
    expect(TestBed.inject(CommandService).currentPath()).toEqual(['stories']);
    link('projects').click();
    await fixture.whenStable();
    expect(TestBed.inject(CommandService).currentPath()).toEqual(['projects']);
  });

  it('abandons the line with Ctrl+C, but leaves it alone to copy selected text', async () => {
    await type('cd pro');
    input.setSelectionRange(0, 2);
    expect((await press('c', false, true)).defaultPrevented).toBe(false);
    expect(input.value).toBe('cd pro');

    input.setSelectionRange(6, 6);
    await press('c', false, true);
    expect(input.value).toBe('');
    expect([...element.querySelectorAll('.output')].at(-1)?.textContent).toBe('c:\\> cd pro^C');
  });

  it('clears the screen with Ctrl+L and keeps the line', async () => {
    await type('cd pro');
    expect((await press('l', false, true)).defaultPrevented).toBe(true);
    expect(element.querySelectorAll('.output')).toHaveLength(0);
    expect(input.value).toBe('cd pro');
  });

  it('only runs what is on the line, not the hint', async () => {
    await type('cd');
    await press('Enter');
    expect(TestBed.inject(CommandService).currentPath()).toEqual([]);
    expect([...element.querySelectorAll('.output')].at(-1)?.textContent).toContain('Usage: cd');
  });

  it('leaves Tab alone on an empty line, so the keyboard can reach the buttons', async () => {
    expect((await press('Tab')).defaultPrevented).toBe(false);
    await type('cd');
    expect((await press('Tab')).defaultPrevented).toBe(true);
  });

  it('echoes the command, then its output', async () => {
    await type('glitch off');
    await press('Enter');
    const lines = [...element.querySelectorAll('.output')].map((line) => line.textContent);
    expect(lines.slice(-2)).toEqual(['c:\\> glitch off', 'Glitch effects disabled.']);
  });

  it('lists folders in the same columns as the header', async () => {
    await type('dir');
    await press('Enter');
    const rows = [...element.querySelectorAll('.terminal-list tr')].map((row) =>
      [...row.children].slice(1).map((cell) => cell.textContent),
    );
    expect(rows[0]).toEqual(['Type', 'Size', 'Name']);
    expect(rows.slice(1)).toEqual(
      ['.', '..', 'stories', 'projects'].map((name) => ['<DIR>', '', name]),
    );
  });

  it('shows angle brackets as typed', async () => {
    await type('glitch <on>');
    await press('Enter');
    const lines = [...element.querySelectorAll('.output')].map((line) => line.textContent);
    expect(lines.slice(-2)).toEqual([
      'c:\\> glitch <on>',
      'Invalid option. Use: glitch on | off',
    ]);
  });

  it('masks a password and keeps it out of the history', async () => {
    await type('sudo');
    await press('Enter');
    input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    await fixture.whenStable();
    expect(element.querySelector('.prompt')?.textContent).toBe('[sudo] password for guest:');
    expect(element.querySelectorAll('.output')).toHaveLength(3); // the greeting and the command

    await type('hunter2');
    expect(element.querySelector('.mask')?.textContent).toBe('*******');
    await press('ArrowUp');
    expect(input.value).toBe('hunter2');
    await press('Enter');
    expect(element.textContent).not.toContain('hunter2');
    expect(TestBed.inject(CommandService).commandHistory()).toEqual(['sudo']);

    await type('abc');
    await press('c', false, true);
    expect(element.textContent).toContain('***^C');
    expect(element.querySelector('.prompt')?.textContent).toBe('c:\\>');
  });

  it('offers sudo for a locked program, ready for the password even on a phone', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true })); // a touch screen
    document.body.append(element); // only attached elements can take focus
    await type('run holdem.exe');
    await press('Enter');
    input.blur();
    [...element.querySelectorAll<HTMLElement>('.terminal-link')].at(-1)!.click();
    expect(document.activeElement).toBe(input);
    await fixture.whenStable();
    expect(element.querySelector('.prompt')?.textContent).toBe('[sudo] password for guest:');
    vi.unstubAllGlobals();
  });

  it('clears the input when Enter arrives before the typed text has rendered', async () => {
    input.value = 'help';
    input.dispatchEvent(new Event('input'));
    await press('Enter');
    expect(input.value).toBe('');
  });
});
