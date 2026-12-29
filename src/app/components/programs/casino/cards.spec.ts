import { shuffledDeck } from './cards';

describe('cards', () => {
  it('shuffles all 52 cards', () => {
    const deck = shuffledDeck();
    expect(new Set(deck.map(({ rank, suit }) => rank + suit)).size).toBe(52);
  });
});
