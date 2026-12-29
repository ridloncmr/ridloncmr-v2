import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { CommandService } from '../../core/services/command.service';
import { ThemeToggleComponent } from '../../design-system/theme-toggle/theme-toggle.component';
import { TerminalBrandingComponent } from './terminal-branding/terminal-branding.component';
import { TerminalInfoComponent } from './terminal-info/terminal-info.component';

@Component({
  selector: 'app-terminal',
  imports: [
    RouterLink,
    RouterOutlet,
    TerminalBrandingComponent,
    TerminalInfoComponent,
    ThemeToggleComponent,
  ],
  templateUrl: './terminal.component.html',
  styleUrl: './terminal.component.scss',
  host: { 'data-surface': 'terminal' },
})
export class TerminalComponent {
  protected readonly commandService = inject(CommandService);
  protected readonly isGlitching = this.commandService.isGlitching;
}
