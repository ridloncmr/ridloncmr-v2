import { FloorMap, NAME_ROOM, NARROW_FLOOR, PLACES, SHORT_FLOOR, WIDE_FLOOR } from './floor-map';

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
    expect(map.carpet.split('\n')[door.y][0]).toBe('|');
    expect(map.blockAt(door)).toBeUndefined();
    expect(map.findPath(map.entrance, outside).at(-1)).toEqual(outside);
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
