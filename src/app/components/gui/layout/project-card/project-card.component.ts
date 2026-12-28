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

  /**
   * Links or italic notes that end the text, one per line, are split off so they can sit at the
   * bottom of the card. A wide card keeps them in their column.
   */
  protected readonly text = computed(() => {
    const { text = '', wide } = this.project();
    const links = wide ? null : text.match(/\n\n(<[ai]\b[^\n]*(\n<[ai]\b[^\n]*)*)$/);
    return { body: text.slice(0, links?.index), links: links?.[1] };
  });

  /** A wide card gets a column for each paragraph that starts with a bold name. */
  protected readonly columns = computed(() => {
    const { body } = this.text();
    if (!body) return undefined;
    return this.project().wide ? body.split(/\n\n(?=<b>)/) : [body];
  });
}
