import { addChips, isBroke, Run, traySize } from './casino-run';
import { closeDrawing, Prize, rollPrize } from './drawing';
import { endOffer, hasPrize, Offer, refreshLoan, startLoan } from './encounters';
import { fives, newPerk, Perk, PERK_IDS, PerkId, PERKS, pick, Tier, TIERS } from './perks';
import { copies, freeSlots, isCursed, normalTrinkets, setTrinkets, TrinketId } from './trinkets';

// Everything you can do with trinkets and snacks between rounds. What isn't allowed changes nothing.

type Random = () => number;

const SELL_SHARE = 0.05;
const REMOVE_SHARE = 0.1;

/** What you'd swap out or hand over: a snack or a trinket, whichever it takes. */
export type Item = PerkId | TrinketId;

export interface Terms {
  prize: Prize;
  price?: number;
  gives?: 'snack' | 'trinket';
}

export interface Payment {
  /** What you hand over, if that's the deal. */
  give?: Item;
  /** What you leave behind, if there's no room for more. */
  drop?: Item;
}

function has(run: Run, type: 'snack' | 'trinket', item: Item | undefined): boolean {
  if (type === 'snack') return run.perks.some(({ id }) => id === item);
  return normalTrinkets(run).includes(item as TrinketId);
}

function without(run: Run, item: Item | undefined, random: Random): Run {
  if (!item) return run;
  const perks = run.perks.filter(({ id }) => id !== item);
  if (perks.length < run.perks.length) return { ...run, perks };
  return setTrinkets(run, run.trinkets.filter((id) => id !== item), random);
}

/** Whether you'd have to leave something behind to take it. */
export function needsRoom(run: Run, { prize, gives }: Terms): boolean {
  // Handing one over makes the room
  if (prize.type === 'chips' || prize.type === gives) return false;
  return prize.type === 'snack' ? run.perks.length >= traySize(run) : !freeSlots(run);
}

/** Why you can't have it, whatever you'd give up for it. */
export function whyNotTrade(run: Run, terms: Terms): string | undefined {
  const { prize, price = 0, gives } = terms;
  if (price && isBroke({ chips: run.chips - price })) return 'You can’t afford that.';
  if (gives === 'snack' && !run.perks.length) return 'You don’t have a snack to trade.';
  if (gives === 'trinket' && !normalTrinkets(run).length) return 'You don’t have a trinket to trade.';
  if (prize.type === 'trinket' && needsRoom(run, terms) && !normalTrinkets(run).length) {
    return 'Both of your pockets are cursed. There’s no room, and they won’t come out.';
  }
  return undefined;
}

/** Pays for something and takes it. Nothing if you can't, or if it needs something else from you first. */
export function trade(
  run: Run,
  terms: Terms,
  { give, drop }: Payment = {},
  random: Random = Math.random,
): Run | undefined {
  const { prize, price = 0, gives } = terms;
  if (whyNotTrade(run, terms)) return undefined;
  if (gives && !has(run, gives, give)) return undefined;
  if (prize.type === 'chips') return addChips(run, prize.amount ?? 0);
  if (needsRoom(run, terms) && !(drop !== give && has(run, prize.type, drop))) return undefined;
  if (prize.type === 'snack' ? has(run, 'snack', prize.id) : run.trinkets.includes(prize.id)) return undefined;

  let next = price ? addChips(run, -price) : run;
  if (gives) next = without(next, give, random);
  if (needsRoom(run, terms)) next = without(next, drop, random);
  if (prize.type === 'snack') return { ...next, perks: [...next.perks, newPerk(prize.id, next.peak)] };
  return setTrinkets(next, [...next.trinkets, prize.id], random);
}

/** Takes what an offer has for you, then you're done with it. Vince can have more. */
export function takeOffer(
  run: Run,
  offer: Exclude<Offer, { type: 'ask' }>,
  item: TrinketId | undefined,
  payment: Payment,
  random: Random = Math.random,
): Run | undefined {
  if (offer.type === 'deal') {
    const next = trade(run, offer, payment, random);
    return next && endOffer(next, 'deal');
  }
  if (!item || !offer.items.includes(item)) return undefined;
  const price = offer.type === 'drunk' ? offer.price : undefined;
  // He has it on him, but it's yours to take
  const from = offer.type === 'return' ? dropReturn(run, item) : run;
  const next = trade(from, { prize: { type: 'trinket', id: item }, price }, payment, random);
  if (!next) return undefined;
  if (offer.type !== 'return') return endOffer(next, offer.type);
  const { loan } = next;
  // He keeps what's cursed if you don't have a free slot for it
  return loan!.items!.length && !(isCursed(item) && !freeSlots(next)) ? next : endOffer(next, 'return');
}

