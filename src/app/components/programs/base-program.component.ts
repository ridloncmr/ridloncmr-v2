import { Component, HostListener, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-base-program',
  imports: [],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: ''
})
export class BaseProgramComponent {
  constructor(protected router: Router) {}

  @HostListener('document:keydown', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent) {
    if (event.ctrlKey && event.key === 'c') {
      this.exitProgram();
    }
  }

  exitProgram() {
    this.router.navigate(['/']);
  }
}