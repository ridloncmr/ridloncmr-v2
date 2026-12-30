import type { Run } from './casino-run';
import { BROKE_BELOW, fivesDown, Perk, PERKS } from './perks';

// Bought with chips in the gift shop, a point at a time, for one night

export type TreeId = 'heater' | 'buffet' | 'spiral';

interface Tree {
  name: string;
  /** What it's sold as. */
  merch: string;
  color: string;
  pitch: string;
}

/** In the order of their keys. */
export const TREES: Record<TreeId, Tree> = {
  heater: {
    name: 'The Heater',
    merch: 'T-shirts',
    color: 'var(--color-tier-legendary)',
    pitch: 'A rack of T-shirts. For winning a lot, and for telling people.',
  },
  buffet: {
    name: 'The Buffet',
    merch: 'Cookbook',
    color: 'var(--color-tier-uncommon)',
    pitch: 'One cookbook. Every recipe starts with “open the bag.”',
  },
  spiral: {
    name: 'The Spiral',
    merch: 'Self-help',
    color: 'var(--color-tier-epic)',
    pitch: '“Losing: A Winner’s Guide,” in several volumes. Half price if you look like you need it.',
  },
};
export const TREE_IDS = Object.keys(TREES) as TreeId[];

interface Skill {
  tree: TreeId;
  /** How far down it is, from 0. The last row has the big one. */
  row: number;
  name: string;
  ranks: number;
  /** What it does, with that many ranks. */
  effect: (rank: number) => string;
  /** The part of that which changes, for skills with more than one rank. */
  amount?: (rank: number) => string;
  /** What you're really buying. */
  pitch: string;
}

const percent = (each: number) => (rank: number) => `${each * rank}%`;

