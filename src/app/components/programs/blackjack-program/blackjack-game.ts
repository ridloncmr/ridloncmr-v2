import { largestBet, lowerBet, maxBet, raiseBet, SMALLEST_BET } from '../casino/bets';
import { Card, shuffledDeck } from '../casino/cards';
import { CasinoGame, STARTING_CHIPS } from '../casino/casino-rules';
import { cardValue, handValue, isAce, isBust, isTwoCard21 } from './blackjack-hand';

const DECKS = 2;
export const SHOE_SIZE = 52 * DECKS;
/**
 * The shoe gets shuffled once there are fewer cards left than this. Half is plenty for any round,
 * even with every hand split.
 */
const SHUFFLE_BELOW = SHOE_SIZE / 2;
/** A cut has to leave at least this many cards on either side. */
export const SMALLEST_CUT = 10;
const DEALER_STANDS_ON = 17;
export const BLACKJACK_PAYS = 1.5;
export const INSURANCE_PAYS = 2;
/** How many hands one of the dealt hands can turn into. */
const SPLIT_LIMIT = 4;

export interface PlayerHand {
  /** Stays with the hand for the whole round. Splitting makes two new ones. */
  id: number;
  cards: readonly Card[];
  bet: number;
  /** Which of the dealt hands it started as. */
  seat: number;
  /** 21 with two cards isn't a blackjack, and it's too late to surrender. */
  isSplit: boolean;
  /** Which side it went to when it was split. */
  side?: 'left' | 'right';
  /** Given up for half the bet. */
  isSurrendered: boolean;
  /** No more cards, whether by choice or not. */
  isDone: boolean;
  /** You chose to stand, rather than being done for some other reason. */
  isStood?: boolean;
  isDoubled?: boolean;
}

export type Outcome = 'blackjack' | 'win' | 'push' | 'lose' | 'bust' | 'surrender';

export interface Result {
  /** One for each of the player's hands. */
  hands: { outcome: Outcome; amount: number }[];
  /** What the insurance won or lost, or 0 without any. */
  insurance: number;
  total: number;
}

export interface Game extends CasinoGame {
  /** You cut the cards after a shuffle. Insurance is only offered when the dealer shows an ace. */
  phase: 'betting' | 'cutting' | 'insurance' | 'playing';
  /** What each hand starts with. */
  wager: number;
  /** How many hands to deal. */
  handCount: 1 | 2;
  /** The hands on the table, or left over from the last round. */
  player: readonly PlayerHand[];
  /** The side bet that the dealer has a blackjack, or 0. It's settled as soon as it's made. */
  insurance: number;
  /** Which hand is being played. */
  active: number;
  /** The second card is face down until the end. */
  dealer: readonly Card[];
  /** What's left to deal. It carries over from one round to the next until it runs low. */
  shoe: readonly Card[];
  /** How the last round ended, until the next deal. */
  result?: Result;
}

export function newGame(
  chips = STARTING_CHIPS,
  peak = chips,
  hands = 0,
  shoe: readonly Card[] = [],
): Game {
  const table = { player: [], insurance: 0, active: 0, dealer: [], shoe };
  return { phase: 'betting', chips, wager: SMALLEST_BET, handCount: 1, ...table, peak, hands };
}

export function isBroke({ phase, chips }: Game): boolean {
  return phase === 'betting' && chips < SMALLEST_BET;
}

/** Moves the wager to the next size you can afford, then back to the smallest. */
export function raiseWager(game: Game): Game {
  const canRaise = (size: number) => size * game.handCount <= game.chips;
  return { ...clearTable(game), wager: raiseBet(game.wager, canRaise) || SMALLEST_BET };
}

/** Moves the wager to the largest size you can afford on every hand. */
export function maxWager(game: Game): Game {
  const wager = maxBet(game.wager, (size) => size * game.handCount <= game.chips);
  return { ...clearTable(game), wager };
}

/** Moves the wager down a size, and stops at the smallest. */
export function lowerWager(game: Game): Game {
  return { ...clearTable(game), wager: lowerBet(game.wager) || SMALLEST_BET };
}

export function canPlayTwo({ wager, chips }: Game): boolean {
  return 2 * wager <= chips;
}

/** Switches between one hand and two. */
export function switchHandCount(game: Game): Game {
  return { ...clearTable(game), handCount: game.handCount === 1 && canPlayTwo(game) ? 2 : 1 };
}

