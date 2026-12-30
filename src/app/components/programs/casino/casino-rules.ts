import { Card } from './cards';
import { Score } from './casino-storage';

export const STARTING_CHIPS = 1000;

/** What every game keeps track of. */
export interface CasinoGame {
  /** Chips that aren't on the table. */
  chips: number;
  /** The most chips held between hands since the last time you went broke. */
  peak: number;
  /** Hands dealt since the last time you went broke. */
  hands: number;
  /** The cards still to be dealt, if they carry over from one hand to the next. */
  shoe?: readonly Card[];
}

/** What one bet won or lost. */
export interface BetResult {
  /** Matches the name of its spot on the table. */
  name: string;
  amount: number;
  /** It pays on its own terms, so it can go against the rest of the hand. */
  isSide?: boolean;
}

/** Something the casino did to the total once the game was done with it, such as doubling it. */
export interface Extra {
  name: string;
  /** What it did, such as "x2". */
  label: string;
  amount: number;
  /** A CSS color, which the total takes on. */
  color: string;
}

/** How a hand ended. */
export interface HandResult {
  /** Such as "You win". */
  outcome: string;
  /** Only the bets that were made, in the order they pop up. */
  bets: BetResult[];
  total: number;
  /** Everything that was bet. Only for games where the move that ends a hand can add to it. */
  staked?: number;
  /** What happened after the bets were added up, in order. The total has them in it. */
  extras?: Extra[];
  /** What finished you off, in case this was your last hand. */
  lastHand: string;
  /** Leaves the result to the hint, for games so quick that most results aren't worth announcing. */
  isQuiet?: boolean;
  /** It hit a jackpot. */
  isJackpot?: boolean;
  /** It paid, but less than it cost. That gets a color of its own, and no shaking. */
  isPartial?: boolean;
}

/** A button, and the key that does the same. */
export interface Action {
  /** Nothing if it can only be clicked. */
  key: string;
  label: string;
  disabled?: boolean;
  /** What it costs, in brackets after the label. */
  cost?: string;
  /** One of the betting spots does the same, so wide screens don't need a button for it. */
  hasSpot?: boolean;
  /** The table has its own button for it at every size, so this only adds the key. */
  isKeyOnly?: boolean;
  /** Starts a row of its own in the bar on small screens. */
  startsRow?: boolean;
  /**
   * It bets chips or can't be taken back. Right after its key or button did something else, pressing it
   * does nothing, since that was probably meant for the other one.
   */
  isGuarded?: boolean;
  run: () => void;
  /** Right-clicking or holding the button does this instead. */
  lower?: () => void;
}

/** `[D]eal`, or `[4] Play 4x` when the label doesn't start with its key. */
export function buttonText({ key, label }: Action): string {
  if (!key) return label;
  const upperKey = key.toUpperCase();
  return `[${upperKey}]${label.startsWith(upperKey) ? label.slice(1) : ` ${label}`}`;
}

/** Raises a bet that has a spot on the table. */
export function betAction(
  name: string,
  amount: number,
  raise: () => void,
  lower?: () => void,
): Action {
  return {
    key: name[0].toLowerCase(),
    label: name,
    cost: amount.toLocaleString('en-US'),
    hasSpot: true,
    run: raise,
    lower,
  };
}

/** Raises the main bet as far as it goes. It shares a row with the button that deals, since phones have no room for another. */
export function maxAction(bet: number, max: number, run: () => void): Action {
  return { key: 'm', label: 'Max', startsRow: true, disabled: bet >= max, run };
}

export interface Bonus {
  name: string;
  /** A CSS color. */
  color: string;
  text: string;
}

export interface PayTable {
  headings: string[];
  rows: string[][];
  /** CSS colors for the first cell of each row, for games that color what they pay for. */
  colors?: string[];
  /** The row that applies right now, counting from 0. */
  litRow?: number;
  /** What doesn't fit in the table, listed under it during a run. */
  bonuses?: Bonus[];
}

/** Everything the casino needs to know about a game. The rest is the game's own table. */
export interface CasinoRules<Game extends CasinoGame> {
  title: string;
  /** How to play, in a few words each. */
  steps: string[];
  /** The finer points, a paragraph each. */
  help: string[];
  payTable: PayTable;
  /** What to show instead during a run, for games where it depends on what you're playing. */
  livePayTable?(game: Game): PayTable | undefined;
  /** All of it at once, for the help in games where the pay table only shows a part. */
  fullPayTable?: PayTable;
  /** Where the chips and scores are saved. Each game has its own. */
  storageKey: string;
  /** The scores to beat. A full board has ten. */
  houseScores: Score[];

  /** What one hand is called, if it isn't a hand. */
  handName?: string;

  newGame(
    chips?: number,
    peak?: number,
    hands?: number,
    shoe?: readonly Card[],
    extra?: unknown,
  ): Game;
  /** A new game that keeps what outlasts a run, if anything does. */
  nextRun?(game: Game): Game;
  /**
   * Anything else to save, which comes back in `newGame`. A game that has this can be left in the
   * middle of a hand.
   */
  extra?(game: Game): unknown;
  /** Whether it's between hands, with bets to set. */
  isBetting(game: Game): boolean;
  /** Between hands, without enough left for another. */
  isBroke(game: Game): boolean;
  /** What to do next, short enough for one line on a phone. */
  hint(game: Game): string;
  /** What you can do now, whether that's betting or playing a hand. */
  actions(game: Game): Action[];
  /** How the last hand ended, until the next deal. */
  result(game: Game): HandResult | undefined;
}
