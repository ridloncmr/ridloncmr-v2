/** Names for an entry's terminal files, when the usual ones don't fit. */
export interface FileNames {
  logo?: string;
  url?: string;
  text?: string;
}

export interface Job {
  id: string;
  name: string;
  /** Terminal folder, if it isn't the name. Jobs at one company share a folder. */
  folder?: string;
  titles: string[];
  dates: string;
  url?: string;
  logo?: string;
  /** Used in the light theme, for logos that are too pale to see there. */
  logoLight?: string;
  tags: string[];
  /** Bullets, grouped by the terminal file they're in. The GUI shows them as one list. */
  sections: { file: string; items: string[] }[];
  files: FileNames;
}

export interface Project {
  id: string;
  name: string;
  /** Terminal folder, if it isn't the name. */
  folder?: string;
  subtitle?: string;
  /** Heading it goes under on the Projects page, apart from the rest. */
  section?: string;
  /** Fills a whole row on the Projects page. */
  wide?: boolean;
  url?: string;
  logo?: string;
  /** Used in the light theme, for logos that are too pale to see there. */
  logoLight?: string;
  text: string;
  files: FileNames;
}

export interface Story {
  id: string;
  title: string;
  folder?: string;
  /** Can be picked for "Have you read?" on the main page. */
  featured?: boolean;
  text: string;
  files: FileNames;
}

/** Everything on the site, built from content/ by scripts/content.mjs. */
export interface Content {
  intro: string;
  jobs: Job[];
  community: Job[];
  projects: Project[];
  stories: Story[];
  contacts: Project[];
}
