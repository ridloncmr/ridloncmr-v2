import { Component, computed, inject } from '@angular/core';
import { ContentService } from '../../../../core/services/content.service';
import { PageHeaderComponent } from '../../../../design-system/page-header/page-header.component';
import { ProjectCardComponent } from '../../layout/project-card/project-card.component';

@Component({
  selector: 'app-projects',
  imports: [PageHeaderComponent, ProjectCardComponent],
  templateUrl: './projects.component.html',
  styleUrl: './projects.component.scss',
})
export class ProjectsComponent {
  private readonly contentService = inject(ContentService);

  // Projects without a section come first
  protected readonly sections = computed(() => {
    const projects = this.contentService.content()?.projects ?? [];
    const names = new Set([undefined, ...projects.map(({ section }) => section)]);
    return [...names].map((name) => ({
      name,
      projects: projects.filter(({ section }) => section === name),
    }));
  });
}
