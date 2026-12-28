import { Component, input, model } from '@angular/core';
import { FileNode } from '../../../../core/models/file-node.model';

@Component({
  selector: 'app-tab',
  templateUrl: './tab.component.html',
  styleUrl: './tab.component.scss',
})
export class TabComponent {
  readonly directories = input<FileNode[]>([]);
  readonly activeTab = model('');
}
