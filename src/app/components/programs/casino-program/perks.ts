import { Extra, STARTING_CHIPS } from '../casino/casino-rules';

export type Tier = 'uncommon' | 'rare' | 'epic' | 'legendary';

export const TIERS: Record<Tier, { name: string; color: string; odds: number; price: number }> = {
  // The odds are out of 100. The price is a share of the most chips you've held.
  uncommon: { name: 'Uncommon', color: 'var(--color-tier-uncommon)', odds: 55, price: 0.04 },
  rare: { name: 'Rare', color: 'var(--color-tier-rare)', odds: 30, price: 0.07 },
  epic: { name: 'Epic', color: 'var(--color-tier-epic)', odds: 14, price: 0.12 },
  legendary: { name: 'Legendary', color: 'var(--color-tier-legendary)', odds: 1, price: 0.35 },
};

/** One you're carrying. */
export interface Perk {
  id: PerkId;
  /** The most it pays at once, in chips. Set when you get it. */
  limit: number;
  /** How many more times it works. */
  left: number;
  /** The tables where it already paid, if it only does that once at each. */
  tables?: string[];
  /** How often it paid while you had an Elastic Waistband, which only lets it do that once. */
  stretched?: number;
  /** It's on its last use, which lasts until the hour is up with All You Can Eat. */
  isLasting?: boolean;
}

/** A round, as far as a perk can tell. */
export interface Round {
  table: string;
  /** Chips won on it with every bonus so far, or 0. Each one builds on the last. */
  won: number;
  /** Chips lost on it that nothing has refunded yet, or 0. */
  lost: number;
  /** Wins in a row, with this one. */
  streak: number;
  /** What you have now, with everything paid so far. */
  chips: number;
}

interface PerkKind {
  name: string;
  tier: Tier;
  /** What the menu says about it. */
  pitch: string;
  /** The limit is empty while there isn't one. */
  effect: (limit: string) => string;
  /** The most it pays at once, times its price. Legendary ones don't have a limit. */
  limit: number;
  /** How many times it works, or none if that's forever. */
  uses?: number;
  /** Every round uses it up, whether it pays or not. */
  isTimed?: boolean;
  /** What it's waiting for, given the wins in a row so far. */
  status(perk: Perk, streak: number): string;
  /** What it does to the total, short enough to slam into it. */
  label(round: Round, perk: Perk): string;
  /** What it adds, before the limit. */
  bonus(round: Round, perk: Perk): number;
}

export const HOT_COLOR = 'var(--color-accent)';

/** What busts you: less than the smallest bet anywhere. */
export const BROKE_BELOW = 10;

