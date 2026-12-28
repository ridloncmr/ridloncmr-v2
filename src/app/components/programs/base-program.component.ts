import { Directive, inject } from '@angular/core';
import { Router } from '@angular/router';

/** Shared behavior for programs started with `run`. Subclasses inherit the Ctrl+C listener. */
@Directive({
  host: { '(document:keydown.control.c)': 'exitProgram()' },
})
export abstract class BaseProgramComponent {
  private readonly router = inject(Router);

  protected exitProgram(): void {
    this.router.navigate(['/']);
  }
}
