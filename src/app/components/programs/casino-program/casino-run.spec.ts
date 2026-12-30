import * as casino from './casino-run';
import { newPerk, Perk, PERK_IDS, PerkId, PERKS, rollPerk, TIERS } from './perks';
import { TableId } from './tables';

const half = () => 0.5;

describe('casino run', () => {
  const start = (changes: Partial<casino.Run> = {}): casino.Run => ({
    ...casino.newRun('CMR', undefined, half),
    hot: 'keno',
    ...changes,
  });
  /** Plays a round at 1,000 chips that wins or loses this much, and returns what was added. */
  const play = (run: casino.Run, net: number, table: TableId = 'slots') => {
    const { run: next, extras } = casino.finishRound(
      run,
      { table, chipsBefore: 1000, chips: 1000 + net, staked: Math.abs(net) },
      half,
    );
    return { next, added: extras.map(({ amount }) => amount), labels: extras.map(({ label }) => label) };
  };
  const holding = (...ids: PerkId[]) => start({ perks: ids.map((id) => newPerk(id, 1000)) });

  it('moves the clock from 8 PM to 4 AM', () => {
    expect(casino.clock(start())).toBe('8:00 PM');
    expect(casino.clock(start({ rounds: 47 }))).toBe('11:55 PM');
    expect(casino.clock(start({ rounds: 48 }))).toBe('12:00 AM');
    expect(casino.clock(start({ rounds: 96 }))).toBe('4:00 AM');
    expect(casino.isOver(start({ rounds: 95 }))).toBe(false);
    expect(play(start({ rounds: 95 }), 10).next.rounds).toBe(96);
    expect(casino.isOver(start({ rounds: 96 }))).toBe(true);
  });

  it('moves the hot table and restocks on the hour', () => {
    const run = start({ rounds: 10, restocks: 2 });
    const { next } = play(run, 10);
    expect(next).toMatchObject({ hot: 'keno', stock: run.stock, restocks: 2 });
    const { next: later } = play(next, 10);
    expect(later.hot).not.toBe('keno');
    expect(later.stock).not.toBe(run.stock);
    expect(new Set(later.stock.map(({ id }) => id)).size).toBe(3);
    expect(later.restocks).toBe(0);
  });

  it('pays extra at the hot table, more for a hustler, up to a limit', () => {
    expect(play(start(), 100, 'keno').added).toEqual([20]);
    expect(play(start(), 100).added).toEqual([]);
    expect(play(start(), -100, 'keno').added).toEqual([]);
    expect(play(start(), 1000, 'keno').added).toEqual([30]);
    expect(play(start({ role: 'hustler' }), 1000, 'keno').added).toEqual([500]); // no limit
    expect(play(start({ role: 'regular' }), 1000, 'keno').added).toEqual([]);
  });

  it('uses up a perk only when it pays, unless it is on a timer', () => {
    const espresso = play(holding('espresso'), -50);
    expect(espresso.added).toEqual([]);
    expect(play(espresso.next, 50)).toMatchObject({ added: [50], next: { perks: [] } });
    expect(play(holding('espresso'), 5000).added).toEqual([65]); // 1.6 times its price
    expect(play(holding('cone'), -50).next.perks[0].left).toBe(9);
    expect(play(holding('nachos'), -30)).toMatchObject({ added: [15], next: { perks: [{ left: 2 }] } });
  });

  it('never refunds more than you lost', () => {
    const { added, next } = play(holding('nachos', 'refill', 'pie'), -40);
    expect(added).toEqual([40]);
    expect(next.perks.map(({ left }) => left)).toEqual([3, 1, 3]);
  });

  it('pays the roller dog more for each win in a row', () => {
    const run = holding('hotdog');
    expect(play({ ...run, streak: 0 }, 20)).toMatchObject({ added: [5], labels: ['+25%'] });
    expect(play({ ...run, streak: 2 }, 20)).toMatchObject({ added: [15], labels: ['+75%'] });
    expect(play({ ...run, streak: 2 }, 0).next.streak).toBe(2);
    expect(play({ ...run, streak: 2 }, -10).next.streak).toBe(0);
  });

  it('says what each perk is waiting for', () => {
    const status = (id: PerkId, left: number, streak = 0) =>
      PERKS[id].status({ ...newPerk(id, 1000), left }, streak);
    expect(status('espresso', 1)).toBe('next win');
    expect(status('pie', 4)).toBe('next 4 losses');
    expect(status('pie', 1)).toBe('next loss');
    expect(status('hotdog', 7, 1)).toBe('next win +50%, 7 rounds left');
    expect(status('cone', 1)).toBe('wins +5%, 1 round left');
    expect(status('corndog', 0)).toBe('every win');
  });

  it('pays the pretzel once at each table', () => {
    const first = play(holding('pretzel'), 20);
    expect(first.added).toEqual([20]);
    expect(play(first.next, 20).added).toEqual([]);
    expect(play(first.next, 20, 'jacks')).toMatchObject({ added: [20], next: { perks: [{ left: 2 }] } });
  });

  it('opens the doggy bag only when nothing else saved you', () => {
    expect(play(holding('doggybag'), -1000)).toMatchObject({ added: [300], next: { perks: [] } });
    expect(play(holding('doggybag'), -900).added).toEqual([]);
    expect(play(holding('doggybag', 'pie'), -1000).added).toEqual([60]);
  });

  it('builds each bonus on the last, with the biggest at the end', () => {
    const both = play(holding('corndog', 'espresso'), 10);
    expect(both).toMatchObject({ added: [10, 180], labels: ['x2', 'x10'] }); // 10, 20, 200
    const hot = play({ ...holding('espresso'), hot: 'slots' }, 50);
    expect(hot).toMatchObject({ added: [10, 60], labels: ['+20%', 'x2'] });
    expect(play(holding('espresso'), 500).labels).toEqual(['x2 max']);
  });

  it('treats a loss that turned into a win like any other win', () => {
    const run = { ...holding('sushi', 'corndog', 'nachos'), streak: 1 };
    const { added, next } = play(run, -10);
    expect(added).toEqual([20, 90]); // -10, 10, 100
    expect(next.streak).toBe(2);
    expect(next.perks.find(({ id }) => id === 'nachos')!.left).toBe(3);
  });

  it('breaks the game with the legendary ones', () => {
    expect(play(holding('corndog'), 10_000).added).toEqual([90_000]);
    expect(play(holding('sushi'), -1000).added).toEqual([2000]);
    const { next } = play(holding('corndog', 'sushi'), 10);
    expect(next.perks).toHaveLength(2);
    // It has to survive being saved
    expect(casino.readRun(JSON.parse(JSON.stringify(next)))).toEqual(next);
  });

  it('sells what you can afford and carry', () => {
    const stock = [{ id: 'fries' as const, isSold: false }];
    const run = start({ stock });
    expect(casino.priceOf(run, 'fries')).toBe(120);
    expect(casino.priceOf({ ...run, role: 'regular' }, 'fries')).toBe(60);
    expect(casino.priceOf({ ...run, role: 'hustler' }, 'fries')).toBe(150);
    const { run: bought, got } = casino.buy(run, 0);
    expect(got).toBe('fries');
    expect(bought).toMatchObject({ chips: 880, chipsBefore: 880, perks: [{ id: 'fries', left: 4 }] });
    expect(casino.whyNot(bought, 0)).toBe('Sold out.');
    expect(casino.buy(start({ stock, chips: 100 }), 0).got).toBeUndefined();
    const full = { ...holding('nachos', 'cone', 'pie'), stock };
    expect(casino.whyNot(full, 0)).toContain('hands are full');
    expect(casino.whyNot(casino.toss(full, 'cone'), 0)).toBeUndefined();
  });

  it('turns a mystery basket into something you do not have', () => {
    const stock = [{ id: 'mystery' as const, isSold: false }];
    for (let i = 0; i < 20; i++) {
      const { run, got } = casino.buy({ ...holding('nachos'), stock }, 0, () => i / 20);
      expect(['mystery', 'nachos']).not.toContain(got);
      expect(run.perks).toHaveLength(2);
    }
    expect(casino.newRun('A', 'tourist').perks).toHaveLength(1);
  });

  it('charges double for every restock in an hour', () => {
    const run = casino.restock(start(), half);
    expect(run).toMatchObject({ chips: 980, restocks: 1 });
    expect(casino.restockPrice(run)).toBe(40);
    expect(casino.restock(start({ chips: 20 }))).toMatchObject({ chips: 20, restocks: 0 });
  });

  it('keeps legendary ones rare', () => {
    const rolls = Array.from({ length: 2000 }, (_, i) => rollPerk([], () => i / 2000)!);
    const share = (tier: string) =>
      rolls.filter((id) => PERKS[id].tier === tier).length / rolls.length;
    for (const [tier, { odds }] of Object.entries(TIERS)) {
      expect(share(tier)).toBeCloseTo(odds / 100, 2);
    }
    expect(new Set(rolls).size).toBe(PERK_IDS.length);
  });

  it('keeps a night from before the stats were counted, without them', () => {
    const { stats, ...old } = start();
    expect(stats).toMatchObject({ rounds: 0 });
    expect(casino.readRun(old)).toEqual(old);
    expect(casino.readRun({ ...old, stats: { rounds: 'lots' } })).toEqual(old);
  });

  it('does without a saved run that is broken', () => {
    const run = holding('pretzel');
    expect(casino.readRun(JSON.parse(JSON.stringify(run)))).toEqual(run);
    const broken: object[] = [
      { chips: -1 },
      { hot: 'roulette' },
      { at: 'floor' },
      { role: 'dealer' },
      { perks: [{ id: 'salad' } as unknown as Perk] },
      { stock: [null] },
    ];
    for (const change of broken) expect(casino.readRun({ ...run, ...change })).toBeUndefined();
    expect(casino.readRun(undefined)).toBeUndefined();
  });
});
