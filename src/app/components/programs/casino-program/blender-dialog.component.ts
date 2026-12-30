import { Component, computed, inject, signal } from '@angular/core';
import { Action } from '../casino/casino-rules';
import { CasinoDialogComponent, Choice } from './casino-dialog.component';
import { CasinoRunService } from './casino-run.service';
import { BLENDER_EMPTY } from './flavor';
import { describeSnack } from './item-choices';
import { PerkId, PERKS, Tier, TIERS, usesLeft } from './perks';
import { blendedTier } from './trades';
import { copies, TRINKETS } from './trinkets';

const TIER_IDS = Object.keys(TIERS) as Tier[];

/** Puts two snacks in the Blender. */
@Component({
  selector: 'app-blender-dialog',
  imports: [CasinoDialogComponent],
  template: `
    <app-casino-dialog heading="Blender" [choices]="choices()" [actions]="actions()">
      @if (result(); as result) {
        <p role="status">
          It screams for a while. Out comes: <b [style.color]="result.color">{{ result.name }}</b> ({{ result.tier }}).
        </p>
        <p>{{ result.effect }}</p>
      } @else {
        <p>{{ effect }}</p>
        @if (canBlend()) {
          <p role="status">
            In: {{ names() || 'nothing yet' }}<br />
            Out:
            @if (into(); as tier) {
              something <b [style.color]="tier.color">{{ tier.name }}</b>
            } @else {
              {{ picked().length ? 'nothing it can make' : 'that depends' }}
            }
          </p>
        } @else {
          <p>{{ empty }}</p>
        }
      }
    </app-casino-dialog>
  `,
  styleUrl: './dialog-body.scss',
})
export class BlenderDialogComponent {
  private readonly casino = inject(CasinoRunService);

  protected readonly effect = TRINKETS.blender.effect;
  protected readonly empty = BLENDER_EMPTY;
  protected readonly picked = signal<readonly PerkId[]>([]);
  private readonly got = signal<PerkId | undefined>(undefined);

  private readonly perks = computed(() => {
    const perks = this.casino.run()?.perks ?? [];
    return [...perks].sort((a, b) => TIER_IDS.indexOf(PERKS[a.id].tier) - TIER_IDS.indexOf(PERKS[b.id].tier));
  });
  /** Whether there are any two that go together. */
  protected readonly canBlend = computed(() => this.perks().some(({ id }) => this.hasPair(PERKS[id].tier)));
  private readonly tier = computed((): Tier | undefined => {
    const [first] = this.picked();
    return first && PERKS[first].tier;
  });
  protected readonly into = computed(() => {
    const tier = this.tier();
    const into = tier && blendedTier(this.casino.run()!, tier, this.picked());
    return into && TIERS[into];
  });
  protected readonly names = computed(() =>
    this.picked()
      .map((id) => PERKS[id].name)
      .join(' + '),
  );
  protected readonly result = computed(() => {
    const id = this.got();
    const perk = this.casino.run()?.perks.find((perk) => perk.id === id);
    if (!perk) return undefined;
    const { name, tier } = PERKS[perk.id];
    return { name, tier: TIERS[tier].name, color: TIERS[tier].color, effect: describeSnack(this.casino.run()!, perk) };
  });
  private readonly waistbands = computed(() => copies(this.casino.run()!, 'waistband'));

  protected readonly choices = computed((): Choice[] => {
    if (this.got()) return [];
    const picked = this.picked();
    return this.perks().map((perk) => {
      const { name, tier } = PERKS[perk.id];
      const { left } = usesLeft(perk, this.waistbands());
      const isPicked = picked.includes(perk.id);
      const fits = picked.length < 2 && this.hasPair(tier) && (!this.tier() || this.tier() === tier);
      return {
        id: perk.id,
        label: left ? `${name} x${left}` : name,
        color: TIERS[tier].color,
        group: TIERS[tier].name,
        groupColor: TIERS[tier].color,
        isPicked,
        disabled: !isPicked && !fits,
        run: () => this.toggle(perk.id),
      };
    });
  });
  protected readonly actions = computed((): Action[] => {
    const close = () => this.casino.closeDialog();
    if (this.got()) return [{ key: 'enter', label: 'OK', run: close }];
    return [
      {
        key: 'enter',
        label: 'Blend',
        disabled: this.picked().length < 2 || !this.into(),
        run: () => this.got.set(this.casino.blend(this.picked())),
      },
      { key: 'escape', label: 'Never mind', run: close },
    ];
  });

  private hasPair(tier: Tier): boolean {
    return tier !== 'legendary' && this.perks().filter(({ id }) => PERKS[id].tier === tier).length > 1;
  }

  private toggle(id: PerkId): void {
    this.picked.update((picked) =>
      picked.includes(id) ? picked.filter((other) => other !== id) : [...picked, id],
    );
  }
}
