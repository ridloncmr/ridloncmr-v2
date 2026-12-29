import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import contentData from '../../../assets/data/content.json';
import { buildFileSystem } from '../../core/file-system';
import { ContentService } from '../../core/services/content.service';

describe('GUI pages', () => {
  let harness: RouterTestingHarness;
  let page: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding())],
    });
    Object.assign(TestBed.inject(ContentService), {
      content: signal(contentData),
      fileSystem: signal(buildFileSystem(contentData)),
    });
    harness = await RouterTestingHarness.create();
  });

  async function open(url: string) {
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    page = harness.fixture.nativeElement;
  }

  async function click(element: Element | null) {
    (element as HTMLElement).click();
    await harness.fixture.whenStable();
  }

  it('binds the article id from the URL', async () => {
    await open('/article/glitched-out');
    expect(page.querySelector('h1')?.textContent).toBe('I Glitched Out');
  });

  it('links to each page in the header, without the games', async () => {
    await open('/projects');
    const labels = [...page.querySelectorAll('nav a')].map((link) => link.textContent?.trim());
    expect(labels).toEqual(['Projects', 'Stories', 'Contact', 'Design']);
  });

  it('switches story tabs', async () => {
    await open('/stories');
    const tab = [...page.querySelectorAll('app-tabs button')].find((button) =>
      button.textContent?.includes('GlitchVerse'),
    )!;
    await click(tab);
    expect(tab.classList).toContain('active');
    expect(page.querySelector('app-article-preview h3')?.textContent).toBe('I Glitched Out');
  });

  it('keeps ideas apart from projects', async () => {
    await open('/projects');
    const headings = [...page.querySelectorAll('app-page-header')].map((h) => h.textContent?.trim());
    expect(headings).toEqual(['Projects', 'Ideas and game designs']);
    const grids = page.querySelectorAll('.card-grid');
    expect(grids).toHaveLength(2);
    expect(grids[1].querySelector('h2')?.textContent?.trim()).toBe('Ideas');
  });

  it('keeps the links that end a project apart from its text', async () => {
    await open('/projects');
    const card = (name: string) =>
      [...page.querySelectorAll('app-project-card')].find(
        (card) => card.querySelector('h2')?.textContent?.trim() === name,
      )!;
    const links = card('Yeast of Eden').querySelectorAll('.links a');
    expect(links.length).toBeGreaterThan(1);
    expect(links[links.length - 1].textContent).toBe('Full pilot available on request');
    expect(card('Yeast of Eden').querySelector('.text')?.textContent).not.toContain(links[0].textContent);
    expect(card('Yeast of Eden').querySelectorAll('.column')).toHaveLength(1);
    expect(card('Bullwinkles').querySelector('.links')?.textContent).toContain('Source redacted');
    // A wide card has a column per project
    expect(
      [...card('Smaller Projects').querySelectorAll('.divided .column > b:first-child')].map((b) => b.textContent),
    ).toEqual(['Hunter Auto Shot Timer', 'Fantasy Football Draft Agent']);
    // Links inside a sentence stay where they are
    expect(card('Smaller Projects').querySelector('.links')).toBeNull();
    expect(card('Smaller Projects').querySelector('.text a')).not.toBeNull();
  });

  it('folds resume entries that are too long for their card', async () => {
    // jsdom has no layout, so pretend each bullet is ten lines long
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly callback: () => void) {}
        observe = () => this.callback();
        disconnect = () => {};
      },
    );
    const rect = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(0, 0, 300, 200));
    const style = vi
      .spyOn(window, 'getComputedStyle')
      .mockReturnValue({ lineHeight: '20px', flexGrow: '0' } as CSSStyleDeclaration);

    await open('/ridloncmr');
    const card = page.querySelector('app-resume-card')!;
    const toggle = card.querySelector('.toggle')!;
    expect(card.querySelector('ul')?.classList).toContain('folded');
    await click(toggle);
    expect(card.querySelector('ul')?.classList).not.toContain('folded');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    rect.mockRestore();
    style.mockRestore();
    vi.unstubAllGlobals();
  });

  it('links back to the terminal from every page', async () => {
    await open('/stories');
    const link = page.querySelector('app-header a[aria-label="Back to the terminal"]');
    expect(link?.getAttribute('href')).toBe('/');
  });

  it('switches design system pages', async () => {
    await open('/design-system');
    expect(page.querySelectorAll('.preview')).toHaveLength(4);
    await click(page.querySelectorAll('app-tabs button')[1]);
    expect(page.querySelectorAll('app-doc-example').length).toBeGreaterThan(0);
  });

  it('only suggests featured stories', async () => {
    const featured = contentData.stories.filter((story) => 'featured' in story && story.featured);
    const random = vi.spyOn(Math, 'random');
    for (const [index, story] of featured.entries()) {
      random.mockReturnValue((index + 0.5) / featured.length);
      await open('/ridloncmr');
      expect(page.querySelector('.featured h3')?.textContent).toBe(story.title);
      await open('/contact');
    }
    random.mockRestore();
    expect(featured.length).toBeGreaterThan(1);
  });

  it('opens experience and community with page headers', async () => {
    await open('/ridloncmr');
    const headings = [...page.querySelectorAll('app-page-header h2')].map((h) => h.textContent?.trim());
    expect(headings).toEqual(['Experience', 'Community']);
  });

  it('shows newest jobs first', async () => {
    await open('/ridloncmr');
    const names = [...page.querySelectorAll('app-resume-card')].map(
      (card) => card.querySelector('.role > a, .role > span')?.textContent,
    );
    expect(names[0]).toBe('CallRevu');
    expect(names).toContain('Minnesota State University Moorhead');
    expect(names.at(-1)).toBe('Walker Pilot Independent'); // community comes after work
  });
});