const KINDS = {
  espresso: {
    name: 'Espresso',
    tier: 'uncommon',
    pitch: 'Tastes like a gas station apologizing.',
    effect: (limit) => `Your next win pays double${upTo(limit, ' extra')}.`,
    limit: 1.6,
    uses: 1,
    status: () => 'next win',
    label: () => 'x2',
    bonus: ({ won }) => won,
  },
  nachos: {
    name: 'Nachos',
    tier: 'uncommon',
    pitch: 'The cheese has a half-life.',
    effect: (limit) => `Your next 3 losses come half back${upTo(limit, ' each')}.`,
    limit: 0.6,
    uses: 3,
    status: ({ left }) => `next ${count(left, 'loss', 'losses')}`,
    label: () => 'half back',
    bonus: ({ lost }) => lost / 2,
  },
  refill: {
    name: 'Free refill',
    tier: 'uncommon',
    pitch: 'The ice machine has been to therapy. It did not help.',
    effect: (limit) => `Your next loss comes all the way back${upTo(limit)}.`,
    limit: 1.4,
    uses: 1,
    status: () => 'next loss',
    label: () => 'refund',
    bonus: ({ lost }) => lost,
  },
  mystery: {
    name: 'Mystery basket',
    tier: 'uncommon',
    pitch: 'It’s a basket. It’s a mystery. We’ve said too much.',
    effect: () => 'Turns into something else on the menu. Any tier. No refunds.',
    limit: 0,
    status: () => '',
    label: () => '',
    bonus: () => 0,
  },
  hotdog: {
    name: 'Roller dog',
    tier: 'rare',
    pitch: 'It has been on that roller since Tuesday. It has seen things.',
    effect: (limit) =>
      `For 10 rounds, wins pay 25% extra, plus 25% more for each win in a row${upTo(limit)}.`,
    limit: 0.6,
    uses: 10,
    isTimed: true,
    status: ({ left }, streak) => `next win +${25 * (streak + 1)}%, ${left} ${left === 1 ? 'round' : 'rounds'} left`,
    label: ({ streak }) => `+${25 * streak}%`,
    bonus: ({ won, streak }) => won * 0.25 * streak,
  },
  cone: {
    name: 'Soft serve',
    tier: 'rare',
    pitch: 'The machine works. We are as surprised as you are.',
    effect: (limit) =>
      `Wins pay 50% extra${upTo(limit)}. It melts 5% a round. So do we all.`,
    limit: 0.5,
    uses: 10,
    isTimed: true,
    status: ({ left }) => `wins +${5 * left}%, ${left} ${left === 1 ? 'round' : 'rounds'} left`,
    label: (_, { left }) => `+${5 * left}%`,
    bonus: ({ won }, { left }) => won * 0.05 * left,
  },
  pretzel: {
    name: 'Pub crawl pretzel',
    tier: 'rare',
    pitch: 'Shaped like your decision making.',
    effect: (limit) => `Your first win at each of 4 tables pays double${upTo(limit, ' extra')}.`,
    limit: 0.6,
    uses: 4,
    status: ({ left }) => `first win at ${count(left, 'more table')}`,
    label: () => 'x2',
    bonus: ({ won, table }, { tables }) => (tables?.includes(table) ? 0 : won),
  },
  fries: {
    name: 'Loaded fries',
    tier: 'epic',
    pitch: 'Loaded with what? Great question.',
    effect: (limit) => `Your next 4 wins pay double${upTo(limit, ' extra each')}.`,
    limit: 0.55,
    uses: 4,
    status: ({ left }) => `next ${count(left, 'win')}`,
    label: () => 'x2',
    bonus: ({ won }) => won,
  },
  pie: {
    name: 'Humble pie',
    tier: 'epic',
    pitch: 'You’ve had it before. This one’s on us.',
    effect: (limit) => `Your next 4 losses come all the way back${upTo(limit, ' each')}.`,
    limit: 0.5,
    uses: 4,
    status: ({ left }) => `next ${count(left, 'loss', 'losses')}`,
    label: () => 'refund',
    bonus: ({ lost }) => lost,
  },
  doggybag: {
    name: 'Doggy bag',
    tier: 'epic',
    pitch: "For later. There's going to be a later.",
    effect: (limit) => `The first time you go broke, there's ${limit} in the bag.`,
    limit: 2.5,
    uses: 1,
    status: () => 'if you go broke',
    label: () => 'not broke',
    bonus: ({ chips }) => (chips < BROKE_BELOW ? Infinity : 0),
  },
  corndog: {
    name: 'The Golden Corn Dog',
    tier: 'legendary',
    pitch: 'It hums. It’s warm to the touch. We don’t sell corn dogs.',
    effect: () => 'Every win pays 10x. All night. No limit. Somebody is getting fired.',
    limit: Infinity,
    status: () => 'every win',
    label: () => 'x10',
    bonus: ({ won }) => 9 * won,
  },
  sushi: {
    name: 'Gas station sushi',
    tier: 'legendary',
    pitch: 'It should have killed you. The odds noticed.',
    effect: () => 'Every loss pays like a win. All night. You cannot lose. Go ahead, try.',
    limit: Infinity,
    status: () => 'every loss',
    label: () => 'loss = win',
    bonus: ({ lost }) => 2 * lost,
  },
} satisfies Record<string, PerkKind>;

export type PerkId = keyof typeof KINDS;
export const PERK_IDS = Object.keys(KINDS) as PerkId[];
/** For when only some of them have a thing. */
export const PERKS: Record<PerkId, PerkKind> = KINDS;

/** What it costs at the stand, before any discount. It goes up as you do. */
export function basePrice(id: PerkId, peak: number): number {
  return tens(Math.max(peak, STARTING_CHIPS) * TIERS[PERKS[id].tier].price);
}

export function newPerk(id: PerkId, peak: number): Perk {
  const { limit, uses } = PERKS[id];
  // Infinity can't be saved, and nobody is going to win this much
  const most = Number.isFinite(limit) ? fives(basePrice(id, peak) * limit) : Number.MAX_SAFE_INTEGER;
  return { id, limit: most, left: uses ?? 0 };
}

/** With an Elastic Waistband, there's no limit, but it only works this many times. */
export function describePerk({ id, limit }: Pick<Perk, 'id' | 'limit'>, waistbands = 0): string {
  const isStretched = waistbands > 0 && !!PERKS[id].uses;
  const text = PERKS[id].effect(isStretched && hasStretch(id) ? '' : limit.toLocaleString('en-US'));
  return isStretched ? `${text} Gone after it pays ${waistbands > 1 ? 'twice' : 'once'}.` : text;
}

/** Whether a waistband takes the limit off. The bag is only worth something because of its limit. */
function hasStretch(id: PerkId): boolean {
  return id !== 'doggybag';
}

/** What it looks like you have left, which is less with a waistband. */
export function usesLeft(perk: Perk, waistbands = 0): Perk {
  const { uses, isTimed } = PERKS[perk.id];
  if (!waistbands || !uses || isTimed) return perk;
  return { ...perk, left: Math.max(1, waistbands - (perk.stretched ?? 0)) };
}

/** A random one that isn't on the list, rare ones less often. Nothing if they all are. */
export function rollPerk(
  except: readonly PerkId[],
  random: () => number,
  /** Times the odds of a tier. */
  times: Partial<Record<Tier, number>> = {},
): PerkId | undefined {
  const options = PERK_IDS.filter((id) => !except.includes(id));
  // A tier's odds are split between everything in it
  const weigh = (id: PerkId) => {
    const { tier } = PERKS[id];
    const odds = TIERS[tier].odds * (times[tier] ?? 1);
    return odds / PERK_IDS.filter((other) => PERKS[other].tier === tier).length;
  };
  return pickWeighted(options, weigh, random);
}

