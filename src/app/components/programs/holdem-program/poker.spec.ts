import { bestHand, Card, compareHands, describeHand, shuffledDeck, Suit } from './poker';

const SUITS: Record<string, Suit> = { s: '♠', h: '♥', d: '♦', c: '♣' };

function cards(text: string): Card[] {
  return text
    .split(' ')
    .map((card) => ({ rank: '23456789TJQKA'.indexOf(card[0]) + 2, suit: SUITS[card[1]] }));
}

describe('poker', () => {
  it.each([
    ['As Ks Qs Js Ts 2h 2d', 'Royal flush'],
    ['9s 8s 7s 6s 5s Ah Ad', 'Nine-high straight flush'],
    ['As 2s 3s 4s 5s Kh Kd', 'Five-high straight flush'],
    ['7s 7h 7d 7c Ks Kh Kd', 'Four Sevens'],
    ['7s 7h 7d Kc Ks Qh Qd', 'Full house, Sevens over Kings'],
    ['7s 7h 7d Kc Ks Kh 2d', 'Full house, Kings over Sevens'],
    ['As 9s 7s 4s 2s Ah Ad', 'Ace-high flush'],
    ['Ts 9h 8d 7c 6s 6h 6d', 'Ten-high straight'],
    ['As 2h 3d 4c 5s Kh Kd', 'Five-high straight'],
    ['5s 5h 5d Kc 9s 2h 3d', 'Three Fives'],
    ['6s 6h Kd Kc 9s 9h 3d', 'Two pair, Kings and Nines'],
    ['6s 6h Kd Jc 9s 2h 3d', 'Pair of Sixes'],
    ['As Qh Td 8c 6s 4h 2d', 'Ace high'],
    ['Qs Kh As 2d 3c 7h 9d', 'Ace high'], // straights don't wrap around
    ['Ks Kh', 'Pair of Kings'],
  ])('finds the best hand in %s', (text, name) => {
    expect(describeHand(bestHand(cards(text)))).toBe(name);
  });

  it.each([
    ['As Ah Kd 7c 2s', 'Ad Ac Qd Js Ts', 1], // the kicker decides
    ['As 2h 3d 4c 5s', '2s 3h 4d 5c 6s', -1], // an ace playing low is a five-high straight
    ['Ks Kh 6d 6c As', 'Kd Kc 7d 7h 2s', -1],
    ['As Kh Qd 9c 7s 3h 2d', 'Ad Kc Qh 9s 7d 5h 4c', 0], // only five cards count
    ['As Ks Qs Js 9s', 'Ah Kh Qh Jh 9h', 0],
  ])('compares %s with %s', (a, b, winner) => {
    const result = compareHands(bestHand(cards(a)), bestHand(cards(b)));
    expect(Math.sign(result)).toBe(winner);
  });

  it('shuffles all 52 cards', () => {
    const deck = shuffledDeck();
    expect(new Set(deck.map(({ rank, suit }) => rank + suit)).size).toBe(52);
  });
});
