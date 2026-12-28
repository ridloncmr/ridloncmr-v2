import { Component, computed, inject } from '@angular/core';
import { ContentService } from '../../../../core/services/content.service';
import { PageHeaderComponent } from '../../../../design-system/page-header/page-header.component';
import { ArticleCardComponent } from '../../layout/article-card/article-card.component';

@Component({
  selector: 'app-projects',
  imports: [ArticleCardComponent, PageHeaderComponent],
  templateUrl: './projects.component.html',
  styleUrl: './projects.component.scss',
})
export class ProjectsComponent {
  private readonly contentService = inject(ContentService);

  protected readonly cards = computed(
    () => this.contentService.getFileNodeById('projects')?.children ?? [],
  );
}
