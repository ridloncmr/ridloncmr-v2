import { Component, signal } from '@angular/core';
import { Job, Project } from '../../../../core/models/content.model';
import { ButtonComponent } from '../../../../design-system/button/button.component';
import { CardComponent } from '../../../../design-system/card/card.component';
import { PageHeaderComponent } from '../../../../design-system/page-header/page-header.component';
import { TabItem, TabsComponent } from '../../../../design-system/tabs/tabs.component';
import { TagComponent } from '../../../../design-system/tag/tag.component';
import { TagsComponent } from '../../../../design-system/tags/tags.component';
import { ThemeToggleComponent } from '../../../../design-system/theme-toggle/theme-toggle.component';
import { ProjectCardComponent } from '../../layout/project-card/project-card.component';
import { ResumeCardComponent } from '../../layout/resume-card/resume-card.component';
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
    ButtonComponent,
    CardComponent,
    DocExampleComponent,
    PageHeaderComponent,
    ProjectCardComponent,
    ResumeCardComponent,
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
  protected readonly demoJob: Job = {
    id: 'demo',
    name: 'Sloth Co',
    titles: ['Head of Naps'],
    dates: 'Nov 2022 ~ Present',
    logo: 'assets/images/terminal.svg',
    tags: ['Leadership', 'Pillows', 'Hammocks', 'Blankets', 'Snacks', 'Silence'],
    sections: [{ file: 'Naps.txt', items: ['One', 'Two', 'Three', 'Four', 'Five', 'Six'] }],
    files: {},
  };
  protected readonly demoProject: Project = {
    id: 'demo',
    name: 'Terminal App',
    logo: 'assets/images/terminal.svg',
    text: 'Built from a file in content/projects.',
    files: {},
  };
}
