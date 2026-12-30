import { Table, TABLES, TableId } from './tables';

// The map is drawn in characters, and so is everything on it

export interface Point {
  x: number;
  y: number;
}

export type PlaceId = TableId | 'concessions' | 'cashier';

/** A block on the map that you can walk into. */
export interface Place {
  id: PlaceId;
  name: string;
  table?: Table;
}

/** In the order of their keys. */
export const PLACES: Place[] = [
  ...TABLES.map((table) => ({ id: table.id, name: table.name, table })),
  { id: 'concessions', name: 'Concessions' },
  { id: 'cashier', name: 'Cashier' },
];

/**
 * What the blocks look like. `#` is the name, `%` is the line under it, `n` is the key and `D` is the
 * door. Dots are the inside, and spaces are carpet. The ones for corners and walls are open where they
 * lean on the building.
 */
const SHAPES = {
  topLeft: [
    '..###########..|',
    '..%%%%%%%%%%%..|',
    '............../ ',
    '.............D  ',
    "----[n]-----'   ",
  ],
  topRight: [
    '|..###########..',
    '|..%%%%%%%%%%%..',
    ' \\..............',
    '  D.............',
    "   '-----[n]----",
  ],
  bottomLeft: [
    '----[n]-----,   ',
    '.............D  ',
    '..............\\ ',
    '..###########..|',
    '..%%%%%%%%%%%..|',
  ],
  bottomRight: [
    '   ,-----[n]----',
    '  D.............',
    ' /..............',
    '|..###########..',
    '|..%%%%%%%%%%%..',
  ],
  topWall: [
    '|.###########.|',
    '|.%%%%%%%%%%%.|',
    '+--[n]---D----+',
  ],
  leftWall: [
    '----[n]-----+',
    '.###########|',
    '.%%%%%%%%%%%D',
    '------------+',
  ],
  rightWall: [
    '+-----[n]----',
    '|###########.',
    'D%%%%%%%%%%%.',
    '+------------',
  ],
  island: [
    '+----[n]----+',
    '|###########|',
    '|%%%%%%%%%%%D',
    '+-----------+',
  ],
  octagon: [
    '  ,---[n]---,  ',
    ' /...........\\ ',
    '|.###########.|',
    '|.%%%%%%%%%%%.|',
    ' \\.........../ ',
    "  '----D----'  ",
  ],
};
type Shape = keyof typeof SHAPES;
/** The longest name that fits. */
export const NAME_ROOM = 11;

export const STEPS: Record<string, Point> = {
  ArrowRight: { x: 1, y: 0 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowDown: { x: 0, y: 1 },
  ArrowUp: { x: 0, y: -1 },
};

/** A run of characters that look alike. */
export interface Part {
  kind: 'wall' | 'name' | 'note' | 'door';
  text: string;
}

export interface Block extends Point {
  place: Place;
  /** Row by row, without the name and the note filled in. */
  rows: { indent: number; parts: Part[] }[];
  door: Point;
  /** Where you stand when you come out. */
  outside: Point;
}

/** One way to lay out the room. */
export class FloorMap {
  readonly blocks: Block[];
  /** Just inside the front door. */
  readonly entrance: Point;
  /** A door in the left wall that nobody will tell you about. It has no block, so it isn't a place. */
  readonly bathroom: { door: Point; outside: Point };
  /** The walls and the carpet, without the blocks. */
  readonly carpet: string;
  /** All of the carpet. */
  readonly openSpots: Point[] = [];
  private readonly open = new Set<number>();

  constructor(
    readonly width: number,
    readonly height: number,
    spots: Record<PlaceId, [shape: Shape, x: number, y: number]>,
    bathroomRow: number,
  ) {
    this.bathroom = { door: { x: 0, y: bathroomRow }, outside: { x: 1, y: bathroomRow } };
    this.entrance = { x: Math.floor((width - 1) / 2), y: height - 2 };
    this.carpet = drawCarpet(width, height, this.entrance.x);

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) this.open.add(this.key({ x, y }));
    }
    for (const [shape, left, top] of Object.values(spots)) {
      SHAPES[shape].forEach((row, y) =>
        [...row].forEach((character, x) => {
          if (character !== ' ') this.open.delete(this.key({ x: left + x, y: top + y }));
        }),
      );
    }
    for (const key of this.open) {
      this.openSpots.push({ x: key % width, y: Math.floor(key / width) });
    }

    this.blocks = PLACES.map((place, i) => {
      const [shape, x, y] = spots[place.id];
      const rows = SHAPES[shape];
      const doorRow = rows.findIndex((row) => row.includes('D'));
      const door = { x: x + rows[doorRow].indexOf('D'), y: y + doorRow };
      const outside = Object.values(STEPS)
        .map((step) => add(door, step))
        .find((point) => this.isOpen(point))!;
      return { place, x, y, door, outside, rows: rows.map((row) => readRow(row, i + 1)) };
    });
  }

  /** Whether there's carpet there, rather than a wall. */
  isOpen(point: Point): boolean {
    const { x, y } = point;
    return x > 0 && x < this.width && y > 0 && y < this.height && this.open.has(this.key(point));
  }

  /** The block whose door is there. */
  blockAt(door: Point): Block | undefined {
    return this.blocks.find((block) => isSame(block.door, door));
  }

  blockFor(id: PlaceId): Block {
    return this.blocks.find(({ place }) => place.id === id)!;
  }

  /** The shortest way over the carpet, without the point you're on. */
  findPath(from: Point, to: Point): Point[] {
    const cameFrom = new Map<number, Point | undefined>([[this.key(from), undefined]]);
    const queue = [from];
    for (const point of queue) {
      if (isSame(point, to)) break;
      for (const step of Object.values(STEPS)) {
        const next = add(point, step);
        if (!this.isOpen(next) || cameFrom.has(this.key(next))) continue;
        cameFrom.set(this.key(next), point);
        queue.push(next);
      }
    }
    const path: Point[] = [];
    let point: Point | undefined = cameFrom.has(this.key(to)) ? to : undefined;
    while (point && !isSame(point, from)) {
      path.unshift(point);
      point = cameFrom.get(this.key(point));
    }
    return path;
  }

  private key({ x, y }: Point): number {
    return y * this.width + x;
  }
}

