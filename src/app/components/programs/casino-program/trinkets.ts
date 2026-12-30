import type { Run } from './casino-run';
import { pick } from './perks';
import { fakeable, TitleId } from './titles';

type Random = () => number;

/** How many you can have at once. */
export const TRINKET_SLOTS = 2;
export const TRINKET_COLOR = 'var(--color-trinket)';
export const CURSE_COLOR = 'var(--color-curse)';

/** Something that breaks a rule, all night. */
interface TrinketKind {
  name: string;
  /** Drawn in characters, 7 wide and 3 high. */
  icon: string;
  effect: string;
  /** Can't be tossed, swapped or sold. The stand takes it off you, for a price. */
  isCursed?: boolean;
}

const KINDS = {
  raccoon: {
    icon: String.raw`
/\___/\
(#o.o#)
 \_v_/ `.slice(1),
    name: 'Coat Raccoon',
    effect: 'When a snack runs out, it digs up a random new one. The stand won’t sell you anything.',
  },
  waistband: {
    icon: String.raw`
.-----.
|/\/\/|
'-----'`.slice(1),
    name: 'Elastic Waistband',
    effect: 'Snacks have no limit, but each is gone after one use.',
  },
  blender: {
    icon: String.raw`
 \___/ 
 |~~~| 
 [_o_] `.slice(1),
    name: 'Blender',
    effect: 'Blends two snacks of the same tier into a random one a tier higher, up to legendary.',
  },
  watch: {
    icon: String.raw`
  _n_  
 ( L ) 
  '-'  `.slice(1),
    name: 'Stopped Watch',
    effect: 'No time passes when you win.',
  },
  matchbook: {
    icon: String.raw`
 i i i 
 | | | 
 [___] `.slice(1),
    name: 'Matchbook',
    effect: 'The hot table has no limit, and each win there adds another 20% until it moves.',
  },
  applause: {
    icon: String.raw`
 \ | / 
[CLAP!]
 / | \ `.slice(1),
    name: 'Applause Sign',
    effect: 'Wins pay times your streak, minus 1. The 1st pays nothing, the 2nd is normal, the 5th is x4.',
  },
  lawyer: {
    icon: String.raw`
  _n_  
 |_$_| 
 |___| `.slice(1),
    name: 'Crooked Lawyer',
    effect: 'When a snack gives a loss back, it pays twice. That can turn the loss into a win.',
  },
  photocopy: {
    icon: String.raw`
 ,---, 
,---,=|
|===|-'`.slice(1),
    name: 'Photocopy',
    effect: 'Copies your other trinket, even a cursed one. Does nothing alone.',
  },
  fakeid: {
    icon: String.raw`
.-----.
|:) ==|
'-----'`.slice(1),
    name: 'Fake ID',
    effect: 'You also play as a second, random title. It changes every hour.',
  },
  shorts: {
    icon: String.raw`
 _____ 
|# | #|
|__|__|`.slice(1),
    name: 'Cargo Shorts',
    effect: 'No limit on how many snacks you carry, but the stand charges double.',
  },
  socks: {
    icon: String.raw`
 |=| ~ 
 | |_ ~
 (___) `.slice(1),
    name: 'Unwashed Socks',
    effect: 'Losses build your streak instead of ending it, but cost double.',
    isCursed: true,
  },
  tapeworm: {
    icon: String.raw`
(_)_   
 (_)_  
  (_)o>`.slice(1),
    name: 'Tapeworm',
    effect: 'Snacks go off twice, but every one loses a use every round, even if it did nothing.',
    isCursed: true,
  },
  handcuffs: {
    icon: String.raw`
,-. ,-.
| |=| |
'-' '-'`.slice(1),
    name: 'Handcuffs',
    effect:
      'Every table pays double, but you can’t leave until you’ve lost 3 real bets there. A real bet is at least 5% of your chips.',
    isCursed: true,
  },
  pig: {
    icon: String.raw`
 n___n 
(x(:)x)
 '---' `.slice(1),
    name: 'Haunted Piggy Bank',
    effect: 'Table winnings go in the pig, not your bankroll. It only opens when you go broke, and then it pays double.',
    isCursed: true,
  },
  pangs: {
    icon: String.raw`
 .---. 
( >O< )
 '---' `.slice(1),
    name: 'Hunger Pangs',
    effect: 'Wins pay half, plus another half for each empty snack spot.',
    isCursed: true,
  },
} satisfies Record<string, TrinketKind>;

export type TrinketId = keyof typeof KINDS;
export const TRINKET_IDS = Object.keys(KINDS) as TrinketId[];
/** For when only some of them have a thing. */
export const TRINKETS: Record<TrinketId, TrinketKind> = KINDS;

export function isTrinket(id: unknown): id is TrinketId {
  return TRINKET_IDS.includes(id as TrinketId);
}

export function isCursed(id: TrinketId): boolean {
  return !!TRINKETS[id].isCursed;
}

export function trinketColor(id: TrinketId): string {
  return isCursed(id) ? CURSE_COLOR : TRINKET_COLOR;
}

/** How many of a trinket you have in effect: 2 if there's a Photocopy next to it. */
export function copies({ trinkets = [] }: { trinkets?: readonly TrinketId[] }, id: TrinketId): 0 | 1 | 2 {
  if (!trinkets.includes(id)) return 0;
  return id !== 'photocopy' && trinkets.includes('photocopy') ? 2 : 1;
}

export function freeSlots({ trinkets }: Pick<Run, 'trinkets'>): number {
  return Math.max(0, TRINKET_SLOTS - trinkets.length);
}

/** The ones you could give up. */
export function normalTrinkets({ trinkets }: Pick<Run, 'trinkets'>): TrinketId[] {
  return trinkets.filter((id) => !isCursed(id));
}

/** Random ones of a kind, all different, and none that you or Vince already have. */
export function rollTrinkets(
  { trinkets, loan }: Pick<Run, 'trinkets' | 'loan'>,
  count: number,
  random: Random,
  { cursed = false, except = [] }: { cursed?: boolean; except?: readonly TrinketId[] } = {},
): TrinketId[] {
  const taken = [...trinkets, ...except, ...(loan ? [loan.id, ...(loan.items ?? [])] : [])];
  const rolled: TrinketId[] = [];
  while (rolled.length < count) {
    const options = TRINKET_IDS.filter(
      (id) => isCursed(id) === cursed && !taken.includes(id) && !rolled.includes(id),
    );
    if (!options.length) break;
    rolled.push(pick(options, random));
  }
  return rolled;
}

/** Who your Fake ID says you are for the next hour: nobody you are, or just were. */
export function rollFakes(run: Run, random: Random): TitleId[] {
  const fakes: TitleId[] = [];
  while (fakes.length < copies(run, 'fakeid')) {
    fakes.push(pick(fakeable(run.rounds, [run.role, ...run.fakes, ...fakes]), random));
  }
  return fakes;
}

/** Puts a new set in your pockets, and clears up after the ones that are gone. */
export function setTrinkets(run: Run, trinkets: TrinketId[], random: Random): Run {
  const next = { ...run, trinkets };
  const count = copies(next, 'fakeid');
  // A copy adds to who you already are
  const added = rollFakes(next, random).slice(0, Math.max(0, count - run.fakes.length));
  return {
    ...next,
    fakes: [...run.fakes, ...added].slice(0, count),
    // Whatever was in the pig goes with it
    pig: copies(next, 'pig') ? run.pig : 0,
    matches: copies(next, 'matchbook') ? run.matches : 0,
  };
}
