import * as casino from './casino-run';
import { closeDrawing, dealFor, Drawing, holdDrawing, PATRON_IDS, Prize, testDrawing } from './drawing';
import { offersFor, rollVisits } from './encounters';
import { newPerk, PERK_IDS, PerkId, PERKS } from './perks';
import * as trades from './trades';
import { isCursed, TrinketId } from './trinkets';

const half = () => 0.5;

const start = (changes: Partial<casino.Run> = {}): casino.Run => ({
  ...casino.newRun('CMR', undefined, half),
  hot: 'keno',
  visits: [],
  ...changes,
});
const snacks = (...ids: PerkId[]) => ids.map((id) => newPerk(id, 1000));
/** Pushes until the clock says so. */
const waitUntil = (run: casino.Run, rounds: number, random = half) => {
  while (run.rounds < rounds) {
    const { chips } = run;
    run = casino.finishRound(run, { table: 'jacks', chipsBefore: chips, chips, staked: 0 }, random).run;
  }
  return run;
};

describe('encounters', () => {
  it('are rolled for the night, two of each', () => {
    for (const random of [() => 0, () => 0.999]) {
      expect(rollVisits(random).map(({ who }) => who)).toEqual(['drunk', 'drunk', 'bathroom', 'bathroom', 'vince', 'vince']);
    }
    expect(rollVisits(() => 0).map(({ at }) => at)).toEqual([3, 40, 15, 50, 20, 54]);
    expect(rollVisits(() => 0.999).map(({ at }) => at)).toEqual([14, 60, 30, 75, 35, 70]);
  });

  it('wait for 8 rounds, then leave', () => {
    let run = start({ visits: [{ who: 'drunk', at: 5 }] });
    expect(offersFor(waitUntil(run, 4))).toEqual({});
    run = waitUntil(run, 5);
    expect(offersFor(run).drunk).toMatchObject({ type: 'drunk', price: 100 });
    expect(offersFor(waitUntil(run, 12)).drunk).toBeDefined();
    expect(offersFor(waitUntil(run, 13))).toEqual({});
  });

  it('have the drunk sell one of two', () => {
    const run = waitUntil(start({ visits: [{ who: 'drunk', at: 1 }] }), 1);
    const offer = offersFor(run).drunk!;
    if (offer.type !== 'drunk') throw new Error();
    expect(new Set(offer.items).size).toBe(2);
    expect(offer.items.some(isCursed)).toBe(false);
    const next = trades.takeOffer(run, offer, offer.items[0], {}, half)!;
    expect(next).toMatchObject({ chips: 900, trinkets: [offer.items[0]] });
    expect(offersFor(next)).toEqual({});
    expect(trades.takeOffer({ ...run, chips: 100 }, offer, offer.items[0], {}, half)).toBeUndefined();
    // Not what you already have
    expect(offersFor({ ...run, trinkets: [offer.items[0]] }).drunk).toMatchObject({ items: [offer.items[1]] });
  });

  it('swap out a normal trinket, but never a cursed one', () => {
    const run = waitUntil(start({ visits: [{ who: 'bathroom', at: 1 }], trinkets: ['socks', 'watch'] }), 1);
    const offer = offersFor(run).bathroom!;
    if (offer.type !== 'bathroom') throw new Error();
    const [item] = offer.items;
    expect(isCursed(item)).toBe(true);
    expect(trades.takeOffer(run, offer, item, {}, half)).toBeUndefined();
    expect(trades.takeOffer(run, offer, item, { drop: 'socks' }, half)).toBeUndefined();
    expect(trades.takeOffer(run, offer, item, { drop: 'watch' }, half)!.trinkets).toEqual(['socks', item]);
    const cursed = { ...run, trinkets: ['socks', 'pig'] as TrinketId[] };
    expect(trades.whyNotTrade(cursed, { prize: { type: 'trinket', id: 'watch' } })).toContain('cursed');
  });

  describe('Vince', () => {
    const lent = (id: TrinketId, changes: Partial<casino.Run> = {}) =>
      trades.lend(waitUntil(start({ visits: [{ who: 'vince', at: 20 }], trinkets: [id], ...changes }), 20), id, half);
    const back = (run: casino.Run, roll: number) => {
      let calls = 0;
      // The first roll of the round he's back is what he brings
      return waitUntil(waitUntil(run, 31), 32, () => (calls++ ? 0.3 : roll));
    };

    it('only asks if you have something, and not after 2 AM', () => {
      const run = start({ visits: [{ who: 'vince', at: 20 }] });
      expect(offersFor(waitUntil(run, 21))).toEqual({});
      expect(offersFor(waitUntil({ ...run, trinkets: ['pig'] }, 21)).vince).toEqual({ type: 'ask' });
      const late = start({ visits: [{ who: 'vince', at: 70 }], rounds: 69, trinkets: ['pig'] });
      expect(offersFor(waitUntil(late, 72)).vince).toBeDefined();
      expect(offersFor(waitUntil(late, 73))).toEqual({});
    });

    it('brings back the same kind, or two, or nothing', () => {
      for (const id of ['watch', 'socks'] as const) {
        const run = lent(id);
        expect(run).toMatchObject({ trinkets: [], loan: { id, back: 32 } });
        expect(offersFor(run)).toEqual({});
        const counts = [0.2, 0.6, 0.9].map((roll) => {
          const { got, run: after } = trades.meetVince(back(run, roll), half);
          expect(after.trinkets).toEqual(got);
          expect(got!.every((other) => other !== id && isCursed(other) === isCursed(id))).toBe(true);
          expect(after.loan).toBeUndefined();
          return got!.length;
        });
        expect(counts).toEqual([1, 2, 0]);
      }
    });

    it('takes the pig with everything in it', () => {
      expect(lent('pig', { pig: 500 }).pig).toBe(0);
    });

    it('keeps a second curse if there is no slot for it', () => {
      const run = { ...back(lent('socks'), 0.6), trinkets: ['watch'] as TrinketId[] };
      const { got, run: met } = trades.meetVince(run, half);
      expect(got).toBeUndefined();
      const offer = offersFor(met).vince!;
      if (offer.type !== 'return') throw new Error();
      const next = trades.takeOffer(met, offer, offer.items[1], {}, half)!;
      expect(next).toMatchObject({ trinkets: ['watch', offer.items[1]], loan: undefined });
    });

    it('lets you swap or decline a second normal one', () => {
      const run = { ...back(lent('watch'), 0.6), trinkets: ['socks'] as TrinketId[] };
      const offer = offersFor(run).vince!;
      if (offer.type !== 'return') throw new Error();
      const next = trades.takeOffer(run, offer, offer.items[0], {}, half)!;
      expect(offersFor(next).vince).toEqual({ type: 'return', items: [offer.items[1]] });
      const swapped = trades.takeOffer(next, { type: 'return', items: [offer.items[1]] }, offer.items[1], { drop: offer.items[0] }, half)!;
      expect(swapped).toMatchObject({ trinkets: ['socks', offer.items[1]], loan: undefined });
    });
  });

  it('buy and take off trinkets at the stand', () => {
    const run = start({ trinkets: ['watch', 'socks'], role: 'ghost' });
    const sold = trades.removeTrinket(run, 'watch', half);
    expect(sold).toMatchObject({ chips: run.chips + 50, trinkets: ['socks'], night: { hasSpent: false } });
    expect(trades.removeTrinket(run, 'socks', half)).toMatchObject({
      chips: run.chips - 100,
      trinkets: ['watch'],
      night: { hasSpent: true },
    });
    const poor = { ...run, chips: 100 };
    expect(trades.removeTrinket(poor, 'socks', half)).toBe(poor);
  });

  it('blend two of a tier into one of the next', () => {
    const run = start({ trinkets: ['blender'], perks: snacks('nachos', 'espresso', 'cone') });
    const { run: next, got } = trades.blend(run, ['nachos', 'espresso'], half);
    expect(PERKS[got!].tier).toBe('rare');
    expect(got).not.toBe('cone');
    expect(next.perks.map(({ id }) => id)).toEqual(['cone', got]);
    expect(trades.blend(run, ['nachos', 'cone'], half)).toEqual({ run });
    expect(trades.blend(run, ['nachos', 'nachos'], half)).toEqual({ run });
    expect(trades.blend({ ...run, trinkets: [] }, ['nachos', 'espresso'], half).got).toBeUndefined();
    const copied = trades.blend({ ...run, trinkets: ['blender', 'photocopy'] }, ['nachos', 'espresso'], half);
    expect(PERKS[copied.got!].tier).toBe('epic');
    const best = { ...run, perks: snacks('corndog', 'sushi', 'fries', 'pie') };
    expect(trades.blend(best, ['corndog', 'sushi'], half).got).toBeUndefined();
    expect(trades.blend(best, ['fries', 'pie'], half).got).toBeUndefined(); // you have both already
    expect(trades.blendedTier({ ...run, perks: snacks('fries', 'pie') }, 'epic', ['fries', 'pie'])).toBe('legendary');
  });
});

