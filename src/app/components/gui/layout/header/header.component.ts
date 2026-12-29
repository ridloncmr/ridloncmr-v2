import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ContentService } from '../../../../core/services/content.service';
import { ThemeToggleComponent } from '../../../../design-system/theme-toggle/theme-toggle.component';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, ThemeToggleComponent],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
  // Dark in both themes: the green pattern is too busy at this size
  host: { 'data-theme': 'dark' },
})
export class HeaderComponent {
  private readonly contentService = inject(ContentService);

  // Each top-level folder is a page. The logo links to ridloncmr, and the design system isn't
  // content, so it's added by hand.
  protected readonly links = computed(() => [
    ...this.contentService
      .fileSystem()
      .filter(({ id, type }) => type === 'directory' && id !== 'ridloncmr')
      .map(({ id, fileName }) => ({ path: `/${id}`, label: fileName })),
    { path: '/design-system', label: 'Design' },
  ]);
}
