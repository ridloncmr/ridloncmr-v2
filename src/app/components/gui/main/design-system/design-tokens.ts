// What the design system page lists. The values live in src/styles/_tokens.scss.

export interface TokenInfo {
  name: string;
  use: string;
}

export const BRAND_TOKENS: TokenInfo[] = [
  { name: '--brand-green', use: '#8BAE48' },
  { name: '--brand-black', use: '#1C1D1D' },
  { name: '--brand-charcoal', use: '#282928' },
  { name: '--brand-slate', use: '#323333' },
];

export const COLOR_TOKENS: TokenInfo[] = [
  { name: '--color-bg', use: 'Page background' },
  { name: '--color-surface', use: 'Cards, header, footer' },
  { name: '--color-surface-alt', use: 'Code, striped rows' },
  { name: '--color-text', use: 'Body text' },
  { name: '--color-text-muted', use: 'Secondary text' },
  { name: '--color-text-subtle', use: 'Labels, hints' },
  { name: '--color-border', use: 'Borders, dividers' },
  { name: '--color-accent', use: 'Links, buttons, titles' },
  { name: '--color-accent-alt', use: 'Hover, focus' },
  { name: '--color-on-accent', use: 'Text on accent' },
  { name: '--color-success', use: 'Cursors, glitches' },
  { name: '--color-highlight', use: 'Row hover, tags' },
];

export const TYPE_TOKENS: TokenInfo[] = [
  { name: '--text-3xl', use: 'Hero text' },
  { name: '--text-2xl', use: 'Page headings' },
  { name: '--text-xl', use: 'Section headings, terminal banner' },
  { name: '--text-lg', use: 'Card titles, navigation' },
  { name: '--text-md', use: 'Body text, terminal text' },
  { name: '--text-sm', use: 'Buttons, tabs, subtitles, dates' },
  { name: '--text-xs', use: 'Tags, small print' },
];

export const SPACE_TOKENS = [1, 2, 3, 4, 6, 8].map((step) => `--space-${step}`);

export const RADIUS_TOKENS = ['--radius-sm', '--radius-md', '--radius-full'];

export const THEME_PREVIEWS = [
  { label: 'GUI, light', theme: 'light', surface: 'gui' },
  { label: 'GUI, dark', theme: 'dark', surface: 'gui' },
  { label: 'Terminal, light', theme: 'light', surface: 'terminal' },
  { label: 'Terminal, dark', theme: 'dark', surface: 'terminal' },
];

export const BACKDROPS: TokenInfo[] = [
  { name: '--backdrop-page', use: 'Behind cards' },
  { name: '--backdrop-sloth', use: 'Featured story' },
];
