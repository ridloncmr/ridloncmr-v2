import { Card } from '../casino/cards';
import { parseCards } from '../casino/parse-cards';
import * as holdem from './holdem-game';

// Two cards for the player, two for the dealer, then the board
const PAIR_BEATS_PAIR = parseCards('As Ah Kd Kc 2s 7h 9d Jc 3s');
const PAIR_BEATS_NOTHING = parseCards('As Ah Kd Qc 2s 7h 9d Jc 3s');
const NOTHING_LOSES_TO_NOTHING = parseCards('Ks Qh Ad 4c 2s 7h 9d Jc 3s');
const FLUSH_WINS = parseCards('As Ks Kd Kc 2s 7s 9s Jc 3d');
const BOARD_PLAYS = parseCards('2s 3h 2d 3c As Kh Qd Jc Ts');
const TRIPS_LOSE = parseCards('7s 7h 9d 9c 9s 7d 2h Kc 4s');

const game = { ...holdem.newGame(), ante: 100, trips: 10 };
const play = (cards: Card[], multiple = 4) => holdem.showDown(holdem.bet(holdem.deal(game, cards), multiple));

describe('holdem game', () => {
  it('takes the bets when it deals', () => {
    expect(holdem.deal(game, PAIR_BEATS_PAIR)).toMatchObject({
      phase: 'preflop',
      chips: 790,
      hands: 1,
    });
  });

  it('lowers the bets a size at a time, and stops at the bottom', () => {
    let table = { ...holdem.newGame(), ante: 50, trips: 20 };
    const steps = [1, 2, 3].map(() => {
      table = holdem.lowerTrips(holdem.lowerAnte(table));
      return [table.ante, table.trips];
    });
    expect(steps).toEqual([[20, 10], [10, 0], [10, 0]]);
  });

  it('offers a smaller bet each round', () => {
    let hand = holdem.deal(game);
    expect(holdem.playOptions(hand)).toEqual([4, 3]);
    hand = holdem.check(hand);
    expect(holdem.playOptions(hand)).toEqual([2]);
    expect(holdem.boardShown(hand)).toBe(3);
    hand = holdem.check(hand);
    expect(holdem.playOptions(hand)).toEqual([1]);
    expect(holdem.boardShown(hand)).toBe(5);
  });

  it.each([
    ['pays ante and play for a win', PAIR_BEATS_PAIR, 'win', 100, 0, 400, -10],
    ['returns the ante if the dealer has no pair', PAIR_BEATS_NOTHING, 'win', 0, 0, 400, -10],
    ['returns the ante on a loss to no pair', NOTHING_LOSES_TO_NOTHING, 'lose', 0, -100, -400, -10],
    ['pays the blind 3 to 2 for a flush', FLUSH_WINS, 'win', 100, 150, 400, 60],
    ['returns everything but pays trips on a tie', BOARD_PLAYS, 'tie', 0, 0, 0, 50],
    ['pays trips on a loss', TRIPS_LOSE, 'lose', -100, -100, -400, 30],
  ])('%s', (_, cards, outcome, ante, blind, bet, trips) => {
    const total = ante + blind + bet + trips;
    const after = play(cards);
    expect(after.result).toMatchObject({ outcome, ante, blind, play: bet, trips, total });
    expect(after.chips).toBe(1000 + total);
    expect(after.phase).toBe('betting');
  });

  it('loses the ante on a fold, even if the dealer has no pair', () => {
    const river = holdem.check(holdem.check(holdem.deal(game, PAIR_BEATS_NOTHING)));
    expect(holdem.fold(river)).toMatchObject({
      chips: 790,
      result: { outcome: 'fold', ante: -100, blind: -100, play: 0, trips: -10 },
    });
  });

  it('still pays trips on a fold', () => {
    const river = holdem.check(holdem.check(holdem.deal(game, TRIPS_LOSE)));
    expect(holdem.tripsPayout(river)).toBe(30);
    expect(holdem.fold(river)).toMatchObject({
      chips: 830,
      result: { outcome: 'fold', ante: -100, blind: -100, play: 0, trips: 30, total: -170 },
    });
  });

  it('remembers the most chips held', () => {
    const won = play(PAIR_BEATS_PAIR);
    expect(won.peak).toBe(1490);
    expect(holdem.showDown(holdem.bet(holdem.deal(won, NOTHING_LOSES_TO_NOTHING), 4)).peak).toBe(1490);
  });

  it('only raises bets that leave enough to call on the river', () => {
    const poor = holdem.newGame(70);
    expect(holdem.raiseAnte(poor).ante).toBe(20);
    expect(holdem.raiseAnte(holdem.raiseAnte(poor)).ante).toBe(10);
    expect(holdem.raiseTrips({ ...poor, ante: 20 }).trips).toBe(10);
    expect(holdem.raiseTrips({ ...poor, ante: 20, trips: 10 }).trips).toBe(0);
  });

  it('lowers the bets when the chips run low', () => {
    const after = holdem.showDown(holdem.bet(holdem.deal({ ...game, chips: 750 }, TRIPS_LOSE), 4));
    expect(after).toMatchObject({ chips: 180, ante: 50, trips: 0 });
  });

  it('is broke below the table minimum, but not during a hand', () => {
    expect(holdem.isBroke(holdem.newGame(25))).toBe(true);
    expect(holdem.isBroke(holdem.newGame(30))).toBe(false);
    expect(holdem.isBroke(holdem.deal(holdem.newGame(30)))).toBe(false);
  });

  it('keeps whole chips and can always call, over many random hands', () => {
    let state = holdem.newGame();
    for (let i = 0; i < 2000; i++) {
      if (holdem.isBroke(state)) state = holdem.newGame();
      if (i % 3 === 0) state = holdem.raiseAnte(state);
      if (i % 5 === 0) state = holdem.raiseTrips(state);
      const river = holdem.check(holdem.check(holdem.deal(state)));
      expect(river.chips).toBeGreaterThanOrEqual(river.ante);
      state = i % 7 ? holdem.showDown(holdem.bet(river, 1)) : holdem.fold(river);
      expect(Number.isInteger(state.chips) && state.chips >= 0).toBe(true);
    }
  });
});
