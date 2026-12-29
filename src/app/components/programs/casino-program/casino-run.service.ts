import { computed, Injectable, signal } from '@angular/core';
import { Card, isCard } from '../casino/cards';
import { EndedRun } from '../casino/casino-busted.component';
import { BankedRun } from '../casino/casino-leaderboard.component';
import { signed } from '../casino/casino-payout';
import { CasinoGame, Extra } from '../casino/casino-rules';
import { ActivePerk, CasinoSeat, SeatedGame } from '../casino/casino-seat';
import { brokeMessage } from '../casino/casino-session';
import { addRound } from '../casino/casino-stats';
import { addScore, leaderboard, Score } from '../casino/casino-storage';
import * as casino from './casino-run';
import { AMBIENCE, ARRIVAL, BIG_WIN, LEGENDARY, NEW_HOUR, RETURN, TOSSED } from './flavor';
import { PlaceId } from './floor-map';
import { HOUSE_SCORES } from './house-scores';
import { describePerk, HOT_COLOR, PerkId, PERKS, TIERS } from './perks';
import { TableId, tableName } from './tables';

const STORAGE_KEY = 'casino';
const LOG_LIMIT = 60;
/** How many rounds go by for each bit of ambience, more or less. */
const AMBIENCE_ODDS = 1 / 6;
export const NAME_LENGTH = 10;
const DEFAULT_NAME = 'STRANGER';

export interface LogLine {
  id: number;
  text: string;
  /** A CSS color. */
  color?: string;
}

/** How a run ended, while that's on screen. */
export type Ending =
  | { type: 'busted'; run: EndedRun }
  /** The vault is empty. The score is already saved, and the leaderboard comes next. */
  | { type: 'vault'; banked: BankedRun }
  | { type: 'banked'; banked: BankedRun };

/** What a table keeps from one visit to the next. */
interface SavedTable {
  shoe?: readonly Card[];
  extra?: unknown;
}

/** The night in progress, and the chips that every table plays with. */
@Injectable()
export class CasinoRunService extends CasinoSeat {
  private readonly saved = load();

  readonly run = signal(this.saved.run);
  private readonly scores = signal(this.saved.scores);
  private tables = this.saved.tables;
  /** What you last called yourself. */
  readonly name = signal(this.saved.name);

  readonly ending = signal<Ending | undefined>(undefined);
  readonly log = signal<readonly LogLine[]>([]);
  private lines = 0;
  /** Where you were before you were on the floor. */
  readonly lastPlace = signal<PlaceId | undefined>(undefined);

  readonly board = computed(() =>
    leaderboard(HOUSE_SCORES, this.scores()).map((score) => ({
      ...score,
      mine: this.scores().includes(score),
    })),
  );

  readonly isOver = computed(() => {
    const run = this.run();
    return !!run && casino.isOver(run);
  });
  readonly perks = computed((): ActivePerk[] => {
    const run = this.run();
    if (!run) return [];
    const { share, limit } = casino.hotBonus(run);
    const hot: ActivePerk = {
      name: 'HOT TABLE',
      text: `Wins here pay ${share * 100}% extra, up to ${limit.toLocaleString('en-US')}, until the hour is up.`,
      color: HOT_COLOR,
      status: 'any win here',
    };
    return [
      ...(run.at === run.hot ? [hot] : []),
      ...run.perks.map((perk) => ({
        name: PERKS[perk.id].name,
        text: describePerk(perk),
        color: TIERS[PERKS[perk.id].tier].color,
        status: PERKS[perk.id].status(perk, run.streak),
        left: perk.left,
      })),
    ];
  });

  // The night

  start(name: string, role: casino.RoleId): void {
    this.name.set(cleanName(name) || DEFAULT_NAME);
    // The jackpots and your numbers stay. Without the wager, games drop the rest, even a hand in progress.
    this.tables = Object.fromEntries(
      Object.entries(this.tables).map(([id, { extra }]) => [
        id,
        { extra: { ...(extra as object | undefined), wager: undefined } },
      ]),
    );
    const run = casino.newRun(this.name(), role);
    this.ending.set(undefined);
    this.lastPlace.set(undefined);
    this.log.set([]);
    this.say(casino.pick(ARRIVAL));
    this.update(run);
    this.sayHot(run);
    for (const { id } of run.perks) this.sayPerk('New night, new snack. Tourists get one free', id);
  }

  /** Picks up where the last visit left off. */
  resume(): void {
    this.say(casino.pick(RETURN));
    const run = this.run();
    if (run) this.sayHot(run);
  }

  cashOut(): void {
    const banked = this.bank();
    if (banked) this.ending.set({ type: 'banked', banked });
  }

  showBoard(): void {
    const ending = this.ending();
    if (ending?.type === 'vault') this.ending.set({ type: 'banked', banked: ending.banked });
  }

  closeEnding(): void {
    this.ending.set(undefined);
  }

  private bank(): BankedRun | undefined {
    const run = this.run();
    if (!run) return undefined;
    const score: Score = { name: run.name, chips: run.chips, hands: run.hands };
    const board = leaderboard(HOUSE_SCORES, this.scores());
    const { scores, place } = addScore(HOUSE_SCORES, this.scores(), score);
    this.scores.set(scores);
    this.update(undefined); // so leaving now can't bank it twice
    return { score, board, place, handName: 'hand', isSigned: true, peak: run.peak, stats: run.stats };
  }

