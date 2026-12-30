import { computed, inject, Injectable, InjectionToken, isDevMode, Signal, signal } from '@angular/core';
import { Card, isCard } from '../casino/cards';
import { EndedRun } from '../casino/casino-busted.component';
import { BankedRun } from '../casino/casino-leaderboard.component';
import { signed } from '../casino/casino-payout';
import { CasinoGame, Extra } from '../casino/casino-rules';
import { ActivePerk, CasinoSeat, SeatedGame, SeatedHand } from '../casino/casino-seat';
import { brokeMessage } from '../casino/casino-session';
import { addRound } from '../casino/casino-stats';
import { addScore, leaderboard, Score } from '../casino/casino-storage';
import * as casino from './casino-run';
import { AMBIENCE, ARRIVAL, BIG_WIN, LEGENDARY, NEW_HOUR, RETURN, TOSSED } from './flavor';
import { PlaceId } from './floor-map';
import { HOUSE_SCORES } from './house-scores';
import { describePerk, HOT_COLOR, PerkId, PERKS, TIERS } from './perks';
import { TableId, tableName } from './tables';
import { Career, isTitle, Moment, newTitles, readCareer, TITLE_IDS, TitleId, TITLES } from './titles';

const STORAGE_KEY = 'casino';
const LOG_LIMIT = 60;
/** How many rounds go by for each bit of ambience, more or less. */
const AMBIENCE_ODDS = 1 / 6;
export const NAME_LENGTH = 10;
const DEFAULT_NAME = 'STRANGER';

