import { Component, computed, inject, signal } from '@angular/core';
import { ContentService } from '../../../../core/services/content.service';
import { CardComponent } from '../../../../design-system/card/card.component';
import { PageHeaderComponent } from '../../../../design-system/page-header/page-header.component';
import { TabItem, TabsComponent } from '../../../../design-system/tabs/tabs.component';
import { ArticlePreviewComponent } from '../../layout/article-preview/article-preview.component';

const HOME_TAB = 'home';

@Component({
  selector: 'app-stories',
  imports: [TabsComponent, CardComponent, ArticlePreviewComponent, PageHeaderComponent],
  templateUrl: './stories.component.html',
  styleUrl: './stories.component.scss',
})
export class StoriesComponent {
  private readonly contentService = inject(ContentService);
  private readonly stories = computed(() => this.contentService.content()?.stories ?? []);

  // Stories outside any folder go under Home, then there is one tab per folder
  protected readonly tabs = computed<TabItem[]>(() => {
    const folders = this.stories().flatMap(({ folder }) => folder ?? []);
    return [
      { id: HOME_TAB, label: 'Home' },
      ...[...new Set(folders)].map((folder) => ({ id: folder, label: folder })),
    ];
  });
  protected readonly activeTab = signal(HOME_TAB);
  protected readonly currentStories = computed(() =>
    this.stories().filter(({ folder }) => (folder ?? HOME_TAB) === this.activeTab()),
  );
}