/**
 * Whether the cards have to be shuffled and cut before the next deal. A full shoe hasn't been cut
 * yet, which happens if the page closes in the middle of that.
 */
export function needsCut({ shoe }: Game): boolean {
  return shoe.length < SHUFFLE_BELOW || shoe.length === SHOE_SIZE;
}

/** Shuffles a full shoe, ready to cut. */
export function shuffle(game: Game): Game {
  return { ...clearTable(game), phase: 'cutting', shoe: shuffledDeck(DECKS) };
}

/** Moves that many cards from the top to the bottom, then deals. */
export function cut(game: Game, count: number): Game {
  const { shoe } = game;
  return deal({ ...game, shoe: [...shoe.slice(count), ...shoe.slice(0, count)] });
}

/** Two cards for each of the player's hands, then the dealer's two. The rest are drawn in order. */
export function deal(game: Game): Game {
  const { wager, handCount, chips, shoe } = game;
  const player = Array.from({ length: handCount }, (_, i): PlayerHand => {
    const cards = shoe.slice(2 * i, 2 * i + 2);
    return {
      id: i,
      cards,
      bet: wager,
      seat: i,
      isSplit: false,
      isSurrendered: false,
      isDone: isTwoCard21(cards),
    };
  });
  const dealt: Game = {
    ...game,
    phase: 'playing',
    chips: chips - wager * handCount,
    player,
    insurance: 0,
    active: 0,
    dealer: shoe.slice(2 * handCount, 2 * handCount + 2),
    shoe: shoe.slice(2 * handCount + 2),
    result: undefined,
    hands: game.hands + handCount,
  };
  const offersInsurance = isAce(dealt.dealer[0]) && insuranceCost(dealt) <= dealt.chips;
  return offersInsurance ? { ...dealt, phase: 'insurance' } : checkDealer(dealt);
}

/** Only before you split, so there are always enough cards left. */
export function canRedeal({ phase, player, handCount }: Game): boolean {
  return (phase === 'insurance' || phase === 'playing') && player.length === handCount;
}

/** Takes back every bet and deals the round again, from what's left of the shoe. */
export function redeal(game: Game): Game {
  const bets = game.player.reduce((sum, { bet }) => sum + bet, game.insurance);
  return deal({ ...game, chips: game.chips + bets, hands: game.hands - game.handCount });
}

/** Half of every wager. It covers all of your hands or none. */
export function insuranceCost({ player }: Game): number {
  return player.reduce((sum, { bet }) => sum + bet, 0) / 2;
}

export function insure(game: Game): Game {
  const insurance = insuranceCost(game);
  return checkDealer({ ...game, insurance, chips: game.chips - insurance });
}

export function declineInsurance(game: Game): Game {
  return checkDealer(game);
}

/** The dealer checks for blackjack before you play, so you can't lose more than your wager to one. */
function checkDealer(game: Game): Game {
  return isTwoCard21(game.dealer) ? finish(game) : moveOn({ ...game, phase: 'playing' });
}

export function hit(game: Game): Game {
  const [card, ...shoe] = game.shoe;
  const { cards } = game.player[game.active];
  return moveOn({ ...replaceActive(game, { cards: [...cards, card] }), shoe });
}

export function stand(game: Game): Game {
  return moveOn(replaceActive(game, { isDone: true, isStood: true }));
}

/** Only as your first move on a hand. */
export function canSurrender(game: Game): boolean {
  const { cards, isSplit } = game.player[game.active];
  return cards.length === 2 && !isSplit;
}

/** Gives up the hand to get half the bet back. */
export function surrender(game: Game): Game {
  return moveOn(replaceActive(game, { isSurrendered: true, isDone: true }));
}

export function canDouble(game: Game): boolean {
  const hand = game.player[game.active];
  return hand.cards.length === 2 && hand.bet <= game.chips;
}

/** Doubles the bet for exactly one more card. */
export function double(game: Game): Game {
  const [card, ...shoe] = game.shoe;
  const { cards, bet } = game.player[game.active];
  const doubled = { cards: [...cards, card], bet: 2 * bet, isDone: true, isDoubled: true };
  return moveOn({ ...replaceActive(game, doubled), chips: game.chips - bet, shoe });
}