/** With `npm start`, you can play as anyone and test the news. Neither counts as earning a title. */
export const CASINO_DEV = new InjectionToken('CASINO_DEV', { factory: isDevMode });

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
  /** What you've done over every night, and the titles that got you. */
  readonly career = signal(this.saved.career);
  readonly isDev = inject(CASINO_DEV);
  private tests = 0;
  /** Who you can play as. */
  readonly unlocked: Signal<readonly TitleId[]> = this.isDev
    ? signal(TITLE_IDS)
    : computed(() => this.career().titles);
  /** Chips from the last night's sock, for the next one. */
  readonly sock = signal(this.saved.sock);
  /** Titles you just earned and haven't been told about, first come first. */
  readonly news = signal<readonly TitleId[]>([]);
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
  readonly canRedeal = computed(() => {
    const run = this.run();
    return !!run && !!casino.rulesFor(run).hasRedeal && !run.hasRedealt;
  });
  readonly perks = computed((): ActivePerk[] => {
    const run = this.run();
    if (!run) return [];
    const { share, limit } = casino.hotBonus(run);
    const hot: ActivePerk = {
      name: 'HOT TABLE',
      text:
        `Wins here pay ${Math.round(share * 100)}% extra` +
        (Number.isFinite(limit) ? `, up to ${limit.toLocaleString('en-US')},` : '') +
        ' until the hour is up.',
      color: HOT_COLOR,
      status: 'any win here',
    };
    const title = run.role && TITLES[run.role];
    const sock = run.sock ? ` There’s ${run.sock.toLocaleString('en-US')} in there.` : '';
    return [
      ...(run.at && title
        ? [{ name: title.name.toUpperCase(), text: title.effect + sock, color: casino.TITLE_COLOR }]
        : []),
      ...(run.at === run.hot && share ? [hot] : []),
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

  /** Without a title, or with one you haven't earned, it's a night like any other. */
  start(name: string, title?: TitleId): void {
    const role = title && this.unlocked().includes(title) ? title : undefined;
    this.name.set(cleanName(name) || DEFAULT_NAME);
    // The jackpots and your numbers stay. Without the wager, games drop the rest, even a hand in progress.
    this.tables = Object.fromEntries(
      Object.entries(this.tables).map(([id, { extra }]) => [
        id,
        { extra: { ...(extra as object | undefined), wager: undefined } },
      ]),
    );
    // You get it back from a night you didn't play
    const last = this.run();
    const brought = this.sock() + (last && !last.rounds ? (last.brought ?? 0) : 0);
    this.sock.set(0);
    const run = casino.newRun(this.name(), role, Math.random, brought);
    this.ending.set(undefined);
    this.lastPlace.set(undefined);
    this.log.set([]);
    this.say(casino.pick(ARRIVAL));
    this.update(run);
    if (brought) {
      const chips = brought.toLocaleString('en-US');
      this.say(`You empty your sock on the counter: ${chips} chips.`, casino.TITLE_COLOR);
    }
    this.sayHot(run);
    for (const { id } of run.perks) {
      this.sayPerk('On the house', id);
      this.tried(id);
    }
  }

  /** Picks up where the last visit left off. */
  resume(): void {
    this.say(casino.pick(RETURN));
    const run = this.run();
    if (run) this.sayHot(run);
  }

  cashOut(): void {
    const banked = this.bank('cashed');
    if (banked) this.ending.set({ type: 'banked', banked });
  }

  showBoard(): void {
    const ending = this.ending();
    if (ending?.type === 'vault') this.ending.set({ type: 'banked', banked: ending.banked });
  }

  closeEnding(): void {
    this.ending.set(undefined);
  }

  private bank(type: 'cashed' | 'vault'): BankedRun | undefined {
    const run = this.run();
    if (!run) return undefined;
    const { chips, sock = 0 } = run;
    this.sock.set(sock);
    const score: Score = { name: run.name, chips, hands: run.hands, title: run.role };
    this.earn({ run, end: { type, chips } });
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
    this.career.update((career) => ({ ...career, bought: career.bought + 1 }));
    this.update(next);
    this.tried(got);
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
    if (run) this.update({ ...run, at, hasRedealt: false });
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

  /** The table saves it along with the hand. */
  override useRedeal(): void {
    this.run.update((run) => run && { ...run, hasRedealt: true });
  }

  override finishRound(id: string, { isJackpot, ...hand }: SeatedHand): Extra[] {
    const before = this.run()!;
    const table = id as TableId;
    const { chipsBefore, chips, staked } = hand;
    const { run, extras, gift } = casino.finishRound(before, { table, ...hand });
    const total = extras.reduce((sum, { amount }) => sum + amount, chips - chipsBefore);
    // The table saves it along with the chips
    this.run.set({ ...run, stats: run.stats && addRound(run.stats, staked, total) });

    this.say(
      `${casino.clock(run)} ${tableName(table)}: ${total ? signed(total) : 'even'}.` +
        extras.map(({ name, label, amount }) => ` ${label ? `${name} ${label}` : name}, ${signed(amount)}.`).join(''),
      total > 0 ? 'var(--color-success)' : undefined,
    );
    if (total >= chipsBefore / 2) this.say(casino.pick(BIG_WIN));
    if (run.hot !== before.hot) {
      if (!casino.rulesFor(run).closed) this.say(casino.pick(NEW_HOUR));
      this.sayHot(run);
    } else if (Math.random() < AMBIENCE_ODDS) this.say(casino.pick(AMBIENCE));
    if (gift) {
      this.sayPerk('Something appears in your hand', gift);
      this.tried(gift);
    }

    // Only a win or a loss counts, before any bonuses
    const isWin = run.streak > before.streak;
    const isLoss = run.night.losses > before.night.losses;
    this.career.update((career) => ({
      ...career,
      rounds: career.rounds + 1,
      hotWins: career.hotWins + (isWin && table === before.hot ? 1 : 0),
      blackjackStreak:
        table !== 'blackjack' || (!isWin && !isLoss)
          ? career.blackjackStreak
          : isWin
            ? career.blackjackStreak + 1
            : 0,
    }));
    // With the chips from after the round, which the table hasn't saved yet
    this.earn({
      run: { ...run, chips: chipsBefore + total },
      round: { total, staked, chipsBefore, isJackpot },
    });
    return extras;
  }

  override leave(lastHand = ''): void {
    const run = this.run();
    if (!run?.at) return;
    this.lastPlace.set(run.at);
    if (casino.isBroke(run)) {
      this.career.update((career) => ({ ...career, busts: career.busts + 1 }));
      this.earn({ run, end: { type: 'busted', chips: run.chips } });
      const { peak, hands, stats, sock = 0 } = run;
      this.sock.set(sock);
      this.update(undefined);
      const saved = sock
        ? `They didn’t check your sock. That’s ${sock.toLocaleString('en-US')} chips for next time.`
        : brokeMessage();
      const ended = { peak, hands, handName: 'hand', message: saved, lastHand, stats };
      this.ending.set({ type: 'busted', run: ended });
    } else if (casino.isOver(run)) {
      this.ending.set({ type: 'vault', banked: this.bank('vault')! });
    } else {
      this.update({ ...run, at: undefined });
    }
  }

  // Titles

  /** The next thing that saves the night saves these too. */
  private earn(moment: Omit<Moment, 'career'>): void {
    const earned = newTitles({ ...moment, career: this.career() });
    if (!earned.length) return;
    this.career.update((career) => ({ ...career, titles: [...career.titles, ...earned] }));
    this.news.update((news) => [...news, ...earned]);
    for (const id of earned) {
      this.say(`You’ve earned a title: The ${TITLES[id].name}. ${TITLES[id].bio}`, casino.TITLE_COLOR);
    }
  }

  /** Remembers a snack you've had. */
  private tried(id: PerkId): void {
    this.career.update((career) =>
      career.tried.includes(id) ? career : { ...career, tried: [...career.tried, id] },
    );
    this.earn({ run: this.run()! });
    this.update(this.run());
  }

  dismissNews(): void {
    this.news.update(([, ...rest]) => rest);
  }

  /** Pretends you earned one, a different one every time. */
  testNews(): void {
    this.news.set([TITLE_IDS[this.tests++ % TITLE_IDS.length]]);
  }

  // The log

  say(text: string, color?: string): void {
    this.log.update((lines) => [...lines, { id: this.lines++, text, color }].slice(-LOG_LIMIT));
  }

  private sayHot(run: casino.Run): void {
    const note = casino.hotBonus(run).share ? 'Wins there pay extra.' : 'Not for you, though.';
    this.say(`${tableName(run.hot)} is running hot. ${note}`, 'var(--color-accent)');
  }

  private sayPerk(intro: string, id: PerkId): void {
    const { name, tier } = PERKS[id];
    this.say(`${intro}: ${name} (${TIERS[tier].name}).`, TIERS[tier].color);
    if (tier === 'legendary') this.say(LEGENDARY, TIERS[tier].color);
  }

  private update(run: casino.Run | undefined): void {
    this.run.set(run);
    try {
      const [career, scores, name] = [this.career(), this.scores(), this.name()];
      const saved = { run, tables: this.tables, scores, name, career, sock: this.sock() };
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

interface SavedCasino {
  run?: casino.Run;
  tables: Record<string, SavedTable>;
  scores: Score[];
  name: string;
  career: Career;
  sock: number;
}

function load(): SavedCasino {
  let saved: Partial<Record<keyof SavedCasino, unknown>> | null = null;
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
      const { name, chips, hands, title } = score ?? {};
      if (!Number.isSafeInteger(chips) || !Number.isSafeInteger(hands)) return [];
      return [{ name: cleanName(String(name ?? '')) || DEFAULT_NAME, chips: chips!, hands: hands!, ...(isTitle(title) && { title }) }];
    }),
    name: cleanName(String(saved?.name ?? '')),
    sock: casino.isCount(saved?.sock) ? Math.min(saved.sock, casino.SOCK_SIZE) : 0,
    career: readCareer(saved?.career, casino.isPerkId),
  };
}
