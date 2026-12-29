import { Extra, STARTING_CHIPS } from '../casino/casino-rules';
import { NO_STATS, readStats, RunStats } from '../casino/casino-stats';
import { basePrice, BROKE_BELOW, fives, HotTable, newPerk, Perk, PERK_IDS, PerkId, PERKS, rollPerk, usePerks } from './perks';
import { isTable, TableId, TABLES } from './tables';

type Random = () => number;

export const ROUNDS_PER_HOUR = 12;
/** Last this long and the casino runs out of money. 8 PM to 4 AM. */
export const LAST_ROUND = 96;
const OPENS_AT = 20 * 60;
export const TRAY_SIZE = 3;
const STOCK_SIZE = 3;
export const HOT_BONUS = 0.2;

export type RoleId = 'tourist' | 'regular' | 'hustler';

export const ROLES: { id: RoleId; name: string; perk: string; bio: string }[] = [
  {
    id: 'tourist',
    name: 'Tourist',
    perk: 'Starts with a free mystery basket.',
    bio: 'Came for the buffet. There is no buffet.',
  },
  {
    id: 'regular',
    name: 'Regular',
    perk: '20% off at concessions.',
    bio: 'Has a stool. The stool has a dent. The dent has a name.',
  },
  {
    id: 'hustler',
    name: 'Hustler',
    perk: 'Hot tables pay double the bonus.',
    bio: 'Has a system. The system is vibes.',
  },
];

/** One night at the casino. */
export interface Run {
  name: string;
  role: RoleId;
  chips: number;
  peak: number;
  /** Counted the way each game counts them, so some rounds have several. */
  hands: number;
  /** Bets settled, which is what moves the clock. */
  rounds: number;
  /** Wins in a row. */
  streak: number;
  /** The table that pays extra until the hour is up. */
  hot: TableId;
  /** What concessions has until then. */
  stock: { id: PerkId; isSold: boolean }[];
  /** How many times you had them restock this hour. */
  restocks: number;
  perks: Perk[];
  /** The table you're sitting at. */
  at?: TableId;
  /** The chips before the hand you're in the middle of. */
  chipsBefore: number;
  /** For the summary at the end. Missing for a night that started before these were counted. */
  stats?: RunStats;
}

export function newRun(name: string, role: RoleId, random: Random = Math.random): Run {
  const chips = STARTING_CHIPS;
  const run: Run = {
    name,
    role,
    chips,
    peak: chips,
    hands: 0,
    rounds: 0,
    streak: 0,
    hot: pick(TABLES, random).id,
    stock: [],
    restocks: 0,
    perks: role === 'tourist' ? [newPerk(rollPerk(['mystery'], random), chips)] : [],
    chipsBefore: chips,
    stats: NO_STATS,
  };
  return { ...run, stock: rollStock(run, random) };
}

/** Such as 11:35 PM. */
export function clock({ rounds }: Run): string {
  const time = OPENS_AT + rounds * (60 / ROUNDS_PER_HOUR);
  const hour = Math.floor(time / 60) % 24;
  const minutes = String(time % 60).padStart(2, '0');
  return `${hour % 12 || 12}:${minutes} ${hour < 12 ? 'AM' : 'PM'}`;
}

export function isBroke({ chips }: Run): boolean {
  return chips < BROKE_BELOW;
}

/** The casino went under before you did. */
export function isOver({ rounds }: Run): boolean {
  return rounds >= LAST_ROUND;
}

/** What wins at the hot table pay on top, and the most that can be. */
export function hotBonus({ role, peak }: Run): HotTable {
  const times = role === 'hustler' ? 2 : 1;
  return { share: HOT_BONUS * times, limit: fives(peak * 0.03) * times };
}

/**
 * Settles a round: moves the clock, uses up perks, and changes the stock and the hot table on the
 * hour. The extras still have to be added to the chips.
 */
