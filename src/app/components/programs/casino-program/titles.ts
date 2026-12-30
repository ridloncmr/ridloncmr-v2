import { STARTING_CHIPS } from '../casino/casino-rules';
import { HOUSE_SCORES } from './house-scores';
import { PerkId } from './perks';
import type { Run } from './casino-run';
import type { TableId } from './tables';

/** A round, as far as a title's rules can tell. */
export interface TitleRound {
  table: TableId;
  /** Rounds that were over before this one. */
  rounds: number;
  /** Wins in a row, with this one. */
  streak: number;
  /** Losses in a row, with this one. */
  slump: number;
  staked: number;
  chipsBefore: number;
  /** Whether you've won at this table before tonight. */
  hasWonHere: boolean;
}

/** What a title adds to a win, or gives back of a loss. There's no limit, unlike with snacks. */
export interface TitleBonus {
  share: number;
  label: string;
}

/** How a title changes the night. Anything that's left out works the way it does for everyone. */
export interface TitleRules {
  chips?: number;
  /** What you walk in with. A mystery basket is open by then. */
  snacks?: PerkId[];
  /** How many snacks you can carry. */
  traySize?: number;
  /** How many snacks the stand has. */
  stockSize?: number;
  /** Times what everything costs at the stand. */
  prices?: number;
  /** Times the hot table's bonus. */
  hotTimes?: number;
  /** The hot table pays all of it, however much that is. */
  hasNoHotLimit?: boolean;
  /** Times the odds of a legendary snack. */
  legendaryTimes?: number;
  /** The first restock every hour is free. */
  hasFreeRestock?: boolean;
  /** Wins and losses both count twice, as far as you could have covered it. */
  isDoubled?: boolean;
  /** Extra on a win. */
  winBonus?(round: TitleRound): TitleBonus | undefined;
  /** Something back on a loss. */
  refund?(round: TitleRound): TitleBonus | undefined;
  /** The share of a win that it costs you. */
  cut?(round: TitleRound): number;
  /** The cut goes in your sock, times this, until it's full. You start the next night with it. */
  sockTimes?: number;
  /** Paid on the hour, as a share of the most chips you've held. */
  hourly?: number;
  /** Something free when you walk in and on the hour, if you have a hand for it. */
  hasGifts?: boolean;
  /** Why the stand won't serve you. */
  closed?: string;
  /** The share of every bet that comes back, win or lose. */
  rake?: number;
  /** Taken on the hour. It goes up by this much every time. */
  payroll?: number;
  /** One new deal for every visit to a table with cards. */
  hasRedeal?: boolean;
}

/** What you've done over every night so far. */
export interface Career {
  rounds: number;
  busts: number;
  /** Snacks you paid for. */
  bought: number;
  /** Rounds won at a hot table. */
  hotWins: number;
  /** Blackjack rounds won in a row, whatever you played in between. */
  blackjackStreak: number;
  /** Every kind of snack you've had. */
  tried: PerkId[];
  titles: TitleId[];
}

/** Something that just happened: a round, a snack, or the end of a night. */
export interface Moment {
  career: Career;
  run: Run;
  round?: {
    /** Won or lost, with every bonus. */
    total: number;
    staked: number;
    chipsBefore: number;
    isJackpot: boolean;
  };
  /** The night is over. */
  end?: {
    type: 'busted' | 'cashed' | 'vault';
    /** What you left with. */
    chips: number;
  };
}

interface Title {
  name: string;
  bio: string;
  /** How to earn it. */
  goal: string;
  /** What it does. */
  effect: string;
  /** The same without what you start with, for a Fake ID. Only if that's any different. */
  ongoing?: string;
  rules: TitleRules;
  isEarned(moment: Moment): boolean;
  /** How far along you are, for the ones that take more than a night. */
  progress?(career: Career): [count: number, goal: number];
}

const FIRST_HOUR = 12;
const CLOSING_TIME = 8 * FIRST_HOUR;
const LADY_LUCK = HOUSE_SCORES.find(({ name }) => name === 'LADY LUCK')!.chips;

/** What you walked out with on your own terms, or 0. */
const left = ({ end }: Moment) => (end && end.type !== 'busted' ? end.chips : 0);

