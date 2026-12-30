import { Component, computed, input } from '@angular/core';
import { CasinoPerksComponent, perkLabel, slotsPerRow } from './casino-perks.component';
import { ActivePerk } from './casino-seat';

/**
 * Your snacks in even columns, with the empty spots. The text shrinks to fit the nearest container, less
 * whatever the parent sets as `--beside`.
 */
@Component({
  selector: 'app-casino-tray',
  imports: [CasinoPerksComponent],
  template: `<app-casino-perks [slots]="slots()" [perks]="perks()" />`,
  styleUrl: './casino-tray.component.scss',
  host: {
    '[class.two-rows]': 'perRow() === 2 && slots() > 2',
    '[class.three-wide]': 'perRow() === 3 && slots() > 3',
    '[style.--length]': 'length()',
  },
})
export class CasinoTrayComponent {
  readonly perks = input.required<readonly ActivePerk[]>();
  readonly slots = input.required<number>();
  protected readonly perRow = computed(() => slotsPerRow(this.slots()));
  /** How many characters a row takes, with columns as wide as the longest one. */
  protected readonly length = computed(() => {
    const longest = Math.max(0, ...this.perks().map((perk) => perkLabel(perk).length));
    return this.perRow() * longest + (this.perRow() - 1) * ' | '.length;
  });
}