export function finishRound(
  run: Run,
  table: TableId,
  chipsBefore: number,
  chips: number,
  random: Random = Math.random,
): { run: Run; extras: Extra[] } {
  const net = chips - chipsBefore;
  const isWin = net > 0 || (net < 0 && run.perks.some(({ id }) => id === 'sushi'));
  // A push doesn't break a streak
  const streak = isWin ? run.streak + 1 : net < 0 ? 0 : run.streak;
  const { extras, perks } = usePerks(
    run.perks,
    { table, won: Math.max(0, net), lost: Math.max(0, -net), streak, chips },
    table === run.hot ? hotBonus(run) : undefined,
  );

  const next: Run = { ...run, streak, perks, rounds: run.rounds + 1 };
  if (next.rounds % ROUNDS_PER_HOUR || isOver(next)) return { run: next, extras };
  next.hot = pick(TABLES.filter(({ id }) => id !== run.hot), random).id;
  next.restocks = 0;
  next.stock = rollStock(next, random);
  return { run: next, extras };
}

export function priceOf({ role, peak }: Run, id: PerkId): number {
  const price = basePrice(id, peak) * (role === 'regular' ? 0.8 : 1);
  return Math.round(price / 5) * 5;
}

/** Why you can't have it, if you can't. */
export function whyNot(run: Run, index: number): string | undefined {
  const item = run.stock[index];
  if (!item || item.isSold) return 'Sold out.';
  if (run.perks.length >= TRAY_SIZE) return 'Your hands are full. Toss something.';
  // It has to leave enough for a bet
  if (run.chips - priceOf(run, item.id) < BROKE_BELOW) return "You can't afford that.";
  return undefined;
}

/** Buys something from the stand. A mystery basket gets opened on the spot. */
export function buy(run: Run, index: number, random: Random = Math.random): { run: Run; got?: PerkId } {
  if (whyNot(run, index)) return { run };
  const { id } = run.stock[index];
  const owned = run.perks.map((perk) => perk.id);
  const got = id === 'mystery' ? rollPerk(['mystery', ...owned], random) : id;
  const chips = run.chips - priceOf(run, id);
  return {
    got,
    run: {
      ...run,
      chips,
      chipsBefore: chips,
      perks: [...run.perks, newPerk(got, run.peak)],
      stock: run.stock.map((item, i) => (i === index ? { ...item, isSold: true } : item)),
    },
  };
}

export function toss(run: Run, id: PerkId): Run {
  return { ...run, perks: run.perks.filter((perk) => perk.id !== id) };
}

/** Doubles every time, until the hour is up. */
export function restockPrice({ peak, restocks }: Run): number {
  return Math.round((peak * 0.02) / 10) * 10 * 2 ** restocks;
}

export function canRestock(run: Run): boolean {
  return run.chips - restockPrice(run) >= BROKE_BELOW;
}

export function restock(run: Run, random: Random = Math.random): Run {
  if (!canRestock(run)) return run;
  const chips = run.chips - restockPrice(run);
  const next = { ...run, chips, chipsBefore: chips, restocks: run.restocks + 1 };
  return { ...next, stock: rollStock(next, random) };
}

/** Nothing you already have, and nothing twice. */
function rollStock({ perks }: Run, random: Random): Run['stock'] {
  const taken = perks.map(({ id }) => id);
  return Array.from({ length: STOCK_SIZE }, () => {
    const id = rollPerk(taken, random);
    taken.push(id);
    return { id, isSold: false };
  });
}

/** What comes out of storage could be missing, from an older version, or edited by hand. */
export function readRun(value: unknown): Run | undefined {
  const run = (value ?? {}) as Partial<Run>;
  const { name, role, chips, peak, hands, rounds, streak, restocks, chipsBefore } = run;
  const isValid =
    typeof name === 'string' &&
    ROLES.some(({ id }) => id === role) &&
    [chips, peak, hands, rounds, streak, restocks, chipsBefore].every(isCount) &&
    isTable(run.hot) &&
    (run.at === undefined || isTable(run.at)) &&
    Array.isArray(run.stock) &&
    run.stock.every((item) => isPerkId(item?.id)) &&
    Array.isArray(run.perks) &&
    run.perks.every(
      (perk) =>
        isPerkId(perk?.id) &&
        isCount(perk.limit) &&
        isCount(perk.left) &&
        (perk.tables === undefined || Array.isArray(perk.tables)),
    );
  return isValid ? { ...(run as Run), stats: readStats(run.stats) } : undefined;
}

function isPerkId(value: unknown): value is PerkId {
  return PERK_IDS.includes(value as PerkId);
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

export function pick<T>(items: readonly T[], random: Random = Math.random): T {
  return items[Math.floor(random() * items.length)];
}
