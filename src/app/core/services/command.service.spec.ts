import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { CommandService } from './command.service';
import { ContentService } from './content.service';
import { FileNode, IFileNode } from '../models/file-node.model';
import contentData from '../../../assets/data/content-data.json';

describe('CommandService', () => {
  let service: CommandService;
  const fileSystem = (contentData as IFileNode[]).map((node) => new FileNode(node));

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ContentService, useValue: { getFileSystem: async () => fileSystem } },
        { provide: Router, useValue: { navigate: () => {} } },
      ],
    });
    service = TestBed.inject(CommandService);
    await Promise.resolve(); // let the file system load
    service.fileSystem = fileSystem;
    service.outputHistory = [];
  });

  it('does not echo the command itself (the prompt does that)', () => {
    service.executeCommand('glitch off');
    expect(service.outputHistory).toEqual(['Glitch effects disabled.']);
  });

  it('toggles the glitch flag', () => {
    service.executeCommand('glitch off');
    expect(service.isGlitching).toBeFalse();
    service.executeCommand('glitch on');
    expect(service.isGlitching).toBeTrue();
  });

  for (const name of ['Terminal App', 'terminal-app']) {
    it(`can cd into "${name}"`, () => {
      service.executeCommand('cd projects');
      service.executeCommand(`cd ${name}`);
      expect(service.currentPath).toEqual(['projects', 'terminal-app']);
    });
  }

  it('goes up with cd ..', () => {
    service.executeCommand('cd projects');
    service.executeCommand('cd ..');
    expect(service.currentPath).toEqual([]);
  });

  it('only suggests folders matching everything typed', () => {
    service.executeCommand('cd projects');
    expect(service.getAutoCompleteOptions('cd term')).toEqual(['terminal-app']);
    expect(service.getAutoCompleteOptions('cd terminal app')).toEqual([]);
  });

  it('has a scheme or root path on every link', () => {
    const urls = (nodes: IFileNode[]): string[] =>
      nodes.flatMap((n) => [...(n.isUrl ? [n.content ?? ''] : []), ...urls(n.children ?? [])]);
    for (const url of urls(fileSystem)) {
      expect(url).toMatch(/^(https?:\/\/|mailto:|\/)/);
    }
  });
});
