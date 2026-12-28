import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy } from '@angular/core';
import { FileNode } from '../../../../core/models/file-node.model';

@Component({
  selector: 'app-tab',
  imports: [],
  templateUrl: './tab.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './tab.component.scss'
})
export class TabComponent {
  @Input() directories: FileNode[] = [];
  @Input() activeTab: string = "";
  @Output() tabChange = new EventEmitter<string>();

  selectTab(tabId: string) {
    this.tabChange.emit(tabId);
  }
}
