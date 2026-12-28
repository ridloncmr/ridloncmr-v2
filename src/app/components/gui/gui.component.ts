import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FileNode } from '../../core/models/file-node.model';
import { ContentService } from '../../core/services/content.service';
import { HeaderComponent } from './layout/header/header.component';
import { FooterComponent } from "./layout/footer/footer.component";
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-gui',
  imports: [RouterModule, HeaderComponent, FooterComponent],
  templateUrl: './gui.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./gui.component.scss']
})
export class GuiComponent implements OnInit {
  fileSystem: FileNode[] = [];

  articles = [
    { title: 'Article 1', content: 'Lorem ipsum dolor sit amet...' },
    // { title: 'Article 2', content: 'Consectetur adipiscing elit...' },
    // { title: 'Article 3', content: 'Sed do eiusmod tempor incididunt...' }
  ];

  constructor(private contentService: ContentService) {}

  async ngOnInit() {
    this.fileSystem = await this.contentService.getFileSystem();
  }
}
