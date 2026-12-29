import { TABLE_MINIMUM as HOLDEM_MINIMUM } from '../holdem-program/holdem-game';
import { TABLE_MINIMUM as THREE_CARD_MINIMUM } from '../three-card-program/three-card-game';
import { TABLE_MINIMUM as VIDEO_POKER_MINIMUM } from '../video-poker-program/video-poker-game';
import { SMALLEST_BET } from '../casino/bets';

export interface Table {
  /** The game's storage key. */
  id: TableId;
  name: string;
  /** What it takes to play a round. */
  minimum: number;
}

export type TableId = 'holdem' | 'three-card' | 'blackjack' | 'slots' | 'jacks' | 'deuces' | 'keno';

export const TABLES: Table[] = [
  { id: 'holdem', name: "Hold'em", minimum: HOLDEM_MINIMUM },
  { id: 'three-card', name: '3-Card', minimum: THREE_CARD_MINIMUM },
  { id: 'blackjack', name: 'Blackjack', minimum: SMALLEST_BET },
  { id: 'slots', name: 'Slots', minimum: SMALLEST_BET },
  { id: 'jacks', name: 'Jacks', minimum: VIDEO_POKER_MINIMUM },
  { id: 'deuces', name: 'Deuces', minimum: VIDEO_POKER_MINIMUM },
  { id: 'keno', name: 'Keno', minimum: SMALLEST_BET },
];

export function isTable(id: unknown): id is TableId {
  return TABLES.some((table) => table.id === id);
}

export function tableName(id: TableId): string {
  return TABLES.find((table) => table.id === id)!.name;
}
