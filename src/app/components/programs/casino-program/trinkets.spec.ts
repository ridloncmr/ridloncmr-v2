import * as casino from './casino-run';
import { newPerk, PERK_IDS, PerkId, PERKS } from './perks';
import { TableId } from './tables';
import { fakeable, TITLE_IDS } from './titles';
import { describeTrinket } from './trinket-status';
import { copies, isCursed, setTrinkets, TRINKET_IDS, TrinketId, TRINKETS } from './trinkets';

const half = () => 0.5;

describe('trinkets', () => {
  const having = (trinkets: TrinketId[], changes: Partial<casino.Run> = {}): casino.Run => ({
    ...casino.newRun('CMR', undefined, half),
    hot: 'keno',
    visits: [],
    trinkets,
    ...changes,
  });
  const play = (run: casino.Run, net: number, { table = 'slots' as TableId, staked = 100, chips = 1000 } = {}) => {
    const { run: next, extras, ...rest } = casino.finishRound(
      run,
      { table, chipsBefore: chips, chips: chips + net, staked },
      half,
    );
    const added = extras.map(({ amount }) => amount);
    const total = added.reduce((sum, amount) => sum + amount, net);
    expect(next.chips).toBe(chips + total);
    return { next, added, total, labels: extras.map(({ label }) => label), ...rest };
  };
  const snacks = (...ids: PerkId[]) => ids.map((id) => newPerk(id, 1000));
  /** Big enough that the limits don't matter. */
  const bigSnacks = (...ids: PerkId[]) => ids.map((id) => newPerk(id, 100_000));

  it('come in at 10 and 5, and Photocopy doubles the other one', () => {
    expect(TRINKET_IDS.filter((id) => !isCursed(id))).toHaveLength(10);
    expect(TRINKET_IDS.filter(isCursed)).toHaveLength(5);
    expect(copies(having([]), 'socks')).toBe(0);
    expect(copies(having(['socks']), 'socks')).toBe(1);
    expect(copies(having(['socks', 'photocopy']), 'socks')).toBe(2);
    expect(copies(having(['photocopy']), 'photocopy')).toBe(1);
    expect(play(having(['photocopy']), 100).added).toEqual([]);
  });

  it('have the raccoon dig up what runs out, but not what it lost to you', () => {
    const run = having(['raccoon'], { perks: snacks('espresso', 'nachos') });
    const { next, finds } = play(run, 100);
    expect(finds).toHaveLength(1);
    expect(next.perks.map(({ id }) => id)).toEqual(['nachos', finds[0]]);
    expect(['nachos', 'mystery']).not.toContain(finds[0]);
    expect(play(run, -10).finds).toEqual([]);
    const copied = having(['raccoon', 'photocopy'], { perks: snacks('espresso', 'nachos') });
    expect(play(copied, 100).next.perks).toHaveLength(3);
    // It keeps the stand from selling to you
    expect(casino.whyNot(run, 0)).toBeDefined();
    expect(casino.canRestock(run)).toBe(false);
    // A melted one counts too
    const melting = [{ ...newPerk('cone', 1000), left: 1 }];
    expect(play(having(['raccoon'], { perks: melting }), -10).finds).toHaveLength(1);
  });

  it('take the limit off snacks with a waistband, for one use', () => {
    const run = having(['waistband'], { perks: snacks('fries', 'nachos') });
    const { added, next } = play(run, 5000);
    expect(added).toEqual([5000]);
    expect(next.perks.map(({ id }) => id)).toEqual(['nachos']);
    const twice = having(['waistband', 'photocopy'], { perks: snacks('espresso') });
    const first = play(twice, 5000);
    expect(first).toMatchObject({ added: [5000], next: { perks: [{ id: 'espresso' }] } });
    expect(play(first.next, 5000)).toMatchObject({ added: [5000], next: { perks: [] } });
    // The bag is all limit, and legendaries don't have one
    expect(play(having(['waistband'], { perks: snacks('doggybag') }), -1000).added).toEqual([300]);
    expect(play(having(['waistband'], { perks: snacks('corndog') }), 10).next.perks).toHaveLength(1);
  });

  it('stop the clock on a win', () => {
    const run = having(['watch'], { rounds: 5, perks: snacks('cone', 'espresso') });
    const won = play(run, 10);
    expect(won.next).toMatchObject({ rounds: 5, played: 1, isStopped: true, perks: [{ id: 'cone', left: 10 }] });
    expect(play(run, -10).next).toMatchObject({ rounds: 6, isStopped: false, perks: [{ left: 9 }, {}] });
    expect(play(run, 0).next.rounds).toBe(6);
    const copied = { ...run, trinkets: ['watch', 'photocopy'] as TrinketId[] };
    expect(play(copied, 10).next.rounds).toBe(4);
    expect(play({ ...copied, rounds: 12 }, 10).next.rounds).toBe(12);
  });

  it('do not start the same hour over while the watch is stopped', () => {
    let run = play(having(['watch'], { role: 'nightowl', rounds: 11 }), -10).next;
    expect(run.rounds).toBe(12);
    const { hot, stock } = run;
    for (let i = 0; i < 3; i++) {
      const { next, labels } = play(run, 10, { table: hot === 'slots' ? 'jacks' : 'slots' });
      expect(next).toMatchObject({ hot, stock, rounds: 12 });
      expect(labels).toEqual([]);
      run = next;
    }
  });

  it('raise the hot table with a matchbook, until it moves', () => {
    const run = having(['matchbook']);
    const first = play(run, 1000, { table: 'keno' });
    expect(first.added).toEqual([200]); // no limit
    const second = play(first.next, 1000, { table: 'keno' });
    expect(second.added).toEqual([400]);
    expect(play(second.next, 1000).next.matches).toBe(2);
    expect(play({ ...second.next, rounds: 11 }, -10).next.matches).toBe(0);
    const copied = { ...first.next, trinkets: ['matchbook', 'photocopy'] as TrinketId[] };
    expect(play(copied, 1000, { table: 'keno' }).added).toEqual([600]);
    expect(play({ ...first.next, role: 'hustler' }, 1000, { table: 'keno' }).added).toEqual([1000]);
  });

  it('multiply wins by the streak with an applause sign', () => {
    const pays = (trinkets: TrinketId[], streak: number) => play(having(trinkets, { streak }), 100).total;
    expect([0, 1, 2, 4].map((streak) => pays(['applause'], streak))).toEqual([0, 100, 200, 400]);
    expect(pays(['applause', 'photocopy'], 5)).toBe(2500);
    // A first win doesn't waste a snack
    const { next, outcome } = play(having(['applause'], { perks: snacks('espresso') }), 100);
    expect(next).toMatchObject({ streak: 1, perks: [{ id: 'espresso' }] });
    expect(outcome).toBe('win');
  });

  it('turn refunds into wins with a lawyer', () => {
    const run = having(['lawyer'], { perks: snacks('refill', 'espresso'), streak: 1 });
    // Pays back 40 twice, then the espresso doubles the 40 you're ahead
    const { added, outcome, next } = play(run, -40);
    expect(added).toEqual([40, 40, 40]);
    expect(outcome).toBe('win');
    expect(next.streak).toBe(2);
    // The limit is on the refund
    expect(play(run, -500).added).toEqual([60, 60]);
    // Breaking even is still a loss
    const even = play(having(['lawyer'], { perks: snacks('nachos'), streak: 1 }), -20);
    expect(even).toMatchObject({ total: 0, outcome: 'loss', next: { streak: 0 } });
    expect(play({ ...run, trinkets: ['lawyer', 'photocopy'] }, -40).added).toEqual([40, 80, 65]);
  });

  it('build a streak out of losses with socks', () => {
    const { total, next, outcome } = play(having(['socks'], { streak: 2 }), -100);
    expect([total, next.streak, next.wins, outcome]).toEqual([-200, 3, 0, 'loss']);
    expect(next.night).toMatchObject({ losses: 1, slump: 1 });
    expect(play(having(['socks']), -800).total).toBe(-1000); // all there is
    expect(play(having(['socks', 'photocopy']), -100)).toMatchObject({ total: -300, next: { streak: 2 } });
  });

  it('get socks applause for losing', () => {
    let run = having(['socks', 'applause']);
    for (let i = 0; i < 4; i++) run = play(run, -10).next;
    expect(run.streak).toBe(4);
    expect(play(run, 100).total).toBe(400);
    expect(run.wins).toBe(0);
  });

  it('get a lawyer, socks and a refill to win by losing', () => {
    const run = having(['lawyer', 'socks'], { perks: bigSnacks('refill') });
    const { added, total, next } = play(run, -100);
    expect(added).toEqual([-100, 200, 200]);
    expect(total).toBe(200);
    expect(next).toMatchObject({ streak: 1, wins: 1 });
  });

  it('feed a tapeworm', () => {
    const run = having(['tapeworm'], { perks: bigSnacks('fries', 'pie', 'corndog') });
    const { total, next } = play(run, 10);
    expect(total).toBe(10 * 4 * 100);
    expect(next.perks.map(({ left }) => left)).toEqual([3, 3, 0]);
    expect(play(having(['tapeworm'], { perks: snacks('espresso') }), -10).next.perks).toEqual([]);
    const copied = play({ ...run, trinkets: ['tapeworm', 'photocopy'] }, 10);
    expect(copied.total).toBe(10 * 16 * 10_000);
    expect(copied.next.perks.map(({ left }) => left)).toEqual([2, 2, 0]);
    // Each time has its own limit
    expect(play(having(['tapeworm'], { perks: snacks('espresso') }), 1000).added).toEqual([65, 65]);
  });

  it('starve a tapeworm with a stopped watch, unless the waistband snaps', () => {
    const perks = bigSnacks('fries', 'cone');
    expect(play(having(['tapeworm', 'watch'], { perks }), 10).next.perks).toEqual(perks);
    const left = play(having(['tapeworm', 'waistband'], { perks: bigSnacks('fries', 'pie') }), 10).next.perks;
    expect(left).toMatchObject([{ id: 'pie', left: 3 }]);
  });

  it('keep you at the table in handcuffs', () => {
    let run = having(['handcuffs'], { at: 'slots' });
    expect(play(run, 100).total).toBe(200);
    expect(play({ ...run, trinkets: ['handcuffs', 'photocopy'] }, 100).total).toBe(400);
    expect(casino.lossesToLeave({ ...run, trinkets: ['handcuffs', 'photocopy'] })).toBe(6);
    run = play(run, -10, { staked: 10 }).next; // not a real bet
    expect(casino.lossesToLeave(run)).toBe(3);
    for (let i = 0; i < 3; i++) run = play(run, -50, { staked: 50 }).next;
    expect(casino.lossesToLeave(run)).toBe(0);
    // Under the minimum, or once it's over, they let you go
    expect(casino.lossesToLeave(having(['handcuffs'], { at: 'jacks', chips: 40 }))).toBe(0);
    expect(casino.lossesToLeave(having(['handcuffs'], { at: 'jacks', rounds: 96 }))).toBe(0);
    // You can't lose with sushi, so you can't leave
    let stuck = having(['handcuffs'], { at: 'slots', perks: snacks('sushi') });
    for (let i = 0; i < 5; i++) stuck = play(stuck, -100).next;
    expect(casino.lossesToLeave(stuck)).toBe(3);
    expect(casino.lossesToLeave({ ...stuck, chips: casino.VAULT })).toBe(0);
  });

  it('save winnings in the pig until you go broke', () => {
    const { total, next, won } = play(having(['pig'], { perks: snacks('doggybag') }), 200);
    expect([total, won, next.pig, next.peak]).toEqual([0, 200, 200, 1000]);
    const broke = play(next, -1000);
    expect(broke.next).toMatchObject({ chips: 400, pig: 0, trinkets: ['pig'], perks: [{ id: 'doggybag' }] });
    // Not enough in there, so the bag has to help
    const poor = play({ ...next, pig: 0 }, -1000);
    expect(poor.next).toMatchObject({ chips: 300, perks: [] });
    expect(play({ ...next, trinkets: ['pig', 'photocopy'] }, -1000).next.chips).toBe(800);
  });

  it('pay the hungry', () => {
    const pays = (trinkets: TrinketId[], perks: PerkId[], changes: Partial<casino.Run> = {}) =>
      play(having(trinkets, { perks: snacks(...perks), ...changes }), 100).total;
    // None of these do anything on a win
    const filling: PerkId[] = ['nachos', 'refill', 'pie'];
    expect([0, 1, 2, 3].map((count) => pays(['pangs'], filling.slice(0, count)))).toEqual([200, 150, 100, 50]);
    expect(pays(['pangs', 'shorts'], [])).toBe(600);
    expect(pays(['pangs'], [...filling, 'doggybag'])).toBe(50);
    expect(pays(['pangs'], [], { role: 'packrat' })).toBe(250);
    expect(pays(['pangs'], [], { role: 'critic' })).toBe(150);
    expect(pays(['pangs', 'photocopy'], [])).toBe(400);
    expect(play(having(['pangs']), -100).total).toBe(-100);
  });

  it('carry everything in cargo shorts, for double', () => {
    const run = having(['shorts']);
    expect(casino.traySize(run)).toBe(11);
    expect(casino.priceOf(run, 'nachos')).toBe(2 * casino.priceOf(having([]), 'nachos'));
    const full = { ...run, perks: snacks(...PERK_IDS.filter((id) => id !== 'mystery')), chips: 100_000 };
    expect(casino.whyNot(full, 0)).toBeDefined();
    // There's only a mystery basket left to sell, and it doesn't break anything
    expect(casino.restock(full, half).stock).toEqual([{ id: 'mystery', isSold: false }]);
    const without = setTrinkets(full, [], half);
    expect(without.perks).toHaveLength(11);
    expect(casino.whyNot({ ...without, stock: [{ id: 'mystery', isSold: false }] }, 0)).toContain('hands are full');
  });

  describe('Fake ID', () => {
    it('never says you are the House, or anyone with nothing to add', () => {
      const early = fakeable(0, []);
      expect(TITLE_IDS.filter((id) => !early.includes(id))).toEqual(['tourist', 'comeback', 'whale', 'legend', 'house']);
      expect(fakeable(12, ['ghost'])).not.toContain('earlybird');
      expect(fakeable(12, ['ghost'])).not.toContain('ghost');
    });

    it('is someone else every hour, without touching your chips', () => {
      let run = setTrinkets(having([], { role: 'ghost', perks: [] }), ['fakeid'], () => 0.1);
      const { chips } = run;
      expect(run.fakes).toHaveLength(1);
      for (let i = 0; i < 7; i++) {
        const before = run.fakes[0];
        const { run: next } = casino.finishRound(
          { ...run, rounds: 12 * i + 11 },
          { table: 'jacks', chipsBefore: chips, chips, staked: 0 },
          () => i / 7,
        );
        expect(next.fakes).toHaveLength(1);
        expect([before, 'ghost']).not.toContain(next.fakes[0]);
        run = next;
      }
      expect(setTrinkets(run, ['fakeid', 'photocopy'], half).fakes).toHaveLength(2);
      expect(setTrinkets(run, [], half)).toMatchObject({ fakes: [], chips: run.chips });
    });

    it('adds its rules to yours', () => {
      const run = having(['fakeid'], { role: 'hustler', fakes: ['regular'] });
      expect(casino.rulesFor(run)).toMatchObject({ prices: 0.625, hotTimes: 0, hasNoHotLimit: true });
      expect(casino.traySize(having(['fakeid'], { role: 'packrat', fakes: ['critic'] }))).toBe(3);
      // One at a time, and only the Coward's goes in the sock
      const cuts = play(having(['fakeid'], { role: 'cardshark', fakes: ['coward'] }), 100);
      expect(cuts.added).toEqual([-10, -15]);
      expect(cuts.next.sock).toBe(30);
      const owl = play(having(['fakeid'], { fakes: ['nightowl'], rounds: 11 }), 0);
      expect(owl.added).toEqual([50]); // from before it changed
      expect(play(having(['fakeid'], { fakes: ['ghost'], rounds: 11 }), 0).gift).toBeDefined();
    });

    it('does not promise chips it will not give', () => {
      for (const id of fakeable(0, [])) {
        const { note } = describeTrinket(having(['fakeid'], { fakes: [id] }), 'fakeid');
        expect(note).not.toMatch(/starts with|at the door/i);
      }
    });
  });

  it('all have an icon of the same size', () => {
    const icons = TRINKET_IDS.map((id) => TRINKETS[id].icon);
    expect(new Set(icons).size).toBe(TRINKET_IDS.length);
    for (const icon of icons) expect(icon.split('\n').map((row) => row.length)).toEqual([7, 7, 7]);
  });

  it('say how they are doing', () => {
    const tag = (id: TrinketId, changes: Partial<casino.Run> = {}) => describeTrinket(having([id], changes), id).tag;
    expect(describeTrinket(having([]), 'watch').type).toBe('Trinket');
    expect(describeTrinket(having([]), 'pig').type).toBe('Cursed trinket');
    expect(tag('applause')).toBe('x0');
    expect(tag('applause', { trinkets: ['applause', 'photocopy'], streak: 5 })).toBe('x25');
    expect(tag('matchbook', { matches: 1 })).toBe('+40%');
    expect(tag('pangs', { perks: snacks('pie') })).toBe('x1.5');
    expect(tag('pig', { pig: 1_234_567 })).toBe('1.2M');
    expect(tag('handcuffs', { at: 'slots', tableLosses: 1 })).toBe('1/3');
    expect(tag('fakeid', { fakes: ['ghost'] })).toBe('Ghost');
    expect(describeTrinket(having(['photocopy', 'pig']), 'photocopy').note).toContain('Haunted Piggy Bank');
  });

  it('are fine alone or with any other, whatever happens', () => {
    for (const a of TRINKET_IDS) {
      for (const b of TRINKET_IDS) {
        let run = setTrinkets(having([]), a === b ? [a] : [a, b], half);
        run = { ...run, at: 'slots', perks: bigSnacks('fries', 'corndog', 'pie'), streak: 3 };
        for (const net of [100, -100, 0, 900, -900, 500_000, -1000]) {
          const { next, total } = play(run, net, { table: 'keno' });
          expect(total).toBeGreaterThanOrEqual(-1000);
          expect(next.chips).toBeLessThanOrEqual(casino.VAULT);
          expect(casino.readRun(JSON.parse(JSON.stringify(next)))).toEqual(next);
        }
      }
    }
  });

  it('empty the vault, and still save', () => {
    const run = having(['tapeworm', 'photocopy'], { perks: snacks('corndog', 'fries') });
    const { next } = play(run, 100_000);
    expect(next).toMatchObject({ chips: casino.VAULT, peak: casino.VAULT, rounds: 1 });
    expect(casino.isOver(next)).toBe(true);
    expect(casino.readRun(JSON.parse(JSON.stringify(next)))).toEqual(next);
    expect(play(having([]), 20_000_000).next.chips).toBe(casino.VAULT);
  });

  it('keep the peak to what you really had', () => {
    expect(play(having(['pig']), 5000).next.peak).toBe(1000);
    expect(play(having([]), 500).next.peak).toBe(1500);
    expect(play(having(['applause']), 500).next.peak).toBe(1000);
  });

  it('are filled in for a night from before they were here', () => {
    const { trinkets, fakes, pig, matches, visits, raffle, played, wins, tableLosses, ...old } = having([], {
      chips: 4321,
      rounds: 30,
      streak: 2,
    });
    const run = casino.readRun(JSON.parse(JSON.stringify(old)), half)!;
    expect(run).toMatchObject({ chips: 4321, trinkets, fakes, pig, matches, tableLosses, played: 30, wins: 2 });
    expect(run.visits).toHaveLength(6);
    expect(run.raffle.left).toHaveLength(2);
    expect(run.raffle.next).toBeDefined();
    expect([visits, raffle.left.length, played, wins]).toEqual([[], 3, 0, 0]);
    const broken = { ...old, trinkets: ['spoon'], pig: -5, visits: 'soon', raffle: { left: [1] }, loan: 7, deal: {} };
    expect(casino.readRun(broken, half)).toMatchObject({ chips: 4321, trinkets: [], pig: 0, loan: undefined, deal: undefined });
  });

  it('know every snack by its limit', () => {
    // The waistband takes the limit out of the text, except for the bag
    for (const id of PERK_IDS) expect(PERKS[id].effect('')).not.toContain('up to');
  });
});
