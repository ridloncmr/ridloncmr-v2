import { Component, computed, input, model } from '@angular/core';
import { TITLE_IDS, TitleId, TITLES } from './titles';

/** Who to play as, and what each one does. */
@Component({
  selector: 'app-casino-title-picker',
  template: `
    <fieldset>
      <legend>And what’s your deal?</legend>
      <div class="options">
        @for (option of options(); track option.id) {
          <label class="role" [class.chosen]="title() === option.id">
            <input
              type="radio"
              name="role"
              [value]="option.id ?? ''"
              [checked]="title() === option.id"
              (change)="title.set(option.id)"
            />
            <span>
              <b>{{ option.name }}</b>
              <span class="effect">{{ option.effect }}</span>
            </span>
          </label>
        }
      </div>
    </fieldset>
    @if (unlocked().length < count) {
      <p>
        You’ve earned {{ unlocked().length }} of {{ count }} titles. Each one changes how a night goes. See Titles for
        how to get the rest.
      </p>
    }
  `,
  styleUrl: './casino-title-picker.component.scss',
})
export class CasinoTitlePickerComponent {
  readonly unlocked = input.required<readonly TitleId[]>();
  /** The one you picked, or nothing for nobody. */
  readonly title = model<TitleId>();

  protected readonly count = TITLE_IDS.length;
  protected readonly options = computed((): { id?: TitleId; name: string; effect: string }[] => [
    { name: 'Nobody', effect: 'Standard rules.' },
    ...TITLE_IDS.filter((id) => this.unlocked().includes(id)).map((id) => {
      const { name, effect } = TITLES[id];
      return { id, name: `The ${name}`, effect };
    }),
  ]);
}
