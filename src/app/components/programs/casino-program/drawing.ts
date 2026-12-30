import type { Run } from './casino-run';
import { hasPrize } from './encounters';
import { fives, PerkId, PERK_IDS, PERKS, pick, pickWeighted, Tier } from './perks';
import { isTrinket, rollTrinkets, TrinketId } from './trinkets';

type Random = () => number;

/** 10 PM, midnight and 2 AM, in rounds. */
export const DRAWING_ROUNDS = [24, 48, 72];

export type PatronId = 'earl' | 'barb' | 'vince' | 'sal';
export const PATRON_IDS: PatronId[] = ['earl', 'barb', 'vince', 'sal'];
export type EntrantId = 'you' | PatronId;
export const ENTRANT_IDS: EntrantId[] = ['you', ...PATRON_IDS];

export type Prize =
  | { type: 'trinket'; id: TrinketId }
  | { type: 'snack'; id: PerkId }
  /** The amount is settled at the drawing. */
  | { type: 'chips'; amount?: number };
export type PrizeType = Prize['type'];
export const PRIZE_TYPES: PrizeType[] = ['trinket', 'snack', 'chips'];

/** One that's been held, from the winner being picked until you've seen it and claimed what's yours. */
export interface Drawing {
  /** When it was, in rounds. */
  round: number;
  prize: Prize;
  tickets: Record<EntrantId, number>;
  winner: EntrantId;
  /** Only for trying it out. */
  isTest?: boolean;
}

/** Everything about the drawings that outlasts a round. */
export interface Raffle {
  /** What there's still to win tonight, first come first. */
  left: PrizeType[];
  /** The next prize, which everyone knows about. */
  next?: Prize;
  /** Yours, for the next one. */
  tickets: number;
  /** Waiting for you to look. */
  held?: Drawing;
}

/** What a patron who won wants for it, until the next drawing. */
export interface Deal {
  who: PatronId;
  prize: Prize;
  price?: number;
  /** What you'd have to hand over instead of chips. */
  gives?: 'snack' | 'trinket';
}

const CHIPS_SHARE = 0.25;
const LEGENDARY_ODDS = 0.1;
const FEWEST_TICKETS = 3;
const MOST_TICKETS = 9;

/** The chips they want are a share of the most you've held. Without any terms, there's no deal. */
const TERMS: Record<PatronId, Partial<Record<PrizeType, { share?: number; gives?: Deal['gives'] }>>> = {
  earl: { trinket: { share: 0.1 }, snack: { share: 0.05 } },
  // She already ate the snack
  barb: { trinket: { gives: 'snack' } },
  vince: { trinket: { gives: 'trinket' }, snack: { gives: 'snack' } },
  sal: { trinket: { share: 0.2 }, snack: { share: 0.1 } },
};

/** Puts the prizes in order. The run needs everything else already. */
export function newRaffle(run: Omit<Run, 'raffle'>, random: Random): Raffle {
  const types = [...PRIZE_TYPES];
  const left: PrizeType[] = [];
  while (types.length) left.push(...types.splice(Math.floor(random() * types.length), 1));
  // Some of them are over, if it's a night from before there were any
  left.splice(0, DRAWING_ROUNDS.filter((round) => round <= run.rounds).length);
  return { left, next: left.length ? rollPrize(run as Run, left[0], random) : undefined, tickets: 0 };
}

export function rollPrize(run: Run, type: PrizeType, random: Random): Prize {
  if (type === 'trinket') {
    const [id] = rollTrinkets(run, 1, random);
    return { type, id };
  }
  if (type === 'snack') {
    const inTier = (tier: Tier) =>
      PERK_IDS.filter((id) => PERKS[id].tier === tier && !run.perks.some((perk) => perk.id === id));
    const [epic, legendary] = [inTier('epic'), inTier('legendary')];
    const wantsLegendary = random() < LEGENDARY_ODDS;
    const options = (wantsLegendary ? legendary.length : !epic.length) ? legendary : epic;
    if (options.length) return { type, id: pick(options, random) };
  }
  return { type: 'chips' };
}

/** When the next one is, in rounds, if there is one. */
export function nextDrawing({ rounds }: Pick<Run, 'rounds'>): number | undefined {
  return DRAWING_ROUNDS.find((round) => round > rounds);
}

