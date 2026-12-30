import { Extra, STARTING_CHIPS } from '../casino/casino-rules';
import { NO_STATS, readStats, RunStats } from '../casino/casino-stats';
import {
  basePrice,
  BROKE_BELOW,
  fives,
  fivesDown,
  HOT_COLOR,
  HouseBonus,
  newPerk,
  Perk,
  PERK_IDS,
  PerkId,
  rollPerk,
  usePerks,
} from './perks';
import { isTable, TableId, TABLES } from './tables';
import { isTitle, TitleId, TitleRound, TitleRules, TITLES } from './titles';

type Random = () => number;

export const ROUNDS_PER_HOUR = 12;
/** Last this long and the casino runs out of money. 8 PM to 4 AM. */
export const LAST_ROUND = 96;
const OPENS_AT = 20 * 60;
export const TRAY_SIZE = 3;
const STOCK_SIZE = 3;
export const HOT_BONUS = 0.2;

/** What a night looks like so far, for the titles that care. */
export interface Night {
  /** Whether you've paid for anything at concessions. */
  hasSpent: boolean;
  losses: number;
  /** Losses in a row. */
  slump: number;
  /** The fewest chips you've had after a round. */
  low: number;
  wonAt: TableId[];
}

/** One night at the casino. */
export interface Run {
  name: string;
  /** The title you're playing as, if you have one. */
  role?: TitleId;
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
  night: Night;
  /** Saved for the next night, however this one ends. */
  sock?: number;
  /** What you started with on top of the usual, from the last night's sock. */
  brought?: number;
  /** You already had them deal again since you sat down. */
  hasRedealt?: boolean;
}

/** All that fits in a sock. */
export const SOCK_SIZE = 5000;

export const TITLE_COLOR = 'var(--color-accent-alt)';
/** For what a title costs you. */
const COST_COLOR = 'var(--color-text-subtle)';

export function rulesFor({ role }: Pick<Run, 'role'>): TitleRules {
  return role ? TITLES[role].rules : {};
}

export function traySize(run: Pick<Run, 'role'>): number {
  return rulesFor(run).traySize ?? TRAY_SIZE;
}

export function newRun(
  name: string,
  role?: TitleId,
  random: Random = Math.random,
  brought = 0,
): Run {
  const { chips: usual = STARTING_CHIPS, snacks = [], hasGifts } = rulesFor({ role });
  const chips = usual + brought;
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
    perks: [],
    chipsBefore: chips,
    brought,
    stats: NO_STATS,
    night: { hasSpent: false, losses: 0, slump: 0, low: chips, wonAt: [] },
  };
  for (const id of snacks) {
    run.perks = [...run.perks, newPerk(id === 'mystery' ? rollSnack(run, random) : id, chips)];
  }
  if (hasGifts) run.perks = [...run.perks, newPerk(rollSnack(run, random), chips)];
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

/** What wins at the hot table pay on top, and the most that can be. Nothing at all with some titles. */
export function hotBonus(run: Run): { share: number; limit: number } {
  const { hotTimes = 1, hasNoHotLimit } = rulesFor(run);
  const limit = hasNoHotLimit ? Infinity : fives(run.peak * 0.03 * hotTimes);
  return { share: HOT_BONUS * hotTimes, limit };
}

/** A round at a table that just ended, before anything was added to it. */
export interface TableRound {
  table: TableId;
  chipsBefore: number;
  chips: number;
  staked: number;
}

/**
 * Settles a round: moves the clock, uses up perks, and changes the stock and the hot table on the
 * hour. The extras still have to be added to the chips.
 */