const KINDS = {
  warmup: {
    tree: 'heater',
    row: 0,
    name: 'Warm Up',
    ranks: 3,
    effect: (rank) => `From your 2nd win in a row, wins pay ${5 * rank}% extra.`,
    amount: percent(5),
    pitch: 'The shirt says “I’M DUE.”',
  },
  goodseat: {
    tree: 'heater',
    row: 0,
    name: 'Good Seat',
    ranks: 2,
    effect: (rank) => `The hot table pays ${20 + 10 * rank}% extra instead of 20%, and its limit goes up to match.`,
    amount: (rank) => `${20 + 10 * rank}%`,
    pitch: 'The shirt says “THIS SEAT’S TAKEN,” with an arrow. The arrow points down.',
  },
  coolhead: {
    tree: 'heater',
    row: 1,
    name: 'Cool Head',
    ranks: 3,
    effect: (rank) => `${15 * rank}% chance that a loss doesn’t end your streak.`,
    amount: percent(15),
    pitch: 'The shirt says “I’M FINE.” It’s a little damp.',
  },
  smoke: {
    tree: 'heater',
    row: 1,
    name: 'Follow the Smoke',
    ranks: 1,
    effect: () => 'See where the hot table goes next.',
    pitch: 'The shirt says “ASK ME WHERE.” Nobody has.',
  },
  doubletime: {
    tree: 'heater',
    row: 2,
    name: 'Double Time',
    ranks: 2,
    effect: (rank) => `${25 * rank}% chance that a win adds 2 to your streak.`,
    amount: percent(25),
    pitch: 'Two shirts, sewn together. You wear both or neither.',
  },
  muscle: {
    tree: 'heater',
    row: 2,
    name: 'Muscle Memory',
    ranks: 1,
    effect: () => 'When a streak ends, the next one starts at half of it.',
    pitch: 'The shirt has the muscles printed on.',
  },
  onfire: {
    tree: 'heater',
    row: 3,
    name: 'ON FIRE',
    ranks: 1,
    effect: () => 'The hot table is wherever you sit, and its bonus is multiplied by your streak. No limit.',
    pitch: 'The “I’M DUE” shirt again. This one is on fire. It’s not a print.',
  },

  bigbites: {
    tree: 'buffet',
    row: 0,
    name: 'Big Bites',
    ranks: 3,
    effect: (rank) => `Snack limits go up ${20 * rank}%, even for the ones you have.`,
    amount: percent(20),
    pitch: 'Page 1. “Unhinge the jaw.”',
  },
  coupons: {
    tree: 'buffet',
    row: 0,
    name: 'Coupon Book',
    ranks: 2,
    effect: (rank) => `Snacks and restocks cost ${10 * rank}% less.`,
    amount: percent(10),
    pitch: 'Page 9. It’s all coupons. They expired, but so did the food.',
  },
  leftovers: {
    tree: 'buffet',
    row: 1,
    name: 'Leftovers',
    ranks: 3,
    effect: (rank) => `${10 * rank}% chance that a snack doesn’t lose a use.`,
    amount: percent(10),
    pitch: 'Page 14. “Smell it. Lie to yourself. Serves one.”',
  },
  extrahand: {
    tree: 'buffet',
    row: 1,
    name: 'Extra Hand',
    ranks: 1,
    effect: () => 'Carry one more snack.',
    pitch: 'Page 22. The recipe needs three hands. It doesn’t say whose.',
  },
  secretmenu: {
    tree: 'buffet',
    row: 2,
    name: 'Secret Menu',
    ranks: 2,
    effect: (rank) => `Epic and legendary snacks show up ${50 * rank}% more often.`,
    amount: percent(50),
    pitch: 'Page 31 is glued to page 32. There’s something in between.',
  },
  cleanplate: {
    tree: 'buffet',
    row: 2,
    name: 'Clean Plate',
    ranks: 1,
    effect: () => 'When a snack runs out, your next win pays 50% extra.',
    pitch: 'Page 40. “Lick it. Nobody’s looking. Everybody’s looking.”',
  },
  allyoucaneat: {
    tree: 'buffet',
    row: 3,
    name: 'ALL YOU CAN EAT',
    ranks: 1,
    effect: () => 'A snack’s last use lasts until the hour is up. Not the Doggy bag’s.',
    pitch: 'The last page. It’s sticky.',
  },

  thickskin: {
    tree: 'spiral',
    row: 0,
    name: 'Thick Skin',
    ranks: 3,
    effect: (rank) => `Get ${3 * rank}% of every loss back.`,
    amount: percent(3),
    pitch: '“It’s Only Money, and Other Things That Aren’t True.”',
  },
  grudge: {
    tree: 'spiral',
    row: 0,
    name: 'Grudge',
    ranks: 2,
    effect: (rank) => `Each loss in a row adds ${10 * rank}% to your next win.`,
    amount: percent(10),
    pitch: '“Letting Go (Of Other People’s Throats).”',
  },
  nothing: {
    tree: 'spiral',
    row: 1,
    name: 'Nothing to Lose',
    ranks: 3,
    effect: (rank) => `While you have less than half of your peak, wins pay ${10 * rank}% extra.`,
    amount: percent(10),
    pitch: '“Down Is a Direction.” Foreword by gravity.',
  },
  pity: {
    tree: 'spiral',
    row: 1,
    name: 'Pity Snack',
    ranks: 1,
    effect: () => 'Lose a quarter of your chips in one round and get a random snack, if you have a hand for it.',
    pitch: '“Eating Your Feelings: 40 Easy Dinners.”',
  },
  memory: {
    tree: 'spiral',
    row: 2,
    name: 'Long Memory',
    ranks: 2,
    effect: (rank) => `Keep ${25 * rank}% of your Grudge after a win.`,
    amount: percent(25),
    pitch: '“Forgive and Remember.” It comes with a pen and a list.',
  },
  shove: {
    tree: 'spiral',
    row: 2,
    name: 'Shove',
    ranks: 1,
    effect: () => 'Bet everything and win, and it pays 50% extra.',
    pitch: '“Commitment Issues: Volume None.”',
  },
  rockbottom: {
    tree: 'spiral',
    row: 3,
    name: 'ROCK BOTTOM',
    ranks: 1,
    effect: () =>
      'Go broke and you come back with half your peak, then a quarter, then an eighth. ' +
      'Every time you go broke, all wins pay another 100% extra for the night.',
    pitch: 'It comes with a shovel.',
  },
} satisfies Record<string, Skill>;

export type SkillId = keyof typeof KINDS;
export const SKILL_IDS = Object.keys(KINDS) as SkillId[];
/** For when only some of them have a thing. */
export const SKILLS: Record<SkillId, Skill> = KINDS;

/** How many points you have in each. The ones you don't have aren't in there. */
export type Skills = Partial<Record<SkillId, number>>;
type Skilled = { skills?: Skills };

export const MOST_POINTS = 15;
/** How many points in the same tree open each row. */
export const ROW_POINTS = [0, 3, 6, 10];
const BIG_ROW = ROW_POINTS.length - 1;

export function rankOf({ skills }: Skilled, id: SkillId): number {
  return skills?.[id] ?? 0;
}

/** All the points you've spent, or the ones in one tree. */
export function pointsIn(run: Skilled, tree?: TreeId): number {
  return SKILL_IDS.filter((id) => !tree || SKILLS[id].tree === tree).reduce((sum, id) => sum + rankOf(run, id), 0);
}

export function skillsIn(tree: TreeId): SkillId[] {
  return SKILL_IDS.filter((id) => SKILLS[id].tree === tree);
}