/** A random item, more likely the more it weighs. */
export function pickWeighted<T>(items: readonly T[], weigh: (item: T) => number, random: () => number): T {
  let roll = random() * items.reduce((sum, item) => sum + weigh(item), 0);
  return items.find((item) => (roll -= weigh(item)) < 0) ?? items[0];
}

export function pick<T>(items: readonly T[], random: () => number = Math.random): T {
  return items[Math.floor(random() * items.length)];
}

// Who goes first: refunds from best to worst, so they don't waste each other. A loss that turned into a
// win can get everything a win does. Then the multipliers, with the biggest last.
export const REFUNDS: PerkId[] = ['pie', 'refill', 'nachos'];
export const WIN_PERKS: PerkId[] = ['cone', 'hotdog', 'espresso', 'pretzel', 'fries', 'corndog'];

/** What a perk does to a round when it's its turn, or nothing if that doesn't come to anything. */
export function payPerk(perk: Perk, round: Round, isStretched = false): Extra | undefined {
  const { name, tier, label, bonus } = PERKS[perk.id];
  const limit = isStretched && hasStretch(perk.id) ? Infinity : perk.limit;
  const wanted = bonus(round, perk);
  let amount = Number.isFinite(wanted) ? fives(wanted) : limit;
  // Rounding up can't turn a refund into a win
  if (REFUNDS.includes(perk.id)) amount = Math.min(amount, round.lost);
  const paid = Math.min(limit, amount);
  if (!(paid > 0)) return undefined;
  return { name, label: label(round, perk) + (paid < amount ? ' max' : ''), color: TIERS[tier].color, amount: paid };
}

/** What a round does to what you're carrying. */
interface Wear {
  table: string;
  /** The ones that paid. */
  paid: ReadonlySet<PerkId>;
  /** Whether the clock moved, which melts things. */
  hasTimePassed: boolean;
  /** Tapeworms, which each take a use from everything instead of what paying takes. */
  tapeworms: number;
  /** Elastic waistbands. A snack is gone after paying once for each. */
  waistbands: number;
  /** Whether a snack is spared, each time one would lose a use. */
  isSpared: () => boolean;
  /** Whether a last use lasts until the hour is up. */
  isFeast: boolean;
  /** The hour just ended. */
  isHour: boolean;
}

/** Uses up perks after a round. Returns what's left, and which ones ran out. */
export function wearPerks(
  perks: readonly Perk[],
  { table, paid, hasTimePassed, tapeworms, waistbands, isSpared, isFeast, isHour }: Wear,
): { perks: Perk[]; gone: PerkId[] } {
  const gone: PerkId[] = [];
  const left = perks.flatMap((perk): Perk[] => {
    const { uses, isTimed } = PERKS[perk.id];
    if (!uses) return [perk];
    const runOut = () => {
      gone.push(perk.id);
      return [];
    };
    const hasPaid = paid.has(perk.id);
    const tables = hasPaid && perk.id === 'pretzel' ? [...(perk.tables ?? []), table] : perk.tables;
    const kept: Perk = { ...perk, ...(tables && { tables }) };
    if (perk.isLasting) return isHour ? runOut() : [kept];

    const isUsed = tapeworms || isTimed ? hasTimePassed : hasPaid;
    const isStretched = hasPaid && waistbands > 0;
    if (!isUsed && !isStretched) return [kept];
    if (isSpared()) return [kept];
    const used = isUsed ? Math.max(1, tapeworms) : 0;
    const stretched = (perk.stretched ?? 0) + (isStretched ? 1 : 0);
    // Stretched ones go by how often they paid, unless something else eats them
    const isWaiting = waistbands > stretched && !isTimed && !tapeworms;
    const left = isWaiting ? Math.max(1, perk.left - used) : perk.left - used;
    if (left <= 0 || (isStretched && stretched >= waistbands)) {
      // The bag would pay every time you went broke
      if (!isFeast || isHour || perk.id === 'doggybag') return runOut();
      return [{ ...kept, left: left <= 0 ? 1 : perk.left, isLasting: true }];
    }
    return [{ ...kept, left, ...(stretched && { stretched }) }];
  });
  return { perks: left, gone };
}

/** Such as "next win" for one, and "next 3 wins" for more. */
function count(left: number, one: string, many = `${one}s`): string {
  return left === 1 ? one : `${left} ${many}`;
}

/** Such as ", up to 60 each", or nothing without a limit. */
function upTo(limit: string, rest = ''): string {
  return limit && `, up to ${limit}${rest}`;
}

/** Up to the next multiple of 5, like every other payout. Shares like 0.6 can come out a hair over. */
export function fives(chips: number): number {
  return Math.ceil(chips / 5 - 1e-9) * 5;
}

/** Down to the last multiple of 5, for what you have to pay. */
export function fivesDown(chips: number): number {
  return Math.floor(chips / 5) * 5;
}

function tens(chips: number): number {
  return Math.round(chips / 10) * 10;
}