/** What you walked in with. That depends on who you are, and on what was in your sock. */
function startingChips({ role, brought = 0 }: Run): number {
  return ((role && TITLES[role].rules.chips) ?? STARTING_CHIPS) + brought;
}

/** A title for doing something so many times. */
function counted(goal: number, count: (career: Career) => number): Pick<Title, 'isEarned' | 'progress'> {
  return {
    isEarned: ({ career }) => count(career) >= goal,
    progress: (career) => [Math.min(goal, count(career)), goal],
  };
}

// The easy ones come first
const KINDS = {
  tourist: {
    name: 'Tourist',
    bio: 'Came for the buffet. There is no buffet.',
    goal: 'Cash out with more chips than you started with.',
    effect: 'Starts with a free mystery basket, on the house.',
    rules: { snacks: ['mystery'] },
    isEarned: (moment) => left(moment) > startingChips(moment.run),
  },
  coward: {
    name: 'Coward',
    bio: 'Left while it was still fun. Nobody’s ever seen that before.',
    goal: 'Cash out with at least one win and no losses.',
    effect: 'Wins pay 20% less, but double that goes in your sock until it’s full. You start your next night with what’s in there, up to 5,000 extra chips.',
    rules: { cut: () => 0.2, sockTimes: 2 },
    isEarned: (moment) =>
      left(moment) > 0 && moment.run.night.wonAt.length > 0 && !moment.run.night.losses,
  },
  degenerate: {
    name: 'Degenerate',
    bio: 'The ATM knows your birthday.',
    goal: 'Go broke 5 times.',
    effect: 'Starts with 500 chips. From the 3rd loss in a row, losses come back until you win.',
    ongoing: 'From the 3rd loss in a row, losses come back until you win.',
    rules: {
      chips: 500,
      refund: ({ slump }) => (slump >= 3 ? { share: 1, label: 'refund' } : undefined),
    },
    ...counted(5, ({ busts }) => busts),
  },
  daredevil: {
    name: 'Daredevil',
    bio: 'Has never once finished a sentence that started with “what if.”',
    goal: 'Have 1,000 chips or more, bet 90% of them, and win.',
    effect: 'Bets of half your chips or more pay 25% extra.',
    rules: {
      winBonus: ({ staked, chipsBefore }) =>
        staked >= chipsBefore / 2 ? { share: 0.25, label: '+25%' } : undefined,
    },
    isEarned: ({ round }) =>
      !!round && round.total > 0 && round.chipsBefore >= 1000 && round.staked >= 0.9 * round.chipsBefore,
  },
  highroller: {
    name: 'High Roller',
    bio: 'Tips the valet. Doesn’t have a car.',
    goal: 'Win 1,000 chips in one round.',
    effect: 'Starts with 1,500 chips. Every win and loss counts double, as far as you can cover it.',
    ongoing: 'Every win and loss counts double, as far as you can cover it.',
    rules: { chips: 1500, isDoubled: true },
    isEarned: ({ round }) => !!round && round.total >= 1000,
  },
  regular: {
    name: 'Regular',
    bio: 'Has a stool. The stool has a dent. The dent has a name.',
    goal: 'Play 250 rounds.',
    effect: 'Half off at concessions. Hot tables don’t pay extra.',
    rules: { prices: 0.5, hotTimes: 0 },
    ...counted(250, ({ rounds }) => rounds),
  },
  hustler: {
    name: 'Hustler',
    bio: 'Has a system. The system is vibes.',
    goal: 'Win 25 rounds at hot tables.',
    effect: 'Hot tables pay 2.5 times the bonus. Concessions costs 25% more.',
    rules: { hotTimes: 2.5, hasNoHotLimit: true, prices: 1.25 },
    ...counted(25, ({ hotWins }) => hotWins),
  },
  packrat: {
    name: 'Pack Rat',
    bio: 'There’s a nacho in every pocket. Two are load-bearing.',
    goal: 'Buy 25 snacks.',
    effect: 'Starts with 800 chips and a free mystery basket. Carries 4 snacks.',
    ongoing: 'Carries one more snack.',
    rules: { chips: 800, snacks: ['mystery'], traySize: 4 },
    ...counted(25, ({ bought }) => bought),
  },
  critic: {
    name: 'Food Critic',
    bio: 'Two stars. Would be poisoned again.',
    goal: 'Try 9 different snacks.',
    effect: 'The first restock every hour is free. Carries 2 snacks.',
    ongoing: 'The first restock every hour is free. Carries one less snack.',
    rules: { hasFreeRestock: true, traySize: 2 },
    ...counted(9, ({ tried }) => tried.length),
  },
  hothand: {
    name: 'Hot Hand',
    bio: 'Won’t change socks until it’s over.',
    goal: 'Win 5 rounds in a row.',
    effect: 'From the 3rd win in a row, wins pay 25% extra until you lose.',
    rules: {
      winBonus: ({ streak }) => (streak >= 3 ? { share: 0.25, label: '+25%' } : undefined),
    },
    // Not the streak, which a pair of socks can build out of losses
    isEarned: ({ round, run }) => !!round && run.wins >= 5,
  },
  earlybird: {
    name: 'Early Bird',
    bio: 'Got the worm. Bet the worm.',
    goal: 'Cash out by 9 PM with 1,500 more chips than you started with.',
    effect: 'Wins pay 50% extra until 9 PM, and 5% less after that.',
    rules: {
      winBonus: ({ rounds }) =>
        rounds < FIRST_HOUR ? { share: 0.5, label: '+50%' } : undefined,
      cut: ({ rounds }) => (rounds < FIRST_HOUR ? 0 : 0.05),
    },
    isEarned: (moment) =>
      left(moment) >= startingChips(moment.run) + 1500 && moment.run.rounds <= FIRST_HOUR,
  },
  nightowl: {
    name: 'Night Owl',
    bio: 'Has work in the morning. Has had work in the morning for years.',
    goal: 'Still have chips at 2 AM.',
    effect: 'Starts with 750 chips. Every hour pays 5% of the most you’ve had.',
    ongoing: 'Every hour pays 5% of the most you’ve had.',
    rules: { chips: 750, hourly: 0.05 },
    isEarned: ({ round, run, end }) => !!round && !end && run.rounds >= 6 * FIRST_HOUR,
  },
  cardshark: {
    name: 'Card Shark',
    bio: 'Shuffles at funerals.',
    goal: 'Win 4 blackjack rounds in a row.',
    effect: 'One free redeal every time you sit down to a card game. Slots and keno pay 10% less.',
    rules: {
      hasRedeal: true,
      cut: ({ table }) => (table === 'slots' || table === 'keno' ? 0.1 : 0),
    },
    isEarned: ({ career }) => career.blackjackStreak >= 4,
  },
  drifter: {
    name: 'Drifter',
    bio: 'Has been asked to leave every table. Politely, so far.',
    goal: 'Win at all 7 tables in one night.',
    effect: 'The first win at each table pays double.',
    rules: {
      winBonus: ({ hasWonHere }) =>
        hasWonHere ? undefined : { share: 1, label: 'x2' },
    },
    isEarned: ({ run }) => run.night.wonAt.length >= 7,
  },
  lucky: {
    name: 'Lucky Bastard',
    bio: 'Found a twenty on the way in. Found the guy’s wallet on the way out.',
    goal: 'Hit a jackpot at the slots. Any of them.',
    effect: 'Legendary snacks are 10 times as likely. Concessions only has 1 thing for sale.',
    rules: { legendaryTimes: 10, stockSize: 1 },
    isEarned: ({ round }) => !!round?.isJackpot,
  },
  comeback: {
    name: 'Comeback Kid',
    bio: 'Was dead for a minute there. Didn’t care for it.',
    goal: 'Drop to 100 chips or less, then leave with 1,000.',
    effect: 'Starts with 600 chips, a Doggy bag and a Humble pie.',
    rules: { chips: 600, snacks: ['doggybag', 'pie'] },
    isEarned: (moment) => left(moment) >= 1000 && moment.run.night.low <= 100,
  },
  ghost: {
    name: 'Ghost',
    bio: 'Was never here. Left a coat.',
    goal: 'Last until 4 AM without spending anything at concessions.',
    effect: 'Can’t buy snacks. Gets a random one at the door, and another every hour.',
    ongoing: 'Can’t buy snacks. Gets a random one on the hour.',
    rules: { hasGifts: true, closed: '“Did you hear something?” says the cashier, looking right through you.' },
    // Emptying the vault ends the night too, but that isn't lasting until 4 AM
    isEarned: ({ end, run }) =>
      end?.type === 'vault' && run.rounds >= CLOSING_TIME && !run.night.hasSpent,
  },
  whale: {
    name: 'Whale',
    bio: 'They named a chair after you. You broke the chair.',
    goal: 'Leave with 50,000 chips.',
    effect: 'Starts with 2,000 chips. Concessions only has 2 to pick from.',
    rules: { chips: 2000, stockSize: 2 },
    isEarned: (moment) => left(moment) >= 50_000,
  },
  legend: {
    name: 'Legend',
    bio: 'The carpet was replaced in your honor. With the same carpet.',
    goal: `Leave with more than Lady Luck’s ${LADY_LUCK.toLocaleString('en-US')} chips.`,
    effect: 'Starts with one of every epic snack.',
    rules: { snacks: ['fries', 'pie', 'doggybag'] },
    isEarned: (moment) => left(moment) > LADY_LUCK,
  },
  house: {
    name: 'House',
    bio: 'Always wins. Has the paperwork to prove it.',
    goal: 'Bankrupt the casino, and leave with 10,000 chips.',
    effect:
      'Starts with 5,000 chips and gets 10% of every bet back, win or lose. Payroll is due on the hour: 250, then 250 more each time. Concessions is closed.',
    rules: {
      chips: 5000,
      rake: 0.1,
      payroll: 250,
      closed: 'A sign says CLOSED. It’s your handwriting. You couldn’t make payroll and nachos.',
    },
    isEarned: (moment) => moment.end?.type === 'vault' && left(moment) >= 10_000,
  },
} satisfies Record<string, Title>;

