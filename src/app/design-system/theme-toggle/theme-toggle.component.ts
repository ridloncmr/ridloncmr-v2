import { Component, inject } from '@angular/core';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'app-theme-toggle',
  // Skipping the mousedown default leaves focus where it was, so you can keep typing in the terminal
  template: `
    <button
      type="button"
      [attr.aria-label]="'Switch to ' + nextTheme() + ' theme'"
      [title]="'Switch to ' + nextTheme() + ' theme'"
      (mousedown)="$event.preventDefault()"
      (click)="themeService.setPreference(nextTheme())">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        @if (nextTheme() === 'light') {
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" />
        } @else {
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
        }
      </svg>
    </button>
  `,
  styleUrl: './theme-toggle.component.scss',
})
export class ThemeToggleComponent {
  protected readonly themeService = inject(ThemeService);
  protected readonly nextTheme = this.themeService.oppositeTheme;
}
