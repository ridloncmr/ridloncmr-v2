import { Location } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { ContentService } from '../../../../core/services/content.service';
import { ButtonComponent } from '../../../../design-system/button/button.component';
import { CardComponent } from '../../../../design-system/card/card.component';
import { PageHeaderComponent } from '../../../../design-system/page-header/page-header.component';

@Component({
  selector: 'app-article',
  imports: [ButtonComponent, CardComponent, PageHeaderComponent],
  templateUrl: './article.component.html',
  styleUrl: './article.component.scss',
})
export class ArticleComponent {
  private readonly contentService = inject(ContentService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly location = inject(Location);

  /** Bound from the `article/:articleId` route. */
  readonly articleId = input.required<string>();

  protected readonly story = computed(() =>
    this.contentService.content()?.stories.find(({ id }) => id === this.articleId()),
  );
  protected readonly trustedContent = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(this.story()?.text ?? ''),
  );

  protected goBack(): void {
    this.location.back();
  }
}
