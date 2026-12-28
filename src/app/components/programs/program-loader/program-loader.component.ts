import { NgComponentOutlet } from '@angular/common';
import { Component, computed, effect, inject, input, Type } from '@angular/core';
import { Router } from '@angular/router';
import { BaseProgramComponent } from '../base-program.component';
import { HackerProgramComponent } from '../hacker-program/hacker-program.component';

const PROGRAMS = new Map<string, Type<BaseProgramComponent>>([
  ['hacker.exe', HackerProgramComponent],
]);

@Component({
  selector: 'app-program-loader',
  imports: [NgComponentOutlet],
  template: `<ng-container *ngComponentOutlet="program() ?? null" />`,
})
export class ProgramLoaderComponent {
  private readonly router = inject(Router);

  /** Bound from the `?executable=` query param. */
  readonly executable = input<string>();

  protected readonly program = computed(() => PROGRAMS.get(this.executable() ?? ''));

  constructor() {
    effect(() => {
      if (!this.program()) this.router.navigate(['/']);
    });
  }
}
