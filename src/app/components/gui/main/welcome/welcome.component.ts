import { Component, computed, inject } from '@angular/core';
import { ContentService } from '../../../../core/services/content.service';
import { ArticleCardComponent } from '../../layout/article-card/article-card.component';
import { ArticlePreviewComponent } from '../../layout/article-preview/article-preview.component';

@Component({
  selector: 'app-welcome',
  imports: [ArticlePreviewComponent, ArticleCardComponent],
  templateUrl: './welcome.component.html',
  styleUrl: './welcome.component.scss',
})
export class WelcomeComponent {
  private readonly contentService = inject(ContentService);

  protected readonly introduction = computed(() =>
    this.contentService.getFileNodeById('introduction'),
  );

  // Stored oldest first, shown newest first
  protected readonly experience = computed(() => {
    const jobs = this.contentService.getFileNodeById('experience')?.children ?? [];
    return this.contentService.getAllDirectoryNodes(jobs, true).reverse();
  });

  // Rolled once per visit so the featured story doesn't change while you're on the page
  private readonly storyRoll = Math.random();
  protected readonly featuredStory = computed(() => {
    const folder = this.contentService.getFileNodeById('stories')?.children ?? [];
    const stories = this.contentService.getAllFileNodes(folder, true);
    return stories.at(Math.floor(this.storyRoll * stories.length));
  });
}
