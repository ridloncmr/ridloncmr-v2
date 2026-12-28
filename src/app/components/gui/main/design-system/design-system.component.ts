import { Component, signal } from '@angular/core';
import { FileNode } from '../../../../core/models/file-node.model';
import { ButtonComponent } from '../../../../design-system/button/button.component';
import { CardComponent } from '../../../../design-system/card/card.component';
import { PageHeaderComponent } from '../../../../design-system/page-header/page-header.component';
import { TabItem, TabsComponent } from '../../../../design-system/tabs/tabs.component';
import { TagComponent } from '../../../../design-system/tag/tag.component';
import { TagsComponent } from '../../../../design-system/tags/tags.component';
import { ThemeToggleComponent } from '../../../../design-system/theme-toggle/theme-toggle.component';
import { ArticleCardComponent } from '../../layout/article-card/article-card.component';
import {
  BACKDROPS,
  BRAND_TOKENS,
  COLOR_TOKENS,
  RADIUS_TOKENS,
  SPACE_TOKENS,
  THEME_PREVIEWS,
  TYPE_TOKENS,
} from './design-tokens';
import { DocExampleComponent } from './doc-example.component';

@Component({
  selector: 'app-design-system',
  imports: [
    ArticleCardComponent,
    ButtonComponent,
    CardComponent,
    DocExampleComponent,
    PageHeaderComponent,
    TabsComponent,
    TagComponent,
    TagsComponent,
    ThemeToggleComponent,
  ],
  templateUrl: './design-system.component.html',
  styleUrl: './design-system.component.scss',
})
export class DesignSystemComponent {
  protected readonly brandColors = BRAND_TOKENS;
  protected readonly colors = COLOR_TOKENS;
  protected readonly typeScale = TYPE_TOKENS;
  protected readonly spaces = SPACE_TOKENS;
  protected readonly radii = RADIUS_TOKENS;
  protected readonly themePreviews = THEME_PREVIEWS;
  protected readonly backdrops = BACKDROPS;

  protected readonly pages: TabItem[] = [
    { id: 'foundations', label: 'Foundations' },
    { id: 'components', label: 'Components' },
    { id: 'terminal', label: 'Terminal' },
  ];
  protected readonly activePage = signal('foundations');

  protected readonly demoTabs: TabItem[] = [
    { id: 'one', label: 'Player one' },
    { id: 'two', label: 'Player two' },
  ];
  protected readonly demoTab = signal('one');
  protected readonly demoTags = ['Sloths', 'Keyboards', 'Hats', 'Controllers', 'Shades', 'Naps'];
  protected readonly demoArticle = new FileNode({
    id: 'demo',
    fileName: 'Terminal App',
    type: 'directory',
    tags: ['Angular', 'SCSS'],
    children: [
      { id: 'logo', fileName: '', type: 'image', content: 'assets/images/terminal.svg' },
      { id: 'title', fileName: '', type: 'file', content: 'Card title' },
      { id: 'subtitle', fileName: '', type: 'file', content: 'Card subtitle' },
      { id: 'body', fileName: '', type: 'file', content: 'Built from a folder in the content tree.' },
    ],
  });
}
