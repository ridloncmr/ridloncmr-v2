import { parseCards } from '../casino/parse-cards';
import * as blackjack from './blackjack-game';

const one = { ...blackjack.newGame(), wager: 100 };
const two = { ...one, handCount: 2 as const };
/** Two cards for each hand, then the dealer's, then what's drawn. */
const deal = (cards: string, game: blackjack.Game = one) =>
  blackjack.deal({ ...game, shoe: parseCards(cards) });
const outcomes = (game: blackjack.Game) => game.result?.hands.map(({ outcome }) => outcome);

describe('blackjack game', () => {
  it('takes a wager for each hand', () => {
    expect(deal('Ts 7h 9d 2c')).toMatchObject({ phase: 'playing', chips: 900, hands: 1 });
    expect(deal('Ts 7h 9d 8c 9s 2c', two)).toMatchObject({ chips: 800, hands: 2, active: 0 });
  });

  it.each([
    ['a win', 'Ts 9h Td 8c', 'win', 1100],
    ['a loss', 'Ts 7h Td 8c', 'lose', 900],
    ['a push', 'Ts 8h Td 8c', 'push', 1000],
    ['a dealer who busts', 'Ts 2h Td 6c Kc', 'win', 1100],
    ['a dealer who draws to 17', 'Ts 8h 5d 6c 2s 4d', 'win', 1100],
    ['a dealer who stands on soft 17', 'Ts 8h Ad 6c 4d', 'win', 1100],
  ])('settles %s', (_, cards, outcome, chips) => {
    const dealt = deal(cards);
    const game = dealt.phase === 'insurance' ? blackjack.declineInsurance(dealt) : dealt;
    const stood = blackjack.stand(game);
    expect(outcomes(stood)).toEqual([outcome]);
    expect(stood.chips).toBe(chips);
  });

  it('pays 3:2 for a blackjack, without waiting for the dealer', () => {
    const game = deal('As Kh 5d 6c');
    expect(outcomes(game)).toEqual(['blackjack']);
    expect(game).toMatchObject({ chips: 1150, dealer: { length: 2 } });
  });

  it('ends the round if the dealer has a blackjack', () => {
    expect(deal('Ts 9h Kd Ac').chips).toBe(900);
    expect(outcomes(deal('As Qh Kd Ac'))).toEqual(['push']);
  });

  it('offers insurance against an ace, if you can cover it', () => {
    expect(deal('Ts 9h Ad 7c')).toMatchObject({ phase: 'insurance', chips: 900 });
    expect(deal('Ts 9h Kd Ac').phase).toBe('betting');
    expect(deal('Ts 9h Ad 7c', { ...one, chips: 149 }).phase).toBe('playing');
    expect(blackjack.insuranceCost(deal('Ts 9h 8s 7h Ad 7c', two))).toBe(100);
  });

  it('pays insurance 2:1 when the dealer has a blackjack', () => {
    const insured = blackjack.insure(deal('Ts 9h Ad Kc'));
    expect(insured).toMatchObject({ chips: 1000, result: { insurance: 100, total: 0 } });
    expect(blackjack.insure(deal('As Qh Ad Kc')).chips).toBe(1100); // even money
    expect(blackjack.declineInsurance(deal('Ts 9h Ad Kc')).chips).toBe(900);
  });

  it('loses the insurance otherwise, and plays on', () => {
    const insured = blackjack.insure(deal('Ts 9h Ad 7c'));
    expect(insured).toMatchObject({ phase: 'playing', chips: 850 });
    expect(blackjack.stand(insured)).toMatchObject({
      chips: 1050,
      result: { insurance: -50, total: 50 },
    });
    expect(blackjack.insure(deal('As Qh Ad 7c')).chips).toBe(1100);
  });

  it('surrenders for half the bet, without waiting for the dealer', () => {
    const game = blackjack.surrender(deal('Ts 6h Td 6c 5s'));
    expect(outcomes(game)).toEqual(['surrender']);
    expect(game).toMatchObject({ chips: 950, dealer: { length: 2 } });
  });

  it('surrenders one hand and plays the other', () => {
    const game = blackjack.surrender(deal('Ts 6h Ts 9h Td 8c', two));
    expect(game).toMatchObject({ phase: 'playing', active: 1 });
    expect(blackjack.stand(game).chips).toBe(1050);
  });

  it('only surrenders as the first move', () => {
    expect(blackjack.canSurrender(deal('Ts 6h Td 8c'))).toBe(true);
    expect(blackjack.canSurrender(blackjack.hit(deal('Ts 2h Td 8c 3s')))).toBe(false);
    expect(blackjack.canSurrender(blackjack.split(deal('8s 8h Td 8c 3s 4s')))).toBe(false);
  });

  it('busts over 21, and the dealer stops there', () => {
    const game = blackjack.hit(deal('Ts 6h 5d 6c Kd'));
    expect(outcomes(game)).toEqual(['bust']);
    expect(game.dealer).toHaveLength(2);
  });

  it('stands for you on 21', () => {
    expect(outcomes(blackjack.hit(deal('Ts 6h Td 8c 5s')))).toEqual(['win']);
  });

  it('doubles for one card', () => {
    const game = deal('6s 5h Td 8c Ks');
    expect(blackjack.canDouble(game)).toBe(true);
    const doubled = blackjack.double(game);
    expect(doubled).toMatchObject({ chips: 1200, result: { total: 200 }, player: [{ bet: 200 }] });
    expect(blackjack.canDouble(blackjack.hit(deal('2s 3h Td 8c 4s')))).toBe(false);
    expect(blackjack.canDouble(deal('6s 5h Td 8c', { ...one, chips: 150 }))).toBe(false);
  });

  it('plays one hand after the other', () => {
    let game = deal('Ts 5h 9d 9c Td 7c', two);
    game = blackjack.stand(game);
    expect(game).toMatchObject({ phase: 'playing', active: 1 });
    game = blackjack.stand(game);
    expect(outcomes(game)).toEqual(['lose', 'win']);
    expect(game.chips).toBe(1000);
  });

  it('skips a hand that starts with a blackjack', () => {
    expect(deal('As Kh 9d 5c Td 7c', two)).toMatchObject({ phase: 'playing', active: 1 });
  });

  it('splits into two hands', () => {
    let game = deal('8s 8h Td 7c 3s 8d Kc');
    expect(blackjack.canSplit(game)).toBe(true);
    game = blackjack.split(game); // 8 and 3, then 8 and 8
    expect(game).toMatchObject({ chips: 800, active: 0, player: { length: 2 } });
    game = blackjack.double(game); // 21
    expect(game).toMatchObject({ chips: 700, active: 1 });
    game = blackjack.stand(game);
    expect(outcomes(game)).toEqual(['win', 'lose']);
    expect(game.chips).toBe(1100);
  });

  it('splits both of two hands into four', () => {
    let game = deal('8s 8h 9d 9c Td 7c 2s 3d 4s 5h', two);
    game = blackjack.split(game);
    game = blackjack.stand(blackjack.stand(game));
    expect(game.active).toBe(2);
    game = blackjack.split(game);
    expect(game.player.map(({ cards }) => cards[0].rank)).toEqual([8, 8, 9, 9]);
    expect(game.chips).toBe(600);
  });

  it('splits the same hand again, up to four hands', () => {
    let game = deal('8s 8h Td 7c 8d 8c 8s 2d 8h 3d');
    game = blackjack.split(blackjack.split(game));
    expect(blackjack.canSplit(game)).toBe(true);
    game = blackjack.split(game);
    expect(game).toMatchObject({ chips: 600, active: 0, player: { length: 4 } });
    expect(game.player[0].cards.map(({ rank }) => rank)).toEqual([8, 8]);
    expect(blackjack.canSplit(game)).toBe(false);
  });

  it('lets each of two hands become four', () => {
    let game = deal('8s 8h 9d 9c Td 7c 8d 2c 8s 2d 8h 3d', two);
    game = blackjack.split(blackjack.split(blackjack.split(game)));
    expect(blackjack.canSplit(game)).toBe(false);
    for (let i = 0; i < 4; i++) game = blackjack.stand(game);
    expect(game.active).toBe(4);
    expect(blackjack.canSplit(game)).toBe(true);
  });

  it('gives split aces one card each, and no blackjacks', () => {
    const game = blackjack.split(deal('As Ah Td 8c Ks 5d'));
    expect(outcomes(game)).toEqual(['win', 'lose']);
    expect(game.chips).toBe(1000);
  });

  it('only splits cards worth the same, with enough chips', () => {
    expect(blackjack.canSplit(deal('Ks Th 9d 7c'))).toBe(true);
    expect(blackjack.canSplit(deal('Ks 9h 9d 7c'))).toBe(false);
    expect(blackjack.canSplit(deal('8s 8h 9d 7c', { ...one, chips: 150 }))).toBe(false);
  });

  it('shuffles two decks to cut before the first deal', () => {
    expect(blackjack.needsCut(one)).toBe(true);
    const game = blackjack.shuffle(one);
    expect(game).toMatchObject({ phase: 'cutting', chips: 1000 });
    const names = game.shoe.map(({ rank, suit }) => rank + suit);
    expect(names).toHaveLength(104);
    expect(new Set(names).size).toBe(52);
  });

  it('deals from where you cut', () => {
    const shoe = parseCards('2c 3c 4c Ts 7h 9d 8c');
    const game = blackjack.cut({ ...one, phase: 'cutting', shoe }, 3);
    expect(game.player[0].cards).toEqual(parseCards('Ts 7h'));
    expect(game.dealer).toEqual(parseCards('9d 8c'));
    expect(game.shoe).toEqual(parseCards('2c 3c 4c'));
  });

  it('carries on with the same cards, less what was dealt', () => {
    const game = blackjack.stand(deal('Ts 9h Td 6c 5s 9s Th 2c 3c'));
    expect(game.dealer).toHaveLength(3);
    expect(game.shoe).toEqual(parseCards('9s Th 2c 3c'));
    expect(blackjack.raiseWager(game).shoe).toBe(game.shoe);
    expect(blackjack.deal(game).player[0].cards).toEqual(parseCards('9s Th'));
  });

  it('needs a shuffle once half the cards are gone', () => {
    const { shoe } = blackjack.shuffle(one);
    expect(blackjack.needsCut({ ...one, shoe: shoe.slice(0, 52) })).toBe(false);
    expect(blackjack.needsCut({ ...one, shoe: shoe.slice(0, 51) })).toBe(true);
    expect(blackjack.needsCut({ ...one, shoe })).toBe(true); // never got cut
  });

  it('only offers bets you can cover', () => {
    const poor = { ...blackjack.newGame(30), wager: 20 };
    expect(blackjack.switchHandCount(poor).handCount).toBe(1);
    const pair = blackjack.switchHandCount({ ...poor, wager: 10 });
    expect(pair.handCount).toBe(2);
    expect(blackjack.raiseWager(pair).wager).toBe(10);
  });

  it('goes down to one smaller hand when you run short, until you go broke', () => {
    const lose = (chips: number) => {
      const game = { ...two, chips };
      return blackjack.stand(blackjack.stand(deal('Ts 5h Ts 5h Td 9c', game)));
    };
    expect(lose(270)).toMatchObject({ chips: 70, handCount: 1, wager: 50 });
    expect(blackjack.isBroke(lose(205))).toBe(true);
  });
});