export function finishRound(
  run: Run,
  { table, chipsBefore, chips, staked }: TableRound,
  random: Random = Math.random,
): { run: Run; extras: Extra[]; gift?: PerkId } {
  const rules = rulesFor(run);
  const net = chips - chipsBefore;
  const isWin = net > 0 || (net < 0 && run.perks.some(({ id }) => id === 'sushi'));
  const isLoss = net < 0 && !isWin;
  // A push doesn't break a streak, either kind
  const streak = isWin ? run.streak + 1 : isLoss ? 0 : run.streak;
  const slump = isLoss ? run.night.slump + 1 : isWin ? 0 : run.night.slump;
  const round: TitleRound = {
    table,
    rounds: run.rounds,
    streak,
    slump,
    staked,
    chipsBefore,
    hasWonHere: run.night.wonAt.includes(table),
  };
  const title = run.role ? TITLES[run.role].name : '';

  const extras: Extra[] = [];
  let total = net;
  const add = (...more: Extra[]) => {
    for (const extra of more) {
      if (!extra.amount) continue;
      extras.push(extra);
      total += extra.amount;
    }
  };

  if (rules.isDoubled) {
    add({ name: title, label: 'x2', color: TITLE_COLOR, amount: doubleUp(net, staked, chipsBefore) });
  }
  const { extras: paid, perks } = usePerks(
    run.perks,
    {
      table,
      won: Math.max(0, total),
      lost: Math.max(0, -total),
      streak,
      chips: chipsBefore + total,
    },
    bonusesFor(run, round),
  );
  add(...paid);

  const cut = rules.cut?.(round) ?? 0;
  const { sockTimes } = rules;
  let sock = run.sock ?? 0;
  let taken = fivesDown(Math.max(0, total) * cut);
  if (sockTimes) {
    // Once it's full, there's nothing left to take it for
    taken = Math.min(taken, fivesDown(Math.max(0, SOCK_SIZE - sock) / sockTimes));
    sock += taken * sockTimes;
  }
  add({
    name: sockTimes ? 'Sock' : title,
    label: `-${Math.round(cut * 100)}%`,
    color: COST_COLOR,
    amount: -taken,
  });
  if (rules.rake) {
    add({ name: 'House cut', label: '', color: TITLE_COLOR, amount: fivesDown(staked * rules.rake) });
  }

  const rounds = run.rounds + 1;
  const isHour = rounds % ROUNDS_PER_HOUR === 0;
  if (isHour && rules.hourly) {
    add({ name: 'Second wind', label: '', color: TITLE_COLOR, amount: fives(run.peak * rules.hourly) });
  }
  if (isHour && rules.payroll) {
    const owed = (rules.payroll * rounds) / ROUNDS_PER_HOUR;
    const amount = -Math.min(owed, chipsBefore + total);
    add({ name: 'Payroll', label: '', color: 'var(--color-accent)', amount });
  }

  const next: Run = {
    ...run,
    streak,
    perks,
    rounds,
    sock,
    night: {
      ...run.night,
      slump,
      losses: run.night.losses + (isLoss ? 1 : 0),
      low: Math.min(run.night.low, chipsBefore + total),
      wonAt: isWin && !round.hasWonHere ? [...run.night.wonAt, table] : run.night.wonAt,
    },
  };
  if (!isHour || isOver(next)) return { run: next, extras };
  const gift =
    rules.hasGifts && perks.length < traySize(run) ? rollSnack(next, random) : undefined;
  if (gift) next.perks = [...perks, newPerk(gift, run.peak)];
  next.hot = pick(TABLES.filter(({ id }) => id !== run.hot), random).id;
  next.restocks = 0;
  next.stock = rollStock(next, random);
  return { run: next, extras, gift };
}

/** The same again, as if you'd bet twice as much, or whatever you had left if that's less. */
function doubleUp(net: number, staked: number, chipsBefore: number): number {
  if (!staked) return 0;
  const covered = Math.min(1, Math.max(0, chipsBefore - staked) / staked);
  return Math.sign(net) * fivesDown(Math.abs(net) * covered);
}

/** What the hot table and your title pay on a round. */
function bonusesFor(run: Run, round: TitleRound): HouseBonus[] {
  const bonuses: HouseBonus[] = [];
  const hot = hotBonus(run);
  if (round.table === run.hot && hot.share) {
    bonuses.push({
      name: 'Hot table',
      label: `+${Math.round(hot.share * 100)}%`,
      color: HOT_COLOR,
      limit: hot.limit,
      amount: ({ won }) => won * hot.share,
    });
  }
  if (!run.role) return bonuses;
  const { name, rules } = TITLES[run.role];
  const winBonus = rules.winBonus?.(round);
  const refund = rules.refund?.(round);
  if (winBonus) {
    const { share, label } = winBonus;
    bonuses.push({
      name,
      label,
      color: TITLE_COLOR,
      limit: Infinity,
      amount: ({ won }) => won * share,
    });
  }
  if (refund) {
    const { share, label } = refund;
    bonuses.push({
      name,
      label,
      color: TITLE_COLOR,
      limit: Infinity,
      amount: ({ lost }) => lost * share,
    });
  }
  return bonuses;
}

