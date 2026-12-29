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
import { TagsComponent } from '../../../../design-system/tags/tags.component';

const MIN_LINES = 4;

/** One job, laid out like an entry on a resume. Folds so that cards line up in a grid. */
@Component({
  selector: 'app-resume-card',
  imports: [ButtonComponent, CardComponent, TagsComponent],
  templateUrl: './resume-card.component.html',
  styleUrl: './resume-card.component.scss',
  host: {
    '[class.expanded]': 'expanded()',
    '[style.--folded-height.px]': 'foldedHeight()',
  },
})
export class ResumeCardComponent {
  readonly job = input.required<Job>();

  private readonly theme = inject(ThemeService).theme;
  protected readonly logo = computed(() => {
    const { logo, logoLight } = this.job();
    return this.theme() === 'light' ? (logoLight ?? logo) : logo;
  });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly text = viewChild.required<ElementRef<HTMLElement>>('text');

  protected readonly expanded = signal(false);
  protected readonly bullets = computed(() => this.job().sections.flatMap(({ items }) => items));
  /** How many lines of text the folded card has room for. */
  protected readonly lines = signal(MIN_LINES);
  protected readonly canExpand = signal(false);
  /** Keeps cards from changing height when another one opens. */
  protected readonly foldedHeight = signal(0);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return; // missing in jsdom
      const measure = () => this.measure();
      const observer = new ResizeObserver(measure);
      observer.observe(this.text().nativeElement);
      // Text can rewrap when the web font arrives without the card changing size
      document.fonts?.addEventListener('loadingdone', measure);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        document.fonts?.removeEventListener('loadingdone', measure);
      });
    });
  }

  // A card can be taller than its own text needs, because it matches the others in its row. Use
  // that room before cutting anything, so that opening a card always makes it bigger.
  private measure(): void {
    if (this.expanded()) return;

    const text = this.text().nativeElement;
    const list = text.firstElementChild as HTMLElement;
    const lineHeight = parseFloat(getComputedStyle(list).lineHeight);
    const stretches = getComputedStyle(text).flexGrow !== '0';

    const height = text.clientHeight + 1;

    list.style.display = 'block'; // cut text reports the wrong height, so measure it whole
    const top = list.getBoundingClientRect().top;
    let total = 0;
    let fitting = 0;
    for (const item of Array.from(list.children)) {
      const box = item.getBoundingClientRect();
      const itemLines = Math.round(box.height / lineHeight);
      const room = height - (box.top - top);
      total += itemLines;
      fitting += Math.min(itemLines, Math.max(0, Math.floor(room / lineHeight)));
    }
    list.style.display = '';

    const lines = Math.max(MIN_LINES, stretches ? fitting : 0);
    this.lines.set(lines);
    this.canExpand.set(total > lines);

    if (!this.host.parentElement?.querySelector('.expanded')) {
      this.foldedHeight.set(this.host.offsetHeight);
    }
  }
}
