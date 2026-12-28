import { SlicePipe } from '@angular/common';
import { Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { Story } from '../../../../core/models/content.model';
import { ButtonComponent } from '../../../../design-system/button/button.component';
import { CardComponent } from '../../../../design-system/card/card.component';

@Component({
  selector: 'app-article-preview',
  imports: [ButtonComponent, CardComponent, SlicePipe],
  templateUrl: './article-preview.component.html',
  styleUrl: './article-preview.component.scss',
})
export class ArticlePreviewComponent {
  private readonly router = inject(Router);

  readonly story = input<Story>();

  protected readMore(): void {
    const story = this.story();
    if (story) this.router.navigate(['/article', story.id]);
  }
}
