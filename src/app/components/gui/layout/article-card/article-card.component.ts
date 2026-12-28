import { Component, computed, input } from '@angular/core';
import { FileNode } from '../../../../core/models/file-node.model';
import { CardComponent } from '../../../../design-system/card/card.component';
import { TagsComponent } from '../../../../design-system/tags/tags.component';

@Component({
  selector: 'app-article-card',
  imports: [CardComponent, TagsComponent],
  templateUrl: './article-card.component.html',
  styleUrl: './article-card.component.scss',
})
export class ArticleCardComponent {
  readonly directory = input<FileNode>();

  // A lone file is shown as a card with one section and no header
  protected readonly isFile = computed(() => this.directory()?.type === 'file');
  private readonly nodes = computed(() => {
    const directory = this.directory();
    if (!directory) return [];
    return this.isFile() ? [directory] : (directory.children ?? []);
  });

  protected readonly title = computed(
    () => this.nodes().find((node) => node.id === 'title')?.content ?? '',
  );
  protected readonly subtitle = computed(
    () => this.nodes().find((node) => node.id === 'subtitle')?.content ?? '',
  );
  protected readonly imagePath = computed(
    () => this.nodes().find((node) => node.type === 'image')?.content,
  );
  protected readonly url = computed(() => this.nodes().find((node) => node.isUrl)?.content);
  protected readonly tags = computed(() => (this.isFile() ? [] : (this.directory()?.tags ?? [])));
  protected readonly bodySections = computed(() =>
    this.nodes()
      .filter(
        (node) =>
          node.id !== 'title' &&
          node.id !== 'subtitle' &&
          node.type !== 'image' &&
          (this.isFile() || !node.isUrl),
      )
      .map((node) => node.content ?? ''),
  );
}
