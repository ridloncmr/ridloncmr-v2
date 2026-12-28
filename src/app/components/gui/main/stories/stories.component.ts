import { Component, computed, inject, signal } from '@angular/core';
import { FileNode } from '../../../../core/models/file-node.model';
import { ContentService } from '../../../../core/services/content.service';
import { ArticlePreviewComponent } from '../../layout/article-preview/article-preview.component';
import { CardComponent } from '../../layout/card/card.component';
import { TabComponent } from '../../layout/tab/tab.component';

const HOME_TAB = 'home';

@Component({
  selector: 'app-stories',
  imports: [TabComponent, CardComponent, ArticlePreviewComponent],
  templateUrl: './stories.component.html',
  styleUrl: './stories.component.scss',
})
export class StoriesComponent {
  private readonly contentService = inject(ContentService);

  // Stories outside any folder go under Home, then there is one tab per folder
  protected readonly directories = computed(() => {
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

  protected readonly activeTab = signal(HOME_TAB);
  protected readonly currentFiles = computed(
    () => this.directories().find((dir) => dir.id === this.activeTab())?.children ?? [],
  );
}
