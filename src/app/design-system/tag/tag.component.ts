import { Component, input } from '@angular/core';

@Component({
  selector: 'app-tag',
  template: '{{ tag() }}',
  styleUrl: './tag.component.scss',
  host: { '[style.--tag-color]': 'color()' },
})
export class TagComponent {
  readonly tag = input.required<string>();
  /** Any translucent color. The theme decides how strongly it shows. */
  readonly color = input('var(--color-highlight)');
}
