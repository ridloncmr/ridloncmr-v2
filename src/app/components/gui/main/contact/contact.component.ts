import { Component, computed, inject } from '@angular/core';
import { ContentService } from '../../../../core/services/content.service';
import { PageHeaderComponent } from '../../../../design-system/page-header/page-header.component';
import { ArticleCardComponent } from '../../layout/article-card/article-card.component';

@Component({
  selector: 'app-contact',
  imports: [ArticleCardComponent, PageHeaderComponent],
  templateUrl: './contact.component.html',
  styleUrl: './contact.component.scss',
})
export class ContactComponent {
  private readonly contentService = inject(ContentService);

  protected readonly cards = computed(
    () => this.contentService.getFileNodeById('contact')?.children ?? [],
  );
}
