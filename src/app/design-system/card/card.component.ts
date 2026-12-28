import { Component, input } from '@angular/core';

@Component({
  selector: 'app-card',
  template: '<ng-content />',
  styleUrl: './card.component.scss',
  host: { '[attr.data-variant]': 'variant()' },
})
export class CardComponent {
  /** `panel` is see-through, for grouping other cards on top of a backdrop. */
  readonly variant = input<'solid' | 'panel'>('solid');
}
