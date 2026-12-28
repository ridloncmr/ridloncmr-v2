import { Component, computed, input, signal } from '@angular/core';
import { ButtonComponent } from '../button/button.component';
import { TagComponent } from '../tag/tag.component';

const MAX_VISIBLE_TAGS = 5;

const TAG_COLORS = [
  'rgba(255,99,71,0.4)', 'rgba(255,165,0,0.4)', 'rgba(255,215,0,0.4)',
  'rgba(124,252,0,0.4)', 'rgba(50,205,50,0.4)', 'rgba(0,255,127,0.4)',
  'rgba(32,178,170,0.4)', 'rgba(0,206,209,0.4)', 'rgba(30,144,255,0.4)',
  'rgba(65,105,225,0.4)', 'rgba(138,43,226,0.4)', 'rgba(186,85,211,0.4)',
  'rgba(218,112,214,0.4)', 'rgba(255,105,180,0.4)', 'rgba(255,69,0,0.4)',
  'rgba(0,250,154,0.4)', 'rgba(70,130,180,0.4)', 'rgba(220,20,60,0.4)',
  'rgba(238,130,238,0.4)', 'rgba(255,0,255,0.4)', 'rgba(0,255,255,0.4)',
  'rgba(255,140,0,0.4)', 'rgba(173,255,47,0.4)', 'rgba(100,149,237,0.4)',
  'rgba(255,20,147,0.4)', 'rgba(60,179,113,0.4)', 'rgba(154,205,50,0.4)',
  'rgba(255,160,122,0.4)', 'rgba(0,191,255,0.4)', 'rgba(147,112,219,0.4)',
];

@Component({
  selector: 'app-tags',
  imports: [ButtonComponent, TagComponent],
  templateUrl: './tags.component.html',
  styleUrl: './tags.component.scss',
})
export class TagsComponent {
  readonly tags = input<string[]>([]);

  /** Folds long lists. Turn off to always show every tag. */
  readonly collapsible = input(true);

  protected readonly collapsed = signal(true);
  protected readonly canCollapse = computed(
    () => this.collapsible() && this.tags().length > MAX_VISIBLE_TAGS,
  );

  // Random colors, picked again only when the tags change
  private readonly coloredTags = computed(() => {
    const colors = [...TAG_COLORS];
    return this.tags().map((name) => {
      const [color = '#000'] = colors.splice(Math.floor(Math.random() * colors.length), 1);
      return { name, color };
    });
  });

  protected readonly visibleTags = computed(() =>
    this.canCollapse() && this.collapsed()
      ? this.coloredTags().slice(0, MAX_VISIBLE_TAGS)
      : this.coloredTags(),
  );

  protected toggleCollapse(): void {
    this.collapsed.update((collapsed) => !collapsed);
  }
}
