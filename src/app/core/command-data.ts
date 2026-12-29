import { Command } from './models/command.model';
import { FileNode } from './models/file-node.model';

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

      COMMANDS.forEach(cmd => {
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
      const path = service.currentPath();
      const row = (location: readonly string[], type: string, size: string, name: string) =>
        `<tr><td>${modifiedDate(location.join('/'))}</td><td>${type}</td><td>${size}</td><td>${name}</td></tr>`;

      const rows = service.currentLocation().map((item) => {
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

      const folder = args.join(' ').toLowerCase(); // folder names can contain spaces
      const location = service.currentLocation();
      const folderNode = location.find(
        (item) =>
          item.type === 'directory' &&
          (item.id.toLowerCase() === folder ||
            item.fileName.toLowerCase() === folder)
      );

      if (folder === '..') {
        service.leaveDirectory();
      } else if (folderNode) {
        service.enterDirectory(folderNode.id);
      } else {
        service.print(`No such directory: ${folder}`);
      }
    },
    autoComplete: (args, location) => {
      return location
        .filter((item) => item.type === 'directory')
        .map((item) => item.id)
        .filter((name) =>
          name.toLowerCase().startsWith(args.join(' ').toLowerCase())
        ); // Suggest all on empty input
    },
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

      const fileName = args.join(' ').toLowerCase(); // file names can contain spaces
      const location = service.currentLocation();
      const fileNode = location.find(
        (item) =>
          item.fileName.toLowerCase() === fileName &&
          (item.type === 'file' || item.type === 'image')
      );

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
        service.print(`No such file: ${fileName}`);
      }
    },
    autoComplete: (args, location) => {
      return location
        .filter((item) => item.type === 'file' || item.type === 'image')
        .map((item) => item.fileName)
        .filter((name) => name.toLowerCase().startsWith(args.join(' ').toLowerCase())); // Suggest all on empty input
    },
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

      const programName = args[0].toLowerCase();
      const validPrograms = ['hacker.exe'];

      if (!validPrograms.includes(programName)) {
        service.print(`Error: ${programName} not found.`);
        return;
      }

      service.print(`Executing ${programName}...`);
      setTimeout(() => {
        service.router.navigate(['/program'], { queryParams: { executable: programName } });
      }, 500);
    },
    autoComplete: (args, location) => {
      return location
        .filter((item) => item.type === 'executable' && item.fileName.endsWith('.exe'))
        .map((item) => item.fileName)
        .filter((name) =>
          args[0] ? name.toLowerCase().startsWith(args[0].toLowerCase()) : true
        ); // Suggest all on empty input
    },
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
    execute: ([option], service) => {
      if (option === 'light' || option === 'dark' || option === 'system') {
        service.themeService.setPreference(option);
        service.print(`Theme set to ${option}.`);
      } else {
        service.print('Usage: theme light | dark | system');
      }
    },
    autoComplete: ([input]) => ['light', 'dark', 'system'].filter((name) => name.startsWith(input)),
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
    name: 'gui',
    aliases: ['exit'],
    usage: "gui",
    description: 'Switch to GUI mode',
    execute: (args, service) => {
      service.router.navigate(['ridloncmr']);
    },
  },
];
