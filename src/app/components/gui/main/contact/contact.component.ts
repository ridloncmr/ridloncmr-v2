import { Component, computed, inject } from '@angular/core';
import { ContentService } from '../../../../core/services/content.service';
import { PageHeaderComponent } from '../../../../design-system/page-header/page-header.component';
import { ProjectCardComponent } from '../../layout/project-card/project-card.component';

@Component({
  selector: 'app-contact',
  imports: [PageHeaderComponent, ProjectCardComponent],
  templateUrl: './contact.component.html',
  styleUrl: './contact.component.scss',
})
export class ContactComponent {
  private readonly contentService = inject(ContentService);

  protected readonly cards = computed(
    () => this.contentService.content()?.contacts ?? [],
  );
}
