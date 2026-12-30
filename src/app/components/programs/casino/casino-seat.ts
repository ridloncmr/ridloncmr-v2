import { Signal } from '@angular/core';
import { Card } from './cards';
import { CasinoGame, Extra } from './casino-rules';

/** Something from concessions, or anything else that's in effect at the table. */
export interface ActivePerk {
  name: string;
  /** What kind of thing it is, such as "Rare snack". */
  type: string;
  /** Drawn in characters. It takes the place of the name where they're in boxes. */
  icon?: string;
  /** What it does, in a sentence. */
  text: string;
  /** A CSS color. */
  color: string;
  /** What it's waiting for, such as "next win", unless it's always on. */
  status?: string;
  /** How many more times it works, if that's limited. */
  left?: number;
  /** How it's doing, short enough to go after its name. */
  tag?: string;
  /** More about that, in a sentence. */
  note?: string;
  /** What clicking it does, for one that does more than explain itself. */
  open?: () => void;
}

/** Whoever is playing at a table. */
export interface SeatedPlayer {
  /** In the middle of a hand, or its payout. */
  readonly isBusy: Signal<boolean>;
  /** For chips that didn't come from the table. */
  setChips(chips: number): void;
}

/** Where a game picks up when you sit down. */
export interface SeatedGame {
  chips: number;
  peak: number;
  hands: number;
  shoe?: readonly Card[];
  extra?: unknown;
  /** The chips before the hand you left in the middle of, if there is one. */
  chipsBefore?: number;
}

/** A hand that just ended. */
export interface SeatedHand {
  chipsBefore: number;
  chips: number;
  /** Everything that was bet on it. */
  staked: number;
  isJackpot: boolean;
}

/**
 * A seat at one of the tables in casino.exe, where every game plays with the same chips. Games look
 * for one when they start. Without it they're on their own, with their own chips and scores.
 */
export abstract class CasinoSeat {
  /** Your snacks. */
  abstract readonly perks: Signal<ActivePerk[]>;
  /** How many spots there are for them. */
  abstract readonly snackSlots: Signal<number>;
  /** Whatever else is in effect here, such as your title. */
  abstract readonly effects: Signal<ActivePerk[]>;
  /** The ones that last all night. */
  abstract readonly trinkets: Signal<ActivePerk[]>;
  abstract readonly trinketSlots: number;
  /** How many empty pockets are waiting for something to come back. */
  abstract readonly lentSlots: Signal<number>;
  /** What you've learned for the night, for the help. */
  abstract readonly skills: Signal<ActivePerk[]>;
  /** Wins here pay extra for now. */
  abstract readonly isHot: Signal<boolean>;
  /** The casino is out of money, so there won't be another hand. */
  abstract readonly isOver: Signal<boolean>;
  /** Something is about to interrupt, so there can't be a new hand until it has. */
  abstract readonly isOnHold: Signal<boolean>;
  /** Why you can't leave, short enough for a button. */
  abstract readonly locked: Signal<string | undefined>;
  /** Lets the casino know who's playing, or that nobody is. */
  abstract seat(player: SeatedPlayer | undefined): void;
  /** Tables go by their game's storage key. */
  abstract open(table: string): SeatedGame;
  abstract save(table: string, game: CasinoGame, chipsBefore: number, extra?: unknown): void;
  /** Counts a hand that just ended. Returns what the casino pays on top of it, in order. */
  abstract finishRound(table: string, hand: SeatedHand): Extra[];
  /** Whether you can still have this hand dealt again, in games with cards. */
  abstract readonly canRedeal: Signal<boolean>;
  abstract useRedeal(): void;
  /** Gets up, or ends a night that's over. With what finished you off, in case you're broke. */
  abstract leave(lastHand?: string): void;
}
