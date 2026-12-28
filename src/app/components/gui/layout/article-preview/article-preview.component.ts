import { SlicePipe } from '@angular/common';
import { Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { FileNode } from '../../../../core/models/file-node.model';

@Component({
  selector: 'app-article-preview',
  imports: [SlicePipe],
  templateUrl: './article-preview.component.html',
  styleUrl: './article-preview.component.scss',
})
export class ArticlePreviewComponent {
  private readonly router = inject(Router);

  readonly article = input<FileNode>();

  protected readMore(): void {
    const article = this.article();
    if (article) this.router.navigate(['/article', article.id]);
  }
}
