/** The jackpots, smallest first. Each is also a symbol: a wild with that jackpot on it. */
export const JACKPOTS = ['mini', 'minor', 'major', 'grand'] as const;
export type Jackpot = (typeof JACKPOTS)[number];

/** The symbols that pay, best first. */
export const PAY_SYMBOLS = [
  'lenny', 'cpu', 'floppy', 'coffee', 'bug', 'braces', 'brackets', 'hash', 'semicolon',
] as const;
export type PaySymbol = (typeof PAY_SYMBOLS)[number];

export type SlotSymbol = PaySymbol | Jackpot | 'wild' | 'scatter' | 'match';

/** Two lines of five characters each. */
export const ART: Record<SlotSymbol, string> = {
  lenny: ' ~ ~ \n(°ʖ°)',
  cpu: '-[#]-\n-[#]-',
  floppy: '[|=|]\n[___]',
  coffee: '|~~|)\n\\__/ ',
  bug: '\\o_o/\n/(_)\\',
  braces: ' { } \n { } ',
  brackets: ' / \\ \n \\ / ',
  hash: ' #=# \n #=# ',
  semicolon: '  o  \n  ;  ',
  wild: 'WILD!\n*****',
  mini: 'WILD!\nMINI ',
  minor: 'WILD!\nMINOR',
  major: 'WILD!\nMAJOR',
  grand: 'WILD!\nGRAND',
  scatter: 'FREE \nSPINS',
  match: 'MATCH\n[?=?]',
};

/** One line of the art, for text. Half of it is enough to tell them apart. */
export function glyph(symbol: PaySymbol): string {
  return ART[symbol].split('\n')[symbol === 'lenny' || symbol === 'semicolon' ? 1 : 0].trim();
}

/** For 3, 4 and 5 reels, in tenths of the wager for each way. Whole numbers, so chips stay whole. */
export const PAYS: Record<PaySymbol, readonly [number, number, number]> = {
  lenny: [10, 40, 200],
  cpu: [8, 25, 100],
  floppy: [6, 20, 70],
  coffee: [5, 15, 50],
  bug: [4, 10, 40],
  braces: [2, 6, 20],
  brackets: [2, 5, 15],
  hash: [1, 4, 12],
  semicolon: [1, 3, 10],
};

export function isSymbol(value: unknown): value is SlotSymbol {
  return typeof value === 'string' && Object.hasOwn(ART, value);
}

export function isJackpot(value: unknown): value is Jackpot {
  return JACKPOTS.includes(value as Jackpot);
}

export function isWild(symbol: SlotSymbol): boolean {
  return symbol === 'wild' || isJackpot(symbol);
}
