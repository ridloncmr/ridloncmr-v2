import type { Content, Job, Project, Story } from './models/content.model';
import type { FileNode } from './models/file-node.model';

/** Lays the site's content out as the folders and files the terminal shows. */
export function buildFileSystem(content: Content): FileNode[] {
  return [
    folder('ridloncmr', 'Ridloncmr', [
      file('Introduction.txt', content.intro),
      folder('experience', 'Experience', content.jobs.map(jobFolder).reverse()), // oldest first
      { id: 'hacker-program', fileName: 'hacker.exe', type: 'executable' },
    ]),
    folder('stories', 'Stories', storyFiles(content.stories)),
    folder('projects', 'Projects', content.projects.map(projectFolder)),
    folder('contact', 'Contact', content.contacts.map(projectFolder)),
  ];
}

function jobFolder(job: Job): FileNode {
  return folder(job.id, job.name, [
    ...urlFile(job),
    ...logoFile(job),
    file('Title.txt', job.titles.join('\n')),
    file('Tenure.txt', job.dates),
    ...job.sections.map(({ file: name, items }) =>
      file(name, items.length > 1 ? items.map((item) => `- ${item}`).join('\n') : items[0]),
    ),
  ]);
}

function projectFolder(project: Project): FileNode {
  const { id, name, text, files } = project;
  return folder(id, name, [
    ...logoFile(project),
    ...urlFile(project),
    ...(text ? [file(files.text ?? `${dashed(name)}.txt`, text)] : []),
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

function urlFile({ name, url, files }: Job | Project): FileNode[] {
  return url ? [{ ...file(files.url ?? `${dashed(name)}.url`, url), isUrl: true }] : [];
}

function logoFile({ name, logo, files }: Job | Project): FileNode[] {
  return logo ? [{ ...file(files.logo ?? `${dashed(name)}.logo`, logo), type: 'image' }] : [];
}

function folder(id: string, fileName: string, children: FileNode[]): FileNode {
  return { id, fileName, type: 'directory', children };
}

function file(fileName: string, content: string): FileNode {
  return { id: fileName, fileName, type: 'file', content };
}

const dashed = (name: string) => name.replaceAll(' ', '-');

const pascalCase = (title: string) =>
  title.replace(/['’]/g, '').replace(/[^\p{L}\p{N}]*([\p{L}\p{N}]+)[^\p{L}\p{N}]*/gu, (_, word) =>
    word[0].toUpperCase() + word.slice(1),
  );
