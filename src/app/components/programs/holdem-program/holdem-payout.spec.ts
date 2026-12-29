import { Result } from './holdem-game';
import { payoutTimeline, startPayout } from './holdem-payout';

describe('payout', () => {
  const result = (bets: Partial<Result>) => {
    const full = { outcome: 'win', ante: 10, blind: 0, play: 40, trips: 0, ...bets } as Result;
    return { ...full, total: full.ante + full.blind + full.play + full.trips };
  };
  const stages = (bets: Partial<Result>) =>
    payoutTimeline(startPayout(result(bets), 10, 1000)).stages.map(([stage]) => stage);

  it('leaves out bets you never made', () => {
    const bets = (of: Partial<Result>) => startPayout(result(of), 10, 1000).chips.map((c) => c.bet);
    expect(bets({})).toEqual(['ante', 'blind', 'play']);
    expect(bets({ outcome: 'fold', ante: -10, blind: -10, play: 0, trips: -10 })).toEqual([
      'ante',
      'blind',
      'trips',
    ]);
  });

  it('holds Trips back only when it goes against the rest', () => {
    const split = ['smash', 'subtotal', 'clash', 'total', 'bank'];
    expect(stages({ trips: 30 })).toEqual(['smash', 'total', 'bank']);
    expect(stages({ trips: -10 })).toEqual(split);
    expect(stages({ outcome: 'lose', ante: -10, blind: -10, play: -10, trips: 30 })).toEqual(split);
    expect(stages({ outcome: 'tie', ante: 0, play: 0, trips: 30 })).not.toContain('clash');
  });

  it('counts from the bankroll before the hand, and saves the most power for big wins', () => {
    const small = startPayout(result({}), 10, 1050);
    expect(small.bankroll).toBe(1000);
    expect(small.power).toBeLessThan(0.4);
    expect(startPayout(result({ blind: 5000 }), 10, 6050).power).toBe(1);
  });
});
