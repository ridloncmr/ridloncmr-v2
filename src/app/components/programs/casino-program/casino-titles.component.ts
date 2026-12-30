import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { Career, TITLE_IDS, TITLES } from './titles';

/** Every title there is and what it takes, a line each. Opening one says what it does. */
@Component({
  selector: 'app-casino-titles',
  imports: [DecimalPipe],
  template: `
    <p>You have {{ career().titles.length }} of {{ titles().length }}. Click one to see what it does.</p>
    <ul>
      @for (title of titles(); track title.id) {
        <li [class.earned]="title.isEarned">
          <!-- The shared name closes the last one you opened -->
          <details name="casino-title">
            <summary>
              <b>{{ title.isEarned ? '[x]' : '[ ]' }} {{ title.name }}</b>
              <span>
                {{ title.goal }}
                @if (!title.isEarned && title.count; as count) {
                  <span class="count">({{ count[0] | number }}/{{ count[1] | number }})</span>
                }
              </span>
            </summary>
            <div class="effect">{{ title.effect }}</div>
          </details>
        </li>
      }
    </ul>
  `,
  styleUrl: './casino-titles.component.scss',
})
export class CasinoTitlesComponent {
  readonly career = input.required<Career>();

  protected readonly titles = computed(() => {
    const career = this.career();
    return TITLE_IDS.map((id) => {
      const { name, goal, effect, progress } = TITLES[id];
      return { id, name, goal, effect, isEarned: career.titles.includes(id), count: progress?.(career) };
    });
  });
}
