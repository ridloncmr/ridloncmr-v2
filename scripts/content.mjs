// Turns the text files in content/ into the one JSON file the site loads.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { parse as parseYaml } from 'yaml';

export const OUTPUT = 'src/assets/data/content.json';
const IMAGES = 'assets/images';
const DATE = /^((jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? )?\d{4}$/i;

const JOB = {
  required: ['name', 'title', 'dates'],
  optional: ['folder', 'url', 'logo', 'logoLight', 'tags', 'files'],
};
const FIELDS = {
  jobs: JOB,
  community: JOB,
  projects: {
    required: ['name'],
    optional: ['order', 'folder', 'subtitle', 'section', 'wide', 'url', 'logo', 'logoLight', 'files'],
  },
  stories: { required: ['title'], optional: ['order', 'folder', 'featured', 'files'] },
  contact: { required: ['name', 'url'], optional: ['order', 'logo', 'logoLight', 'files'] },
};

/** Reads one file into its labels and body. Throws if a label is missing or misspelled. */
export function parseEntry(kind, id, text) {
  const match = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .match(/^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/);
  if (!match) throw new Error('needs its labels at the top, between two --- lines');

  const labels = parseYaml(match[1]) ?? {};
  if (typeof labels.dates === 'number') labels.dates = String(labels.dates); // a lone year
  const { required, optional } = FIELDS[kind];
  for (const key of required) {
    if (!labels[key]?.length) throw new Error(`is missing "${key}"`);
  }
  for (const key of Object.keys(labels)) {
    if (![...required, ...optional].includes(key)) throw new Error(`has an unknown label "${key}"`);
  }
  if (labels.url && !/^(https?:\/\/|mailto:|\/)/.test(labels.url)) {
    throw new Error('needs a url that starts with https://, mailto: or /');
  }

  const { order, files = {}, logo, logoLight, ...rest } = labels;
  const entry = {
    id,
    ...rest,
    ...(logo && { logo: `${IMAGES}/${logo}` }),
    ...(logoLight && { logoLight: `${IMAGES}/${logoLight}` }),
  };
  const body = match[2].trim();
  if (FIELDS[kind] === JOB) {
    return {
      ...entry,
      files,
      titles: [labels.title].flat(),
      title: undefined,
      tags: labels.tags ?? [],
      started: startDate(labels.dates),
      sections: parseSections(body, `${dashed(labels.folder ?? labels.name)}.txt`),
    };
  }
  if (kind !== 'contact' && !body) throw new Error('has no text');
  return { ...entry, files, order: order ?? Infinity, text: body };
}

// Bullets, optionally split up by "## Name.txt" lines that name the terminal file they go in
function parseSections(body, defaultFile) {
  const sections = [];
  let section;
  for (const line of body.split('\n').map((line) => line.trim())) {
    if (!line) continue;
    if (line.startsWith('## ')) {
      section = { file: line.slice(3).trim(), items: [] };
      if (/\s/.test(section.file)) throw new Error(`has a space in the file name "${section.file}"`);
      sections.push(section);
    } else {
      if (!section) sections.push((section = { file: defaultFile, items: [] }));
      if (line.startsWith('- ')) section.items.push(line.slice(2).trim());
      else if (section.items.length) section.items.push(`${section.items.pop()} ${line}`);
      else throw new Error(`should list bullets that start with "- ", but has "${line}"`);
    }
  }
  if (!sections.length) throw new Error('has no bullets');
  const empty = sections.find(({ items }) => !items.length);
  if (empty) throw new Error(`has nothing under "${empty.file}"`);
  return sections;
}

// Dates without a year, like "Four summers", are allowed and sort as the oldest
function startDate(dates) {
  if (!/\d/.test(dates)) return -Infinity;
  const [start, end = start] = dates.split(' ~ ');
  if (!DATE.test(start) || !(end === 'Present' || DATE.test(end))) {
    throw new Error(`needs dates like "Nov 2022 ~ Present", "2019 ~ 2022" or "Nov 2026", not "${dates}"`);
  }
  return Date.parse(start.includes(' ') ? `1 ${start}` : `1 Jan ${start}`);
}

const dashed = (name) => name.replaceAll(' ', '-');

function readEntries(kind) {
  const folder = join('content', kind);
  return readdirSync(folder)
    .filter((file) => file.endsWith('.md'))
    .map((file) => {
      try {
        const entry = parseEntry(kind, basename(file, '.md'), readFileSync(join(folder, file), 'utf8'));
        for (const image of [entry.logo, entry.logoLight]) {
          if (image && !existsSync(join('src', image))) {
            throw new Error(`has a logo that isn't there: src/${image}`);
          }
        }
        return entry;
      } catch (error) {
        throw new Error(`content/${kind}/${file} ${error.message}`);
      }
    });
}

const inOrder = (entries) =>
  entries
    .sort((a, b) => (a.order === b.order ? a.id.localeCompare(b.id) : a.order - b.order))
    .map(({ order, ...entry }) => entry);

// Newest first, like a resume
function readJobs(kind) {
  const jobs = readEntries(kind).sort((a, b) => (a.started < b.started ? 1 : a.started > b.started ? -1 : 0));
  // Jobs at one company share a terminal folder, so their files can't share names
  const seen = new Map();
  for (const { id, name, folder, sections } of jobs) {
    for (const { file } of sections) {
      const path = `${folder ?? name}/${file}`.toLowerCase();
      if (seen.has(path)) {
        throw new Error(`content/${kind}/${id}.md uses "${file}", which ${seen.get(path)}.md already has`);
      }
      seen.set(path, id);
    }
  }
  return jobs.map(({ started, ...job }) => job);
}

export function buildContent() {
  const content = {
    intro: readFileSync('content/intro.md', 'utf8').replace(/\r\n/g, '\n').trim(),
    jobs: readJobs('jobs'),
    community: readJobs('community'),
    projects: inOrder(readEntries('projects')),
    stories: inOrder(readEntries('stories')),
    contacts: inOrder(readEntries('contact')),
  };
  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, JSON.stringify(content, null, 2));
}