/** What's in a mystery basket: anything you don't have, except another one. */
function rollSnack(run: Pick<Run, 'role' | 'perks'>, random: Random): PerkId {
  const owned = run.perks.map(({ id }) => id);
  return rollPerk(['mystery', ...owned], random, rulesFor(run).legendaryTimes);
}

export function priceOf(run: Run, id: PerkId): number {
  const price = basePrice(id, run.peak) * (rulesFor(run).prices ?? 1);
  return Math.round(price / 5) * 5;
}

/** Why you can't have it, if you can't. */
export function whyNot(run: Run, index: number): string | undefined {
  const item = run.stock[index];
  if (!item || item.isSold) return 'Sold out.';
  if (run.perks.length >= traySize(run)) return 'Your hands are full. Toss something.';
  // It has to leave enough for a bet
  if (run.chips - priceOf(run, item.id) < BROKE_BELOW) return "You can't afford that.";
  return undefined;
}

/** Buys something from the stand. A mystery basket gets opened on the spot. */
export function buy(run: Run, index: number, random: Random = Math.random): { run: Run; got?: PerkId } {
  if (whyNot(run, index)) return { run };
  const { id } = run.stock[index];
  const got = id === 'mystery' ? rollSnack(run, random) : id;
  const chips = run.chips - priceOf(run, id);
  return {
    got,
    run: {
      ...run,
      chips,
      chipsBefore: chips,
      perks: [...run.perks, newPerk(got, run.peak)],
      night: { ...run.night, hasSpent: true },
      stock: run.stock.map((item, i) => (i === index ? { ...item, isSold: true } : item)),
    },
  };
}

export function toss(run: Run, id: PerkId): Run {
  return { ...run, perks: run.perks.filter((perk) => perk.id !== id) };
}

/** Doubles every time, until the hour is up. Some titles get the first one free. */
export function restockPrice(run: Run): number {
  const { prices = 1, hasFreeRestock } = rulesFor(run);
  const paid = run.restocks - (hasFreeRestock ? 1 : 0);
  if (paid < 0) return 0;
  const price = Math.round((run.peak * 0.02) / 10) * 10 * prices;
  return Math.round(price / 5) * 5 * 2 ** paid;
}

export function canRestock(run: Run): boolean {
  return !rulesFor(run).closed && run.chips - restockPrice(run) >= BROKE_BELOW;
}

export function restock(run: Run, random: Random = Math.random): Run {
  if (!canRestock(run)) return run;
  const price = restockPrice(run);
  const chips = run.chips - price;
  const night = { ...run.night, hasSpent: run.night.hasSpent || price > 0 };
  const next = { ...run, chips, chipsBefore: chips, restocks: run.restocks + 1, night };
  return { ...next, stock: rollStock(next, random) };
}

/** Nothing you already have, and nothing twice. */
function rollStock(run: Run, random: Random): Run['stock'] {
  const { closed, stockSize = STOCK_SIZE, legendaryTimes } = rulesFor(run);
  const taken = run.perks.map(({ id }) => id);
  return Array.from({ length: closed ? 0 : stockSize }, () => {
    const id = rollPerk(taken, random, legendaryTimes);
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
    (role === undefined || isTitle(role)) &&
    (run.sock === undefined || isCount(run.sock)) &&
    (run.brought === undefined || isCount(run.brought)) &&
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
  if (!isValid) return undefined;
  return { ...(run as Run), stats: readStats(run.stats), night: readNight(run.night, chips!) };
}

/** A night from before these were kept can't earn the titles that need a clean one. */
function readNight(value: unknown, chips: number): Night {
  const { hasSpent, losses, slump, low, wonAt } = (value ?? {}) as Partial<Night>;
  const isValid =
    typeof hasSpent === 'boolean' &&
    [losses, slump, low].every(isCount) &&
    Array.isArray(wonAt) &&
    wonAt.every(isTable);
  if (!isValid) return { hasSpent: true, losses: 1, slump: 0, low: chips, wonAt: [] };
  return value as Night;
}

export function isPerkId(value: unknown): value is PerkId {
  return PERK_IDS.includes(value as PerkId);
}

export function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

export function pick<T>(items: readonly T[], random: Random = Math.random): T {
  return items[Math.floor(random() * items.length)];
}
