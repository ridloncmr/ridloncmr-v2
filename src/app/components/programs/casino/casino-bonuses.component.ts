import { Component, input } from '@angular/core';
import { Bonus } from './casino-rules';

/** Explains a game's bonuses, under its pay table. */
@Component({
  selector: 'app-casino-bonuses',
  template: `
    <div class="heading">Bonuses</div>
    <dl>
      @for (bonus of bonuses(); track bonus.name) {
        <dt [style.color]="bonus.color">{{ bonus.name }}</dt>
        <dd>{{ bonus.text }}</dd>
      }
    </dl>
  `,
  styles: `
    :host {
      display: block;
      max-width: 38ch;
      margin-top: var(--space-4);
      white-space: normal;
    }

    .heading {
      color: var(--color-accent-alt);
    }

    .heading,
    dt {
      font-weight: var(--weight-bold);
    }

    dl {
      margin: 0;
    }

    dd {
      margin: 0 0 var(--space-2);
      font-size: var(--text-sm);
    }
  `,
})
export class CasinoBonusesComponent {
  readonly bonuses = input.required<Bonus[]>();
}
