import { parseCards } from '../casino/parse-cards';
import * as threeCard from './three-card-game';

const game = { ...threeCard.newGame(), ante: 100, pairPlus: 10 };
/** The player's three cards, then the dealer's. */
const deal = (cards: string) => threeCard.deal(game, parseCards(cards));

describe('three card game', () => {
  it('takes the bets when it deals', () => {
    expect(deal('As Ah Kd Ks Kh 2d')).toMatchObject({ phase: 'playing', chips: 890, hands: 1 });
  });

  it.each([
    ['a win', 'As Ah Kd Ks Kh 2d', { outcome: 'win', ante: 100, play: 100, bonus: 0, pairPlus: 10 }],
    ['a loss', 'Qs 8h 4d Ks Kh 2d', { outcome: 'lose', ante: -100, play: -100, pairPlus: -10 }],
    ['a tie', 'Ks 8h 4d Kd 8c 4s', { outcome: 'tie', ante: 0, play: 0, pairPlus: -10 }],
    // The ante wins with the worse hand
    ["a dealer who doesn't qualify", '9s 5h 2d Js 8h 4d', { outcome: 'win', ante: 100, play: 0 }],
    ['a dealer with queen high', '9s 5h 2d Qs 8h 4d', { outcome: 'lose', dealerQualifies: true }],
    ['a bonus on a win', '7s 7h 7d Ks Kh 2d', { ante: 100, play: 100, bonus: 400, pairPlus: 300 }],
    ['a bonus on a loss', '4s 5h 6d 9s 9h 9d', { ante: -100, play: -100, bonus: 100, pairPlus: 60 }],
  ])('settles %s', (_, cards, expected) => {
    const { result, chips } = threeCard.showDown(threeCard.play(deal(cards)));
    expect(result).toMatchObject(expected);
    const { ante, play, bonus, pairPlus, total } = result!;
    expect(total).toBe(ante + play + bonus + pairPlus);
    expect(chips).toBe(1000 + total);
  });

  it('gives up every bet when you fold', () => {
    const folded = threeCard.fold(deal('7s 7h 7d Ks Kh 2d'));
    expect(folded).toMatchObject({ chips: 890, result: { outcome: 'fold', total: -110 } });
  });

  it('only takes bets that leave enough to play', () => {
    const poor = { ...threeCard.newGame(50), ante: 20 };
    expect(threeCard.raiseAnte(poor).ante).toBe(10);
    expect(threeCard.raisePairPlus(poor).pairPlus).toBe(10);
    expect(threeCard.raisePairPlus({ ...poor, pairPlus: 10 }).pairPlus).toBe(0);
  });

  it('lowers the bets when you run short, until you go broke', () => {
    const short = threeCard.fold(
      threeCard.deal({ ...threeCard.newGame(250), ante: 100, pairPlus: 50 }),
    );
    expect(short).toMatchObject({ chips: 100, ante: 50, pairPlus: 0 });
    expect(threeCard.isBroke(short)).toBe(false);
    expect(threeCard.isBroke({ ...short, chips: 10 })).toBe(true);
  });
});
