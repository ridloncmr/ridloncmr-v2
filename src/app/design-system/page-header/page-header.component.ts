import { Component, input } from '@angular/core';

/** The plain band that opens a page, or a new part of one, above the artwork. */
@Component({
  selector: 'app-page-header',
  template: `
    @if (level() === 1) {
      <h1>{{ heading() }}</h1>
    } @else {
      <h2>{{ heading() }}</h2>
    }
    <ng-content />
  `,
  styleUrl: './page-header.component.scss',
})
export class PageHeaderComponent {
  readonly heading = input.required<string>();
  /** Use 2 for a band further down the page. */
  readonly level = input<1 | 2>(1);
}
