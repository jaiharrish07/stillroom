"use client";

import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx, tiltFor } from "@/lib/cx";
import type { StickyNote as Note } from "@/lib/domain/types";
import { useRoom } from "@/state/room";
import { toastError } from "@/state/toasts";
import { FIRST_ROW, freePlace, leftFrom, nextColor, NOTE_SIZE, placeFrom } from "./place";
import { StickyNote } from "./StickyNote";

const BOARD_MAX = 1160;
const BOARD_GAP = 392;

/** Sticky notes taped to the desk either side of the board. */
export function NotesMargins({ desk }: { desk: React.RefObject<HTMLDivElement | null> }) {
  const { notes, repo } = useRoom();
  const [width, setWidth] = useState(0);
  const [newest, setNewest] = useState<string | null>(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.target.clientWidth));
    observer.observe(desk.current!);
    return () => observer.disconnect();
  }, [desk]);

  if (width === 0) return null;
  // Mirrors the board's own max-width, less a little breathing room.
  const board = Math.min(BOARD_MAX, width - 48 - BOARD_GAP);
  const margin = (width - board) / 2 - 20;

  const add = async () => {
    try {
      const note = await repo.createNote(freePlace(notes), nextColor(notes.length));
      setNewest(note.id);
    } catch (error) {
      toastError(error);
    }
  };

  return (
      <section aria-label="Sticky notes">
        <button
          type="button" onClick={() => void add()}
          className="absolute top-5 flex min-h-11 -rotate-1 items-center gap-1.5 rounded-[3px_5px_12px_4px] px-3 font-hand text-xl font-bold shadow-paper transition hover:shadow-lift"
          style={{ left: Math.max(12, (margin - 130) / 2), background: "var(--note-butter)", color: "var(--note-ink)" }}
        >
          <Plus size={18} aria-hidden /> New note
        </button>
        {notes.map((note) => <DraggableNote key={note.id} note={note} width={width} margin={margin} focus={note.id === newest} />)}
      </section>
  );
}

let topmost = 10;

function DraggableNote({ note, width, margin, focus }: { note: Note; width: number; margin: number; focus: boolean }) {
  const { repo } = useRoom();
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const [z, setZ] = useState(10);
  const [moving, setMoving] = useState(false);
  const grab = useRef<{ x: number; y: number; left: number; top: number; moving: boolean } | null>(null);
  const home = { left: leftFrom(note, width, margin), top: note.y };
  const { left, top } = at ?? home;

  const drop = async (nextLeft: number, nextTop: number) => {
    const place = placeFrom(nextLeft, nextTop, width, margin);
    // Settle into the margin at once, then let the saved position take over.
    setAt({ left: leftFrom(place, width, margin), top: place.y });
    try {
      await repo.moveNote(note.id, place);
    } catch (error) {
      toastError(error);
    }
    setTimeout(() => setAt(null), 350);
  };

  return (
    <div
      className={cx("absolute touch-none", !moving && "transition-[left,top] duration-300 ease-out")}
      style={{ left, top, width: NOTE_SIZE, zIndex: z, rotate: `${tiltFor(note.id, 2.5)}deg` }}
      onPointerDown={(e) => {
        setZ(++topmost);
        if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
        grab.current = { x: e.clientX, y: e.clientY, left, top, moving: false };
      }}
      onPointerMove={(e) => {
        const g = grab.current;
        if (!g) return;
        const dx = e.clientX - g.x;
        const dy = e.clientY - g.y;
        // A small wobble is a click into the text, not a drag.
        if (!g.moving && Math.hypot(dx, dy) < 6) return;
        if (!g.moving) {
          g.moving = true;
          setMoving(true);
          e.currentTarget.setPointerCapture(e.pointerId);
          (document.activeElement as HTMLElement | null)?.blur();
        }
        setAt({ left: g.left + dx, top: Math.max(0, g.top + dy) });
      }}
      onPointerUp={(e) => {
        const g = grab.current;
        grab.current = null;
        setMoving(false);
        if (g?.moving) void drop(g.left + e.clientX - g.x, g.top + e.clientY - g.y);
      }}
      onPointerCancel={() => { grab.current = null; setMoving(false); setAt(null); }}
    >
      <StickyNote
        note={note} autoFocus={focus} className="min-h-40 hover:shadow-lift"
        onMove={(dx, dy) => {
          // Sideways past the edge of a margin hops across the board.
          const hop = note.side === "left" ? dx > 0 && note.x >= 0.98 : dx < 0 && note.x <= 0.02;
          void drop(hop ? leftFrom({ side: note.side === "left" ? "right" : "left", x: note.side === "left" ? 0 : 1, y: 0 }, width, margin) : home.left + dx, Math.max(FIRST_ROW - 48, home.top + dy));
        }}
      />
    </div>
  );
}
