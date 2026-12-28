import { Component, ViewChild, ElementRef, AfterViewInit, HostListener, ChangeDetectorRef, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommandService } from '../../core/services/command.service';
import { TerminalBrandingComponent } from './terminal-branding/terminal-branding.component';
import { TerminalInfoComponent } from './terminal-info/terminal-info.component';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-terminal',
  imports: [
    FormsModule,
    RouterModule,
    TerminalBrandingComponent,
    TerminalInfoComponent,
  ],
  templateUrl: './terminal.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./terminal.component.scss']
})
export class TerminalComponent  {
  

  

  constructor(
    private commandService: CommandService,
    private cdr: ChangeDetectorRef,
    private sanitizer: DomSanitizer
  ) {}








}
