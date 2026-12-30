import { FloorMap, GIFT_SHOP, NAME_ROOM, NARROW_FLOOR, PLACES, SHORT_FLOOR, WIDE_FLOOR } from './floor-map';

describe.each<[string, FloorMap]>([
  ['wide', WIDE_FLOOR],
  ['narrow', NARROW_FLOOR],
  ['short', SHORT_FLOOR],
])('%s floor map', (_, map) => {
  it('is as big as it says', () => {
    const rows = map.carpet.split('\n');
    expect(rows).toHaveLength(map.height);
    expect(rows.every((row) => row.length === map.width)).toBe(true);
    expect(map.isOpen(map.entrance)).toBe(true);
  });

  it('has a clear way into every block, and to every bit of carpet', () => {
    expect(map.blocks.map(({ place }) => place)).toEqual(PLACES);
    for (const { place, door, outside } of map.blocks) {
      expect(place.name.length).toBeLessThanOrEqual(NAME_ROOM);
      expect(map.isOpen(door)).toBe(false);
      expect(map.blockAt(door)!.place).toBe(place);
      expect(map.findPath(map.entrance, outside).at(-1)).toEqual(outside);
    }
    const stuck = map.openSpots.filter(
      (spot) => spot !== map.entrance && !map.findPath(map.entrance, spot).length,
    );
    expect(stuck).toEqual([map.entrance]);
  });

  it('has a bathroom in the left wall, between Slots and Keno', () => {
    const { door, outside } = map.bathroom;
    const [slots, keno] = [map.blockFor('slots'), map.blockFor('keno')];
    expect(door.x).toBe(0);
    expect(door.y).toBeGreaterThanOrEqual(slots.y + slots.rows.length);
    expect(door.y).toBeLessThan(keno.y);
    expect(map.blockAt(door)).toBeUndefined();
    expect(map.findPath(map.entrance, outside).at(-1)).toEqual(outside);
  });

  it('leaves a gap around both doors, which only looks like a way out', () => {
    const { shop, bathroom, height } = map;
    expect(shop.outside).toEqual(map.entrance);
    const rows = map.carpet.split('\n');
    expect(rows[height - 1].slice(shop.door.x - 2, shop.door.x + 3)).toBe('=   =');
    const leftWall = rows.map((row) => row[0]).join('');
    expect(leftWall.slice(bathroom.door.y - 2, bathroom.door.y + 3)).toBe('|   |');
    for (const { door } of [shop, bathroom]) expect(map.isOpen(door)).toBe(false);
    expect(map.isOpen({ x: shop.door.x + 1, y: height - 1 })).toBe(false);
    expect(map.isOpen({ x: 0, y: bathroom.door.y + 1 })).toBe(false);
  });

  it('spills light on the carpet by the doors, over the dots', () => {
    const rows = map.carpet.split('\n');
    for (const { door, light } of map.doors) {
      expect(light.length).toBeGreaterThan(5);
      for (const spot of light) {
        expect(map.isOpen(spot)).toBe(true);
        expect(spot.strength).toBeGreaterThan(0);
        expect(spot.strength).toBeLessThanOrEqual(1);
      }
      const dots = map.openSpots.filter(
        ({ x, y }) => rows[y][x] === '.' && Math.hypot((x - door.x) / 2, y - door.y) <= 3,
      );
      expect(dots.length).toBeGreaterThan(0);
      for (const { x, y } of dots) expect(light).toContainEqual(expect.objectContaining({ x, y }));
    }
  });

  it('keeps the blocks inside the walls and off each other', () => {
    const taken = new Set<string>();
    for (const { x, y, rows } of map.blocks) {
      rows.forEach(({ indent, parts }, row) => {
        const { length } = parts.map(({ text }) => text).join('');
        for (let i = 0; i < length; i++) {
          const spot = [x + indent + i, y + row];
          expect(spot[0]).toBeGreaterThan(0);
          expect(spot[0]).toBeLessThan(map.width - 1);
          expect(spot[1]).toBeLessThan(map.height - 1);
          expect(taken.has(String(spot))).toBe(false);
          taken.add(String(spot));
        }
      });
    }
  });
});

describe('gift shop map', () => {
  it('has a display for every tree, and one way out', () => {
    expect(GIFT_SHOP.carpet.split('\n').map((row) => row.length)).toEqual(Array(10).fill(47));
    expect(GIFT_SHOP.doors).toHaveLength(1);
    expect(GIFT_SHOP.entrance).toEqual({ x: 23, y: 1 });
    for (const block of GIFT_SHOP.blocks) {
      expect(GIFT_SHOP.isOpen(block.outside)).toBe(true);
      expect(GIFT_SHOP.blockOn({ x: block.x, y: block.y + 3 })).toBe(block);
      expect(block.place.name.length).toBeLessThanOrEqual(9);
    }
    expect(GIFT_SHOP.blockOn(GIFT_SHOP.entrance)).toBeUndefined();
  });
});
