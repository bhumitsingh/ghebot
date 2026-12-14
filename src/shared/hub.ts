/**
 * Geometry of the bot hub: pointy-top hexagons on an offset grid, odd rows shifted half a step right.
 * Pure, so the main process can validate saved slots and tests can check the layout.
 */
export interface HubSlot {
  col: number;
  row: number;
}

export interface Point {
  x: number;
  y: number;
}

export const HEX_W = 150;
export const HEX_H = 172;
/** Distance between neighbouring hexagons, a small gap included. */
export const STEP_X = 160;
export const STEP_Y = 140;
/** Slots are kept within this many steps of the origin. */
export const MAX_SLOT = 40;

export const slotKey = (slot: HubSlot): string => `${slot.col},${slot.row}`;

/** Top-left corner of a slot, in canvas pixels. */
export function slotPosition(slot: HubSlot): Point {
  return { x: slot.col * STEP_X + (slot.row & 1 ? STEP_X / 2 : 0), y: slot.row * STEP_Y };
}

export function slotCenter(slot: HubSlot): Point {
  const corner = slotPosition(slot);
  return { x: corner.x + HEX_W / 2, y: corner.y + HEX_H / 2 };
}

/** The six slots that touch this one. */
export function neighbors({ col, row }: HubSlot): HubSlot[] {
  const shift = row & 1 ? 1 : 0;
  return [
    { col: col + 1, row },
    { col: col - 1, row },
    { col: col + shift, row: row - 1 },
    { col: col + shift - 1, row: row - 1 },
    { col: col + shift, row: row + 1 },
    { col: col + shift - 1, row: row + 1 },
  ];
}

const inRange = (slot: HubSlot): boolean => Math.abs(slot.col) <= MAX_SLOT && Math.abs(slot.row) <= MAX_SLOT;

/** A valid slot, or undefined for anything else. */
export function cleanSlot(value: unknown): HubSlot | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const { col, row } = value as Record<string, unknown>;
  if (!Number.isInteger(col) || !Number.isInteger(row)) return undefined;
  const slot = { col: col as number, row: row as number };
  return inRange(slot) ? slot : undefined;
}

/** The free slot whose centre is nearest to `center`. Widens its search until it finds one. */
export function nearestFreeSlot(center: Point, occupied: ReadonlySet<string>): HubSlot {
  const row0 = Math.round((center.y - HEX_H / 2) / STEP_Y);
  for (let radius = 2; radius <= 2 * MAX_SLOT; radius++) {
    let best: HubSlot | undefined;
    let bestDistance = Infinity;
    for (let row = row0 - radius; row <= row0 + radius; row++) {
      const shift = row & 1 ? STEP_X / 2 : 0;
      const col0 = Math.round((center.x - HEX_W / 2 - shift) / STEP_X);
      for (let col = col0 - radius - 1; col <= col0 + radius + 1; col++) {
        const slot = { col, row };
        if (!inRange(slot) || occupied.has(slotKey(slot))) continue;
        const middle = slotCenter(slot);
        const distance = Math.hypot(middle.x - center.x, middle.y - center.y);
        if (distance < bestDistance) {
          best = slot;
          bestDistance = distance;
        }
      }
    }
    if (best) return best;
  }
  return { col: 0, row: 0 };
}

let spiral: HubSlot[] | undefined;

/** Every slot, nearest the middle first. Ties break by row, then column, so the order never changes. */
function spiralSlots(): HubSlot[] {
  if (!spiral) {
    const origin = slotCenter({ col: 0, row: 0 });
    const all: HubSlot[] = [];
    for (let row = -12; row <= 12; row++) for (let col = -12; col <= 12; col++) all.push({ col, row });
    const distance = (slot: HubSlot) => {
      const middle = slotCenter(slot);
      return Math.hypot(middle.x - origin.x, middle.y - origin.y);
    };
    spiral = all.sort((a, b) => distance(a) - distance(b) || a.row - b.row || a.col - b.col);
  }
  return spiral;
}

/** The free slot nearest the middle of the hub. */
export function firstFreeSlot(occupied: ReadonlySet<string>): HubSlot {
  return spiralSlots().find((slot) => !occupied.has(slotKey(slot))) ?? nearestFreeSlot({ x: 0, y: 0 }, occupied);
}

/** Free slots touching a taken one: where the hive can grow. */
export function freeNeighbors(occupied: ReadonlySet<string>, taken: HubSlot[]): HubSlot[] {
  const seen = new Set<string>();
  const result: HubSlot[] = [];
  for (const slot of taken) {
    for (const next of neighbors(slot)) {
      const key = slotKey(next);
      if (seen.has(key) || occupied.has(key) || !inRange(next)) continue;
      seen.add(key);
      result.push(next);
    }
  }
  return result;
}

/**
 * Gives every bot a slot. Bots with a valid, unshared slot keep it. The rest, in id order so the result is the
 * same every time, fill the free slots nearest the middle. `assigned` lists the bots that were given a new slot,
 * which the caller saves.
 */
export function layoutBots(bots: Array<{ id: string; hubSlot?: HubSlot }>): { slots: Map<string, HubSlot>; assigned: Array<{ id: string; slot: HubSlot }> } {
  const slots = new Map<string, HubSlot>();
  const occupied = new Set<string>();
  const unplaced: string[] = [];
  for (const bot of bots) {
    const slot = cleanSlot(bot.hubSlot);
    if (slot && !occupied.has(slotKey(slot))) {
      slots.set(bot.id, slot);
      occupied.add(slotKey(slot));
    } else {
      unplaced.push(bot.id);
    }
  }
  const assigned: Array<{ id: string; slot: HubSlot }> = [];
  for (const id of unplaced.sort()) {
    const slot = firstFreeSlot(occupied);
    slots.set(id, slot);
    occupied.add(slotKey(slot));
    assigned.push({ id, slot });
  }
  return { slots, assigned };
}
