import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ContentService } from '../../../../core/services/content.service';
import { BaseFileComponent } from '../base-file.component';
import { ArticleCardComponent } from "../../layout/article-card/article-card.component";


@Component({
  selector: 'app-contact',
  imports: [ArticleCardComponent],
  templateUrl: './contact.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './contact.component.scss'
})
export class ContactComponent extends BaseFileComponent implements OnInit {
  activeTab: string = '';

  constructor(contentService: ContentService) {
    super(contentService);
  }

  getId(): string {
    return 'contact'; // Matches the ID in CONTENT_DATA
  }
}
