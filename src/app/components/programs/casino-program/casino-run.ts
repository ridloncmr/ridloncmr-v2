import { Extra, STARTING_CHIPS } from '../casino/casino-rules';
import { NO_STATS, readStats, RunStats } from '../casino/casino-stats';
import { Deal, DRAWING_ROUNDS, holdDrawing, newRaffle, Raffle, readDeal, readRaffle } from './drawing';
import { Loan, moveVisitors, Offer, readLoan, readVisits, rollVisits, Visit } from './encounters';
import {
  basePrice,
  BROKE_BELOW,
  fives,
  fivesDown,
  HOT_COLOR,
  newPerk,
  payPerk,
  Perk,
  PERK_IDS,
  PerkId,
  pick,
  REFUNDS,
  rollPerk,
  Tier,
  wearPerks,
  WIN_PERKS,
} from './perks';
import {
  brokeTimes,
  rankOf,
  readSkills,
  rescueChips,
  Skills,
  skillShare,
  snackLimit,
  spiralShare,
  TreeId,
  TREES,
} from './skills';
import { isTable, TableId, TABLES } from './tables';
import { isTitle, TitleId, TitleRound, TitleRules, TITLES } from './titles';
import { copies, isTrinket, rollFakes, TrinketId, trinketColor, TRINKET_SLOTS, TRINKETS } from './trinkets';

export { pick };

type Random = () => number;

const RACCOON_AT_STAND = '“Not with that in your coat,” says the cashier. The coat hisses.';

export const ROUNDS_PER_HOUR = 12;
/** Last this long and the casino runs out of money. 8 PM to 4 AM. */
export const LAST_ROUND = 96;
const OPENS_AT = 20 * 60;
export const TRAY_SIZE = 3;
const STOCK_SIZE = 3;
/** With Cargo Shorts: one of each. A mystery basket opens right away. */
const ALL_SNACKS = PERK_IDS.length - 1;
export const HOT_BONUS = 0.2;
/** All the chips the casino has. Win them and the night is over. */
export const VAULT = 10_000_000;
/** The most a round can be at while it's still being added up, so the numbers stay exact. */
const STEP_LIMIT = 1e12;
/** The share of your chips that makes a bet a real one. */
const REAL_BET = 0.05;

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
  /** What the clock says, counted in rounds since 8 PM. Mostly that's how many you've played. */
  rounds: number;
  /** Bets settled. */
  played: number;
  /** The clock didn't move for the last one. */
  isStopped?: boolean;
  /** Wins in a row, or whatever else counts as one. */
  streak: number;
  /** The same, but only the wins. */
  wins: number;
  /** The table that pays extra until the hour is up. Ask `isHotTable` instead, since it can be all of them. */
  hot: TableId;
  /** Where that goes next. */
  nextHot: TableId;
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
  /** Real bets lost since you sat down. */
  tableLosses: number;

  trinkets: TrinketId[];
  /** Who your Fake ID says you are. */
  fakes: TitleId[];
  /** What's in the Haunted Piggy Bank. */
  pig: number;
  /** Wins at the hot table since it last moved, for the Matchbook. */
  matches: number;

  /** When people show up on the floor with something for you. */
  visits: Visit[];
  /** What Vince has of yours. */
  loan?: Loan;
  raffle: Raffle;
  /** What the last drawing's winner wants for the prize. */
  deal?: Deal;

  /** From the gift shop. */
  skills: Skills;
  /** You've been in there tonight. */
  hasSeenShop?: boolean;
  /** Losses in a row for Grudge, which can outlast a win. */
  grudge: number;
  /** How many times you've gone broke with Rock Bottom, whatever saved you. */
  brokes: number;
  /** How many of those times it was Rock Bottom. */
  rescues: number;
  /** Clean Plate is waiting for a win. */
  hasCleanPlate: boolean;
}

/** All that fits in a sock. */
export const SOCK_SIZE = 5000;

export const TITLE_COLOR = 'var(--color-accent-alt)';
/** For what a title costs you. */
const COST_COLOR = 'var(--color-text-subtle)';

type Identity = Pick<Run, 'role'> & Partial<Pick<Run, 'fakes' | 'trinkets' | 'skills'>>;

/** The title you're playing as, then the ones on your Fake ID. */
export function titlesOf({ role, fakes = [] }: Identity): TitleId[] {
  return role ? [role, ...fakes] : fakes;
}