export type TitleId = keyof typeof KINDS;
export const TITLE_IDS = Object.keys(KINDS) as TitleId[];
/** For when only some of them have a thing. */
export const TITLES: Record<TitleId, Title> = KINDS;

export const NO_CAREER: Career = {
  rounds: 0,
  busts: 0,
  bought: 0,
  hotWins: 0,
  blackjackStreak: 0,
  tried: [],
  titles: [],
};

export function isTitle(id: unknown): id is TitleId {
  return TITLE_IDS.includes(id as TitleId);
}

/**
 * Titles a Fake ID can't have. The House would be too much, and the rest only change what you start with,
 * so there would be nothing left of them.
 */
const NEVER_FAKED: TitleId[] = ['house', 'whale', 'tourist', 'comeback', 'legend'];

/** Who a Fake ID could say you are, at a time in rounds. */
export function fakeable(rounds: number, except: readonly (TitleId | undefined)[]): TitleId[] {
  return TITLE_IDS.filter(
    (id) =>
      !NEVER_FAKED.includes(id) &&
      !except.includes(id) &&
      // After the first hour, all it does is cost you
      (id !== 'earlybird' || rounds < FIRST_HOUR),
  );
}

/** Everything that something just earned you, apart from what you already have. */
export function newTitles(moment: Moment): TitleId[] {
  const { titles } = moment.career;
  return TITLE_IDS.filter((id) => !titles.includes(id) && TITLES[id].isEarned(moment));
}

/** What comes out of storage could be missing, from an older version, or edited by hand. */
export function readCareer(value: unknown, isPerk: (id: unknown) => id is PerkId): Career {
  const saved = (value ?? {}) as Partial<Record<keyof Career, unknown>>;
  const count = (value: unknown) =>
    Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : 0;
  const list = (value: unknown): unknown[] => (Array.isArray(value) ? [...new Set(value)] : []);
  return {
    rounds: count(saved.rounds),
    busts: count(saved.busts),
    bought: count(saved.bought),
    hotWins: count(saved.hotWins),
    blackjackStreak: count(saved.blackjackStreak),
    tried: list(saved.tried).filter(isPerk),
    titles: list(saved.titles).filter(isTitle),
  };
}
