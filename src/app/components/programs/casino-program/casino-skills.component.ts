import { Component, computed, input } from '@angular/core';
import { Run } from './casino-run';
import { describeSkill } from './skill-status';
import { MOST_POINTS, pointsIn, rankOf, SKILLS, skillsIn, TREE_IDS, TREES } from './skills';

/** All three trees, with what you have of each. Only for looking. */
@Component({
  selector: 'app-casino-skills',
  template: `
    @if (spent()) {
      <p>You’ve spent {{ spent() }} of {{ mostPoints }} points tonight. They’re gone in the morning. So are you.</p>
    } @else {
      <p>You don’t have any skills. You came in with none, too, but now it’s official.</p>
    }
    <div class="trees">
      @for (tree of trees(); track tree.id) {
        <section [style.--tree]="tree.color">
          <h3>{{ tree.name }} ({{ tree.points }})</h3>
          <ul>
            @for (skill of tree.skills; track skill.name) {
              <li [class.owned]="skill.rank">
                <b>{{ skill.rank ? '[x]' : '[ ]' }} {{ skill.name }} {{ skill.rank }}/{{ skill.ranks }}</b>
                <div>{{ skill.text }} {{ skill.note }}</div>
              </li>
            }
          </ul>
        </section>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    p {
      margin: 0 0 var(--space-2);
    }

    .trees {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(26ch, 100%), 1fr));
      gap: var(--space-2) 3ch;
      font-size: var(--text-sm);
    }

    h3 {
      margin: 0 0 var(--space-1);
      color: var(--tree);
      font: inherit;
      font-weight: var(--weight-bold);
    }

    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      margin-bottom: var(--space-1);
      color: var(--color-text-subtle);
    }

    .owned {
      color: var(--color-text-muted);

      b {
        color: var(--tree);
      }
    }
  `,
})
export class CasinoSkillsComponent {
  readonly run = input.required<Run>();

  protected readonly mostPoints = MOST_POINTS;
  protected readonly spent = computed(() => pointsIn(this.run()));
  protected readonly trees = computed(() => {
    const run = this.run();
    return TREE_IDS.map((id) => ({
      id,
      ...TREES[id],
      points: pointsIn(run, id),
      skills: skillsIn(id).map((skill) => {
        const { name, ranks, effect } = SKILLS[skill];
        const rank = rankOf(run, skill);
        return { name, ranks, rank, text: effect(rank || 1), note: rank ? describeSkill(run, skill).note : '' };
      }),
    }));
  });
}