/** You don't want this one back. */
export function dropReturn(run: Run, item: TrinketId): Run {
  const { loan } = run;
  return loan?.items
    ? { ...run, loan: { ...loan, items: loan.items.filter((id) => id !== item) } }
    : run;
}

/** Hands you whatever he brought, if there's room for all of it. Otherwise you have to choose. */
export function meetVince(run: Run, random: Random = Math.random): { run: Run; got?: TrinketId[] } {
  const next = refreshLoan(run, random);
  const items = next.loan?.items;
  if (!items || items.length > freeSlots(next)) return { run: next };
  return { run: setTrinkets(endOffer(next, 'return'), [...next.trinkets, ...items], random), got: items };
}

/** Lends Vince something. Whatever is in the pig goes with it. */
export function lend(run: Run, id: TrinketId, random: Random = Math.random): Run {
  if (!run.trinkets.includes(id) || run.loan) return run;
  return setTrinkets(startLoan(run, id), run.trinkets.filter((other) => other !== id), random);
}

/** Claims what you won in a drawing, or passes on it. */
export function claimPrize(run: Run, payment: Payment | undefined, random: Random = Math.random): Run | undefined {
  const { held } = run.raffle;
  if (!held) return undefined;
  if (held.winner !== 'you' || !payment) return closeDrawing(run);
  // You could have bought the same thing on the way here
  const prize = hasPrize(run, held.prize) ? rollPrize(run, held.prize.type, random) : held.prize;
  return trade(closeDrawing(run), { prize }, payment, random);
}

// The trinket counter at the stand

export function sellPrice({ peak }: Run): number {
  return fives(peak * SELL_SHARE);
}

export function removePrice({ peak }: Run): number {
  return fives(peak * REMOVE_SHARE);
}

/** Why the counter won't take it off you. */
export function whyNotRemove(run: Run, id: TrinketId): string | undefined {
  const isShort = isCursed(id) && isBroke({ chips: run.chips - removePrice(run) });
  return isShort ? 'You can’t afford to be rid of it.' : undefined;
}

/** Sells a normal trinket, or pays to be rid of a cursed one. */
export function removeTrinket(run: Run, id: TrinketId, random: Random = Math.random): Run {
  if (!run.trinkets.includes(id) || whyNotRemove(run, id)) return run;
  const next = setTrinkets(run, run.trinkets.filter((other) => other !== id), random);
  if (!isCursed(id)) return addChips(next, sellPrice(run));
  return { ...addChips(next, -removePrice(run)), night: { ...run.night, hasSpent: true } };
}

// The Blender

const TIER_IDS = Object.keys(TIERS) as Tier[];

/** What tier comes out of two of this one, if anything can. It skips a tier you already have all of. */
export function blendedTier(run: Run, from: Tier, using: readonly PerkId[] = []): Tier | undefined {
  const blenders = copies(run, 'blender');
  if (!blenders || from === 'legendary') return undefined;
  const start = Math.min(TIER_IDS.length - 1, TIER_IDS.indexOf(from) + blenders);
  return TIER_IDS.slice(start).find((tier) => blendable(run, tier, using).length);
}

function blendable({ perks }: Run, tier: Tier, using: readonly PerkId[]): PerkId[] {
  const kept = perks.filter(({ id }) => !using.includes(id)).map(({ id }) => id);
  return PERK_IDS.filter((id) => id !== 'mystery' && PERKS[id].tier === tier && !kept.includes(id));
}

/** Makes two snacks of the same tier into a better one. */
export function blend(
  run: Run,
  using: readonly PerkId[],
  random: Random = Math.random,
): { run: Run; got?: PerkId } {
  const [a, b] = using.map((id) => run.perks.find((perk: Perk) => perk.id === id));
  if (using.length !== 2 || !a || !b || a === b) return { run };
  const { tier } = PERKS[a.id];
  const into = PERKS[b.id].tier === tier && blendedTier(run, tier, using);
  if (!into) return { run };
  const got = pick(blendable(run, into, using), random);
  const kept = run.perks.filter(({ id }) => !using.includes(id));
  return { got, run: { ...run, perks: [...kept, newPerk(got, run.peak)] } };
}
