import { Command } from './models/command.model';

/** Shows text as typed when it's printed as HTML. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Some moment in the last five years. */
function randomDate(): string {
  const date = new Date(Date.now() - Math.random() * 5 * 365 * 24 * 60 * 60 * 1000);
  const day = date.toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' });
  const time = date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  return `${day} ${time}`;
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
              <td>${cmd.name}</td>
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
    description: 'Lists files and directories in the current path',
    usage: "dir",
    execute: (args, service) => {
      const row = (type: string, size: string, name: string) =>
        `<tr><td>${randomDate()}</td><td>${type}</td><td>${size}</td><td>${name}</td></tr>`;
      const folderRow = (name: string) => row('&lt;DIR&gt;', '', name);
      const fileRow = (name: string) =>
        row('', (Math.floor(Math.random() * 500000) + 1000).toLocaleString('en-US'), name); // Fake file sizes

      const rows = service
        .currentLocation()
        .map(({ type, fileName }) =>
          type === 'directory' ? folderRow(escapeHtml(fileName)) : fileRow(escapeHtml(fileName)),
        );

      service.printTrustedHtml(
        '<table class="terminal-list">' +
          '<thead><tr><th>Date Modified</th><th>Type</th><th>Size</th><th>Name</th></tr></thead>' +
          `<tbody>${[folderRow('.'), folderRow('..'), ...rows].join('')}</tbody></table>`,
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
    description: 'Opens a file',
    usage: "open <i>&lt;&nbsp;file&nbsp;&gt;</i>",
    execute: (args, service) => {
      if (!args.length) {
        service.print('Usage: open <i>&lt;&nbsp;file&nbsp;&gt;</i>');
        return;
      }

      const fileName = args[0].toLowerCase();
      const location = service.currentLocation();
      const fileNode = location.find(
        (item) => item.fileName.toLowerCase() === fileName && item.type === 'file'
      );

      if (fileNode) {
        if (fileNode.isUrl) {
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
        .filter((item) => item.type === 'file')
        .map((item) => item.fileName)
        .filter((name) =>
          args[0] ? name.toLowerCase().startsWith(args[0].toLowerCase()) : true
        ); // Suggest all on empty input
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
    usage: "cls",
    description: 'Clear Screen',
    execute: (args, service) => {
      service.clearHistory();
    },
  },
  {
    name: 'gui',
    usage: "gui",
    description: 'Switch to GUI mode',
    execute: (args, service) => {
      service.router.navigate(['ridloncmr']);
    },
  },
];
