import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Action } from '../casino/casino-rules';
import { CasinoConfettiComponent } from './casino-confetti.component';
import { CasinoDialogComponent } from './casino-dialog.component';
import { CasinoRunService } from './casino-run.service';
import {
  isBig,
  isHalfPrice,
  MOST_POINTS,
  pointPrice,
  pointsIn,
  pointsToOpen,
  rankOf,
  ROW_POINTS,
  SkillId,
  SKILLS,
  skillsIn,
  TREE_IDS,
  TreeId,
  TREES,
  whyNotSkill,
} from './skills';

type State = 'locked' | 'open' | 'started' | 'maxed';

/** One display in the gift shop. Picking a skill says what it does, and buying it is a second step. */
@Component({
  selector: 'app-skill-tree-dialog',
  imports: [CasinoConfettiComponent, CasinoDialogComponent],
  template: `
    <app-casino-dialog #frame [heading]="info().name" [actions]="actions()" [keys]="keys()">
      @if (celebrated()) {
        <app-casino-confetti />
      }
      <div class="turns">
        @for (turn of turns(); track turn.key) {
          <button type="button" class="turn" (click)="frame.click($event, turn.run)">{{ turn.label }}</button>
        }
      </div>
      <div class="counts">
        <span>Points: <b>{{ spent() }}</b> of {{ mostPoints }}</span>
        <span>In here: <b>{{ inHere() }}</b></span>
        <span>Next: <b>{{ price() }}</b>{{ isHalf() ? ' (half price)' : '' }}</span>
        <span>Bankroll: <b>{{ chips() }}</b></span>
      </div>
      <div class="tree" [style.--tree]="info().color">
        @for (row of rows(); track $index) {
          <div class="shelf" [class.glass]="row.isBig" [class.shut]="row.missing">
            @if (row.missing) {
              <div class="lock">locked: {{ row.missing }} more</div>
            } @else if (row.isBig) {
              <div class="lock">the case is open</div>
            }
            @for (skill of row.skills; track skill.id) {
              <button
                type="button"
                [class]="'skill ' + skill.state"
                [class.picked]="skill.id === picked()"
                [attr.aria-pressed]="skill.id === picked()"
                (click)="frame.click($event, () => picked.set(skill.id))"
              >
                <span class="name">[{{ skill.key }}] {{ skill.name }}</span>
                <span>{{ skill.rank }}/{{ skill.ranks }}{{ skill.mark }}</span>
              </button>
            }
          </div>
        }
      </div>
      <div class="about" role="status">
        @if (about(); as skill) {
          <p><b [style.color]="info().color">{{ skill.name }} {{ skill.rank }}/{{ skill.ranks }}.</b> {{ skill.text }}</p>
          <p class="pitch">{{ skill.pitch }}</p>
          @if (skill.problem) {
            <p class="problem">{{ skill.problem }}</p>
          }
        } @else {
          <p>{{ info().pitch }}</p>
          <p class="pitch">Pick one to read the label. All sales are final.</p>
        }
      </div>
    </app-casino-dialog>
  `,
  styleUrls: ['./dialog-body.scss', './skill-tree-dialog.component.scss'],
})
export class SkillTreeDialogComponent {
  readonly opened = input.required<TreeId>();
  private readonly casino = inject(CasinoRunService);

  protected readonly mostPoints = MOST_POINTS;
  private readonly run = computed(() => this.casino.run()!);
  /** You can go from one to the next without leaving. */
  private readonly tree = linkedSignal(() => this.opened());
  protected readonly info = computed(() => TREES[this.tree()]);
  /** Nothing at first, so Enter can't buy what you haven't looked at. */
  protected readonly picked = signal<SkillId | undefined>(undefined);
  /** You just bought a big one. */
  protected readonly celebrated = signal(false);

  protected readonly spent = computed(() => pointsIn(this.run()));
  protected readonly inHere = computed(() => pointsIn(this.run(), this.tree()));
  protected readonly isHalf = computed(() => isHalfPrice(this.run(), this.tree()));
  protected readonly chips = computed(() => this.run().chips.toLocaleString('en-US'));
  protected readonly price = computed(() => {
    const isDone = this.spent() >= MOST_POINTS;
    return isDone ? '-' : pointPrice(this.run(), this.tree()).toLocaleString('en-US');
  });

  protected readonly rows = computed(() => {
    const run = this.run();
    const all = skillsIn(this.tree());
    return ROW_POINTS.map((_, row) => {
      const ids = all.filter((id) => SKILLS[id].row === row);
      return {
        isBig: isBig(ids[0]),
        missing: pointsToOpen(run, ids[0]),
        skills: ids.map((id) => {
          const { name, ranks } = SKILLS[id];
          const rank = rankOf(run, id);
          const state: State = pointsToOpen(run, id)
            ? 'locked'
            : rank >= ranks
              ? 'maxed'
              : rank
                ? 'started'
                : 'open';
          const mark = state === 'maxed' ? ' max' : '';
          return { id, key: all.indexOf(id) + 1, name, rank, ranks, state, mark };
        }),
      };
    });
  });
  protected readonly about = computed(() => {
    const id = this.picked();
    if (!id) return undefined;
    const { name, ranks, effect, amount, pitch } = SKILLS[id];
    const rank = rankOf(this.run(), id);
    const next = rank && rank < ranks ? ` Next: ${amount!(rank + 1)}.` : '';
    return { name, rank, ranks, text: effect(rank || 1) + next, pitch, problem: whyNotSkill(this.run(), id) };
  });

  /** To the trees on both sides of this one. */
  protected readonly turns = computed((): Action[] => {
    const at = TREE_IDS.indexOf(this.tree());
    const treeAt = (i: number) => TREE_IDS[(i + TREE_IDS.length) % TREE_IDS.length];
    const [before, after] = [treeAt(at - 1), treeAt(at + 1)];
    return [
      { key: 'arrowleft', label: `[<] ${TREES[before].name}`, run: () => this.turnTo(before) },
      { key: 'arrowright', label: `${TREES[after].name} [>]`, run: () => this.turnTo(after) },
    ];
  });
  protected readonly keys = computed((): Action[] => [
    ...this.turns(),
    ...skillsIn(this.tree()).map((id, i) => ({
      key: String(i + 1),
      label: SKILLS[id].name,
      run: () => this.picked.set(id),
    })),
  ]);
  protected readonly actions = computed((): Action[] => {
    const id = this.picked();
    return [
      {
        key: 'enter',
        label: `Buy for ${this.price()}`,
        disabled: !id || !!whyNotSkill(this.run(), id),
        run: () => this.buy(id!),
      },
      { key: 'escape', label: 'Back', run: () => this.casino.closeDialog() },
    ];
  });

  private buy(id: SkillId): void {
    if (this.casino.buySkill(id) && isBig(id)) this.celebrated.set(true);
  }

  private turnTo(tree: TreeId): void {
    this.tree.set(tree);
    this.picked.set(undefined);
    this.celebrated.set(false);
  }
}
