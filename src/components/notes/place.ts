import { NOTE_COLORS, type NoteColor, type StickyNote } from "@/lib/domain/types";

export const NOTE_SIZE = 164;
/** Leaves room for the pad of blank notes at the top. */
export const FIRST_ROW = 72;
const ROW = NOTE_SIZE + 28;

type Place = Pick<StickyNote, "side" | "x" | "y">;

/** The highest free spot, filling left and right margins evenly. */
export function freePlace(notes: Place[]): Place {
  for (let row = 0; ; row++) {
    for (const side of ["left", "right"] as const) {
      const y = FIRST_ROW + row * ROW;
      if (!notes.some((n) => n.side === side && Math.abs(n.y - y) < NOTE_SIZE - 20)) return { side, x: 0.5, y };
    }
  }
}

/**
 * Turns a dropped position into a place in the nearest margin, so notes stay around the
 * board and never on top of it. `left` is in pixels from the desk's left edge.
 */
export function placeFrom(left: number, top: number, deskWidth: number, marginWidth: number): Place {
  const side = left + NOTE_SIZE / 2 < deskWidth / 2 ? "left" : "right";
  const range = Math.max(1, marginWidth - NOTE_SIZE);
  const inMargin = side === "left" ? left : left - (deskWidth - marginWidth);
  return { side, x: Math.min(1, Math.max(0, inMargin / range)), y: Math.max(FIRST_ROW - 48, top) };
}

export function leftFrom(place: Place, deskWidth: number, marginWidth: number): number {
  const inMargin = place.x * Math.max(0, marginWidth - NOTE_SIZE);
  return place.side === "left" ? inMargin : deskWidth - marginWidth + inMargin;
}

export const nextColor = (count: number): NoteColor => NOTE_COLORS[count % NOTE_COLORS.length];

/** How tall the desk must be to hold its lowest note. */
export const deskHeightFor = (notes: Place[]): number =>
  notes.length ? Math.max(...notes.map((n) => n.y)) + NOTE_SIZE + 64 : 0;