/**
 * What all of your titles come to. Anything that depends on the round, or that's paid by name, goes one
 * title at a time instead.
 */
export function rulesFor(run: Identity): TitleRules {
  const all = titlesOf(run).map((id) => TITLES[id].rules);
  if (all.length < 2) return all[0] ?? {};
  const [own] = run.role ? all : [];
  const times = (key: 'prices' | 'hotTimes' | 'legendaryTimes') =>
    all.reduce((product, rules) => product * (rules[key] ?? 1), 1);
  const has = (key: 'hasNoHotLimit' | 'hasFreeRestock' | 'hasGifts' | 'hasRedeal' | 'isDoubled') =>
    all.some((rules) => rules[key]);
  return {
    chips: own?.chips,
    snacks: own?.snacks,
    rake: own?.rake,
    payroll: own?.payroll,
    prices: times('prices'),
    hotTimes: times('hotTimes'),
    legendaryTimes: times('legendaryTimes'),
    hasNoHotLimit: has('hasNoHotLimit'),
    hasFreeRestock: has('hasFreeRestock'),
    hasGifts: has('hasGifts'),
    hasRedeal: has('hasRedeal'),
    isDoubled: has('isDoubled'),
    traySize: all.reduce((size, rules) => size + (rules.traySize ?? TRAY_SIZE) - TRAY_SIZE, TRAY_SIZE),
    stockSize: Math.min(...all.map(({ stockSize = STOCK_SIZE }) => stockSize)),
    closed: all.find(({ closed }) => closed)?.closed,
  };
}

export function traySize(run: Identity): number {
  if (copies(run, 'shorts')) return ALL_SNACKS;
  return (rulesFor(run).traySize ?? TRAY_SIZE) + rankOf(run, 'extrahand');
}

/** Why the stand won't sell you anything, if it won't. */
export function closedFor(run: Run): string | undefined {
  return rulesFor(run).closed ?? (copies(run, 'raccoon') ? RACCOON_AT_STAND : undefined);
}

export function newRun(
  name: string,
  role?: TitleId,
  random: Random = Math.random,
  brought = 0,
): Run {
  const { chips: usual = STARTING_CHIPS, snacks = [], hasGifts } = rulesFor({ role });
  const chips = usual + brought;
  const hot = pick(TABLES, random).id;
  const base: Omit<Run, 'raffle'> = {
    name,
    role,
    chips,
    peak: chips,
    hands: 0,
    rounds: 0,
    played: 0,
    streak: 0,
    wins: 0,
    hot,
    nextHot: pickNextHot(hot, random),
    stock: [],
    restocks: 0,
    perks: [],
    chipsBefore: chips,
    brought,
    stats: NO_STATS,
    night: { hasSpent: false, losses: 0, slump: 0, low: chips, wonAt: [] },
    tableLosses: 0,
    trinkets: [],
    fakes: [],
    pig: 0,
    matches: 0,
    visits: [],
    skills: {},
    grudge: 0,
    brokes: 0,
    rescues: 0,
    hasCleanPlate: false,
  };
  for (const id of hasGifts ? (['mystery'] as const) : snacks) {
    const got = id === 'mystery' ? rollSnack(base, random)! : id;
    base.perks = [...base.perks, newPerk(got, chips)];
  }
  const stock = rollStock(base, random);
  return { ...base, stock, visits: rollVisits(random), raffle: newRaffle(base, random) };
}

/** Such as 11:35 PM. */
export function clock({ rounds }: Pick<Run, 'rounds'>): string {
  const time = OPENS_AT + rounds * (60 / ROUNDS_PER_HOUR);
  const hour = Math.floor(time / 60) % 24;
  const minutes = String(time % 60).padStart(2, '0');
  return `${hour % 12 || 12}:${minutes} ${hour < 12 ? 'AM' : 'PM'}`;
}

export function isBroke({ chips }: Pick<Run, 'chips'>): boolean {
  return chips < BROKE_BELOW;
}

/** The casino went under before you did, either by 4 AM or because you have all of its chips. */
export function isOver({ rounds, chips }: Pick<Run, 'rounds' | 'chips'>): boolean {
  return rounds >= LAST_ROUND || chips >= VAULT;
}

