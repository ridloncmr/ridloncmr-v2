import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TerminalBrandingComponent } from './terminal-branding/terminal-branding.component';
import { TerminalInfoComponent } from './terminal-info/terminal-info.component';

@Component({
  selector: 'app-terminal',
  imports: [RouterOutlet, TerminalBrandingComponent, TerminalInfoComponent],
  templateUrl: './terminal.component.html',
  styleUrl: './terminal.component.scss',
})
export class TerminalComponent {}
