import { Signal } from '@angular/core';
import { Card } from './cards';
import { CasinoGame, Extra } from './casino-rules';

/** Something from concessions, or anything else that's in effect at the table. */
export interface ActivePerk {
  name: string;
  /** What it does, in a sentence. */
  text: string;
  /** A CSS color. */
  color: string;
  /** What it's waiting for, such as "next win". */
  status: string;
  /** How many more times it works, if that's limited. */
  left?: number;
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

/**
 * A seat at one of the tables in casino.exe, where every game plays with the same chips. Games look
 * for one when they start. Without it they're on their own, with their own chips and scores.
 */
export abstract class CasinoSeat {
  abstract readonly perks: Signal<ActivePerk[]>;
  /** The casino is out of money, so there won't be another hand. */
  abstract readonly isOver: Signal<boolean>;
  /** Tables go by their game's storage key. */
  abstract open(table: string): SeatedGame;
  abstract save(table: string, game: CasinoGame, chipsBefore: number, extra?: unknown): void;
  /**
   * Counts a hand that just ended, with everything that was bet on it. Returns what the casino pays on
   * top of it, in order.
   */
  abstract finishRound(table: string, chipsBefore: number, chips: number, staked: number): Extra[];
  /** With what finished you off, in case you're broke. */
  abstract leave(lastHand?: string): void;
}
