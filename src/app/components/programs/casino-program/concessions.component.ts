import { DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { buttonText } from '../casino/casino-rules';
import { canRestock, pick, priceOf, restockPrice, rulesFor, traySize, whyNot } from './casino-run';
import { CasinoRunService } from './casino-run.service';
import { STAND_GREETINGS } from './flavor';
import { describePerk, newPerk, PERKS, TIERS } from './perks';

/** The snack stand: what's for sale until the hour is up, and what you're carrying. */
@Component({
  selector: 'app-concessions',
  imports: [DecimalPipe],
  templateUrl: './concessions.component.html',
  styleUrl: './concessions.component.scss',
  host: { '(document:keydown)': 'handleKey($event)' },
})
export class ConcessionsComponent {
  protected readonly casino = inject(CasinoRunService);

  protected readonly greeting = pick(STAND_GREETINGS);
  /** Why they won't sell you anything, if they won't. */
  protected readonly closed = computed(() => rulesFor(this.casino.run()!).closed);
  protected readonly traySize = computed(() => traySize(this.casino.run()!));
  protected readonly items = computed(() => {
    const run = this.casino.run()!;
    return run.stock.map(({ id, isSold }, index) => ({
      ...describe(id),
      id,
      isSold,
      pitch: PERKS[id].pitch,
      effect: describePerk(newPerk(id, run.peak)),
      problem: whyNot(run, index),
      button: buttonText({
        key: String(index + 1),
        label: `Buy for ${priceOf(run, id).toLocaleString('en-US')}`,
        run: () => {},
      }),
    }));
  });
  protected readonly tray = computed(() =>
    this.casino.run()!.perks.map((perk) => ({
      ...describe(perk.id),
      id: perk.id,
      left: perk.left,
      effect: describePerk(perk),
    })),
  );
  protected readonly restockPrice = computed(() => restockPrice(this.casino.run()!));
  protected readonly canRestock = computed(() => canRestock(this.casino.run()!));

  protected handleKey(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^[1-3]$/.test(event.key)) this.casino.buy(Number(event.key) - 1);
    else if (event.key.toLowerCase() === 'r') this.casino.restock();
  }
}

function describe(id: keyof typeof PERKS) {
  const { name, tier } = PERKS[id];
  return { name, tier, tierName: TIERS[tier].name, color: TIERS[tier].color };
}
