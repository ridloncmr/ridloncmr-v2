import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FileNode } from '../../../../core/models/file-node.model';
import { ContentService } from '../../../../core/services/content.service';
import { BaseFileComponent } from '../base-file.component';
import { ArticleCardComponent } from '../../layout/article-card/article-card.component';

@Component({
  selector: 'app-projects',
  imports: [ArticleCardComponent],
  templateUrl: './projects.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './projects.component.scss'
})
export class ProjectsComponent extends BaseFileComponent implements OnInit {
  activeTab: string = '';

  constructor(contentService: ContentService) {
    super(contentService);
  }

  getId(): string {
    return 'projects';
  }

  override async ngOnInit(): Promise<void> {
    super.ngOnInit();
    if (this.directories.length > 0) {
      this.activeTab = this.directories[0].id;
    }
  }

  setActiveTab(tabId: string) {
    this.activeTab = tabId;
  }

  getCurrentFiles(): FileNode[] {
    const activeDirectory = this.directories.find(dir => dir.id === this.activeTab);
    return activeDirectory?.children || [];
  }
}
