import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import contentData from '../../../assets/data/content-data.json';
import { FileNode, IFileNode } from '../../core/models/file-node.model';
import { ContentService } from '../../core/services/content.service';

describe('GUI pages', () => {
  let harness: RouterTestingHarness;
  let page: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding())],
    });
    const fileSystem = signal((contentData as IFileNode[]).map((node) => new FileNode(node)));
    Object.assign(TestBed.inject(ContentService), { fileSystem });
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

  it('switches story tabs', async () => {
    await open('/stories');
    const tab = [...page.querySelectorAll('app-tabs button')].find((button) =>
      button.textContent?.includes('GlitchVerse'),
    )!;
    await click(tab);
    expect(tab.classList).toContain('active');
    expect(page.querySelector('app-article-preview h3')?.textContent).toBe('I Glitched Out');
  });

  it('switches design system pages', async () => {
    await open('/design-system');
    expect(page.querySelectorAll('.preview')).toHaveLength(4);
    await click(page.querySelectorAll('app-tabs button')[1]);
    expect(page.querySelectorAll('app-doc-example').length).toBeGreaterThan(0);
  });

  it('shows newest jobs first, and expands long tag lists', async () => {
    await open('/ridloncmr');
    const names = [...page.querySelectorAll('.directory-title')].map((n) => n.textContent?.trim());
    expect(names[0]).toBe('CallRevu');
    expect(names.at(-1)).toBe('MSUM');

    const tags = page.querySelector('app-tags')!;
    expect(tags.querySelectorAll('app-tag')).toHaveLength(5);
    await click(tags.querySelector('.show-more'));
    expect(tags.querySelectorAll('app-tag').length).toBeGreaterThan(5);
    expect(tags.querySelector('.show-more')?.textContent?.trim()).toBe('Show less');
  });
});
