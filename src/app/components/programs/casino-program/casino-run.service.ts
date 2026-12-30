import { computed, inject, Injectable, InjectionToken, isDevMode, Signal, signal } from '@angular/core';
import { Card, isCard } from '../casino/cards';
import { EndedRun } from '../casino/casino-busted.component';
import { BankedRun } from '../casino/casino-leaderboard.component';
import { signed } from '../casino/casino-payout';
import { CasinoGame, Extra } from '../casino/casino-rules';
import { ActivePerk, CasinoSeat, SeatedGame, SeatedHand, SeatedPlayer } from '../casino/casino-seat';
import { brokeMessage } from '../casino/casino-session';
import { addRound } from '../casino/casino-stats';
import { addScore, leaderboard, Score } from '../casino/casino-storage';
import * as casino from './casino-run';
import { DRAWING_ROUNDS, nextDrawing, Prize, testDrawing } from './drawing';
import { endOffer, Host, Offer, offersFor } from './encounters';
import {
  AMBIENCE,
  ARRIVAL,
  ARRIVALS,
  BIG_WIN,
  BLENDED,
  DECLINED,
  DOT_LAUGHING,
  ENTRANT_NAMES,
  FORGOT,
  LEGENDARY,
  LENT,
  LOCKED_IN,
  ON_FIRE,
  NEW_HOUR,
  REMOVED,
  RETURN,
  RETURN_PITCH,
  SOLD,
  TOSSED,
  WINNER_LINES,
  YOU_WIN_LINE,
} from './flavor';
import { PlaceId } from './floor-map';
import { describeSnack } from './item-choices';
import { HOUSE_SCORES } from './house-scores';
import { HOT_COLOR, Perk, PerkId, PERKS, TIERS, usesLeft } from './perks';
import { bigSkill, describeSkill, ownedSkills } from './skill-status';
import { buySkill, canBuyAny, isBig, rankOf, SkillId, skillColor, SKILLS, TreeId } from './skills';
import { TableId, tableName } from './tables';
import * as trades from './trades';
import { describeTrinket } from './trinket-status';
import { copies, CURSE_COLOR, isCursed, TRINKET_COLOR, TRINKET_SLOTS, TrinketId, trinketColor, TRINKETS } from './trinkets';
import { Career, isTitle, Moment, newTitles, readCareer, TITLE_IDS, TitleId, TITLES } from './titles';

const STORAGE_KEY = 'casino';
const LOG_LIMIT = 60;
/** How many rounds go by for each bit of ambience, more or less. */
const AMBIENCE_ODDS = 1 / 6;
/** The biggest tray without Cargo Shorts: a Pack Rat with an Extra Hand. */
const BIGGEST_TRAY = 5;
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
  | { type: 'vault'; banked: BankedRun; isEmptied: boolean }
  | { type: 'banked'; banked: BankedRun };

