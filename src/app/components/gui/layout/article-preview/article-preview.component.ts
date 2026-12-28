import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { FileNode } from '../../../../core/models/file-node.model';
import { CommonModule, SlicePipe } from '@angular/common';

@Component({
  selector: 'app-article-preview',
  imports: [CommonModule, SlicePipe],
  templateUrl: './article-preview.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './article-preview.component.scss'
})
export class ArticlePreviewComponent {
  @Input() article!: FileNode | undefined;

  constructor(private router: Router) {}

  readMore() {
    this.router.navigate(['/article', this.article?.id]);
  }
}
