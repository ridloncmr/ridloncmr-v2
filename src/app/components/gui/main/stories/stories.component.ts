import { Component, computed, inject, signal } from '@angular/core';
import { FileNode } from '../../../../core/models/file-node.model';
import { ContentService } from '../../../../core/services/content.service';
import { CardComponent } from '../../../../design-system/card/card.component';
import { PageHeaderComponent } from '../../../../design-system/page-header/page-header.component';
import { TabsComponent } from '../../../../design-system/tabs/tabs.component';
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

  // Stories outside any folder go under Home, then there is one tab per folder
  private readonly directories = computed(() => {
    const stories = this.contentService.getFileNodeById('stories')?.children ?? [];
    return [
      new FileNode({
        id: HOME_TAB,
        fileName: 'Home',
        type: 'directory',
        children: this.contentService.getAllFileNodes(stories),
      }),
      ...this.contentService.getAllDirectoryNodes(stories),
    ];
  });

  protected readonly tabs = computed(() =>
    this.directories().map(({ id, fileName }) => ({ id, label: fileName })),
  );
  protected readonly activeTab = signal(HOME_TAB);
  protected readonly currentFiles = computed(
    () => this.directories().find((dir) => dir.id === this.activeTab())?.children ?? [],
  );
}