/** What's in the way of everything else. */
export type Dialog =
  | { type: 'drawing' }
  | { type: 'blender' }
  | { type: 'skills'; tree: TreeId }
  | { type: 'offer'; host: Host }
  | { type: 'notice'; heading: string; lines: string[]; items?: TrinketId[] };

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
  private testedDrawings = 0;
  /** Who you can play as. */
  readonly unlocked: Signal<readonly TitleId[]> = this.isDev
    ? signal(TITLE_IDS)
    : computed(() => this.career().titles);
  /** Chips from the last night's sock, for the next one. */
  readonly sock = signal(this.saved.sock);
  /** Titles you just earned and haven't been told about, first come first. */
  readonly news = signal<readonly TitleId[]>([]);
  /** What to tell you at the table about the floor, first come first. */
  readonly calls = signal<readonly string[]>([]);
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

  private readonly player = signal<SeatedPlayer | undefined>(undefined);
  /** There's a hand or a payout going, so nothing can change what you're carrying. */
  readonly isBusy = computed(() => !!this.player()?.isBusy());
  override readonly isOnHold = computed(() => !!this.run()?.raffle.held);
  override readonly locked = computed(() => {
    const run = this.run();
    const left = run ? casino.lossesToLeave(run) : 0;
    return left ? `${left} ${left === 1 ? 'loss' : 'losses'} left` : undefined;
  });

  readonly offers = computed(() => {
    const run = this.run();
    return run ? offersFor(run) : {};
  });
  private readonly opened = signal<Dialog | undefined>(undefined);
  /** A drawing waits for the hand to end, and for you to hear about any titles. The rest you asked for. */
  readonly dialog = computed((): Dialog | undefined => {
    const run = this.run();
    if (!run || this.isBusy()) return undefined;
    const opened = this.opened();
    if (opened && !(opened.type === 'offer' && !this.offers()[opened.host])) return opened;
    return run.raffle.held && !this.news().length ? { type: 'drawing' } : undefined;
  });

  readonly isOver = computed(() => {
    const run = this.run();
    return !!run && casino.isOver(run);
  });
  readonly canRedeal = computed(() => {
    const run = this.run();
    return !!run && !!casino.rulesFor(run).hasRedeal && !run.hasRedealt;
  });
  readonly isHot = computed(() => {
    const run = this.run();
    return !!run?.at && casino.isHotTable(run, run.at) && casino.hotBonus(run).share > 0;
  });
  readonly effects = computed((): ActivePerk[] => {
    const run = this.run();
    if (!run?.at) return [];
    const { share, limit } = casino.hotBonus(run);
    const hot: ActivePerk = {
      name: 'HOT TABLE',
      type: 'Table bonus',
      text: casino.isOnFire(run)
        ? `It’s you. The next win pays ${percent(share)} extra, and more with every win in a row.`
        : `Wins here pay ${percent(share)} extra` +
          (Number.isFinite(limit) ? `, up to ${limit.toLocaleString('en-US')},` : '') +
          ' until the hour is up.',
      color: HOT_COLOR,
      status: 'any win here',
    };
    const title = run.role && TITLES[run.role];
    const big = bigSkill(run);
    const sock = run.sock ? ` There’s ${run.sock.toLocaleString('en-US')} in there.` : '';
    return [
      ...(title
        ? [{ name: title.name.toUpperCase(), type: 'Title', text: title.effect + sock, color: casino.TITLE_COLOR }]
        : []),
      ...(big ? [describeSkill(run, big)] : []),
      ...(this.isHot() ? [hot] : []),
    ];
  });
  readonly perks = computed((): ActivePerk[] => {
    const run = this.run();
    if (!run) return [];
    return this.held(run).map((perk) => ({
      name: PERKS[perk.id].name,
      type: `${TIERS[PERKS[perk.id].tier].name} snack`,
      text: describeSnack(run, perk),
      color: TIERS[PERKS[perk.id].tier].color,
      // It would say how many rounds are left, but that's up to the clock now
      status: perk.isLasting ? undefined : PERKS[perk.id].status(perk, run.streak),
      left: perk.left,
    }));
  });
  /** With Cargo Shorts there's always an empty one in sight, for as long as there's something left to put in it. */
  readonly snackSlots = computed(() => {
    const run = this.run();
    if (!run) return 0;
    const size = casino.traySize(run);
    const held = run.perks.length;
    const isBig = size > BIGGEST_TRAY || held > BIGGEST_TRAY;
    return Math.max(held, isBig ? Math.min(size, 3 * (Math.floor(held / 3) + 1)) : size);
  });

  override readonly trinkets = computed((): ActivePerk[] => {
    const run = this.run();
    if (!run) return [];
    return run.trinkets.map((id) => ({
      ...describeTrinket(run, id),
      ...(id === 'blender' && { open: () => this.openBlender() }),
    }));
  });
  /** The big one is in the status line already. */
  override readonly skills = computed((): ActivePerk[] => {
    const run = this.run();
    if (!run) return [];
    return ownedSkills(run)
      .filter((id) => !isBig(id))
      .map((id) => describeSkill(run, id));
  });
  readonly canBuySkill = computed(() => {
    const run = this.run();
    return !!run && canBuyAny(run);
  });
  readonly trinketSlots = TRINKET_SLOTS;
  /** The ones waiting for Vince to come back. */
  readonly lentSlots = computed(() => (this.run()?.loan ? 1 : 0));

  /** What you're carrying, with how often each still works. */
  private held(run: casino.Run): Perk[] {
    return run.perks.map((perk) => usesLeft(perk, copies(run, 'waistband')));
  }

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
    const brought = this.sock() + (last && !last.played ? (last.brought ?? 0) : 0);
    this.sock.set(0);
    const run = casino.newRun(this.name(), role, Math.random, brought);
    this.ending.set(undefined);
    this.lastPlace.set(undefined);
    this.log.set([]);
    this.say(casino.pick(ARRIVAL));
    this.say(LOCKED_IN);
    this.update(run);
    if (brought) {
      const chips = brought.toLocaleString('en-US');
      this.say(`You empty your sock on the counter: ${chips} chips.`, casino.TITLE_COLOR);
    }
    this.sayHot(run);
    this.sayNextDrawing(run);
    this.calls.set([]);
    this.opened.set(undefined);
    for (const { id } of run.perks) {
      this.sayPerk('On the house', id);
      this.tried(id);
    }
  }

  /** Picks up where the last visit left off. */
  resume(): void {
    this.say(casino.pick(RETURN));
    const run = this.run();
    if (!run) return;
    this.sayHot(run);
    if (!run.at && casino.isOver(run)) this.endNight(run);
  }

  cashOut(): void {
    const banked = this.bank('cashed');
    if (banked) this.ending.set({ type: 'banked', banked });
  }

  showBoard(): void {
    const ending = this.ending();
    if (ending?.type === 'vault') this.ending.set({ type: 'banked', banked: ending.banked });
  }

  /** The casino has nothing left to play with. */
  private endNight({ chips }: casino.Run): void {
    const isEmptied = chips >= casino.VAULT;
    this.ending.set({ type: 'vault', banked: this.bank('vault')!, isEmptied });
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

  // The gift shop

  /** It's your first time in there tonight. */
  isNewToShop = false;
  /** You asked about refunds. */
  isDotLaughing = false;

  visitShop(): void {
    const run = this.run();
    this.isNewToShop = !!run && !run.hasSeenShop;
    if (run && this.isNewToShop) this.update({ ...run, hasSeenShop: true });
  }

  leaveShop(): void {
    if (this.isDotLaughing) this.say(DOT_LAUGHING);
    this.isDotLaughing = false;
  }

  openTree(tree: TreeId): void {
    if (!this.dialog()) this.opened.set({ type: 'skills', tree });
  }

  /** Buys a point in a skill, which only works away from the tables. Returns whether you got it. */
  buySkill(id: SkillId): boolean {
    const run = this.run();
    if (!run || run.at) return false;
    const next = buySkill(run, id);
    if (next === run) return false;
    const { name, ranks } = SKILLS[id];
    this.change(next);
    this.say(`You bought: ${name}${ranks > 1 ? ` ${rankOf(next, id)}/${ranks}` : ''}.`, skillColor(id));
    if (id === 'onfire') this.sayHot(next);
    return true;
  }

  // Trinkets

  /** Saves what changed between rounds. The table has its own count of the chips. */
  private change(run: casino.Run): void {
    this.update(run);
    this.player()?.setChips(run.chips);
    // At a table, you get to see it happen first
    if (!run.at && casino.isOver(run)) this.endNight(run);
  }

  removeTrinket(id: TrinketId): void {
    const run = this.run();
    if (!run) return;
    const next = trades.removeTrinket(run, id);
    if (next === run) return;
    this.say(isCursed(id) ? REMOVED : SOLD);
    this.change(next);
  }

  openBlender(): void {
    if (!this.isBusy() && !this.dialog()) this.opened.set({ type: 'blender' });
  }

  /** Returns what comes out, if anything does. */
  blend(using: readonly PerkId[]): PerkId | undefined {
    const run = this.run();
    if (!run || this.isBusy()) return undefined;
    const { run: next, got } = trades.blend(run, using);
    if (!got) return undefined;
    this.change(next);
    this.sayPerk(BLENDED, got);
    this.tried(got);
    return got;
  }

  /** Talks to someone on the floor who has something for you. */
  meet(host: Host): void {
    const run = this.run();
    if (!run || this.dialog()) return;
    if (this.offers()[host]?.type === 'return') {
      const { run: next, got } = trades.meetVince(run);
      this.change(next);
      if (got) {
        for (const id of got) this.sayTrinket('Vince gives you', id);
        if (!got.length) this.say(`Vince: ${FORGOT}`, casino.TITLE_COLOR);
        const lines = [got.length ? RETURN_PITCH : FORGOT];
        this.opened.set({ type: 'notice', heading: 'Vince is back', lines, items: got });
        return;
      }
    }
    this.opened.set({ type: 'offer', host });
  }

  closeDialog(): void {
    this.opened.set(undefined);
  }

  /** Returns whether you got it. If not, it takes something else from you first. */
  takeOffer(offer: Exclude<Offer, { type: 'ask' }>, item?: TrinketId, payment: trades.Payment = {}): boolean {
    const run = this.run();
    const next = run && trades.takeOffer(run, offer, item, payment);
    if (!next) return false;
    this.change(next);
    const prize: Prize = offer.type === 'deal' ? offer.prize : { type: 'trinket', id: item! };
    this.sayPrize('You got', prize);
    if (prize.type === 'snack') this.tried(prize.id);
    return true;
  }

  /** Lets Vince keep one, or the rest of them. */
  leaveReturn(item?: TrinketId): void {
    const run = this.run();
    if (!run) return;
    const next = item ? trades.dropReturn(run, item) : run;
    this.change(item && next.loan?.items?.length ? next : endOffer(next, 'return'));
  }

  lend(id: TrinketId): void {
    const run = this.run();
    if (!run) return;
    this.change(trades.lend(run, id));
    this.sayTrinket('You lend Vince', id);
    this.opened.set({ type: 'notice', heading: 'Vince', lines: [LENT] });
  }

  // The drawing

  /**
   * Puts the drawing away. If you won, that's with the prize, or without it if there's no payment. Returns
   * whether it's settled.
   */
  closeDrawing(payment?: trades.Payment): boolean {
    const run = this.run();
    const held = run?.raffle.held;
    const next = held && trades.claimPrize(run, payment);
    if (!next) return false;
    const { winner, prize } = held;
    const { type } = prize;
    const isYours = winner === 'you';
    this.sayPrize(`${drawingName(held.round)}. ${ENTRANT_NAMES[winner]} ${isYours ? 'win' : 'wins'}`, prize);
    if (winner === 'you') this.say(payment ? YOU_WIN_LINE : DECLINED);
    else this.say(`${ENTRANT_NAMES[winner]}: ${WINNER_LINES[winner][type]}`, casino.TITLE_COLOR);
    this.sayNextDrawing(next);
    this.change(next);
    if (isYours && payment && type === 'snack') this.tried(prize.id);
    return true;
  }

  /** Holds one right away, with a different prize or winner every time. */
  testDrawing(): void {
    const run = this.run();
    // Not over one that's real, or while you're looking at something
    const held = run?.raffle.held;
    if (!this.isDev || !run || this.dialog() || (held && !held.isTest)) return;
    this.change(testDrawing(run, this.testedDrawings++, Math.random));
  }

  // The tables

  override seat(player: SeatedPlayer | undefined): void {
    this.player.set(player);
  }

  sit(at: TableId): void {
    const run = this.run();
    if (run) this.update({ ...run, at, hasRedealt: false, tableLosses: 0 });
  }

  override open(table: string): SeatedGame {
    const { chips, peak, hands, chipsBefore } = this.run()!;
    return { chips, peak, hands, chipsBefore, ...this.tables[table] };
  }

  override save(table: string, game: CasinoGame, chipsBefore: number, extra?: unknown): void {
    const run = this.run();
    if (!run) return;
    // Games raise the peak before the casino is done with a round, so that isn't theirs to say
    const { chips, hands, shoe } = game;
    this.tables = { ...this.tables, [table]: { shoe, extra } };
    this.update({ ...run, chips, hands, chipsBefore });
  }

  /** The table saves it along with the hand. */
  override useRedeal(): void {
    this.run.update((run) => run && { ...run, hasRedealt: true });
  }

  override finishRound(id: string, { isJackpot, ...hand }: SeatedHand): Extra[] {
    const before = this.run()!;
    const table = id as TableId;
    const { chipsBefore, chips, staked } = hand;
    const { run, extras, gift, finds, pity, outcome, won, arrivals, isNewHour } = casino.finishRound(before, { table, ...hand });
    const total = extras.reduce((sum, { amount }) => sum + amount, chips - chipsBefore);
    // The table saves it along with the chips
    this.run.set({ ...run, stats: run.stats && addRound(run.stats, staked, won) });

    this.say(
      `${casino.clock(run)} ${tableName(table)}: ${total ? signed(total) : 'even'}.` +
        extras.map(({ name, label, amount }) => ` ${label ? `${name} ${label}` : name}, ${signed(amount)}.`).join(''),
      total > 0 ? 'var(--color-success)' : undefined,
    );
    if (won >= chipsBefore / 2) this.say(casino.pick(BIG_WIN));
    for (const id of finds) this.sayPerk('The Coat Raccoon digs up', id);
    if (pity) this.sayPerk('Somebody feels sorry for you, and hands you', pity);
    if (isNewHour) {
      if (!casino.closedFor(run)) this.say(casino.pick(NEW_HOUR));
      if (!casino.isOnFire(run)) this.sayHot(run);
      if (run.fakes.length) {
        const names = run.fakes.map((id) => `the ${TITLES[id].name}`).join(' and ');
        this.say(`Your Fake ID says you’re ${names} now.`, TRINKET_COLOR);
      }
    } else if (Math.random() < AMBIENCE_ODDS) this.say(casino.pick(AMBIENCE));
    if (gift) {
      this.sayPerk('Something appears in your hand', gift);
      this.tried(gift);
    }
    for (const id of [...finds, ...(pity ? [pity] : [])]) this.tried(id);
    for (const type of arrivals) {
      this.say(ARRIVALS[type]!, type === 'bathroom' ? CURSE_COLOR : TRINKET_COLOR);
    }
    this.calls.update((calls) => [...calls, ...arrivals.map((type) => ARRIVALS[type]!)]);

    const isWin = outcome === 'win';
    const isLoss = outcome === 'loss';
    this.career.update((career) => ({
      ...career,
      rounds: career.rounds + 1,
      hotWins: career.hotWins + (isWin && casino.isHotTable(before, table) ? 1 : 0),
      blackjackStreak:
        table !== 'blackjack' || (!isWin && !isLoss)
          ? career.blackjackStreak
          : isWin
            ? career.blackjackStreak + 1
            : 0,
    }));
    this.earn({ run, round: { total: won, staked, chipsBefore, isJackpot } });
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
      this.endNight(run);
    } else if (!this.locked()) {
      this.update({ ...run, at: undefined, tableLosses: 0 });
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

  dismissCall(): void {
    this.calls.update(([, ...rest]) => rest);
  }

  // The log

  say(text: string, color?: string): void {
    this.log.update((lines) => [...lines, { id: this.lines++, text, color }].slice(-LOG_LIMIT));
  }

  private sayHot(run: casino.Run): void {
    const pays = casino.hotBonus(run).share > 0;
    if (casino.isOnFire(run)) {
      this.say(pays ? ON_FIRE : 'You’re on fire. It doesn’t pay you anything. It just hurts.', HOT_COLOR);
      return;
    }
    const next = casino.nextHotTable(run);
    const note = pays ? 'Wins there pay extra.' : 'Not for you, though.';
    const smoke = next ? ` The smoke is drifting toward ${tableName(next)}.` : '';
    this.say(`${tableName(run.hot)} is running hot. ${note}${smoke}`, HOT_COLOR);
  }

  private sayPerk(intro: string, id: PerkId): void {
    const { name, tier } = PERKS[id];
    this.say(`${intro}: ${name} (${TIERS[tier].name}).`, TIERS[tier].color);
    if (tier === 'legendary') this.say(LEGENDARY, TIERS[tier].color);
  }

  private sayTrinket(intro: string, id: TrinketId): void {
    this.say(`${intro}: ${TRINKETS[id].name}.`, trinketColor(id));
  }

  private sayPrize(intro: string, prize: Prize): void {
    if (prize.type === 'trinket') this.sayTrinket(intro, prize.id);
    else if (prize.type === 'snack') this.sayPerk(intro, prize.id);
    else this.say(`${intro}: ${prizeName(prize)}.`, 'var(--color-success)');
  }

  private sayNextDrawing(run: casino.Run): void {
    const { next } = run.raffle;
    const round = nextDrawing(run);
    if (next && round) this.sayPrize(`There’s a drawing at ${drawingTime(round)}. The prize`, next);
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

function percent(share: number): string {
  return `${Math.round(share * 100).toLocaleString('en-US')}%`;
}

export function prizeName(prize: Prize): string {
  if (prize.type === 'trinket') return TRINKETS[prize.id].name;
  if (prize.type === 'snack') return PERKS[prize.id].name;
  return prize.amount === undefined ? 'chips' : `${prize.amount.toLocaleString('en-US')} chips`;
}

/** Such as "2 AM", or "midnight". */
export function drawingTime(round: number): string {
  if (round === DRAWING_ROUNDS[1]) return 'midnight';
  return casino.clock({ rounds: round }).replace(':00', '');
}

export function drawingName(round: number): string {
  const time = drawingTime(round);
  return `${time[0].toUpperCase()}${time.slice(1)} drawing`;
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