describe('the drawing', () => {
  const holding = (winner: Drawing['winner'], prize: Prize, changes: Partial<casino.Run> = {}) => {
    const run = start(changes);
    const held = { round: 24, prize, tickets: { you: 1, earl: 1, barb: 1, vince: 1, sal: 1 }, winner };
    return { ...run, raffle: { ...run.raffle, held } };
  };

  it('has one of each prize a night, at 10 PM, midnight and 2 AM', () => {
    const types: string[] = [];
    let run = start();
    for (let rounds = 1; rounds < 96; rounds++) {
      const { next } = run.raffle;
      run = waitUntil(run, rounds);
      if (!run.raffle.held) continue;
      expect([24, 48, 72]).toContain(rounds);
      expect(run.raffle.held.prize.type).toBe(next!.type);
      types.push(run.raffle.held.prize.type);
      run = closeDrawing(run);
    }
    expect(types.sort()).toEqual(['chips', 'snack', 'trinket']);
    expect(run.raffle).toMatchObject({ left: [], next: undefined });
  });

  it('gives a ticket for every real bet, even with the clock stopped', () => {
    let run = start({ trinkets: ['watch'] });
    const bet = (staked: number) => {
      run = casino.finishRound(run, { table: 'jacks', chipsBefore: 1000, chips: 1010, staked }, half).run;
    };
    bet(50);
    bet(50);
    bet(40);
    expect(run).toMatchObject({ rounds: 0, played: 3, raffle: { tickets: 2 } });
  });

  it('starts over with your tickets, and says what is next', () => {
    const run = holdDrawing(start({ raffle: { left: ['chips', 'snack'], next: { type: 'chips' }, tickets: 7 } }), half);
    expect(run.raffle).toMatchObject({ left: ['snack'], next: { type: 'snack' }, tickets: 0, held: { tickets: { you: 7, earl: 6 }, prize: { amount: 250 } } });
    // They only have so many
    for (const roll of [0, 0.999]) {
      const { tickets } = holdDrawing(start(), () => roll).raffle.held!;
      for (const id of PATRON_IDS) expect(tickets[id]).toBe(roll ? 9 : 3);
    }
  });

  it('rolls again for something you already have', () => {
    const raffle = { left: ['trinket' as const], next: { type: 'trinket' as const, id: 'watch' as const }, tickets: 0 };
    const { prize } = holdDrawing(start({ raffle, trinkets: ['watch'] }), half).raffle.held!;
    expect(prize).toMatchObject({ type: 'trinket' });
    expect(prize).not.toMatchObject({ id: 'watch' });
  });

  it('is not held if the night just ended', () => {
    const run = start({ rounds: 23 });
    const lose = casino.finishRound(run, { table: 'jacks', chipsBefore: 1000, chips: 0, staked: 1000 }, half);
    expect(lose.run.raffle.held).toBeUndefined();
    const win = casino.finishRound(run, { table: 'jacks', chipsBefore: 1000, chips: casino.VAULT, staked: 10 }, half);
    expect(win.run.raffle.held).toBeUndefined();
  });

  it('pays you once', () => {
    const run = holding('you', { type: 'chips', amount: 250 });
    const next = trades.claimPrize(run, {}, half)!;
    expect(next.chips).toBe(1250);
    expect(trades.claimPrize(next, {}, half)).toBeUndefined();
    const saved = casino.readRun(JSON.parse(JSON.stringify(run)))!;
    expect(saved.raffle.held).toEqual(run.raffle.held);
  });

  it('has you swap or leave a prize you have no room for', () => {
    const run = holding('you', { type: 'trinket', id: 'shorts' }, { trinkets: ['watch', 'socks'] });
    expect(trades.claimPrize(run, {}, half)).toBeUndefined();
    expect(trades.claimPrize(run, { drop: 'watch' }, half)!.trinkets).toEqual(['socks', 'shorts']);
    const left = trades.claimPrize(run, undefined, half)!;
    expect(left.trinkets).toEqual(['watch', 'socks']);
    expect(left.raffle.held).toBeUndefined();
  });

  it('has patrons part with what they won', () => {
    const trinket: Prize = { type: 'trinket', id: 'shorts' };
    const snack: Prize = { type: 'snack', id: 'pie' };
    const deal = (winner: Drawing['winner'], prize: Prize) => {
      const { who, price, gives } = dealFor(holding(winner, prize).raffle.held, 1000) ?? {};
      return who && (price ?? gives);
    };
    expect(PATRON_IDS.map((id) => deal(id, trinket))).toEqual([100, 'snack', 'trinket', 200]);
    expect(PATRON_IDS.map((id) => deal(id, snack))).toEqual([50, undefined, 'snack', 100]);
    expect(PATRON_IDS.map((id) => deal(id, { type: 'chips', amount: 5 }))).toEqual([undefined, undefined, undefined, undefined]);

    const barb = closeDrawing(holding('barb', trinket, { perks: snacks('pie', 'cone'), trinkets: ['watch', 'blender'] }));
    const offer = offersFor(barb).barb!;
    if (offer.type !== 'deal') throw new Error();
    expect(trades.takeOffer(barb, offer, undefined, { give: 'cone' }, half)).toBeUndefined();
    const next = trades.takeOffer(barb, offer, undefined, { give: 'cone', drop: 'watch' }, half)!;
    expect(next).toMatchObject({ perks: [{ id: 'pie' }], trinkets: ['blender', 'shorts'], deal: undefined });

    const vince = closeDrawing(holding('vince', trinket, { trinkets: ['watch', 'socks'] }));
    const swap = offersFor(vince).vince!;
    if (swap.type !== 'deal') throw new Error();
    expect(trades.takeOffer(vince, swap, undefined, { give: 'socks' }, half)).toBeUndefined();
    expect(trades.takeOffer(vince, swap, undefined, { give: 'watch' }, half)!.trinkets).toEqual(['socks', 'shorts']);
    // Only until the next one
    expect(holdDrawing(vince, half).deal).toBeUndefined();
  });

  it('tests every prize with every winner, without using up a real one', () => {
    const run = start({ raffle: { ...start().raffle, tickets: 4 } });
    const seen = new Set<string>();
    for (let i = 0; i < 15; i++) {
      const { raffle } = testDrawing(run, i, half);
      seen.add(`${raffle.held!.prize.type} ${raffle.held!.winner}`);
      expect(raffle).toMatchObject(run.raffle);
    }
    expect(seen.size).toBe(15);
  });

  it('still has a prize for someone with one of every snack', () => {
    const perks = snacks(...PERK_IDS.filter((id) => id !== 'mystery'));
    const raffle = { left: ['snack' as const], next: { type: 'snack' as const, id: 'pie' as const }, tickets: 0 };
    expect(holdDrawing(start({ perks, raffle }), half).raffle.held!.prize).toEqual({ type: 'chips', amount: 250 });
  });
});
