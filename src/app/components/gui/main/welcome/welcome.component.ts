import { Component, computed, inject } from '@angular/core';
import { ContentService } from '../../../../core/services/content.service';
import { CardComponent } from '../../../../design-system/card/card.component';
import { PageHeaderComponent } from '../../../../design-system/page-header/page-header.component';
import { ArticlePreviewComponent } from '../../layout/article-preview/article-preview.component';
import { ResumeCardComponent } from '../../layout/resume-card/resume-card.component';

@Component({
  selector: 'app-welcome',
  imports: [ArticlePreviewComponent, CardComponent, PageHeaderComponent, ResumeCardComponent],
  templateUrl: './welcome.component.html',
  styleUrl: './welcome.component.scss',
})
export class WelcomeComponent {
  private readonly contentService = inject(ContentService);

  protected readonly introduction = computed(() => this.contentService.content()?.intro ?? '');
  protected readonly jobs = computed(() => this.contentService.content()?.jobs ?? []);
  protected readonly community = computed(() => this.contentService.content()?.community ?? []);

  // Rolled once per visit so the featured story doesn't change while you're on the page
  private readonly storyRoll = Math.random();
  protected readonly featuredStory = computed(() => {
    const stories = this.contentService.content()?.stories.filter(({ featured }) => featured) ?? [];
    return stories.at(Math.floor(this.storyRoll * stories.length));
  });
}