  // Concessions

  buy(index: number): void {
    const run = this.run();
    if (!run) return;
    const isMystery = run.stock[index]?.id === 'mystery';
    const { run: next, got } = casino.buy(run, index);
    if (!got) return;
    this.update(next);
    this.sayPerk(isMystery ? 'You open the basket. It’s' : 'You bought', got);
  }

  toss(id: PerkId): void {
    const run = this.run();
    if (!run) return;
    this.update(casino.toss(run, id));
    this.say(TOSSED);
  }

  restock(): void {
    const run = this.run();
    if (run) this.update(casino.restock(run));
  }

  // The tables

  sit(at: TableId): void {
    const run = this.run();
    if (run) this.update({ ...run, at });
  }

  override open(table: string): SeatedGame {
    const { chips, peak, hands, chipsBefore } = this.run()!;
    return { chips, peak, hands, chipsBefore, ...this.tables[table] };
  }

  override save(table: string, game: CasinoGame, chipsBefore: number, extra?: unknown): void {
    const run = this.run();
    if (!run) return;
    const { chips, peak, hands, shoe } = game;
    this.tables = { ...this.tables, [table]: { shoe, extra } };
    this.update({ ...run, chips, peak, hands, chipsBefore });
  }

  override finishRound(table: string, chipsBefore: number, chips: number, staked: number): Extra[] {
    const before = this.run()!;
    const { run, extras } = casino.finishRound(before, table as TableId, chipsBefore, chips);
    const total = extras.reduce((sum, { amount }) => sum + amount, chips - chipsBefore);
    // The table saves it along with the chips
    this.run.set({ ...run, stats: run.stats && addRound(run.stats, staked, total) });

    this.say(
      `${casino.clock(run)} ${tableName(table as TableId)}: ${total ? signed(total) : 'even'}.` +
        extras.map(({ name, label, amount }) => ` ${name} ${label}, ${signed(amount)}.`).join(''),
      total > 0 ? 'var(--color-success)' : undefined,
    );
    if (total >= chipsBefore / 2) this.say(casino.pick(BIG_WIN));
    if (run.hot !== before.hot) {
      this.say(casino.pick(NEW_HOUR));
      this.sayHot(run);
    } else if (Math.random() < AMBIENCE_ODDS) this.say(casino.pick(AMBIENCE));
    return extras;
  }

  override leave(lastHand = ''): void {
    const run = this.run();
    if (!run?.at) return;
    this.lastPlace.set(run.at);
    if (casino.isBroke(run)) {
      const { peak, hands, stats } = run;
      this.update(undefined);
      const ended = { peak, hands, handName: 'hand', message: brokeMessage(), lastHand, stats };
      this.ending.set({ type: 'busted', run: ended });
    } else if (casino.isOver(run)) {
      this.ending.set({ type: 'vault', banked: this.bank()! });
    } else {
      this.update({ ...run, at: undefined });
    }
  }

  // The log

  say(text: string, color?: string): void {
    this.log.update((lines) => [...lines, { id: this.lines++, text, color }].slice(-LOG_LIMIT));
  }

  private sayHot({ hot }: casino.Run): void {
    this.say(`${tableName(hot)} is running hot. Wins there pay extra.`, 'var(--color-accent)');
  }

  private sayPerk(intro: string, id: PerkId): void {
    const { name, tier } = PERKS[id];
    this.say(`${intro}: ${name} (${TIERS[tier].name}).`, TIERS[tier].color);
    if (tier === 'legendary') this.say(LEGENDARY, TIERS[tier].color);
  }

  private update(run: casino.Run | undefined): void {
    this.run.set(run);
    try {
      const saved = { run, tables: this.tables, scores: this.scores(), name: this.name() };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // Storage can be blocked. The game still works until the page closes.
    }
  }
}

/** Capital letters, digits and a little punctuation, as it'll look on the board. */
export function cleanName(name: string): string {
  return name
    .toUpperCase()
    .replace(/[^A-Z0-9 .'&-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_LENGTH)
    .trim();
}

function load(): { run?: casino.Run; tables: Record<string, SavedTable>; scores: Score[]; name: string } {
  let saved: Partial<Record<'run' | 'tables' | 'scores' | 'name', unknown>> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    // Storage is blocked or was edited by hand, so start over
  }
  const tables = Object.entries((saved?.tables ?? {}) as Record<string, Partial<SavedTable> | null>);
  const scores = Array.isArray(saved?.scores) ? (saved.scores as (Partial<Score> | null)[]) : [];
  return {
    run: casino.readRun(saved?.run),
    // Games check the rest for themselves
    tables: Object.fromEntries(
      tables.map(([id, table]) => {
        const shoe = Array.isArray(table?.shoe) && table.shoe.every(isCard) ? table.shoe : undefined;
        return [id, { shoe, extra: table?.extra }];
      }),
    ),
    scores: scores.flatMap((score) => {
      const { name, chips, hands } = score ?? {};
      if (!Number.isSafeInteger(chips) || !Number.isSafeInteger(hands)) return [];
      return [{ name: cleanName(String(name ?? '')) || DEFAULT_NAME, chips: chips!, hands: hands! }];
    }),
    name: cleanName(String(saved?.name ?? '')),
  };
}
