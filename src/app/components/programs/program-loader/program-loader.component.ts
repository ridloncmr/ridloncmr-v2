import { NgComponentOutlet } from '@angular/common';
import { Component, computed, effect, inject, input, Type } from '@angular/core';
import { Router } from '@angular/router';
import { denyAccess } from '../../../core/command-data';
import { CommandService } from '../../../core/services/command.service';
import { BaseProgramComponent } from '../base-program.component';
import { BlackjackProgramComponent } from '../blackjack-program/blackjack-program.component';
import { CasinoProgramComponent } from '../casino-program/casino-program.component';
import { HackerProgramComponent } from '../hacker-program/hacker-program.component';
import { HoldemProgramComponent } from '../holdem-program/holdem-program.component';
import { KenoProgramComponent } from '../keno-program/keno-program.component';
import { SlotsProgramComponent } from '../slots-program/slots-program.component';
import { ThreeCardProgramComponent } from '../three-card-program/three-card-program.component';
import { DeucesProgramComponent } from '../video-poker-program/deuces-program.component';
import { JacksProgramComponent } from '../video-poker-program/jacks-program.component';

const PROGRAMS = new Map<string, Type<BaseProgramComponent>>([
  ['hacker.exe', HackerProgramComponent],
  ['holdem.exe', HoldemProgramComponent],
  ['3card.exe', ThreeCardProgramComponent],
  ['blackjack.exe', BlackjackProgramComponent],
  ['slots.exe', SlotsProgramComponent],
  ['jacks.exe', JacksProgramComponent],
  ['deuces.exe', DeucesProgramComponent],
  ['keno.exe', KenoProgramComponent],
  ['casino.exe', CasinoProgramComponent],
]);

@Component({
  selector: 'app-program-loader',
  imports: [NgComponentOutlet],
  template: `<ng-container *ngComponentOutlet="program() ?? null" />`,
  styles: ':host { display: contents }', // so programs can be as tall as the terminal
})
export class ProgramLoaderComponent {
  private readonly router = inject(Router);
  private readonly commandService = inject(CommandService);

  /** Bound from the `?executable=` query param. */
  readonly executable = input<string>();

  protected readonly program = computed(() => {
    const name = this.executable() ?? '';
    return this.commandService.sudo.canRun(name) ? PROGRAMS.get(name) : undefined;
  });

  constructor() {
    effect(() => {
      if (this.program()) return;
      const name = this.executable() ?? '';
      if (PROGRAMS.has(name)) denyAccess(name, this.commandService);
      this.router.navigate(['/']);
    });
  }
}