/** Adds chips that don't come from a round, up to all there are, or takes some away. */
export function addChips(run: Run, amount: number): Run {
  const chips = Math.min(VAULT, run.chips + amount);
  return { ...run, chips, chipsBefore: chips, peak: Math.max(run.peak, chips) };
}

function pickNextHot(hot: TableId, random: Random): TableId {
  return pick(TABLES.filter(({ id }) => id !== hot), random).id;
}

/** Whether wins there get the hot table's bonus. When you're on fire, that's wherever you sit. */
export function isHotTable(run: Run, table: TableId): boolean {
  return isOnFire(run) || run.hot === table;
}

export function isOnFire(run: Run): boolean {
  return rankOf(run, 'onfire') > 0;
}

/** Where the hot table goes next, if you can tell, and if it's going anywhere. */
export function nextHotTable(run: Run): TableId | undefined {
  const isLastHour = run.rounds >= LAST_ROUND - ROUNDS_PER_HOUR;
  return rankOf(run, 'smoke') && !isOnFire(run) && !isLastHour ? run.nextHot : undefined;
}

/**
 * What wins at the hot table pay on top, and the most that can be. Nothing at all with some titles. The
 * streak only matters when you're on fire. It includes the win, which is the next one if you leave it out.
 */
export function hotBonus(run: Run, streak = run.streak + 1): { share: number; limit: number } {
  const { hotTimes = 1, hasNoHotLimit } = rulesFor(run);
  const matchbooks = copies(run, 'matchbook');
  const seat = rankOf(run, 'goodseat');
  const isUnlimited = hasNoHotLimit || matchbooks > 0 || isOnFire(run);
  const limit = isUnlimited ? Infinity : fives(run.peak * 0.03 * (1 + seat / 2) * hotTimes);
  const base = HOT_BONUS * (1 + matchbooks * run.matches) + 0.1 * seat;
  return { share: base * hotTimes * (isOnFire(run) ? streak : 1), limit };
}

/** What an Applause Sign multiplies a win by, with that many in a row. */
export function applauseTimes(run: Run, streak: number): number {
  return (streak - 1) ** copies(run, 'applause');
}

/** What Hunger Pangs multiply a win by, which depends on how much of your tray is empty. */
export function pangsTimes(run: Run): number {
  const empty = Math.max(0, traySize(run) - run.perks.length);
  return (0.5 + 0.5 * empty) ** copies(run, 'pangs');
}

export function handcuffTimes(run: Run): number {
  return 2 ** copies(run, 'handcuffs');
}

/** How many real bets you have to lose at a table before Handcuffs let you leave. */
export function handcuffLosses(run: Run): number {
  return 3 * copies(run, 'handcuffs');
}

/** How many of those are left. None if you can't play on, or the night is over. */
export function lossesToLeave(run: Run): number {
  const { at, chips, tableLosses } = run;
  if (!at || isOver(run) || chips < TABLES.find(({ id }) => id === at)!.minimum) return 0;
  return Math.max(0, handcuffLosses(run) - tableLosses);
}

/** What the pig pays when it opens. */
export function pigTimes(run: Run): number {
  return 2 ** copies(run, 'pig');
}

/** Whether a bet is big enough to count, next to what you had. Tiny ones would be a way around a few things. */
function isRealBet(staked: number, chipsBefore: number): boolean {
  return staked > 0 && staked >= chipsBefore * REAL_BET;
}

/** A round at a table that just ended, before anything was added to it. */
export interface TableRound {
  table: TableId;
  chipsBefore: number;
  chips: number;
  staked: number;
}

export type Outcome = 'win' | 'loss' | 'push';

export interface FinishedRound {
  run: Run;
  /** What the casino did to the total, in order. The run's chips already have it. */
  extras: Extra[];
  /** A loss that something paid back is still a loss, unless you came out ahead. */
  outcome: Outcome;
  /** Won or lost, with the extras, but without what went in the pig or came out of it. */
  won: number;
  /** A snack from your title. */
  gift?: PerkId;
  /** Snacks from the Coat Raccoon. */
  finds: PerkId[];
  /** For losing that badly. */
  pity?: PerkId;
  /** The hour is up, so there's new stock, and maybe a new hot table. */
  isNewHour: boolean;
  /** What just showed up on the floor. */
  arrivals: Offer['type'][];
}

