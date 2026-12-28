import { Component, input } from '@angular/core';

/** The plain band that opens a page, between the site header and the artwork. */
@Component({
  selector: 'app-page-header',
  template: `
    <h1>{{ heading() }}</h1>
    <ng-content />
  `,
  styleUrl: './page-header.component.scss',
})
export class PageHeaderComponent {
  readonly heading = input.required<string>();
}
