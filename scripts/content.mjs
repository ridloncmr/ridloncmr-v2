// Turns the text files in content/ into the one JSON file the site loads.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { parse as parseYaml } from 'yaml';

export const OUTPUT = 'src/assets/data/content.json';
const IMAGES = 'assets/images';
const MONTH_YEAR = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{4}$/i;

const FIELDS = {
  jobs: { required: ['name', 'title', 'dates'], optional: ['url', 'logo', 'tags', 'files'] },
  projects: { required: ['name'], optional: ['order', 'url', 'logo', 'files'] },
  stories: { required: ['title'], optional: ['order', 'folder', 'files'] },
  contact: { required: ['name', 'url'], optional: ['order', 'logo', 'files'] },
};

/** Reads one file into its labels and body. Throws if a label is missing or misspelled. */
export function parseEntry(kind, id, text) {
  const match = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .match(/^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/);
  if (!match) throw new Error('needs its labels at the top, between two --- lines');

  const labels = parseYaml(match[1]) ?? {};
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

  const { order, files = {}, logo, ...rest } = labels;
  const entry = { id, ...rest, ...(logo && { logo: `${IMAGES}/${logo}` }) };
  const body = match[2].trim();
  if (kind === 'jobs') {
    return {
      ...entry,
      files,
      titles: [labels.title].flat(),
      title: undefined,
      tags: labels.tags ?? [],
      started: startDate(labels.dates),
      sections: parseSections(body, `${dashed(labels.name)}.txt`),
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

function startDate(dates) {
  const [start, end] = String(dates).split(' ~ ');
  if (!MONTH_YEAR.test(start) || !(end === 'Present' || MONTH_YEAR.test(end ?? ''))) {
    throw new Error(`needs dates like "Nov 2019 ~ Nov 2022" or "Nov 2022 ~ Present", not "${dates}"`);
  }
  return Date.parse(`1 ${start}`);
}

const dashed = (name) => name.replaceAll(' ', '-');

function readEntries(kind) {
  const folder = join('content', kind);
  return readdirSync(folder)
    .filter((file) => file.endsWith('.md'))
    .map((file) => {
      try {
        const entry = parseEntry(kind, basename(file, '.md'), readFileSync(join(folder, file), 'utf8'));
        if (entry.logo && !existsSync(join('src', entry.logo))) {
          throw new Error(`has a logo that isn't in src/${IMAGES}`);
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

export function buildContent() {
  const content = {
    intro: readFileSync('content/intro.md', 'utf8').replace(/\r\n/g, '\n').trim(),
    // Newest first, like a resume
    jobs: readEntries('jobs')
      .sort((a, b) => b.started - a.started)
      .map(({ started, ...job }) => job),
    projects: inOrder(readEntries('projects')),
    stories: inOrder(readEntries('stories')),
    contacts: inOrder(readEntries('contact')),
  };
  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, JSON.stringify(content, null, 2));
}
