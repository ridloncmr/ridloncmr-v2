import { Component, input } from '@angular/core';
import { WallDoor } from './floor-map';

/** The light from behind a door in the wall, on the carpet in front of it. It goes under everything else. */
@Component({
  selector: 'app-door-light',
  template: `
    @for (spot of light(); track $index) {
      <span class="at" [style.--x]="spot.x" [style.--y]="spot.y" [style.--strength]="spot.strength">:</span>
    }
  `,
  styles: `
    :host {
      display: contents;
      --light: var(--color-success);
    }

    // Like everything else on the carpet, but only over the dots
    .at {
      position: absolute;
      top: calc(var(--y) * 1lh);
      left: calc(var(--x) * 1ch);
      background: var(--color-bg);
      color: color-mix(in srgb, var(--light) calc(75% * var(--strength)), var(--color-bg));
      pointer-events: none;
    }

    :host(.bright) .at {
      color: color-mix(in srgb, var(--light) calc(40% + 60% * var(--strength)), var(--color-bg));
      text-shadow: 0 0 0.5em var(--light);
    }

    :host(.cursed) {
      --light: var(--color-curse);
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class DoorLightComponent {
  readonly light = input.required<WallDoor['light']>();
}
