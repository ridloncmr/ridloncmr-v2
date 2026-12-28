import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import contentData from '../../../assets/data/content.json';
import { buildFileSystem } from '../file-system';
import { FileNode } from '../models/file-node.model';
import { CommandService } from './command.service';
import { ContentService } from './content.service';

describe('CommandService', () => {
  let service: CommandService;
  const fileSystem = buildFileSystem(contentData);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ContentService, useValue: { fileSystem: signal(fileSystem) } },
        { provide: Router, useValue: { navigate: () => {} } },
      ],
    });
    service = TestBed.inject(CommandService);
    service.clearHistory();
  });

  it('does not echo the command itself (the prompt does that)', () => {
    service.executeCommand('glitch off');
    expect(service.outputHistory()).toEqual(['Glitch effects disabled.']);
  });

  it('toggles the glitch flag', () => {
    service.executeCommand('glitch off');
    expect(service.isGlitching()).toBe(false);
    service.executeCommand('glitch on');
    expect(service.isGlitching()).toBe(true);
  });

  it('changes the theme, and explains itself on a bad option', () => {
    service.executeCommand('theme dark');
    expect(service.themeService.preference()).toBe('dark');
    service.executeCommand('theme purple');
    expect(service.themeService.preference()).toBe('dark');
    expect(service.outputHistory().at(-1)).toBe('Usage: theme light | dark | system');
    expect(service.getAutoCompleteOptions('theme l')).toEqual(['light']);
    localStorage.clear();
  });

  it('clears the screen with cls', () => {
    service.executeCommand('nope');
    expect(service.outputHistory()).toEqual(['Unknown command: nope']);
    service.executeCommand('cls');
    expect(service.outputHistory()).toEqual([]);
  });

  for (const name of ['Terminal App', 'terminal-app']) {
    it(`can cd into "${name}"`, () => {
      service.executeCommand('cd projects');
      service.executeCommand(`cd ${name}`);
      expect(service.currentPath()).toEqual(['projects', 'terminal-app']);
      expect(service.prompt()).toBe('c:\\projects\\terminal-app>');
    });
  }

  it('puts every CallRevu role in one folder', () => {
    for (const name of ['ridloncmr', 'experience', 'callrevu']) service.executeCommand(`cd ${name}`);
    service.executeCommand('open tenure.txt');
    expect(service.outputHistory().at(-1)).toBe('Oct 2022 ~ Present');
    service.executeCommand('open roles.txt');
    expect(String(service.outputHistory().at(-1)).split('\n')).toHaveLength(4);
    service.executeCommand('open avid.txt');
    expect(service.outputHistory().at(-1)).toContain('Twilio');
  });

  it('goes up with cd .., and stays put at the root', () => {
    service.executeCommand('cd projects');
    service.executeCommand('cd ..');
    expect(service.currentPath()).toEqual([]);
    service.executeCommand('cd ..');
    expect(service.prompt()).toBe('c:\\>');
  });

  it('only suggests folders matching everything typed', () => {
    service.executeCommand('cd projects');
    expect(service.getAutoCompleteOptions('cd term')).toEqual(['terminal-app']);
    expect(service.getAutoCompleteOptions('cd terminal app')).toEqual([]);
  });

  it('has a scheme or root path on every link', () => {
    const urls = (nodes: FileNode[]): string[] =>
      nodes.flatMap((n) => [...(n.isUrl ? [n.content ?? ''] : []), ...urls(n.children ?? [])]);
    for (const url of urls(fileSystem)) {
      expect(url).toMatch(/^(https?:\/\/|mailto:|\/)/);
    }
  });
});
