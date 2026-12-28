import { Component, computed, inject, input } from '@angular/core';
import { Project } from '../../../../core/models/content.model';
import { ThemeService } from '../../../../core/services/theme.service';
import { CardComponent } from '../../../../design-system/card/card.component';

/** A project or contact: logo, name and an optional description. */
@Component({
  selector: 'app-project-card',
  imports: [CardComponent],
  templateUrl: './project-card.component.html',
  styleUrl: './project-card.component.scss',
})
export class ProjectCardComponent {
  readonly project = input.required<Project>();

  private readonly theme = inject(ThemeService).theme;
  protected readonly logo = computed(() => {
    const { logo, logoLight } = this.project();
    return this.theme() === 'light' ? (logoLight ?? logo) : logo;
  });
}
