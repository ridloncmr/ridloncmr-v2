import { Component, input } from '@angular/core';

/** Styles a native `<button appButton>`. */
@Component({
  selector: 'button[appButton]',
  template: '<ng-content />',
  styleUrl: './button.component.scss',
  host: { '[attr.data-variant]': 'variant()' },
})
export class ButtonComponent {
  readonly variant = input<'primary' | 'outline' | 'link'>('primary');
}
