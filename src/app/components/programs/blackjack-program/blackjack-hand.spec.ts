import { parseCards } from '../casino/parse-cards';
import { handValue, isTwoCard21 } from './blackjack-hand';

describe('blackjack hands', () => {
  it.each([
    ['Ks 7h', 17, false],
    ['As 6h', 17, true],
    ['As 6h Kd', 17, false], // the ace drops to 1
    ['As Ah', 12, true],
    ['As Ah Ad 8c', 21, true],
    ['As Ah Kd 9c', 21, false],
    ['Js Qh 2d', 22, false],
  ])('adds up %s', (text, total, isSoft) => {
    expect(handValue(parseCards(text))).toEqual({ total, isSoft });
  });

  it('needs exactly two cards for a blackjack', () => {
    expect(isTwoCard21(parseCards('As Kh'))).toBe(true);
    expect(isTwoCard21(parseCards('7s 7h 7d'))).toBe(false);
  });
});
