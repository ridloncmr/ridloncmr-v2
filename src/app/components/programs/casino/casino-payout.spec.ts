import { applyExtra, payoutTimeline, startPayout } from './casino-payout';
import { HandResult } from './casino-rules';

describe('payout', () => {
  /** Two main bets and a side bet, where 0 means it wasn't made. */
  const hand = (ante: number, play: number, side = 0): HandResult => ({
    outcome: '',
    lastHand: '',
    bets: [
      { name: 'Ante', amount: ante },
      { name: 'Play', amount: play },
      ...(side ? [{ name: 'Side', amount: side, isSide: true }] : []),
    ],
    total: ante + play + side,
  });
  const stages = (result: HandResult) =>
    payoutTimeline(startPayout(result, 10, 1000)).stages.map(([stage]) => stage);

  it('holds a side bet back only when it goes against the rest', () => {
    const split = ['smash', 'subtotal', 'clash', 'total', 'bank'];
    expect(stages(hand(10, 40, 30))).toEqual(['smash', 'total', 'bank']);
    expect(stages(hand(10, 40, -10))).toEqual(split);
    expect(stages(hand(-10, -10, 30))).toEqual(split);
    expect(stages(hand(0, 0, 30))).not.toContain('clash');
    expect(startPayout(hand(-10, -10, 30), 10, 1010)).toMatchObject({ subtotal: -20, total: 10 });
  });

  it('hits the total with one extra at a time before it goes to the bank', () => {
    const extra = (amount: number) => ({ name: 'x', label: 'x2', color: 'red', amount });
    const result = { ...hand(10, 0), total: 40, extras: [extra(10), extra(20)] };
    const payout = startPayout(result, 10, 1040);
    expect(payout).toMatchObject({ total: 10, applied: 0, bankroll: 1000 });
    expect(stages(result)).toEqual(['smash', 'total', 'extra', 'total', 'extra', 'total', 'bank']);
    const { stages: counted, end } = payoutTimeline({ ...payout, isCounted: true });
    expect(counted.map(([stage]) => stage)).toEqual(['extra', 'total', 'extra', 'total', 'bank']);
    expect(end).toBeGreaterThan(counted.at(-1)![1]);
    const once = applyExtra(payout);
    expect(once).toMatchObject({ stage: 'total', total: 20, applied: 1 });
    expect(applyExtra(once)).toMatchObject({ total: 40, applied: 2 });
  });

  it('counts from the bankroll before the hand, and saves the most power for big wins', () => {
    const small = startPayout(hand(10, 40), 10, 1050);
    expect(small.bankroll).toBe(1000);
    expect(small.power).toBeLessThan(0.4);
    expect(startPayout(hand(10, 5000), 10, 6010).power).toBe(1);
  });
});
