import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RunStats } from './casino-stats';

/** How a run went, in a few numbers. */
@Component({
  selector: 'app-casino-stats',
  imports: [DecimalPipe],
  template: `
    <dl>
      <dt>Peak bankroll</dt>
      <dd>{{ peak() | number }}</dd>
      <dt>Biggest win</dt>
      <dd>{{ stats().biggestWin ? '+' + (stats().biggestWin | number) : 'none' }}</dd>
      <dt>Chips wagered</dt>
      <dd>{{ stats().wagered | number }}</dd>
      <dt>Rounds played</dt>
      <dd>{{ stats().rounds | number }}</dd>
      <dt>Win rate</dt>
      <dd>{{ winRate() }}%</dd>
    </dl>
  `,
  styleUrl: './casino-stats.component.scss',
})
export class CasinoStatsComponent {
  readonly stats = input.required<RunStats>();
  /** The most chips held. */
  readonly peak = input.required<number>();

  protected readonly winRate = computed(() => {
    const { rounds, wins } = this.stats();
    return rounds ? Math.round((100 * wins) / rounds) : 0;
  });
}
