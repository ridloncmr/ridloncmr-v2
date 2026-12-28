import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Job } from '../../../../core/models/content.model';
import { ThemeService } from '../../../../core/services/theme.service';
import { ButtonComponent } from '../../../../design-system/button/button.component';
import { CardComponent } from '../../../../design-system/card/card.component';
import { MAX_VISIBLE_TAGS, TagsComponent } from '../../../../design-system/tags/tags.component';

/** One job, laid out like an entry on a resume. Folds to a few lines so cards line up in a grid. */
@Component({
  selector: 'app-resume-card',
  imports: [ButtonComponent, CardComponent, TagsComponent],
  templateUrl: './resume-card.component.html',
  styleUrl: './resume-card.component.scss',
  host: { '[class.expanded]': 'expanded()' },
})
export class ResumeCardComponent {
  readonly job = input.required<Job>();

  private readonly theme = inject(ThemeService).theme;
  protected readonly logo = computed(() => {
    const { logo, logoLight } = this.job();
    return this.theme() === 'light' ? (logoLight ?? logo) : logo;
  });

  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly textIsCut = signal(false);

  protected readonly expanded = signal(false);
  protected readonly bullets = computed(() => this.job().sections.flatMap(({ items }) => items));
  protected readonly canExpand = computed(
    () => this.textIsCut() || this.job().tags.length > MAX_VISIBLE_TAGS,
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    // How much text fits depends on the card's width, so check again when that changes
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return; // missing in jsdom
      const list = this.list().nativeElement;
      const observer = new ResizeObserver(() => {
        if (!this.expanded()) this.textIsCut.set(list.scrollHeight > list.clientHeight + 1);
      });
      observer.observe(list);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
