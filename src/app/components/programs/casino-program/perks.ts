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
    effect: (limit) => `Your next win pays double, up to ${limit} extra.`,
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
    effect: (limit) => `Your next 3 losses come half back, up to ${limit} each.`,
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
    effect: (limit) => `Your next loss comes all the way back, up to ${limit}.`,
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
      `For 10 rounds, wins pay 25% extra, plus 25% more for each win in a row, up to ${limit}.`,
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
      `Wins pay 50% extra, up to ${limit}. It melts 5% a round. So do we all.`,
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
    effect: (limit) => `Your first win at each of 4 tables pays double, up to ${limit} extra.`,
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
    effect: (limit) => `Your next 4 wins pay double, up to ${limit} extra each.`,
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
    effect: (limit) => `Your next 4 losses come all the way back, up to ${limit} each.`,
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

export function describePerk({ id, limit }: Pick<Perk, 'id' | 'limit'>): string {
  return PERKS[id].effect(limit.toLocaleString('en-US'));
}

/** A random one that isn't on the list, rare ones less often. */
export function rollPerk(
  except: readonly PerkId[],
  random: () => number,
  legendaryTimes = 1,
): PerkId {
  const options = PERK_IDS.filter((id) => !except.includes(id));
  // A tier's odds are split between everything in it
  const weigh = (id: PerkId) => {
    const { tier } = PERKS[id];
    const odds = TIERS[tier].odds * (tier === 'legendary' ? legendaryTimes : 1);
    return odds / PERK_IDS.filter((other) => PERKS[other].tier === tier).length;
  };
  let roll = random() * options.reduce((sum, id) => sum + weigh(id), 0);
  return options.find((id) => (roll -= weigh(id)) < 0) ?? options[0];
}

/**
 * Who goes first. A loss that turns into a win can get everything a win does. Refunds go from best to
 * worst, so they don't waste each other. Then the multipliers, with the biggest last.
 */
const ORDER: PerkId[] = [
  'sushi',
  'pie',
  'refill',
  'nachos',
  'cone',
  'hotdog',
  'espresso',
  'pretzel',
  'fries',
  'corndog',
  'doggybag',
];

/** Something other than a snack that pays, such as the hot table. */
export interface HouseBonus extends Omit<Extra, 'amount'> {
  /** The most it pays at once, in chips. */
  limit: number;
  amount(round: Round): number;
}

/** Has every perk take its turn with a round. Returns what they did, and what's left of them. */
export function usePerks(
  perks: readonly Perk[],
  start: Round,
  bonuses: readonly HouseBonus[] = [],
): { extras: Extra[]; perks: Perk[] } {
  const round = { ...start };
  const extras: Extra[] = [];
  const paid = new Set<PerkId>();

  /** Adds up to the limit, and returns whether that came to anything. */
  const add = (extra: Omit<Extra, 'amount'>, bonus: number, limit: number) => {
    const wanted = Number.isFinite(bonus) ? fives(bonus) : limit;
    const amount = Math.min(limit, wanted);
    if (amount <= 0) return false;
    extras.push({ ...extra, amount, label: extra.label + (amount < wanted ? ' max' : '') });
    const net = round.won - round.lost + amount;
    round.won = Math.max(0, net);
    round.lost = Math.max(0, -net);
    round.chips += amount;
    return true;
  };
  const addPerk = (id: PerkId) => {
    const perk = perks.find((perk) => perk.id === id);
    if (!perk) return;
    const { name, tier, label, bonus } = PERKS[id];
    const extra = { name, label: label(round, perk), color: TIERS[tier].color };
    if (add(extra, bonus(round, perk), perk.limit)) paid.add(id);
  };

  const [flip, ...others] = ORDER;
  addPerk(flip);
  for (const { limit, amount, ...extra } of bonuses) add(extra, amount(round), limit);
  others.forEach(addPerk);

  return {
    extras,
    perks: perks.flatMap((perk) => {
      const { uses, isTimed } = PERKS[perk.id];
      if (!uses || !(isTimed || paid.has(perk.id))) return [perk];
      if (perk.left <= 1) return [];
      const tables = perk.id === 'pretzel' ? [...(perk.tables ?? []), round.table] : perk.tables;
      return [{ ...perk, left: perk.left - 1, ...(tables && { tables }) }];
    }),
  };
}

/** Such as "next win" for one, and "next 3 wins" for more. */
function count(left: number, one: string, many = `${one}s`): string {
  return left === 1 ? one : `${left} ${many}`;
}

/** Up to the next multiple of 5, like every other payout. */
export function fives(chips: number): number {
  return Math.ceil(chips / 5) * 5;
}

/** Down to the last multiple of 5, for what you have to pay. */
export function fivesDown(chips: number): number {
  return Math.floor(chips / 5) * 5;
}

function tens(chips: number): number {
  return Math.round(chips / 10) * 10;
}
