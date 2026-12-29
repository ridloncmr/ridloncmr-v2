import type { Content, Job, Project, Story } from './models/content.model';
import type { FileNode } from './models/file-node.model';

/** Lays the site's content out as the folders and files the terminal shows. */
export function buildFileSystem(content: Content): FileNode[] {
  return [
    folder('ridloncmr', 'Ridloncmr', [
      file('Introduction.txt', content.intro),
      folder('experience', 'Experience', jobFolders(content.jobs)),
      folder('community', 'Community', jobFolders(content.community)),
      { id: 'hacker-program', fileName: 'hacker.exe', type: 'executable' },
    ]),
    folder('projects', 'Projects', content.projects.map(projectFolder)),
    folder('stories', 'Stories', storyFiles(content.stories)),
    folder('contact', 'Contact', content.contacts.map(projectFolder)),
    // At the root so the first `dir` turns up something locked, which starts the sudo puzzle
    { id: 'holdem-program', fileName: 'holdem.exe', type: 'executable' },
    { id: 'three-card-program', fileName: '3card.exe', type: 'executable' },
    { id: 'blackjack-program', fileName: 'blackjack.exe', type: 'executable' },
    { id: 'slots-program', fileName: 'slots.exe', type: 'executable' },
    { id: 'jacks-program', fileName: 'jacks.exe', type: 'executable' },
    { id: 'deuces-program', fileName: 'deuces.exe', type: 'executable' },
    { id: 'keno-program', fileName: 'keno.exe', type: 'executable' },
    { id: 'casino-program', fileName: 'casino.exe', type: 'executable' },
  ];
}

// One folder per company, oldest first. Several jobs at one company share it.
function jobFolders(jobs: Job[]): FileNode[] {
  const names = [...new Set(jobs.map(folderName))].reverse();
  return names.map((name) => jobFolder(name, jobs.filter((job) => folderName(job) === name)));
}

function jobFolder(name: string, jobs: Job[]): FileNode {
  const [latest] = jobs;
  const end = latest.dates.split(' ~ ').at(-1);
  const start = jobs[jobs.length - 1].dates.split(' ~ ')[0];
  return folder(dashed(name).toLowerCase(), name, [
    ...urlFile(latest),
    ...logoFile(latest),
    file('Title.txt', latest.titles.join('\n')),
    file('Tenure.txt', jobs.length > 1 ? `${start} ~ ${end}` : latest.dates),
    ...(jobs.length > 1
      ? [file('Roles.txt', jobs.map((job) => `${job.titles.join(', ')}: ${job.dates}`).join('\n'))]
      : []),
    ...jobs
      .flatMap(({ sections }) => sections)
      .map(({ file: name, items }) =>
        file(name, items.length > 1 ? items.map((item) => `- ${item}`).join('\n') : items[0]),
      ),
  ]);
}

function projectFolder(project: Project): FileNode {
  const { id, subtitle, text, files } = project;
  const name = folderName(project);
  const body = subtitle ? `${subtitle}\n\n${text}` : text;
  return folder(id, name, [
    ...logoFile(project),
    ...urlFile(project),
    ...(text ? [file(files.text ?? `${dashed(name)}.txt`, body)] : []),
  ]);
}

// Stories sit in their folder if they have one, and folders sit where their first story would
function storyFiles(stories: Story[]): FileNode[] {
  const nodes: FileNode[] = [];
  for (const { title, folder: name, text, files } of stories) {
    const node = file(files.text ?? `${pascalCase(title)}.txt`, text);
    if (!name) {
      nodes.push(node);
      continue;
    }
    const existing = nodes.find(({ id, type }) => id === name && type === 'directory');
    if (existing) existing.children?.push(node);
    else nodes.push(folder(name, name, [node]));
  }
  return nodes;
}

function urlFile(entry: Job | Project): FileNode[] {
  const { url, files } = entry;
  return url ? [{ ...file(files.url ?? `${dashed(folderName(entry))}.url`, url), isUrl: true }] : [];
}

function logoFile(entry: Job | Project): FileNode[] {
  const { logo, files } = entry;
  return logo
    ? [{ ...file(files.logo ?? `${dashed(folderName(entry))}.logo`, logo), type: 'image' }]
    : [];
}

function folder(id: string, fileName: string, children: FileNode[]): FileNode {
  return { id, fileName, type: 'directory', children };
}

function file(fileName: string, content: string): FileNode {
  return { id: fileName, fileName, type: 'file', content };
}

const folderName = ({ folder, name }: Job | Project) => folder ?? name;

const dashed = (name: string) => name.replaceAll(' ', '-');

const pascalCase = (title: string) =>
  title.replace(/['’]/g, '').replace(/[^\p{L}\p{N}]*([\p{L}\p{N}]+)[^\p{L}\p{N}]*/gu, (_, word) =>
    word[0].toUpperCase() + word.slice(1),
  );
