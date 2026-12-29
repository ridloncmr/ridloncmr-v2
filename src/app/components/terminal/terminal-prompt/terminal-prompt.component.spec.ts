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
    // jsdom has no canvas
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

  async function press(key: string) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key }));
    await fixture.whenStable();
  }

  const suggestion = () => element.querySelector('.suggestion-inline')?.textContent?.trim();

  it('completes the only match with Tab', async () => {
    await type('cd pro');
    expect(suggestion()).toBe('jects');
    await press('Tab');
    expect(input.value).toBe('cd projects');
    expect(suggestion()).toBeUndefined();
  });

  it('cycles through several matches with Tab, then runs the chosen one with Enter', async () => {
    await type('cd');
    expect(suggestion()).toBe('stories');
    await press('Tab');
    expect(suggestion()).toBe('projects');
    await press('Tab');
    expect(suggestion()).toBe('stories');

    await press('Enter');
    expect(TestBed.inject(CommandService).currentPath()).toEqual(['stories']);
    expect(element.querySelector('.prompt')?.textContent).toBe('c:\\stories>');
    expect(input.value).toBe('');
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

  it('clears the input when Enter arrives before the typed text has rendered', async () => {
    input.value = 'help';
    input.dispatchEvent(new Event('input'));
    await press('Enter');
    expect(input.value).toBe('');
  });
});
