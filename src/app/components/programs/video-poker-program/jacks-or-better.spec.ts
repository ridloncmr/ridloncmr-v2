import { parseCards } from '../casino/parse-cards';
import { JACKS_OR_BETTER } from './jacks-or-better';

describe('jacks or better', () => {
  it.each([
    ['As Ks Qs Js Ts', 800],
    ['9s 8s 7s 6s 5s', 50],
    ['7s 7h 7d 7c Ks', 25],
    ['7s 7h 7d Kc Ks', 9],
    ['As 9s 7s 4s 2s', 6],
    ['As 2h 3d 4c 5s', 4],
    ['5s 5h 5d Kc 9s', 3],
    ['3s 3h 2d 2c 9s', 2],
    ['As Ah 9d 4c 2s', 1],
    ['Js Jh Ad Kc Qs', 1],
    ['Ts Th Ad Kc Qs', 0],
    ['As Kh Qd Jc 9s', 0],
  ])('pays for %s', (cards, pays) => {
    expect(JACKS_OR_BETTER.payFor(parseCards(cards))?.pays ?? 0).toBe(pays);
  });

  it.each([
    ['Js 2h Jd 9c 4s', 'Js Jd'],
    ['3s 2h 2d 3c 9s', '3s 2h 2d 3c'],
    ['5s 5h 5d Kc 9s', '5s 5h 5d'],
    ['7s 7h Kd 7c 7d', '7s 7h 7c 7d'],
    ['7s 7h 7d Kc Ks', '7s 7h 7d Kc Ks'],
    ['As 2h 3d 4c 5s', 'As 2h 3d 4c 5s'],
  ])('knows which cards count in %s', (text, counting) => {
    const cards = parseCards(text);
    const result = cards.filter((card) => JACKS_OR_BETTER.counts(card, cards));
    expect(result).toEqual(parseCards(counting));
  });
});