/** Any two cards worth the same, even a king and a ten, until there are too many hands. */
export function canSplit(game: Game): boolean {
  const { cards, bet, seat } = game.player[game.active];
  const [first, second] = cards;
  const splits = game.player.filter((hand) => hand.seat === seat).length;
  return (
    cards.length === 2 &&
    cardValue(first) === cardValue(second) &&
    splits < SPLIT_LIMIT &&
    bet <= game.chips
  );
}

/** Makes two hands out of one, each with a new card and the same bet. Aces get no more than that. */
export function split(game: Game): Game {
  const [firstCard, secondCard, ...shoe] = game.shoe;
  const { cards, bet, seat } = game.player[game.active];
  const nextId = Math.max(...game.player.map(({ id }) => id)) + 1;
  const half = (side: 'left' | 'right', card: Card, drawn: Card): PlayerHand => ({
    id: side === 'left' ? nextId : nextId + 1,
    cards: [card, drawn],
    bet,
    seat,
    isSplit: true,
    side,
    isSurrendered: false,
    isDone: isAce(card),
  });
  const player = [...game.player];
  player.splice(game.active, 1, half('left', cards[0], firstCard), half('right', cards[1], secondCard));
  return moveOn({ ...game, player, chips: game.chips - bet, shoe });
}

function clearTable(game: Game): Game {
  return { ...game, player: [], insurance: 0, dealer: [], result: undefined };
}

function replaceActive(game: Game, changes: Partial<PlayerHand>): Game {
  const player = game.player.map((hand, i) => (i === game.active ? { ...hand, ...changes } : hand));
  return { ...game, player };
}

/** Finds the next hand that can still take cards, or ends the round. */
function moveOn(game: Game): Game {
  const active = game.player.findIndex(
    ({ cards, isDone }) => !isDone && handValue(cards).total < 21,
  );
  return active < 0 ? finish(game) : { ...game, active };
}

function finish(game: Game): Game {
  const { player, insurance: insured, wager, handCount } = game;
  // The dealer only draws if there's a hand left to beat
  const isWaiting = player.some(
    (hand) => !hand.isSurrendered && !isBust(hand.cards) && !isBlackjack(hand),
  );
  const dealer = isWaiting ? drawDealer(game) : game.dealer;
  const drawn = dealer.length - game.dealer.length;
  const hands = player.map((hand) => settle(hand, dealer));
  const insurance = isTwoCard21(dealer) ? INSURANCE_PAYS * insured : 0 - insured;
  const total = hands.reduce((sum, { amount }) => sum + amount, insurance);
  const chips = game.chips + total + insured + player.reduce((sum, { bet }) => sum + bet, 0);
  const next: Game = {
    ...game,
    phase: 'betting',
    dealer,
    shoe: game.shoe.slice(drawn),
    chips,
    result: { hands, insurance, total },
    peak: Math.max(game.peak, chips),
  };

  // Keep the same bets for the next round if there's enough left
  if (wager * handCount > chips) {
    next.handCount = 1;
    next.wager = largestBet(wager, (size) => size <= chips);
  }
  return next;
}

function drawDealer({ dealer, shoe }: Game): Card[] {
  const cards = [...dealer];
  for (let i = 0; handValue(cards).total < DEALER_STANDS_ON; i++) cards.push(shoe[i]);
  return cards;
}

function isBlackjack({ cards, isSplit }: PlayerHand): boolean {
  return !isSplit && isTwoCard21(cards);
}

function settle(hand: PlayerHand, dealer: readonly Card[]): Result['hands'][number] {
  const { cards, bet, isSurrendered } = hand;
  if (isSurrendered) return { outcome: 'surrender', amount: -bet / 2 };
  if (isBust(cards)) return { outcome: 'bust', amount: -bet };

  const dealerHasBlackjack = isTwoCard21(dealer);
  if (isBlackjack(hand)) {
    if (dealerHasBlackjack) return { outcome: 'push', amount: 0 };
    return { outcome: 'blackjack', amount: BLACKJACK_PAYS * bet };
  }
  if (dealerHasBlackjack) return { outcome: 'lose', amount: -bet };

  const difference = isBust(dealer) ? 1 : handValue(cards).total - handValue(dealer).total;
  if (!difference) return { outcome: 'push', amount: 0 };
  return difference > 0 ? { outcome: 'win', amount: bet } : { outcome: 'lose', amount: -bet };
}
