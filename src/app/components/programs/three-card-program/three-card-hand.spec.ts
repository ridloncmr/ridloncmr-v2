import { shuffledDeck } from '../casino/cards';
import { compareHands } from '../casino/hands';
import { parseCards } from '../casino/parse-cards';
import { describeHand, HandType, rankHand } from './three-card-hand';

describe('three card hands', () => {
  it.each([
    ['As Ks Qs', 'Ace-high straight flush'],
    ['7s 7h 7d', 'Three Sevens'],
    ['3h As 2d', 'Three-high straight'],
    ['Ks 9s 2s', 'King-high flush'],
    ['6s Kh 6d', 'Pair of Sixes'],
    ['2s Kh As', 'Ace high'], // straights don't wrap around
  ])('names %s', (text, name) => {
    expect(describeHand(rankHand(parseCards(text)))).toBe(name);
  });

  it.each([
    ['4s 5h 6d', 'As Ks 9s', 1], // a straight beats a flush
    ['2s 2h 2d', 'As Kh Qd', 1],
    ['As 2h 3d', '2s 3h 4d', -1],
    ['9s 9h 4d', '9d 9c 5d', -1],
    ['Qs 6h 4d', 'Qd 6c 4s', 0],
  ])('compares %s with %s', (a, b, winner) => {
    const result = compareHands(rankHand(parseCards(a)), rankHand(parseCards(b)));
    expect(Math.sign(result)).toBe(winner);
  });

  it('finds the right number of each hand in a deck', () => {
    const counts: Record<number, number> = {};
    const deck = shuffledDeck();
    for (let a = 0; a < 52; a++) {
      for (let b = a + 1; b < 52; b++) {
        for (let c = b + 1; c < 52; c++) {
          const { type } = rankHand([deck[a], deck[b], deck[c]]);
          counts[type] = (counts[type] ?? 0) + 1;
        }
      }
    }
    expect(counts).toEqual({
      [HandType.StraightFlush]: 48,
      [HandType.ThreeOfAKind]: 52,
      [HandType.Straight]: 720,
      [HandType.Flush]: 1096,
      [HandType.Pair]: 3744,
      [HandType.HighCard]: 16_440,
    });
  });
});
