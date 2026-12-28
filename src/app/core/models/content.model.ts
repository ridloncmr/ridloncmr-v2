/** Names for an entry's terminal files, when the usual ones don't fit. */
export interface FileNames {
  logo?: string;
  url?: string;
  text?: string;
}

export interface Job {
  id: string;
  name: string;
  titles: string[];
  dates: string;
  url?: string;
  logo?: string;
  tags: string[];
  /** Bullets, grouped by the terminal file they're in. The GUI shows them as one list. */
  sections: { file: string; items: string[] }[];
  files: FileNames;
}

export interface Project {
  id: string;
  name: string;
  url?: string;
  logo?: string;
  text: string;
  files: FileNames;
}

export interface Story {
  id: string;
  title: string;
  folder?: string;
  text: string;
  files: FileNames;
}

/** Everything on the site, built from content/ by scripts/content.mjs. */
export interface Content {
  intro: string;
  jobs: Job[];
  projects: Project[];
  stories: Story[];
  contacts: Project[];
}