/**
 * Settles a round: works out what the casino adds to it, moves the clock, uses up perks, and changes the
 * stock and the hot table on the hour.
 */
export function finishRound(
  run: Run,
  { table, chipsBefore, chips, staked }: TableRound,
  random: Random = Math.random,
): FinishedRound {
  const rules = rulesFor(run);
  const titles = titlesOf(run).map((id) => TITLES[id]);
  const extras: Extra[] = [];
  let total = chips - chipsBefore;
  /** Every step builds on the last, so they can get out of hand. */
  const add = ({ amount, ...extra }: Extra) => {
    const most = Math.min(amount, STEP_LIMIT - total);
    if (!most) return;
    extras.push({ ...extra, amount: most });
    total += most;
  };
  const addTrinket = (id: TrinketId, label: string, amount: number) =>
    add({ name: TRINKETS[id].name, label, color: trinketColor(id), amount });
  const addSkill = (tree: TreeId, name: string, label: string, amount: number) =>
    add({ name, label, color: TREES[tree].color, amount });
  /** Has a skill, or a tree's worth of them, pay a share on top of a win. */
  const addShare = (tree: TreeId, name: string, share: number, label = `+${Math.round(share * 100)}%`) => {
    if (share) addSkill(tree, name, label, skillShare(total, share));
  };
  /** Has a trinket multiply a win. */
  const multiply = (id: TrinketId, times: number) => {
    if (copies(run, id)) addTrinket(id, `x${times}`, fives(total * times) - total);
  };

  // How the bets went. Nothing before the refunds can turn a loss into anything else.
  const doubled = titles.find(({ rules }) => rules.isDoubled);
  if (doubled) {
    const amount = doubleUp(total, staked, chipsBefore);
    add({ name: doubled.name, label: 'x2', color: TITLE_COLOR, amount });
  }
  const isBehind = total < 0;
  const socks = copies(run, 'socks');
  if (isBehind && socks) {
    addTrinket('socks', `x${socks + 1}`, -Math.min(-total * socks, chipsBefore + total));
  }

  // Refunds
  let streak = run.streak;
  const paid = new Set<PerkId>();
  const waistbands = copies(run, 'waistband');
  const tapeworms = copies(run, 'tapeworm');
  const lawyers = copies(run, 'lawyer');
  /** Has a snack take its turn, or a few of them. Returns whether it did anything. */
  const eat = (id: PerkId, isRefund = false) => {
    const held = run.perks.find((perk) => perk.id === id);
    if (!held) return;
    const perk = { ...held, limit: snackLimit(run, held) };
    for (let i = 0; i < 2 ** tapeworms; i++) {
      const [won, lost] = [Math.max(0, total), Math.max(0, -total)];
      const pays = payPerk(perk, { table, won, lost, streak, chips: chipsBefore + total }, waistbands > 0);
      if (!pays) return;
      paid.add(id);
      add(pays);
      if (isRefund && lawyers) addTrinket('lawyer', `x${lawyers + 1}`, pays.amount * lawyers);
    }
  };
  const { slump } = run.night;
  const round: TitleRound = {
    table,
    rounds: run.rounds,
    streak,
    slump: isBehind ? slump + 1 : slump,
    staked,
    chipsBefore,
    hasWonHere: run.night.wonAt.includes(table),
  };
  eat('sushi');
  for (const { name, rules } of titles) {
    const refund = total < 0 && rules.refund?.(round);
    if (!refund) continue;
    const { share, label } = refund;
    add({ name, label, color: TITLE_COLOR, amount: Math.min(-total, fives(-total * share)) });
  }
  if (total < 0) {
    const share = 0.03 * rankOf(run, 'thickskin');
    addSkill('spiral', 'Thick Skin', `${Math.round(share * 100)}% back`, skillShare(-total, share));
  }
  for (const id of REFUNDS) eat(id, true);

  // Now it's clear which it was. A push doesn't break a streak, either kind.
  const outcome: Outcome = total > 0 ? 'win' : isBehind ? 'loss' : 'push';
  const isLoss = outcome === 'loss';
  const lost = isLoss ? -total : 0;
  /** Only rolls for a skill you have. */
  const isLucky = (odds: number) => odds > 0 && random() < odds;
  if (outcome === 'win') streak += isLucky(0.25 * rankOf(run, 'doubletime')) ? 2 : 1;
  else if (isLoss && socks) streak += socks;
  else if (isLoss && streak && !isLucky(0.15 * rankOf(run, 'coolhead'))) {
    streak = rankOf(run, 'muscle') ? Math.floor(streak / 2) : 0;
  }
  round.streak = streak;
  let hasCleanPlate = run.hasCleanPlate;

  if (outcome === 'win') {
    const hot = hotBonus(run, streak);
    if (isHotTable(run, table) && hot.share) {
      const wanted = fives(total * hot.share);
      const amount = Math.min(hot.limit, wanted);
      const label = `+${Math.round(hot.share * 100)}%${amount < wanted ? ' max' : ''}`;
      add({ name: isOnFire(run) ? 'ON FIRE' : 'Hot table', label, color: HOT_COLOR, amount });
    }
    for (const { name, rules } of titles) {
      const bonus = rules.winBonus?.(round);
      if (bonus) add({ name, label: bonus.label, color: TITLE_COLOR, amount: fives(total * bonus.share) });
    }
    // Before the snacks, so a first win that pays nothing doesn't waste them
    multiply('applause', applauseTimes(run, streak));
    multiply('pangs', pangsTimes(run));
    multiply('handcuffs', handcuffTimes(run));
    // Each tree adds up to one bonus, and the big ones get their own
    addShare('heater', TREES.heater.name, streak > 1 ? 0.05 * rankOf(run, 'warmup') : 0);
    addShare('spiral', TREES.spiral.name, spiralShare(run, { chipsBefore, staked }));
    addShare('spiral', 'ROCK BOTTOM', brokeTimes(run) - 1, `x${brokeTimes(run)}`);
    for (const id of WIN_PERKS) eat(id);
    if (hasCleanPlate) {
      const before = total;
      addShare('buffet', 'Clean Plate', 0.5);
      // A win that's too small for it doesn't count
      hasCleanPlate = total === before;
    }
  }

  // What it costs you
  let sock = run.sock ?? 0;
  for (const { name, rules } of titles) {
    const cut = rules.cut?.(round) ?? 0;
    const { sockTimes } = rules;
    let taken = fivesDown(Math.max(0, total) * cut);
    if (sockTimes) {
      // Once it's full, there's nothing left to take it for
      taken = Math.min(taken, fivesDown(Math.max(0, SOCK_SIZE - sock) / sockTimes));
      sock += taken * sockTimes;
    }
    const label = `-${Math.round(cut * 100)}%`;
    add({ name: sockTimes ? 'Sock' : name, label, color: COST_COLOR, amount: -taken });
  }
  if (rules.rake) {
    add({ name: 'House cut', label: '', color: TITLE_COLOR, amount: fivesDown(staked * rules.rake) });
  }
  let pig = run.pig;
  /** What went in the pig, less what came out. */
  let saved = 0;
  if (copies(run, 'pig') && total > 0) {
    saved = total;
    pig = Math.min(VAULT, pig + total);
    addTrinket('pig', 'saved', -total);
  }

  // The clock, which can stand still or even go back a little
  const isStopped = outcome === 'win' && copies(run, 'watch') > 0;
  const canTurnBack = copies(run, 'watch') > 1 && run.rounds % ROUNDS_PER_HOUR > 0;
  const rounds = run.rounds + (isStopped ? (canTurnBack ? -1 : 0) : 1);
  const isHour = hoursAt(rounds) > hoursAt(run.rounds);
  if (isHour) {
    for (const { rules } of titles) {
      if (!rules.hourly) continue;
      add({ name: 'Second wind', label: '', color: TITLE_COLOR, amount: fives(run.peak * rules.hourly) });
    }
    if (rules.payroll) {
      const amount = -Math.min(rules.payroll * hoursAt(rounds), chipsBefore + total);
      add({ name: 'Payroll', label: '', color: 'var(--color-accent)', amount });
    }
  }

  // Something could still save you
  const isGoingBroke = isBroke({ chips: chipsBefore + total });
  if (pig && isBroke({ chips: chipsBefore + total })) {
    const amount = pig * pigTimes(run);
    addTrinket('pig', `x${pigTimes(run)}`, amount);
    saved -= amount;
    pig = 0;
  }
  eat('doggybag');
  let { brokes, rescues } = run;
  if (isGoingBroke && rankOf(run, 'rockbottom')) {
    brokes++;
    const rescue = rescueChips(run);
    if (rescue && isBroke({ chips: chipsBefore + total })) {
      addSkill('spiral', 'ROCK BOTTOM', 'not broke', rescue - (chipsBefore + total));
      rescues++;
    }
  }
  const most = VAULT - chipsBefore;
  if (total > most) {
    add({ name: 'Vault', label: 'empty', color: 'var(--color-tier-legendary)', amount: most - total });
  }

  const { perks, gone } = wearPerks(run.perks, {
    table,
    paid,
    hasTimePassed: !isStopped,
    tapeworms,
    waistbands,
    isSpared: () => isLucky(0.1 * rankOf(run, 'leftovers')),
    isFeast: rankOf(run, 'allyoucaneat') > 0,
    isHour,
  });
  const isReal = isRealBet(staked, chipsBefore);
  const final = chipsBefore + total;
  let next: Run = {
    ...run,
    chips: final,
    peak: Math.max(run.peak, final),
    streak,
    wins: outcome === 'win' ? run.wins + 1 : isLoss ? 0 : run.wins,
    played: run.played + 1,
    perks,
    rounds,
    isStopped,
    sock,
    pig,
    matches: run.matches + (outcome === 'win' && isHotTable(run, table) && copies(run, 'matchbook') ? 1 : 0),
    tableLosses: run.tableLosses + (isLoss && isReal ? 1 : 0),
    grudge: isLoss ? run.grudge + 1 : outcome === 'win' ? Math.floor(run.grudge * 0.25 * rankOf(run, 'memory')) : run.grudge,
    brokes,
    rescues,
    // It starts with the next round
    hasCleanPlate: hasCleanPlate || (gone.length > 0 && rankOf(run, 'cleanplate') > 0),
    raffle: { ...run.raffle, tickets: run.raffle.tickets + (isReal ? 1 : 0) },
    night: {
      ...run.night,
      slump: isLoss ? slump + 1 : outcome === 'win' ? 0 : slump,
      losses: run.night.losses + (isLoss ? 1 : 0),
      low: Math.min(run.night.low, final),
      wonAt: outcome === 'win' && !round.hasWonHere ? [...run.night.wonAt, table] : run.night.wonAt,
    },
  };

  const finds: PerkId[] = [];
  const find = () => {
    const id = next.perks.length < traySize(run) ? rollSnack(next, random) : undefined;
    if (id) next = { ...next, perks: [...next.perks, newPerk(id, next.peak)] };
    return id;
  };
  for (let i = 0; i < gone.length * copies(run, 'raccoon'); i++) {
    const found = find();
    if (found) finds.push(found);
  }
  const isPitiful = rankOf(run, 'pity') > 0 && lost > 0 && lost >= chipsBefore / 4;
  const pity = isPitiful && !isBroke(next) && !isOver(next) ? find() : undefined;
  const isNewHour = isHour && !isOver(next);
  const done = { extras, outcome, won: total + saved, finds, pity, isNewHour };
  if (isOver(next)) return { ...done, run: next, arrivals: [] };

  let gift: PerkId | undefined;
  if (isHour) {
    // From who you were until now. The next Fake ID might be somebody else.
    if (rules.hasGifts) gift = find();
    if (!isOnFire(run)) {
      next.hot = run.nextHot === run.hot ? pickNextHot(run.hot, random) : run.nextHot;
      next.nextHot = pickNextHot(next.hot, random);
      next.matches = 0;
    }
    next.fakes = rollFakes(next, random);
    next.restocks = 0;
    next.stock = rollStock(next, random);
  }
  if (isBroke(next)) return { ...done, run: next, gift, arrivals: [] };
  const { run: visited, arrivals } = moveVisitors(next, random);
  const isDrawing = isHour && DRAWING_ROUNDS.includes(rounds);
  return { ...done, run: isDrawing ? holdDrawing(visited, random) : visited, gift, arrivals };
}