/** For screens with room beside the map for the log as well. */
export const WIDE_FLOOR = new FloorMap(84, 24, {
  holdem: ['topLeft', 1, 1],
  'three-card': ['topWall', 42, 1],
  blackjack: ['topRight', 67, 1],
  slots: ['leftWall', 1, 10],
  jacks: ['island', 50, 14],
  deuces: ['rightWall', 70, 9],
  keno: ['bottomLeft', 1, 18],
  concessions: ['octagon', 25, 8],
  cashier: ['bottomRight', 67, 18],
}, 15);

/** The narrow one with less carpet, for phones that are short as well. */
export const SHORT_FLOOR = new FloorMap(51, 22, {
  holdem: ['topLeft', 1, 1],
  'three-card': ['topWall', 18, 1],
  blackjack: ['topRight', 34, 1],
  slots: ['leftWall', 1, 8],
  jacks: ['island', 19, 12],
  deuces: ['rightWall', 37, 10],
  keno: ['bottomLeft', 1, 16],
  concessions: ['octagon', 18, 5],
  cashier: ['bottomRight', 34, 16],
}, 14);

/** Narrow enough for a phone. */
export const NARROW_FLOOR = new FloorMap(51, 28, {
  holdem: ['topLeft', 1, 1],
  'three-card': ['topWall', 18, 1],
  blackjack: ['topRight', 34, 1],
  slots: ['leftWall', 1, 9],
  jacks: ['island', 12, 16],
  deuces: ['rightWall', 37, 13],
  keno: ['bottomLeft', 1, 22],
  concessions: ['octagon', 19, 7],
  cashier: ['bottomRight', 34, 22],
}, 17);

export function isSame(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

export function add(a: Point, b: Point): Point {
  return { x: a.x + b.x, y: a.y + b.y };
}

function drawCarpet(width: number, height: number, entrance: number): string {
  const rows = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      const isEdgeRow = y === 0 || y === height - 1;
      const isEdgeColumn = x === 0 || x === width - 1;
      if (y === height - 1 && Math.abs(x - entrance) <= 1) return ' ';
      if (isEdgeRow) return isEdgeColumn ? '+' : '=';
      if (isEdgeColumn) return '|';
      return (x + 2 * y) % 4 ? ' ' : '.';
    }).join(''),
  );
  return rows.join('\n');
}

function readRow(row: string, key: number): Block['rows'][number] {
  const indent = row.length - row.trimStart().length;
  const parts = [...row.trim().matchAll(/#+|%+|D|[^#%D]+/g)].map(([text]): Part => {
    if (text[0] === '#') return { kind: 'name', text };
    if (text[0] === '%') return { kind: 'note', text };
    if (text === 'D') return { kind: 'door', text: '/' };
    return { kind: 'wall', text: text.replaceAll('.', ' ').replace('n', String(key)) };
  });
  return { indent, parts };
}
