import { TREE_IDS, TreeId, TREES } from './skills';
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
 * lean on the building. One without a door is something you walk up to, on the side with the key.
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
  display: [
    '+---[n]---+',
    '|#########|',
    '|%%%%%%%%%|',
    '+---------+',
  ],
};
type Shape = keyof typeof SHAPES;
type Spot = [shape: Shape, x: number, y: number];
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

export interface Block<P = Place> extends Point {
  place: P;
  /** Row by row, without the name and the note filled in. */
  rows: { indent: number; parts: Part[] }[];
  door: Point;
  /** Where you stand when you come out. */
  outside: Point;
}

/** A door in the outer wall. Nothing says where it goes. */
export interface WallDoor {
  door: Point;
  outside: Point;
  /** Where the light from behind it falls on the carpet, from 1 down to 0. */
  light: (Point & { strength: number })[];
}

/** How far the light reaches, in rows. */
const LIGHT_REACH = 3;

/** A room with walls, carpet, and blocks to walk into. */
export class RoomMap<P extends { id: string } = Place> {
  readonly blocks: Block<P>[];
  readonly doors: WallDoor[];
  /** Just inside the door you come in by, which is the first one. */
  readonly entrance: Point;
  /** The walls and the carpet, without the blocks. */
  readonly carpet: string;
  /** All of the carpet. */
  readonly openSpots: Point[] = [];
  private readonly open = new Set<number>();
  private readonly solid = new Map<number, Block<P>>();

  constructor(
    readonly width: number,
    readonly height: number,
    places: readonly P[],
    spots: Record<P['id'], Spot>,
    doors: readonly Point[],
    /** Where someone is standing who isn't going anywhere. */
    fixtures: readonly Point[] = [],
  ) {
    this.carpet = drawCarpet(width, height, doors);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) this.open.add(this.key({ x, y }));
    }
    const taken = places.map(({ id }) => {
      const [shape, left, top] = spots[id as P['id']];
      return SHAPES[shape].flatMap((row, y) =>
        [...row].flatMap((character, x) => (character === ' ' ? [] : [this.key({ x: left + x, y: top + y })])),
      );
    });
    for (const key of [...taken.flat(), ...fixtures.map((point) => this.key(point))]) this.open.delete(key);
    for (const key of this.open) {
      this.openSpots.push({ x: key % width, y: Math.floor(key / width) });
    }

    this.blocks = places.map((place, i) => {
      const [shape, x, y] = spots[place.id as P['id']];
      const rows = SHAPES[shape];
      const mark = rows.some((row) => row.includes('D')) ? 'D' : 'n';
      const doorRow = rows.findIndex((row) => row.includes(mark));
      const door = { x: x + rows[doorRow].indexOf(mark), y: y + doorRow };
      const block = { place, x, y, door, outside: this.besides(door), rows: rows.map((row) => readRow(row, i + 1)) };
      for (const key of taken[i]) this.solid.set(key, block);
      return block;
    });
    this.doors = doors.map((door) => ({ door, outside: this.besides(door), light: this.lightFrom(door) }));
    this.entrance = this.doors[0].outside;
  }

  /** The carpet next to a door. */
  private besides(door: Point): Point {
    return Object.values(STEPS)
      .map((step) => add(door, step))
      .find((point) => this.isOpen(point))!;
  }

  /** On the same columns as the dots on the carpet, but closer together. */
  private lightFrom(door: Point): WallDoor['light'] {
    return this.openSpots.flatMap(({ x, y }) => {
      // Rows are twice as far apart as columns
      const distance = Math.hypot((x - door.x) / 2, y - door.y);
      return x % 2 || distance > LIGHT_REACH ? [] : [{ x, y, strength: 1 - (distance - 1) / LIGHT_REACH }];
    });
  }

  /** Whether there's carpet there, rather than a wall. */
  isOpen(point: Point): boolean {
    const { x, y } = point;
    return x > 0 && x < this.width && y > 0 && y < this.height && this.open.has(this.key(point));
  }

  /** The block whose door is there. */
  blockAt(door: Point): Block<P> | undefined {
    return this.blocks.find((block) => isSame(block.door, door));
  }

  /** The block with any part of it there. */
  blockOn(point: Point): Block<P> | undefined {
    return this.solid.get(this.key(point));
  }

  blockFor(id: P['id']): Block<P> {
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

/** One way to lay out the casino. */
export class FloorMap extends RoomMap {
  /** The way you came in. It's a gift shop now, and nobody will tell you about it either. */
  readonly shop = this.doors[0];
  /** In the left wall. It has no block, so it isn't a place. */
  readonly bathroom = this.doors[1];

  constructor(width: number, height: number, spots: Record<PlaceId, Spot>, bathroomRow: number) {
    super(width, height, PLACES, spots, [
      { x: Math.floor((width - 1) / 2), y: height - 1 },
      { x: 0, y: bathroomRow },
    ]);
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

/** One for each tree, in the order of their keys. */
export const DISPLAYS = TREE_IDS.map((id) => ({ id, name: TREES[id].merch }));

/** The clerk stands between two of the displays. */
export const DOT: Point = { x: 31, y: 4 };

/** Behind the front door. The way out is the way in. */
export const GIFT_SHOP = new RoomMap<{ id: TreeId; name: string }>(47, 10, DISPLAYS, {
  heater: ['display', 2, 2],
  buffet: ['display', 18, 2],
  spiral: ['display', 34, 2],
}, [{ x: 23, y: 0 }], [DOT]);

/** Puts a name or a note in the middle of its room. */
export function center(text: string, room: number): string {
  const left = Math.floor((room - text.length) / 2);
  return text.padStart(text.length + left).padEnd(room);
}

export function isSame(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

export function add(a: Point, b: Point): Point {
  return { x: a.x + b.x, y: a.y + b.y };
}

/** Leaves out the doors, which are drawn on top, and a gap on both sides of each. That's only for show. */
function drawCarpet(width: number, height: number, doors: readonly Point[]): string {
  const isGap = (x: number, y: number) =>
    doors.some((door) => Math.abs(x - door.x) + Math.abs(y - door.y) <= 1);
  const rows = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      const isEdgeRow = y === 0 || y === height - 1;
      const isEdgeColumn = x === 0 || x === width - 1;
      if ((isEdgeRow || isEdgeColumn) && isGap(x, y)) return ' ';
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
