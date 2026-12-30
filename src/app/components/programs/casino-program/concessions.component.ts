import { DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { buttonText } from '../casino/casino-rules';
import { canRestock, closedFor, pick, priceOf, restockPrice, traySize, whyNot } from './casino-run';
import { CasinoRunService } from './casino-run.service';
import { POCKETS_EMPTY, STAND_GREETINGS } from './flavor';
import { describeSnack } from './item-choices';
import { newPerk, PERKS, TIERS, usesLeft } from './perks';
import { removePrice, sellPrice, whyNotRemove } from './trades';
import { describeTrinket } from './trinket-status';
import { copies, isCursed, TRINKET_SLOTS } from './trinkets';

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
  protected readonly closed = computed(() => closedFor(this.casino.run()!));
  private readonly waistbands = computed(() => copies(this.casino.run()!, 'waistband'));
  protected readonly trinketSlots = TRINKET_SLOTS;
  protected readonly pocketsEmpty = POCKETS_EMPTY;
  /** What the trinket counter does for you. It stays open, whoever you are. */
  protected readonly pockets = computed(() => {
    const run = this.casino.run()!;
    return run.trinkets.map((id) => {
      const [verb, price] = isCursed(id) ? ['Remove', removePrice(run)] : ['Sell', sellPrice(run)];
      return {
        ...describeTrinket(run, id),
        id,
        isCursed: isCursed(id),
        problem: whyNotRemove(run, id),
        button: `${verb} for ${price.toLocaleString('en-US')}`,
      };
    });
  });
  protected readonly traySize = computed(() => traySize(this.casino.run()!));
  protected readonly items = computed(() => {
    const run = this.casino.run()!;
    return run.stock.map(({ id, isSold }, index) => ({
      ...describe(id),
      id,
      isSold,
      pitch: PERKS[id].pitch,
      effect: describeSnack(run, newPerk(id, run.peak)),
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
      left: usesLeft(perk, this.waistbands()).left,
      effect: describeSnack(this.casino.run()!, perk),
    })),
  );
  protected readonly restockPrice = computed(() => restockPrice(this.casino.run()!));
  protected readonly canRestock = computed(() => canRestock(this.casino.run()!));

  protected handleKey(event: KeyboardEvent): void {
    if (this.casino.dialog()) return;
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^[1-3]$/.test(event.key)) this.casino.buy(Number(event.key) - 1);
    else if (event.key.toLowerCase() === 'r') this.casino.restock();
  }
}

function describe(id: keyof typeof PERKS) {
  const { name, tier } = PERKS[id];
  return { name, tier, tierName: TIERS[tier].name, color: TIERS[tier].color };
}
