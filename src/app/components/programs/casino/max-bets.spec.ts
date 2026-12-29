import * as blackjack from '../blackjack-program/blackjack-game';
import * as holdem from '../holdem-program/holdem-game';
import * as keno from '../keno-program/keno-game';
import * as slots from '../slots-program/slots-game';
import * as threeCard from '../three-card-program/three-card-game';
import * as videoPoker from '../video-poker-program/video-poker-game';

describe('the most you can bet', () => {
  it('is everything, as near as the sizes get, where nothing comes after it', () => {
    expect(slots.maxWager(slots.newGame(1999)).wager).toBe(1000);
    expect(keno.maxWager(keno.newGame(1999)).wager).toBe(1000);
    expect(slots.maxWager(slots.newGame(90_000)).wager).toBe(10_000);
  });

  it('covers every hand', () => {
    const one = blackjack.newGame(1000);
    expect(blackjack.maxWager(one).wager).toBe(1000);
    expect(blackjack.maxWager({ ...one, handCount: 2 }).wager).toBe(500);
    expect(videoPoker.maxWager(videoPoker.newGame(1000)).wager).toBe(200);
  });

  it('leaves enough to play, and does not touch the side bet', () => {
    const game = threeCard.newGame(1000);
    expect(threeCard.maxAnte(game).ante).toBe(500);
    expect(threeCard.maxAnte({ ...game, pairPlus: 10 })).toMatchObject({ ante: 200, pairPlus: 10 });
  });

  it("leaves enough to play 4x in Hold'em, but never lowers a bet", () => {
    const game = holdem.newGame(1200);
    expect(holdem.maxAnte(game).ante).toBe(200);
    expect(holdem.maxAnte({ ...game, trips: 10 })).toMatchObject({ ante: 100, trips: 10 });
    expect(holdem.maxAnte({ ...game, chips: 1000, ante: 200 }).ante).toBe(200);
    expect(holdem.maxAnte(holdem.newGame(30)).ante).toBe(10);
  });
});
