import { Command } from './models/command.model';
import { FileNode } from './models/file-node.model';
import type { CommandService } from './services/command.service';

/** Shows text as typed when it's printed as HTML. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** A link that runs a command. With a path, it runs from that folder wherever you are by then. */
export function commandLink(command: string, text: string, path?: readonly string[]): string {
  const from = path ? ` data-path="${escapeHtml(path.join('/'))}"` : '';
  return `<button type="button" class="terminal-link" data-command="${escapeHtml(command)}"${from}>${escapeHtml(text)}</button>`;
}

/** The same number for the same text every time, so made-up details don't change between visits. */
function hash(text: string): number {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.codePointAt(0)!, 16777619);
  return value >>> 0;
}

/** A made-up date from 2022 to 2026 that stays with the file. */
function modifiedDate(path: string): string {
  const start = Date.UTC(2022, 0, 1);
  const minutes = (Date.UTC(2026, 11, 1) - start) / 60_000;
  const date = new Date(start + (hash(path) % minutes) * 60_000);
  const day = { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' } as const;
  const time = { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' } as const;
  return `${date.toLocaleDateString('en-US', day)} ${date.toLocaleTimeString('en-US', time)}`;
}

/** Real for text. Programs and images have none here, so theirs is made up. */
function fileSize({ type, content }: FileNode, path: string): number {
  return type === 'file'
    ? new TextEncoder().encode(content).length
    : 10_000 + (hash(path) % 500_000);
}

/** Keeps the wrapped lines of a bulleted list lined up with its text instead of the dash. */
function hangBullets(text: string): string {
  if (!text.startsWith('- ')) return text;
  return text
    .split('\n')
    .map((line) => `<div class="terminal-bullet">${line}</div>`)
    .join('');
}

/** What `run` can open. Typing the name on its own works too. */
const PROGRAMS = [
  'hacker.exe',
  'holdem.exe',
  '3card.exe',
  'blackjack.exe',
  'slots.exe',
  'jacks.exe',
  'deuces.exe',
  'keno.exe',
  'casino.exe',
];

/** The program someone typed, with or without the `.exe`. */
export function findProgram(typed: string): string | undefined {
  const name = typed.toLowerCase();
  return PROGRAMS.find((program) => program === name || program === `${name}.exe`);
}

/** One for each time root gets turned away, from least to most helpful. */
const SUPER_HINTS = [
  'sudo is good. It is not super.',
  'Hint: you tried sudo. Did you try it with a little more enthusiasm?',
  'Hint: what do you call a sudo that is <span class="terminal-highlight">super</span>? Put that in front of it.',
];

/** Says a program needs sudo, with a link to it for those who'd rather not type. */
export function denyAccess(program: string, service: CommandService): void {
  if (service.sudo.isRoot()) {
    // No link this time, since finding the command is the puzzle
    service.print(`Access denied: ${program} requires super sudo privileges.`);
    service.print(SUPER_HINTS[Math.min(service.sudo.countDenial(), SUPER_HINTS.length) - 1]);
    return;
  }
  const link = commandLink(`sudo run ${program}`, 'Run as administrator');
  service.print(`Access denied: ${program} requires administrator privileges.`);
  service.printTrustedHtml(`<span class="terminal-highlight">${link}</span>`);
}

/** One for each wrong password, from least to most helpful. */
function passwordHints(sessionId: string): string[] {
  // Every number is a sum of 1 to n plus a little more, so there's a puzzle for any ID
  const id = Number(sessionId);
  const n = Math.floor((Math.sqrt(8 * id + 1) - 1) / 2);
  const rest = id - (n * (n + 1)) / 2;
  const format = (value: number) => value.toLocaleString('en-US');

  return [
    'What kind of idiot puts something behind a password? Did you try 1-2-3-4-5? That works on my luggage.',
    `Hint: add up every whole number from 1 to ${format(n)}, then add ${format(rest)}. Gauss did this sort of thing in grade school.`,
    'Hint: this <span class="terminal-highlight">Session ID</span> was made just for you!!',
  ];
}

/** Runs the command, if there is one, once the password is right. There's a try after every hint. */
function askForSudo(command: string, service: CommandService, triesLeft = 4): void {
  service.askPassword('[sudo] password for guest:', (password) => {
    const outcome = service.sudo.tryPassword(password);
    if (outcome === 'granted') {
      service.print('Access granted.');
      if (command) service.executeCommand(command);
      return;
    }

    if (triesLeft === 1) {
      service.print('guest is not in the sudoers file. This incident will be reported.');
      return;
    }

    service.print('Sorry, try again.');
    // Failures count across commands, so the big hint keeps showing once it's earned
    service.print(passwordHints(service.sudo.sessionId)[Math.min(outcome, 3) - 1]);
    askForSudo(command, service, triesLeft - 1);
  });
}

export const COMMANDS: Command[] = [
  {
    name: 'help',
    description: 'Lists available commands',
    usage: "help",
    execute: (args, service) => {
      let tableHTML = `
      <table class="terminal-table">
          <thead>
              <tr>
                  <th>Command</th>
                  <th>Description</th>
                  <th>Usage</th>
              </tr>
          </thead>
          <tbody>`;

      COMMANDS.filter(({ isHidden }) => !isHidden).forEach(cmd => {
        tableHTML += `
          <tr>
              <td>${[cmd.name, ...(cmd.aliases ?? [])].join(', ')}</td>
              <td>${cmd.description}</td>
              <td><code>${cmd.usage}</code></td>
          </tr>`;
      });

      tableHTML += `</tbody></table>`;

      service.printTrustedHtml(tableHTML.trim()); // output keeps line breaks
    }
  }
  ,
  {
    name: 'dir',
    aliases: ['ls'],
    description: 'Lists files and directories in the current path',
    usage: "dir",
    execute: (args, service) => {
      const folder = args.filter((arg) => !arg.startsWith('-')).join(' '); // as in ls -la
      const path = service.findFolder(folder);
      if (!path) {
        service.print(`No such directory: ${escapeHtml(folder)}`);
        return;
      }
      const row = (location: readonly string[], type: string, size: string, name: string) =>
        `<tr><td>${modifiedDate(location.join('/'))}</td><td>${type}</td><td>${size}</td><td>${name}</td></tr>`;

      const rows = service.contentsOf(path).map((item) => {
        const { id, fileName, type } = item;
        const location = [...path, id];
        if (type === 'directory') {
          return row(location, '&lt;DIR&gt;', '', commandLink(`cd ${id}`, fileName, path));
        }
        const size = fileSize(item, location.join('/')).toLocaleString('en-US');
        const command = `${type === 'executable' ? 'run' : 'open'} ${fileName}`;
        return row(location, '', size, commandLink(command, fileName, path));
      });

      service.printTrustedHtml(
        '<table class="terminal-list">' +
          '<thead><tr><th>Date Modified</th><th>Type</th><th>Size</th><th>Name</th></tr></thead>' +
          `<tbody>${[row(path, '&lt;DIR&gt;', '', '.'), row(path.slice(0, -1), '&lt;DIR&gt;', '', commandLink('cd ..', '..', path)), ...rows].join('')}</tbody></table>`,
      );
    },
    autoComplete: (typed, service) => service.completePath(typed, ['directory']),
  },
  {
    name: 'cd',
    description: 'Change directory',
    usage: "cd <i>&lt;&nbsp;folder&nbsp;&gt;</i> || cd ..",
    execute: (args, service) => {
      if (!args.length) {
        service.print('Usage: cd <i>&lt;&nbsp;folder&nbsp;&gt;</i>');
        return;
      }

      const folder = args.join(' '); // folder names can contain spaces
      const path = service.findFolder(folder);
      if (path) service.goTo(path);
      else service.print(`No such directory: ${escapeHtml(folder)}`);
    },
    autoComplete: (typed, service) => service.completePath(typed, ['directory']),
  },
  {
    name: 'open',
    aliases: ['cat', 'type'],
    description: 'Opens a file',
    usage: "open <i>&lt;&nbsp;file&nbsp;&gt;</i>",
    execute: (args, service) => {
      if (!args.length) {
        service.print('Usage: open <i>&lt;&nbsp;file&nbsp;&gt;</i>');
        return;
      }

      const fileName = args.join(' '); // file names can contain spaces
      const fileNode = service.findFile(fileName);

      if (fileNode) {
        if (fileNode.type === 'image') {
          service.print(
            `<img class="terminal-image" src="${fileNode.content}" alt="${escapeHtml(fileNode.fileName)}">`,
          );
        } else if (fileNode.isUrl) {
          window.open(fileNode.content, '_blank');
        } else {
          service.print(hangBullets(fileNode.content ?? 'No content available.'));
        }
      } else {
        service.print(`No such file: ${escapeHtml(fileName)}`);
      }
    },
    autoComplete: (typed, service) => service.completePath(typed, ['file', 'image', 'directory']),
  },
  {
    name: 'run',
    usage: "run <i>&lt;&nbsp;program.exe&nbsp;&gt;</i>",
    description: 'Executes an application or program',
    execute: (args, service) => {
      if (!args.length) {
        service.print('Usage: run <i>&lt;&nbsp;program.exe&nbsp;&gt;</i>');
        return;
      }

      const programName = findProgram(args[0]);
      if (!programName) {
        service.print(`Error: ${escapeHtml(args[0].toLowerCase())} not found.`);
        return;
      }

      if (!service.sudo.canRun(programName)) {
        denyAccess(programName, service);
        return;
      }

      service.print(`Executing ${programName}...`);
      setTimeout(() => {
        service.router.navigate(['/program'], { queryParams: { executable: programName } });
      }, 500);
    },
    autoComplete: (typed, service) => service.completePath(typed, ['executable']),
  },
  {
    name: 'glitch',
    usage: "glitch on | off",
    description: 'Toggles glitch effects (on/off)',
    execute: (args, service) => {
      if (!args.length) {
        service.print('Usage: glitch on | off');
        return;
      }

      const option = args[0].toLowerCase();
      if (option === 'off') {
        service.setGlitchEffects(false);
        service.print('Glitch effects disabled.');
      } else if (option === 'on') {
        service.setGlitchEffects(true);
        service.print('Glitch effects enabled.');
      } else {
        service.print('Invalid option. Use: glitch on | off');
      }
    },
  },
  {
    name: 'theme',
    usage: "theme light | dark | system",
    description: 'Changes the color theme',
    execute: (args, service) => {
      const option = args[0]?.toLowerCase();
      if (option === 'light' || option === 'dark' || option === 'system') {
        service.themeService.setPreference(option);
        service.print(`Theme set to ${option}.`);
      } else {
        service.print('Usage: theme light | dark | system');
      }
    },
    autoComplete: (typed) =>
      ['light', 'dark', 'system'].filter((name) => name.startsWith(typed.toLowerCase())),
  },
  {
    name: 'cls',
    aliases: ['clear'],
    usage: "cls",
    description: 'Clear Screen',
    execute: (args, service) => {
      service.clearHistory();
    },
  },
  {
    name: 'history',
    usage: "history",
    description: 'Lists earlier commands',
    execute: (args, service) => {
      const lines = service.commandHistory().map(
        (command, index) => `${String(index + 1).padStart(3)}  ${commandLink(command, command)}`,
      );
      service.printTrustedHtml(lines.join('\n'));
    },
  },
  {
    name: 'echo',
    usage: "echo <i>&lt;&nbsp;text&nbsp;&gt;</i>",
    description: 'Prints text back',
    execute: (args, service) => {
      service.print(escapeHtml(args.join(' ')));
    },
  },
  {
    name: 'date',
    usage: "date",
    description: 'Shows the date and time',
    execute: (args, service) => {
      service.print(new Date().toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'medium' }));
    },
  },
  {
    name: 'whoami',
    usage: "whoami",
    description: 'Shows who you are signed in as',
    execute: (args, service) => {
      service.print(`ridloncmr\\${service.sudo.userName()}`);
    },
  },
  {
    name: 'sudo',
    usage: "sudo <i>&lt;&nbsp;command&nbsp;&gt;</i>",
    description: 'Runs a command as an administrator',
    execute: (args, service) => {
      const command = args.join(' ');
      if (!service.sudo.isRoot()) askForSudo(command, service);
      else if (command) service.executeCommand(command);
      else service.print('You already have administrator privileges.');
    },
    autoComplete: (typed, service) => service.getCompletions(typed),
  },
  {
    // The other half of the puzzle. `casino.exe` is the only thing that asks for it.
    name: 'super',
    isHidden: true,
    usage: "super sudo <i>&lt;&nbsp;command&nbsp;&gt;</i>",
    description: 'Runs a command as a super administrator',
    execute: (args, service) => {
      if (args[0]?.toLowerCase() !== 'sudo') {
        service.print(args.length ? 'Only sudo can be super.' : 'Super what?');
        return;
      }
      if (!service.sudo.isRoot()) {
        service.print("You can't be super until you're sudo.");
        askForSudo(['super', ...args].join(' '), service);
        return;
      }
      if (!service.sudo.isSuper()) {
        service.sudo.becomeSuper();
        service.print('SUPER access granted. Please use it irresponsibly.');
      }
      const command = args.slice(1).join(' ');
      if (command) service.executeCommand(command);
    },
    autoComplete: (typed, service) =>
      /^sudo\s/i.test(typed) ? service.getCompletions(typed) : [],
  },
  {
    name: 'gui',
    aliases: ['exit'],
    usage: "gui",
    description: 'Switch to GUI mode',
    execute: (args, service) => {
      service.router.navigate(['ridloncmr']);
    },
  },
];
