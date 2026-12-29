import { DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { RunStats } from './casino-stats';
import { CasinoStatsComponent } from './casino-stats.component';

export interface EndedRun {
  /** The most chips held. */
  peak: number;
  hands: number;
  /** What one is called. */
  handName: string;
  message: string;
  /** What finished you off, if it's known. */
  lastHand: string;
  /** Missing for a run that started before these were counted. */
  stats?: RunStats;
}

const BUSTED_ART = `
####  #   #  #### ##### ##### ####
#   # #   # #       #   #     #   #
####  #   #  ###    #   ####  #   #
#   # #   #     #   #   #     #   #
####   ###  ####    #   ##### ####
`.slice(1, -1);

/** The screen for going broke. */
@Component({
  selector: 'app-casino-busted',
  imports: [CasinoStatsComponent, DecimalPipe],
  template: `
    <div class="snow" aria-hidden="true">
      @for (chip of fallingChips; track $index) {
        <span class="falling" [style]="chip"><span class="poker-chip"></span></span>
      }
    </div>
    <div class="broke" role="status">
      <pre class="banner" role="img" aria-label="Busted">{{ art }}</pre>
      @if (run().lastHand) {
        <div class="headline">{{ run().lastHand }}</div>
      }
      <div>{{ run().message }}</div>
      <div>
        You peaked at {{ run().peak | number }} chips and lasted {{ run().hands | number }}
        {{ run().handName }}{{ run().hands === 1 ? '' : 's' }}.
      </div>
      <div>You never banked it, so none of it counts.</div>
      @if (run().stats; as stats) {
        <app-casino-stats [stats]="stats" [peak]="run().peak" />
      }
    </div>
  `,
  styleUrl: './casino-busted.component.scss',
})
export class CasinoBustedComponent {
  readonly run = input.required<EndedRun>();
  protected readonly art = BUSTED_ART;
  /** The chips you lost, snowing down behind the text. */
  protected readonly fallingChips = Array.from({ length: 28 }, (_, i) => fallingChip(i));
}

/** Styles for one chip. Small ones look further away, so they fall slower. */
function fallingChip(index: number): Record<string, string> {
  const between = (low: number, high: number) => low + Math.random() * (high - low);
  const depth = Math.random();
  const spin = Math.random() < 0.5 ? -1 : 1;
  return {
    left: `${between(-2, 98)}%`,
    '--size': `${1.25 + depth * 1.75}rem`,
    '--fall': `${between(9, 11) - depth * 4}s`,
    '--delay': `${between(0.3, 8)}s`,
    '--drift': `${between(-5, 5)}rem`,
    '--tumble': `${between(2.5, 5)}s`,
    '--spin': `${spin * 360}deg`,
    '--chip': ['var(--color-accent)', 'var(--color-diamonds)', 'var(--color-success)'][index % 3],
  };
}
