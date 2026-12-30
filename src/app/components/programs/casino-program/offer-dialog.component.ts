import { Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { Action } from '../casino/casino-rules';
import { CasinoDialogComponent, Choice } from './casino-dialog.component';
import { CasinoRunService, prizeName } from './casino-run.service';
import { Host, Offer } from './encounters';
import { ASK_PITCH, DEAL_PITCH, DRUNK_PITCH, BATHROOM_PITCH, KEPT, PIG_WARNING, RETURN_PITCH, SAL_PAUSE } from './flavor';
import { newPerk } from './perks';
import { snackChoice, trinketChoice } from './item-choices';
import { Item, needsRoom, Payment, Terms, whyNotTrade } from './trades';
import { freeSlots, normalTrinkets, TrinketId, trinketColor, TRINKETS } from './trinkets';

/** How long Sal thinks about it, in milliseconds. */
const SAL_TIME = 4000;

/** What you've settled on so far. */
interface Pick extends Payment {
  item?: TrinketId;
  /** You said yes, and there's more to decide. */
  isTaking?: boolean;
}

/** Someone on the floor with something for you. What you'd have to give up for it is a second step. */
@Component({
  selector: 'app-offer-dialog',
  imports: [CasinoDialogComponent],
  template: `
    <app-casino-dialog [heading]="heading()" [choices]="choices()" [actions]="actions()">
      @if (isThinking()) {
        <p role="status">{{ pause }}</p>
      } @else if (step() === 'offer') {
        <p>{{ pitch() }}</p>
        @if (prize(); as prize) {
          <p><b [style.color]="prize.color">{{ prize.name }}.</b> {{ prize.effect }}</p>
        }
        @if (cost(); as cost) {
          <p>{{ cost }}</p>
        }
        @if (problem(); as problem) {
          <p class="problem">{{ problem }}</p>
        }
        @if (hasPig()) {
          <p>{{ pigWarning }}</p>
        }
      } @else {
        <p role="status">{{ question() }}</p>
      }
    </app-casino-dialog>
  `,
  styleUrl: './dialog-body.scss',
})
export class OfferDialogComponent {
  readonly host = input.required<Host>();
  private readonly casino = inject(CasinoRunService);

  protected readonly pause = SAL_PAUSE;
  protected readonly pigWarning = PIG_WARNING;
  private readonly run = computed(() => this.casino.run()!);
  private readonly offer = computed((): Offer | undefined => this.casino.offers()[this.host()]);
  protected readonly picked = linkedSignal<Offer | undefined, Pick>({
    source: this.offer,
    computation: () => ({}),
  });
  protected readonly isThinking = signal(false);

  private readonly terms = computed((): Terms | undefined => {
    const offer = this.offer();
    if (!offer || offer.type === 'ask') return undefined;
    if (offer.type === 'deal') return offer;
    const id = this.picked().item ?? offer.items[0];
    const price = offer.type === 'drunk' ? offer.price : undefined;
    return { prize: { type: 'trinket', id }, price };
  });
  protected readonly problem = computed(() => {
    const terms = this.terms();
    return terms && whyNotTrade(this.run(), terms);
  });
  /** What's still missing before you can have it. */
  protected readonly step = computed((): 'offer' | 'give' | 'drop' => {
    const { isTaking, give, drop } = this.picked();
    const terms = this.terms();
    if (!isTaking || !terms || this.problem()) return 'offer';
    if (terms.gives && !give) return 'give';
    return needsRoom(this.run(), terms) && !drop ? 'drop' : 'offer';
  });

  protected readonly heading = computed(() => {
    const offer = this.offer();
    switch (offer?.type) {
      case 'drunk':
        return 'The Drunk';
      case 'bathroom':
        return 'The bathroom';
      case 'return':
        return 'Vince is back';
      case 'ask':
        return 'Vince wants a favor';
      default:
        return offer ? `${{ earl: 'Earl', barb: 'Barb', vince: 'Vince', sal: 'Slow-Roll Sal' }[offer.who]}’s prize` : '';
    }
  });
  protected readonly pitch = computed(() => {
    const offer = this.offer();
    if (offer?.type === 'deal') return DEAL_PITCH[offer.who];
    if (offer?.type === 'drunk') return DRUNK_PITCH;
    if (offer?.type === 'bathroom') return BATHROOM_PITCH;
    return offer?.type === 'return' ? RETURN_PITCH : ASK_PITCH;
  });
  /** For offers with only one thing in them. */
  protected readonly prize = computed(() => {
    const offer = this.offer();
    if (offer?.type === 'deal' && offer.prize.type === 'snack') {
      const choice = snackChoice(this.run(), newPerk(offer.prize.id, this.run().peak));
      return { name: prizeName(offer.prize), color: choice.color, effect: choice.detail };
    }
    const id =
      offer?.type === 'deal' && offer.prize.type === 'trinket'
        ? offer.prize.id
        : offer?.type === 'bathroom'
          ? offer.items[0]
          : undefined;
    if (!id) return undefined;
    const { name, effect, isCursed } = TRINKETS[id];
    return { name, color: trinketColor(id), effect: effect + (isCursed ? ' Cursed: it doesn’t come off.' : '') };
  });
  protected readonly cost = computed(() => {
    const terms = this.terms();
    if (terms?.price) return `The price is ${terms.price.toLocaleString('en-US')} chips.`;
    if (terms?.gives === 'snack') return 'The price is one of your snacks.';
    return terms?.gives ? 'The price is one of your trinkets. Not a cursed one.' : undefined;
  });
  protected readonly hasPig = computed(() => this.offer()?.type === 'ask' && this.run().pig > 0);
  protected readonly question = computed(() => {
    if (this.step() === 'give') return 'What do you hand over?';
    const { prize } = this.terms()!;
    return `You don’t have room for the ${prizeName(prize)}. What do you leave behind? It’ll be gone.`;
  });

  protected readonly choices = computed((): Choice[] => {
    const offer = this.offer();
    if (!offer || this.isThinking()) return [];
    const run = this.run();
    const step = this.step();
    if (step !== 'offer') {
      const { gives, prize } = this.terms()!;
      const { give } = this.picked();
      const add = (item: Item) => this.take({ ...this.picked(), [step]: item });
      if ((step === 'give' ? gives : prize.type) === 'snack') {
        return run.perks
          .filter(({ id }) => id !== give)
          .map((perk) => ({ ...snackChoice(run, perk), run: () => add(perk.id) }));
      }
      return normalTrinkets(run)
        .filter((id) => id !== give)
        .map((id) => ({ ...trinketChoice(id), run: () => add(id) }));
    }
    if (offer.type === 'ask') {
      return run.trinkets.map((id) => ({ ...trinketChoice(id), run: () => this.casino.lend(id) }));
    }
    if (offer.type !== 'drunk' && offer.type !== 'return') return [];
    return offer.items.map((id) => ({
      ...trinketChoice(id),
      disabled: !!this.problem(),
      run: () => this.take({ item: id, isTaking: true }),
    }));
  });
  protected readonly actions = computed((): Action[] => {
    const offer = this.offer();
    const actions: Action[] = [];
    if (offer?.type === 'bathroom' || (offer?.type === 'deal' && !this.isThinking())) {
      if (this.step() === 'offer') {
        actions.push({
          key: 'enter',
          label: offer.type === 'bathroom' ? 'Pick it up' : 'Deal',
          disabled: !!this.problem(),
          run: () => this.take({ item: offer.type === 'bathroom' ? offer.items[0] : undefined, isTaking: true }),
        });
      }
    }
    if (offer?.type === 'return' && (!freeSlots(this.run()) || offer.items.length < 2)) {
      actions.push({ key: 'n', label: offer.items.length > 1 && this.step() === 'offer' ? 'No, he can keep them' : 'No, he can keep it', run: () => this.leave(offer.items) });
    }
    if (this.step() !== 'offer') actions.push({ key: 'escape', label: 'Back', run: () => this.picked.set({}) });
    else actions.push({ key: 'escape', label: 'Not now', run: () => this.casino.closeDialog() });
    return actions;
  });

  constructor() {
    effect((onCleanup) => {
      if (this.host() !== 'sal' || !this.offer()) return;
      this.isThinking.set(true);
      const timer = setTimeout(() => this.isThinking.set(false), SAL_TIME);
      onCleanup(() => clearTimeout(timer));
    });
  }

  /** Goes through with it, unless there's more to give up first. */
  private take(picked: Pick): void {
    const offer = this.offer();
    this.picked.set(picked);
    if (!offer || offer.type === 'ask') return;
    if (!this.casino.takeOffer(offer, picked.item, picked)) return;
    // There might be another one of his to decide on
    if (this.offer()?.type === 'return') return;
    if (offer.type === 'return' && offer.items.length > 1) this.casino.say(KEPT);
    this.casino.closeDialog();
  }

  private leave(items: readonly TrinketId[]): void {
    const { item } = this.picked();
    this.casino.leaveReturn(item ?? (items.length === 1 ? items[0] : undefined));
    if (this.offer()?.type !== 'return') this.casino.closeDialog();
  }
}
