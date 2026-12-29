import { Component, input } from '@angular/core';

/** A ball in the tube. */
export interface RollingBall {
  id: number;
  /** How far down it is, from 0 to 1. */
  progress: number;
}

/** A ball that came out. */
export interface DrawnBall {
  number: number;
  isHit: boolean;
}

/** The tube the balls roll down. They don't show their numbers until they come out. */
@Component({
  selector: 'app-keno-tube',
  template: `
    <div class="track">
      @for (ball of rolling(); track ball.id) {
        <span class="ball" [style.--progress]="ball.progress">?</span>
      }
    </div>
    <div class="exit">
      @for (ball of latest(); track ball.number) {
        <span class="ball out" [class.hit]="ball.isHit">{{ ball.number }}</span>
      }
    </div>
  `,
  styleUrl: './keno-tube.component.scss',
  host: {
    'aria-hidden': 'true', // the board says the same thing
    '[style.--step-time.ms]': 'stepTime()',
  },
})
export class KenoTubeComponent {
  readonly rolling = input.required<readonly RollingBall[]>();
  /** The last one out, if any is. A list, so each one pops. */
  readonly latest = input.required<readonly DrawnBall[]>();
  /** How long the balls take to get from one step to the next, in milliseconds. */
  readonly stepTime = input.required<number>();
}
