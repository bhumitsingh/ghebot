import { describe, expect, it } from 'vitest';
import { cleanSlot, firstFreeSlot, freeNeighbors, layoutBots, nearestFreeSlot, neighbors, slotCenter, slotKey, slotPosition } from '../src/shared/hub';

const key = (col: number, row: number) => `${col},${row}`;

describe('hub geometry', () => {
  it('lists six neighbours, with odd rows shifted right', () => {
    const even = neighbors({ col: 0, row: 0 }).map(slotKey).sort();
    expect(even).toEqual(['-1,0', '-1,-1', '-1,1', '0,-1', '0,1', '1,0'].sort());
    const odd = neighbors({ col: 0, row: 1 }).map(slotKey).sort();
    expect(odd).toEqual(['-1,1', '0,0', '0,2', '1,0', '1,1', '1,2']);
  });

  it('puts odd rows half a step to the right', () => {
    expect(slotPosition({ col: 0, row: 1 }).x - slotPosition({ col: 0, row: 0 }).x).toBe(80);
    expect(slotCenter({ col: 0, row: 0 })).toEqual({ x: 75, y: 86 });
  });

  it('refuses slots outside the hub or with non-integers', () => {
    expect(cleanSlot({ col: 1, row: -2 })).toEqual({ col: 1, row: -2 });
    expect(cleanSlot({ col: 1.5, row: 0 })).toBeUndefined();
    expect(cleanSlot({ col: 999, row: 0 })).toBeUndefined();
    expect(cleanSlot(null)).toBeUndefined();
  });
});

describe('placing bots', () => {
  it('gives each bot a slot and keeps the ones it already has', () => {
    const { slots, assigned } = layoutBots([
      { id: 'a', hubSlot: { col: 2, row: 0 } },
      { id: 'b' },
      { id: 'c', hubSlot: { col: 2, row: 0 } },
    ]);
    expect(slots.get('a')).toEqual({ col: 2, row: 0 });
    expect(slots.get('c')).not.toEqual({ col: 2, row: 0 });
    expect(assigned.map((item) => item.id)).toEqual(['b', 'c']);
    expect(new Set([...slots.values()].map(slotKey)).size).toBe(3);
  });

  it('is the same every time for the same bots', () => {
    const bots = [{ id: 'x' }, { id: 'y' }, { id: 'z' }];
    const first = layoutBots(bots).slots;
    const second = layoutBots(bots).slots;
    expect([...first.entries()]).toEqual([...second.entries()]);
  });

  it('starts with the slot nearest the middle', () => {
    expect(firstFreeSlot(new Set())).toEqual({ col: 0, row: 0 });
    expect(firstFreeSlot(new Set([key(0, 0)]))).not.toEqual({ col: 0, row: 0 });
  });

  it('snaps a dropped hexagon to the nearest free slot', () => {
    const target = { col: 3, row: 2 };
    const near = slotCenter(target);
    expect(nearestFreeSlot({ x: near.x + 10, y: near.y - 8 }, new Set())).toEqual(target);
    // When the closest slot is taken, the next closest free one is used.
    expect(nearestFreeSlot(near, new Set([slotKey(target)]))).not.toEqual(target);
  });

  it('offers only free slots beside the hive', () => {
    const occupied = new Set([key(0, 0)]);
    const open = freeNeighbors(occupied, [{ col: 0, row: 0 }]).map(slotKey);
    expect(open).toHaveLength(6);
    expect(open).not.toContain('0,0');
  });
});
