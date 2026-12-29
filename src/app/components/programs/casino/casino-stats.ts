/** How a run went, for the summary at the end. A round is everything between two deals, on every hand. */
export interface RunStats {
  rounds: number;
  /** Rounds that came out ahead. */
  wins: number;
  /** Every chip that was bet, including the ones that came back. */
  wagered: number;
  /** The most that one round came out ahead. */
  biggestWin: number;
}

export const NO_STATS: RunStats = { rounds: 0, wins: 0, wagered: 0, biggestWin: 0 };

/** Counts a round, with what was bet and what that won or lost. */
export function addRound(stats: RunStats, wagered: number, net: number): RunStats {
  return {
    rounds: stats.rounds + 1,
    wins: stats.wins + (net > 0 ? 1 : 0),
    wagered: stats.wagered + wagered,
    biggestWin: Math.max(stats.biggestWin, net),
  };
}

/** What comes out of storage could be missing, from an older version, or edited by hand. */
export function readStats(value: unknown): RunStats | undefined {
  const { rounds, wins, wagered, biggestWin } = (value ?? {}) as Partial<RunStats>;
  const stats = { rounds, wins, wagered, biggestWin };
  const isValid = Object.values(stats).every((count) => Number.isSafeInteger(count) && count! >= 0);
  return isValid ? (stats as RunStats) : undefined;
}
