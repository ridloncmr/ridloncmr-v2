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
    localStorage.clear();
    sessionStorage.clear();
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

  it('remembers the glitch flag', () => {
    expect(service.isGlitching()).toBe(true);
    service.setGlitchEffects(false);
    const nextVisit = TestBed.runInInjectionContext(() => new CommandService());
    expect(nextVisit.isGlitching()).toBe(false);
  });

  it('changes the theme, and explains itself on a bad option', () => {
    service.executeCommand('theme dark');
    expect(service.themeService.preference()).toBe('dark');
    service.executeCommand('theme purple');
    expect(service.themeService.preference()).toBe('dark');
    expect(service.outputHistory().at(-1)).toBe('Usage: theme light | dark | system');
    expect(service.getCompletions('theme l')).toEqual(['theme light']);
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
    expect(service.getCompletions('cd term')).toEqual(['cd terminal-app']);
    expect(service.getCompletions('cd terminal app')).toEqual([]);
  });

  it('follows paths', () => {
    const at = (command: string) => {
      service.executeCommand(command);
      return service.currentPath().join('/');
    };
    expect(at('cd projects/terminal-app')).toBe('projects/terminal-app');
    expect(at('cd ..\\Home Media')).toBe('projects/home-media');
    expect(at('cd c:\\ridloncmr\\')).toBe('ridloncmr');
    expect(at('cd ../stories/nope')).toBe('ridloncmr');
    expect(service.outputHistory().at(-1)).toBe('No such directory: ../stories/nope');
    expect(at('cd..')).toBe('');
    expect(at('cd ../..')).toBe('');
    at('cd projects');
    expect(at('cd\\')).toBe('');
    service.executeCommand('open ridloncmr/introduction.txt');
    expect(service.outputHistory().at(-1)).toContain('Christian');
    service.executeCommand('ls -la projects');
    expect(JSON.stringify(service.outputHistory().at(-1))).toContain('Terminal App');
  });

  it('completes paths one folder at a time', () => {
    expect(service.getCompletions('cd pro')).toEqual(['cd projects']);
    expect(service.getCompletions('cd projects/term')).toEqual(['cd projects/terminal-app']);
    expect(service.getCompletions('open rid')).toEqual(['open ridloncmr\\']);
    expect(service.getCompletions('open ridloncmr\\intro')).toEqual([
      'open ridloncmr\\Introduction.txt',
    ]);
    expect(service.getCompletions('cd nope/')).toEqual([]);
  });

  it('has no slashes in names, which would break paths', () => {
    const names = (nodes: FileNode[]): string[] =>
      nodes.flatMap((n) => [n.id, n.fileName, ...names(n.children ?? [])]);
    expect(names(fileSystem).filter((name) => /[\\/]/.test(name))).toEqual([]);
  });

  it('echoes text exactly as typed', () => {
    service.executeCommand('echo Hello <b>World</b>');
    expect(service.outputHistory().at(-1)).toBe('Hello &lt;b&gt;World&lt;/b&gt;');
  });

  it('completes command names', () => {
    expect(service.getCompletions('he')).toEqual(['help']);
    expect(service.getCompletions('cl')).toEqual(['cls', 'clear']);
    expect(service.getCompletions('')).toEqual([]);
    expect(service.getCompletions('nope x')).toEqual([]);
  });

  it('knows the names other shells use', () => {
    service.executeCommand('cd ridloncmr');
    service.executeCommand('cat introduction.txt');
    expect(service.outputHistory().at(-1)).toContain('Christian');
    expect(service.getCompletions('cat intro')).toEqual(['cat Introduction.txt']);
    service.executeCommand('clear');
    expect(service.outputHistory()).toEqual([]);
  });

  it('suggests a command for a typo, but not for anything else', () => {
    const html = () => JSON.stringify(service.outputHistory().at(-1));
    for (const typo of ['hlep', 'hepl', 'hel', 'helpp', 'halp']) {
      service.executeCommand(typo);
      expect(html()).toContain('Did you mean');
      expect(html()).toContain('>help<');
    }
    service.executeCommand('banana');
    expect(html()).not.toContain('Did you mean');
  });

  it('lists the same dates and sizes every time', () => {
    service.executeCommand('cd ridloncmr');
    service.executeCommand('dir');
    service.executeCommand('dir');
    const [first, second] = service.outputHistory().slice(-2).map((line) => JSON.stringify(line));
    expect(first).toBe(second);
    const size = new TextEncoder().encode(contentData.intro).length.toLocaleString('en-US');
    expect(first).toContain(`<td>${size}</td>`);
  });

  it('remembers commands between visits, without repeats', () => {
    for (const command of ['dir', 'dir', 'help']) service.remember(command);
    expect(service.commandHistory()).toEqual(['dir', 'help']);
    expect(JSON.parse(localStorage.getItem('terminal-history')!)).toEqual(['dir', 'help']);
  });

  describe('sudo', () => {
    const last = () => service.outputHistory().at(-1);

    it('keeps guests out of holdem.exe, but not hacker.exe', () => {
      service.executeCommand('run holdem.exe');
      expect(service.outputHistory().at(-2)).toBe(
        'Access denied: holdem.exe requires administrator privileges.',
      );
      service.executeCommand('run hacker.exe');
      expect(last()).toBe('Executing hacker.exe...');
    });

    it('takes the session ID as the password, then stays unlocked', () => {
      service.executeCommand('whoami');
      expect(last()).toBe('ridloncmr\\guest');
      service.executeCommand('sudo run holdem.exe');
      expect(service.prompt()).toBe('[sudo] password for guest:');
      service.submitPassword(service.sudo.sessionId);
      expect(service.outputHistory().slice(-3)).toEqual([
        '[sudo] password for guest: *******',
        'Access granted.',
        'Executing holdem.exe...',
      ]);
      expect(service.prompt()).toBe('c:\\>');

      service.executeCommand('sudo whoami');
      expect(last()).toBe('ridloncmr\\root');
      service.executeCommand('run holdem.exe');
      expect(last()).toBe('Executing holdem.exe...');
    });

    it('gives hints, and leaves a try after the last one', () => {
      service.executeCommand('sudo');
      service.submitPassword('hunter2');
      expect(last()).toContain('1-2-3-4-5');
      service.submitPassword('12345');
      expect(last()).toContain('add up every whole number');
      service.submitPassword('hunter2');
      expect(last()).toContain('Session ID</span> was made just for you!!');
      expect(service.isAskingPassword()).toBe(true);
      service.submitPassword('hunter2');
      expect(last()).toContain('not in the sudoers file');
      expect(service.isAskingPassword()).toBe(false);
      expect(service.sudo.isRoot()).toBe(false);
    });

    it('lets you in right after the last hint', () => {
      service.executeCommand('sudo');
      for (let i = 0; i < 3; i++) service.submitPassword('nope');
      service.submitPassword(service.sudo.sessionId);
      expect(last()).toBe('Access granted.');
    });

    it.each(['1000000', '9999999', '1000405', '1000404', '4798163'])(
      'has a math puzzle whose answer is %s',
      (sessionId) => {
        Object.assign(service.sudo, { sessionId });
        service.executeCommand('sudo');
        service.submitPassword('nope');
        service.submitPassword('nope');
        const [, n, rest] = String(last())
          .replaceAll(',', '')
          .match(/1 to (\d+) then add (\d+)/)!
          .map(Number);
        let sum = rest;
        for (let i = 1; i <= n; i++) sum += i;
        expect(String(sum)).toBe(sessionId);
      },
    );

    it('shows the locked games in the first dir', () => {
      service.executeCommand('dir');
      for (const game of [
        'holdem.exe',
        '3card.exe',
        'blackjack.exe',
        'slots.exe',
        'jacks.exe',
        'deuces.exe',
        'keno.exe',
        'casino.exe',
      ]) {
        expect(JSON.stringify(last())).toContain(`run ${game}`);
      }
    });

    it('runs a program by name, with or without the .exe', () => {
      service.sudo.tryPassword(service.sudo.sessionId);
      for (const command of ['sudo holdem', 'holdem.exe', 'run HOLDEM']) {
        service.executeCommand(command);
        expect(last()).toBe('Executing holdem.exe...');
      }
    });

    it('needs super sudo for casino.exe', () => {
      service.executeCommand('sudo casino');
      service.submitPassword(service.sudo.sessionId);
      expect(service.outputHistory().at(-2)).toBe(
        'Access denied: casino.exe requires super sudo privileges.',
      );
      service.executeCommand('casino');
      service.executeCommand('casino');
      expect(last()).toContain('>super</span>');
      expect(service.sudo.isSuper()).toBe(false);

      service.executeCommand('super sudo casino');
      expect(service.outputHistory().slice(-2)).toEqual([
        'SUPER access granted. Please use it irresponsibly.',
        'Executing casino.exe...',
      ]);
      service.executeCommand('whoami');
      expect(last()).toBe('ridloncmr\\super-root');
      service.executeCommand('run casino.exe');
      expect(last()).toBe('Executing casino.exe...');
    });

    it('still asks for the password before anyone gets to be super', () => {
      service.executeCommand('super sudo casino');
      expect(service.isAskingPassword()).toBe(true);
      service.submitPassword(service.sudo.sessionId);
      expect(last()).toBe('Executing casino.exe...');
    });

    it('keeps super a secret', () => {
      service.executeCommand('help');
      expect(JSON.stringify(last())).not.toContain('super');
      expect(service.getCompletions('su')).toEqual(['sudo']);
      expect(service.getCompletions('super')).toEqual([]);
      service.executeCommand('supr');
      expect(last()).toBe('Unknown command: supr');
      service.executeCommand('super');
      expect(last()).toBe('Super what?');
      expect(service.getCompletions('super sudo cas')).toEqual([]);
      expect(service.getCompletions('super sudo run cas')).toEqual(['super sudo run casino.exe']);
    });

    it('completes the command after it', () => {
      expect(service.getCompletions('sudo ru')).toEqual(['sudo run']);
      expect(service.getCompletions('sudo run hol')).toEqual(['sudo run holdem.exe']);
      service.executeCommand('sudo');
      expect(service.getCompletions('he')).toEqual([]);
    });
  });

  it('has a scheme or root path on every link', () => {
    const urls = (nodes: FileNode[]): string[] =>
      nodes.flatMap((n) => [...(n.isUrl ? [n.content ?? ''] : []), ...urls(n.children ?? [])]);
    for (const url of urls(fileSystem)) {
      expect(url).toMatch(/^(https?:\/\/|mailto:|\/)/);
    }
  });
});
