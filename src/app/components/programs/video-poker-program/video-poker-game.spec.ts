import { parseCards } from '../casino/parse-cards';
import * as videoPoker from './video-poker-game';

describe('video poker', () => {
  const deck = parseCards('Ks 9h Kd 4c 2s Kh 7d 3c Kc 8s');
  const dealt = () => videoPoker.deal({ ...videoPoker.newGame(), wager: 50 }, deck);

  it('takes the wager and deals five cards', () => {
    const game = dealt();
    expect(game).toMatchObject({ phase: 'holding', chips: 750, hands: 5, held: [] });
    expect(game.cards).toEqual(deck.slice(0, 5));
  });

  it('replaces only what you let go of, with cards you have not seen', () => {
    let game = dealt();
    for (const position of [0, 1, 2, 1]) game = videoPoker.toggleHold(game, position);
    expect(game.held).toEqual([0, 2]);
    // The same deck again, so the five you were dealt have to be skipped
    game = videoPoker.draw(game, () => ({ name: 'Trips', pays: 3 }), () => deck);
    expect(game.drawn).toEqual(Array(5).fill(parseCards('Ks Kh Kd 7d 3c')));
    expect(game).toMatchObject({ phase: 'betting', chips: 1500, peak: 1500, wager: 50 });
    expect(game.result).toEqual({ won: Array(5).fill(150), stake: 250, total: 500 });
  });

  it('draws and pays each hand separately', () => {
    let game = dealt();
    for (const position of [0, 2]) game = videoPoker.toggleHold(game, position);
    const others = [...deck.slice(0, 5), ...parseCards('5d 6d 7h')];
    const decks = [deck, others, others, others, others];
    game = videoPoker.draw(
      game,
      (cards) => (cards.filter(({ rank }) => rank === 13).length > 2 ? { name: '', pays: 3 } : undefined),
      () => decks.shift()!,
    );
    expect(game.drawn[0]).toEqual(parseCards('Ks Kh Kd 7d 3c'));
    expect(game.drawn[4]).toEqual(parseCards('Ks 5d Kd 6d 7h'));
    expect(game.result).toEqual({ won: [150, 0, 0, 0, 0], stake: 250, total: -100 });
  });

  it('only holds cards before the draw', () => {
    const game = videoPoker.draw(dealt(), () => undefined);
    expect(videoPoker.toggleHold(game, 0)).toBe(game);
  });

  it('lowers the wager to what is left, until you are broke', () => {
    const lose = (chips: number, wager: number) => {
      const game = videoPoker.deal({ ...videoPoker.newGame(chips), wager });
      return videoPoker.draw(game, () => undefined);
    };
    expect(lose(630, 100).wager).toBe(20);
    expect(videoPoker.isBroke(lose(550, 100))).toBe(false);
    expect(videoPoker.isBroke(lose(540, 100))).toBe(true); // 40 isn't enough for five hands
  });

  it('comes back to a hand you left', () => {
    const game = videoPoker.toggleHold(dealt(), 2);
    const { chips, peak, hands } = game;
    const load = (saved: unknown) => videoPoker.newGame(chips, peak, hands, undefined, saved);
    const saved = JSON.parse(JSON.stringify(videoPoker.toSave(game)));
    expect(load(saved)).toMatchObject({ phase: 'holding', wager: 50, cards: game.cards, held: [2] });
    expect(load({ ...saved, held: [2, 9, 'x'] }).held).toEqual([2]);
    // Five of the same ace, say
    const ace = { rank: 14, suit: '♠' };
    expect(load({ ...saved, cards: Array(5).fill(ace) }).phase).toBe('betting');
  });
});