/** Picks the winner and settles what's next. You find out when you look. */
export function holdDrawing(run: Run, random: Random): Run {
  const { left, next, tickets } = run.raffle;
  if (!next) return run;
  const [, ...rest] = left;
  const held = draw(run, next, tickets, random);
  const after: Run = { ...run, deal: undefined };
  return {
    ...after,
    raffle: { left: rest, next: rest.length ? rollPrize(after, rest[0], random) : undefined, tickets: 0, held },
  };
}

function draw(run: Run, prize: Prize, yours: number, random: Random): Drawing {
  // You might have found the same thing since they announced it
  const { type, ...rest } = hasPrize(run, prize) ? rollPrize(run, prize.type, random) : prize;
  const tickets = { you: yours, ...rollTickets(random) };
  return {
    round: run.rounds,
    prize: type === 'chips' ? { type, amount: fives(run.peak * CHIPS_SHARE) } : ({ type, ...rest } as Prize),
    tickets,
    winner: pickWeighted(ENTRANT_IDS, (id) => tickets[id], random),
  };
}

function rollTickets(random: Random): Record<PatronId, number> {
  const roll = () => FEWEST_TICKETS + Math.floor(random() * (MOST_TICKETS - FEWEST_TICKETS + 1));
  return { earl: roll(), barb: roll(), vince: roll(), sal: roll() };
}

/** One for development, with every combination of prize and winner in turn. The real ones aren't affected. */
export function testDrawing(run: Run, count: number, random: Random): Run {
  const type = PRIZE_TYPES[Math.floor(count / ENTRANT_IDS.length) % PRIZE_TYPES.length];
  const winner = ENTRANT_IDS[count % ENTRANT_IDS.length];
  const held = draw(run, rollPrize(run, type, random), Math.max(1, run.raffle.tickets), random);
  return { ...run, raffle: { ...run.raffle, held: { ...held, winner, isTest: true } } };
}

/** What the winner wants for it, if that isn't you and they'd rather have something else. */
export function dealFor({ winner, prize }: Drawing, peak: number): Deal | undefined {
  const terms = winner !== 'you' && TERMS[winner][prize.type];
  if (!terms) return undefined;
  const { share, gives } = terms;
  return { who: winner, prize, ...(share && { price: fives(peak * share) }), ...(gives && { gives }) };
}

/** You've seen it. If a patron won, they're on the floor now. */
export function closeDrawing(run: Run): Run {
  const { held, ...raffle } = run.raffle;
  if (!held) return run;
  const deal = held.winner === 'you' ? run.deal : dealFor(held, run.peak);
  return { ...run, raffle, deal };
}

// What comes out of storage could be missing, from an older version, or edited by hand

export function readRaffle(value: unknown): Raffle | undefined {
  const raffle = value as Partial<Raffle> | null | undefined;
  const { left, next, tickets, held } = raffle ?? {};
  const isValid =
    Array.isArray(left) &&
    left.every((type) => PRIZE_TYPES.includes(type)) &&
    (left.length ? isPrize(next) : !next) &&
    isCount(tickets) &&
    (held === undefined || isDrawing(held));
  return isValid ? (raffle as Raffle) : undefined;
}

export function readDeal(value: unknown): Deal | undefined {
  const deal = value as Partial<Deal> | null | undefined;
  const isValid =
    PATRON_IDS.includes(deal?.who as PatronId) &&
    isPrize(deal!.prize) &&
    deal!.prize.type !== 'chips' &&
    (deal!.price === undefined || isCount(deal!.price)) &&
    (deal!.gives === undefined || deal!.gives === 'snack' || deal!.gives === 'trinket');
  return isValid ? (deal as Deal) : undefined;
}

function isDrawing(value: unknown): value is Drawing {
  const { round, prize, tickets, winner } = (value ?? {}) as Partial<Drawing>;
  return (
    isCount(round) &&
    isPrize(prize) &&
    (prize.type !== 'chips' || isCount(prize.amount)) &&
    ENTRANT_IDS.every((id) => isCount(tickets?.[id])) &&
    ENTRANT_IDS.includes(winner as EntrantId)
  );
}

function isPrize(value: unknown): value is Prize {
  const prize = value as Partial<Prize> | null | undefined;
  if (prize?.type === 'trinket') return isTrinket(prize.id);
  if (prize?.type === 'snack') return PERK_IDS.includes(prize.id as PerkId);
  return prize?.type === 'chips';
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}