/** How many hours it's been since 8 PM. */
function hoursAt(rounds: number): number {
  return Math.floor(rounds / ROUNDS_PER_HOUR);
}

/** The same again, as if you'd bet twice as much, or whatever you had left if that's less. */
function doubleUp(net: number, staked: number, chipsBefore: number): number {
  if (!staked) return 0;
  const covered = Math.min(1, Math.max(0, chipsBefore - staked) / staked);
  return Math.sign(net) * fivesDown(Math.abs(net) * covered);
}

/** What's in a mystery basket: anything you don't have, except another one. Nothing if you have it all. */
function rollSnack(run: Identity & Pick<Run, 'perks'>, random: Random): PerkId | undefined {
  const owned = run.perks.map(({ id }) => id);
  return rollPerk(['mystery', ...owned], random, tierTimes(run));
}

/** Times the odds of each tier, wherever snacks come from. */
function tierTimes(run: Identity): Partial<Record<Tier, number>> {
  const times = 1 + 0.5 * rankOf(run, 'secretmenu');
  return { epic: times, legendary: times * (rulesFor(run).legendaryTimes ?? 1) };
}

/** Times what everything costs at the stand. */
function pricesFor(run: Run): number {
  return (rulesFor(run).prices ?? 1) * (copies(run, 'shorts') ? 2 : 1) * (1 - 0.1 * rankOf(run, 'coupons'));
}