export function isBig(id: SkillId): boolean {
  return SKILLS[id].row === BIG_ROW;
}

export function skillColor(id: SkillId): string {
  return TREES[SKILLS[id].tree].color;
}

/** How many more points its tree needs before you can have it. */
export function pointsToOpen(run: Skilled, id: SkillId): number {
  const { tree, row } = SKILLS[id];
  return Math.max(0, ROW_POINTS[row] - pointsIn(run, tree));
}

// Buying

/** What the next point costs. Every one you have makes it 1% of your peak more, whichever tree it's in. */
export function pointPrice(run: Run, tree: TreeId): number {
  const price = (run.peak * (5 + pointsIn(run))) / 100;
  return Math.round(price / (isHalfPrice(run, tree) ? 10 : 5)) * 5;
}

export function isHalfPrice(run: Run, tree: TreeId): boolean {
  return tree === 'spiral' && isBelowHalf(run, run.chips);
}

function isBelowHalf({ peak }: Run, chips: number): boolean {
  return chips < peak / 2;
}

/** Why you can't have another point in it, if you can't. */
export function whyNotSkill(run: Run, id: SkillId): string | undefined {
  if (rankOf(run, id) >= SKILLS[id].ranks) return 'That’s all there is of it.';
  if (pointsIn(run) >= MOST_POINTS) return `You’re out of points. It’s ${MOST_POINTS} a night.`;
  const missing = pointsToOpen(run, id);
  if (missing) return `Locked. Spend ${missing} more ${missing === 1 ? 'point' : 'points'} in here first.`;
  if (run.chips - pointPrice(run, SKILLS[id].tree) < BROKE_BELOW) return 'You can’t afford that.';
  return undefined;
}

export function canBuyAny(run: Run): boolean {
  return SKILL_IDS.some((id) => !whyNotSkill(run, id));
}

/** Puts a point in it, for good. Changes nothing if you can't. */
export function buySkill(run: Run, id: SkillId): Run {
  if (whyNotSkill(run, id)) return run;
  const chips = run.chips - pointPrice(run, SKILLS[id].tree);
  return { ...run, chips, chipsBefore: chips, skills: { ...run.skills, [id]: rankOf(run, id) + 1 } };
}

// What some of them come to

/** A share of something, rounded down. A hair is added first, since shares like 1.2 can come out one under. */
export function skillShare(amount: number, share: number): number {
  return fivesDown(amount * share + 1e-6);
}

/** The most a snack pays at once, with Big Bites. */
export function snackLimit(run: Skilled, { id, limit }: Pick<Perk, 'id' | 'limit'>): number {
  const rank = rankOf(run, 'bigbites');
  // Legendary ones don't have a limit, only a number that stands for that
  return rank && Number.isFinite(PERKS[id].limit) ? skillShare(limit, 1 + 0.2 * rank) : limit;
}

/** What Grudge adds to the next win. */
export function grudgeShare(run: Run): number {
  return (rankOf(run, 'grudge') * run.grudge) / 10;
}

/** Everything the Spiral adds to a win. It goes by what you had before the round. */
export function spiralShare(run: Run, { chipsBefore, staked }: { chipsBefore: number; staked: number }): number {
  const isLow = isBelowHalf(run, chipsBefore);
  const isShove = staked > 0 && chipsBefore - staked < BROKE_BELOW;
  return (
    grudgeShare(run) +
    (isLow ? rankOf(run, 'nothing') / 10 : 0) +
    (isShove ? rankOf(run, 'shove') / 2 : 0)
  );
}

/** What you come back with the next time you go broke, or nothing if that isn't enough to play. */
export function rescueChips(run: Run): number {
  if (!rankOf(run, 'rockbottom')) return 0;
  const chips = fivesDown(run.peak / 2 ** (run.rescues + 1));
  return chips < BROKE_BELOW ? 0 : chips;
}

/** What Rock Bottom multiplies a win by. */
export function brokeTimes(run: Run): number {
  return rankOf(run, 'rockbottom') ? 1 + run.brokes : 1;
}

/**
 * What comes out of storage could be missing, from an older version, or edited by hand. Goes down each tree
 * and keeps the points you could have bought.
 */
export function readSkills(value: unknown): Skills {
  const saved = (value ?? {}) as Record<string, unknown>;
  const skills: Skills = {};
  // They're listed from the top of each tree down
  for (const id of SKILL_IDS) {
    const wanted = saved[id];
    if (!Number.isSafeInteger(wanted) || (wanted as number) < 1 || pointsToOpen({ skills }, id)) continue;
    const rank = Math.min(wanted as number, SKILLS[id].ranks, MOST_POINTS - pointsIn({ skills }));
    if (rank) skills[id] = rank;
  }
  return skills;
}
