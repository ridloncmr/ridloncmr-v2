import { Component, input } from '@angular/core';
import { Project } from '../../../../core/models/content.model';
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
}