export function priceOf(run: Run, id: PerkId): number {
  const price = basePrice(id, run.peak) * pricesFor(run);
  return Math.round(price / 5) * 5;
}

/** Why you can't have it, if you can't. */
export function whyNot(run: Run, index: number): string | undefined {
  const item = run.stock[index];
  if (!item || item.isSold) return 'Sold out.';
  if (closedFor(run)) return 'Not to you.';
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
  if (!got) return { run };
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
  const paid = run.restocks - (rulesFor(run).hasFreeRestock ? 1 : 0);
  if (paid < 0) return 0;
  const price = Math.round((run.peak * 0.02) / 10) * 10 * pricesFor(run);
  return Math.round(price / 5) * 5 * 2 ** paid;
}

export function canRestock(run: Run): boolean {
  return !closedFor(run) && run.chips - restockPrice(run) >= BROKE_BELOW;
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
function rollStock(run: Identity & Pick<Run, 'perks'>, random: Random): Run['stock'] {
  const { closed, stockSize = STOCK_SIZE } = rulesFor(run);
  const taken = run.perks.map(({ id }) => id);
  return Array.from({ length: closed ? 0 : stockSize }).flatMap(() => {
    const id = rollPerk(taken, random, tierTimes(run));
    if (!id) return []; // you have one of everything
    taken.push(id);
    return [{ id, isSold: false }];
  });
}

/** What comes out of storage could be missing, from an older version, or edited by hand. */
export function readRun(value: unknown, random: Random = Math.random): Run | undefined {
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
  const saved = { ...(run as Run), stats: readStats(run.stats), night: readNight(run.night, chips!) };
  return fillIn(saved, random);
}

/** Fills in whatever a night from before there were trinkets or skills doesn't have, or that isn't right. */
function fillIn(run: Run, random: Random): Run {
  const count = (value: unknown, other: number) => (isCount(value) ? value : other);
  const list = <T>(value: unknown, isValid: (item: unknown) => item is T): T[] =>
    Array.isArray(value) ? [...new Set(value)].filter(isValid) : [];
  const trinkets = list(run.trinkets, isTrinket).slice(0, TRINKET_SLOTS);
  const next: Run = {
    ...run,
    played: count(run.played, run.rounds),
    wins: count(run.wins, run.streak),
    tableLosses: count(run.tableLosses, 0),
    trinkets,
    fakes: list(run.fakes, isTitle).slice(0, copies({ trinkets }, 'fakeid')),
    pig: count(run.pig, 0),
    matches: count(run.matches, 0),
    visits: readVisits(run.visits) ?? rollVisits(random),
    loan: readLoan(run.loan),
    deal: readDeal(run.deal),
    nextHot: isTable(run.nextHot) ? run.nextHot : pickNextHot(run.hot, random),
    skills: readSkills(run.skills),
    grudge: count(run.grudge, 0),
    brokes: count(run.brokes, 0),
    rescues: count(run.rescues, 0),
    hasCleanPlate: run.hasCleanPlate === true,
    ...(run.hasSeenShop !== undefined && { hasSeenShop: run.hasSeenShop === true }),
  };
  return { ...next, raffle: readRaffle(run.raffle) ?? newRaffle(next, random) };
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
