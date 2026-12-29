import { parseCards } from '../casino/parse-cards';
import { DEUCES_WILD } from './deuces-wild';

describe('deuces wild', () => {
  it.each([
    ['As Ks Qs Js Ts', 800, 'Royal flush'],
    ['2s 2h 2d 2c Ks', 200, 'Four deuces'],
    ['2h Ks Qs Js Ts', 25, 'Wild royal flush'],
    ['2h 2d 2c As Ts', 25, 'Wild royal flush'], // not five of a kind, or a plain four
    ['2h 2d 2c 9s 9h', 16, 'Five Nines'],
    ['2h 9d 9c 9s 9h', 16, 'Five Nines'],
    ['2h 2d 2c 9s 5s', 10, 'Nine-high straight flush'],
    ['2h As 3s 4s 5s', 10, 'Five-high straight flush'],
    ['6s 5s 4s 3s 2s', 10, 'Seven-high straight flush'], // the deuce is worth more on top
    ['2h 2d 9s 9h Kc', 4, 'Four Nines'],
    ['2h 2d 2c 9s Kh', 4, 'Four Kings'],
    ['2h 9s 9h Kc Kd', 4, 'Full house, Kings over Nines'],
    ['3s 3h 3d Kc Kd', 4, 'Full house, Threes over Kings'],
    ['2h 3s 9s Js Ks', 3, 'Ace-high flush'],
    ['2h 2d 3s 4c 7s', 2, 'Seven-high straight'],
    ['2h As 3d 4c 5s', 2, 'Five-high straight'],
    ['2h Ts Jd Qc Ks', 2, 'Ace-high straight'],
    ['2h 2d 3s 9c Ks', 1, 'Three Kings'],
    ['2h 9d 9s 5c Ks', 1, 'Three Nines'],
    ['2h Kd 9s 5c 3s', 0, 'Pair of Kings'],
    ['Ah Ad Ks Kc 3s', 0, 'Two pair, Aces and Kings'],
    ['Ah Qd 9s 5c 3s', 0, 'Ace high'],
  ])('ranks %s', (text, pays, description) => {
    // In any order
    for (const cards of [parseCards(text), parseCards(text).reverse()]) {
      expect(DEUCES_WILD.payFor(cards)?.pays ?? 0).toBe(pays);
      expect(DEUCES_WILD.describe(cards)).toBe(description);
    }
  });

  it.each([
    ['2h 9d 9s 5c Ks', '2h 9d 9s'],
    ['2h 2d 3s 9c Ks', '2h 2d Ks'],
    ['2h 2d 9s 9h Kc', '2h 2d 9s 9h'],
    ['2s 2h 2d 2c Ks', '2s 2h 2d 2c'],
    ['2h 2d 2c 9s 9h', '2h 2d 2c 9s 9h'],
    ['2h 3s 9s Js Ks', '2h 3s 9s Js Ks'],
  ])('knows which cards count in %s', (text, counting) => {
    const cards = parseCards(text);
    const result = cards.filter((card) => DEUCES_WILD.counts(card, cards));
    expect(result).toEqual(parseCards(counting));
  });
});
