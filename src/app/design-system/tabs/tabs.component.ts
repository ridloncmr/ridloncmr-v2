import { Component, input, model } from '@angular/core';

export interface TabItem {
  id: string;
  label: string;
}

/** A row of tab buttons. The parent shows the content for `activeTab`. */
@Component({
  selector: 'app-tabs',
  templateUrl: './tabs.component.html',
  styleUrl: './tabs.component.scss',
})
export class TabsComponent {
  readonly tabs = input.required<readonly TabItem[]>();
  readonly activeTab = model.required<string>();
}
