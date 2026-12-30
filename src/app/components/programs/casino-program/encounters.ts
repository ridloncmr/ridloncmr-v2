import type { Run } from './casino-run';
import type { Deal, PatronId, Prize } from './drawing';
import { fives } from './perks';
import { isCursed, isTrinket, rollTrinkets, TrinketId } from './trinkets';

type Random = () => number;

/** People on the floor who have something for you, for a while. */
export type VisitorId = 'drunk' | 'bathroom' | 'vince';

/** One of the times someone shows up. */
export interface Visit {
  who: VisitorId;
  /** On the clock, in rounds since 8 PM. */
  at: number;
  /** What they have with them, once they're here. */
  items?: TrinketId[];
  /** You already dealt with them. */
  isDone?: boolean;
}

/** What Vince borrowed. */
export interface Loan {
  id: TrinketId;
  /** When he's done with it, in rounds. */
  back: number;
  /** What he brought back, once he has. Nothing, if he forgot. */
  items?: TrinketId[];
}

/** When everyone shows up, give or take, in rounds. */
const WINDOWS: { who: VisitorId; from: number; to: number }[] = [
  { who: 'drunk', from: 3, to: 14 },
  { who: 'drunk', from: 40, to: 60 },
  { who: 'bathroom', from: 15, to: 30 },
  { who: 'bathroom', from: 50, to: 75 },
  { who: 'vince', from: 20, to: 35 },
  { who: 'vince', from: 54, to: 70 },
];
/** How long they wait for you, in rounds. */
const PATIENCE = 8;
/** Vince doesn't ask for anything after 2 AM. */
const LAST_ASK = 72;
const LOAN_TIME = 12;
/** What the Drunk wants, as a share of the most chips you've held. */
const DRUNK_PRICE = 0.1;

export function rollVisits(random: Random): Visit[] {
  return WINDOWS.map(({ who, from, to }) => ({ who, at: from + Math.floor(random() * (to - from + 1)) }));
}

/** Something that's waiting for you on the floor. */
export type Offer =
  | { type: 'drunk'; items: TrinketId[]; price: number }
  | { type: 'bathroom'; items: TrinketId[] }
  /** Vince is back. */
  | { type: 'return'; items: TrinketId[] }
  /** Vince wants to borrow something. */
  | { type: 'ask' }
  /** Someone won a drawing, and would rather have something else. */
  | ({ type: 'deal' } & Deal);

/** Who's waiting for you on the floor. */
export type Host = VisitorId | PatronId;

function isHere({ at, items, isDone }: Visit, { rounds }: Run): boolean {
  return !!items && !isDone && rounds < at + PATIENCE;
}

function canAsk({ loan, trinkets, rounds }: Run): boolean {
  return !loan && trinkets.length > 0 && rounds <= LAST_ASK;
}

/** What everyone on the floor has for you right now. Nobody offers you what you already have. */
export function offersFor(run: Run): Partial<Record<Host, Offer>> {
  const { loan, deal, trinkets } = run;
  const isNew = (id: TrinketId) => !trinkets.includes(id) && id !== loan?.id && !loan?.items?.includes(id);
  const offers: Partial<Record<Host, Offer>> = {};
  for (const visit of run.visits.filter((visit) => isHere(visit, run))) {
    const items = visit.items!.filter(isNew);
    if (visit.who === 'vince') {
      if (canAsk(run)) offers.vince = { type: 'ask' };
    } else if (items.length) {
      offers[visit.who] =
        visit.who === 'drunk'
          ? { type: 'drunk', items, price: fives(run.peak * DRUNK_PRICE) }
          : { type: 'bathroom', items };
    }
  }
  if (deal && !hasPrize(run, deal.prize)) offers[deal.who] = { type: 'deal', ...deal };
  // He gives before he takes
  if (loan?.items) offers.vince = { type: 'return', items: loan.items };
  return offers;
}

export function hasPrize({ trinkets, perks, loan }: Run, prize: Prize): boolean {
  if (prize.type === 'trinket') {
    return trinkets.includes(prize.id) || loan?.id === prize.id || !!loan?.items?.includes(prize.id);
  }
  return prize.type === 'snack' && perks.some(({ id }) => id === prize.id);
}

/** Has everyone show up who's due. Returns who just did. */
export function moveVisitors(run: Run, random: Random): { run: Run; arrivals: Offer['type'][] } {
  const arrivals: Offer['type'][] = [];
  const visits = run.visits.map((visit) => {
    const { who, at, items, isDone } = visit;
    if (isDone || items || run.rounds < at || run.rounds >= at + PATIENCE) return visit;
    if (who === 'vince') {
      // He keeps an eye on you until you have something
      if (!canAsk(run)) return visit;
      arrivals.push('ask');
      return { ...visit, items: [] };
    }
    const isBathroom = who === 'bathroom';
    arrivals.push(who);
    return { ...visit, items: rollTrinkets(run, isBathroom ? 1 : 2, random, { cursed: isBathroom }) };
  });
  let { loan } = run;
  if (loan && !loan.items && run.rounds >= loan.back) {
    loan = { ...loan, items: rollReturn(run, loan, random) };
    arrivals.push('return');
  }
  return { run: { ...run, visits, loan }, arrivals };
}

/** Half the time it's something else, and a quarter each that it's two or that he forgot. */
function rollReturn(run: Run, { id }: Loan, random: Random): TrinketId[] {
  const roll = random();
  return rollTrinkets(run, roll < 0.5 ? 1 : roll < 0.75 ? 2 : 0, random, { cursed: isCursed(id) });
}

/** He brings back what you've picked up since, so he goes through his pockets again. */
export function refreshLoan(run: Run, random: Random): Run {
  const { loan, trinkets } = run;
  if (!loan?.items?.some((id) => trinkets.includes(id))) return run;
  const kept = loan.items.filter((id) => !trinkets.includes(id));
  const more = rollTrinkets(run, loan.items.length - kept.length, random, { cursed: isCursed(loan.id) });
  return { ...run, loan: { ...loan, items: [...kept, ...more] } };
}

export function startLoan(run: Run, id: TrinketId): Run {
  return { ...endOffer(run, 'ask'), loan: { id, back: run.rounds + LOAN_TIME } };
}

/** You're done with this one, however it went. */
export function endOffer(run: Run, type: Offer['type']): Run {
  if (type === 'return') return { ...run, loan: undefined };
  if (type === 'deal') return { ...run, deal: undefined };
  const who = type === 'ask' ? 'vince' : type;
  return {
    ...run,
    visits: run.visits.map((visit) =>
      visit.who === who && isHere(visit, run) ? { ...visit, isDone: true } : visit,
    ),
  };
}

// What comes out of storage could be missing, from an older version, or edited by hand

export function readVisits(value: unknown): Visit[] | undefined {
  const isValid =
    Array.isArray(value) &&
    value.every(
      (visit: Partial<Visit> | null) =>
        WINDOWS.some(({ who }) => who === visit?.who) &&
        Number.isSafeInteger(visit!.at) &&
        (visit!.items === undefined || areTrinkets(visit!.items)),
    );
  return isValid ? value : undefined;
}

export function readLoan(value: unknown): Loan | undefined {
  const loan = value as Partial<Loan> | null | undefined;
  const isValid =
    isTrinket(loan?.id) &&
    Number.isSafeInteger(loan.back) &&
    (loan.items === undefined || areTrinkets(loan.items));
  return isValid ? (loan as Loan) : undefined;
}

function areTrinkets(value: unknown): value is TrinketId[] {
  return Array.isArray(value) && value.every(isTrinket);
}
