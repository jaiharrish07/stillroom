"use client";

import { Palette, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import { NOTE_COLORS, type StickyNote as Note } from "@/lib/domain/types";
import { useRoom } from "@/state/room";
import { toast, toastError } from "@/state/toasts";

const AUTOSAVE_MS = 400;

/** The paper itself: handwriting that saves as you type, colours, and delete. */
export function StickyNote({ note, autoFocus, className, onMove }: {
  note: Note; autoFocus?: boolean; className?: string;
  /** Arrow keys on the tape, for moving without a mouse. */
  onMove?: (dx: number, dy: number) => void;
}) {
  const { repo } = useRoom();
  // While typing, the text on screen is ours; otherwise it follows the database.
  const [draft, setDraft] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  const save = async () => {
    clearTimeout(timer.current);
    if (latest.current === null) return;
    const body = latest.current;
    latest.current = null;
    try {
      await repo.updateNote(note.id, { body });
    } catch (error) {
      toastError(error);
    }
  };

  const saveRef = useRef(save);
  useEffect(() => { saveRef.current = save; });
  useEffect(() => () => void saveRef.current(), []);
  useEffect(() => { if (autoFocus) area.current?.focus({ preventScroll: true }); }, [autoFocus]);

  const remove = async () => {
    await save();
    await repo.deleteNote(note.id);
    toast("Note removed.", { action: { label: "Undo", run: () => void repo.undeleteNote(note.id).catch(toastError) } });
  };

  return (
    <div
      className={cx("group/note grain relative flex flex-col rounded-[3px_5px_16px_4px] shadow-paper transition-shadow", className)}
      style={{ background: `var(--note-${note.color})`, color: "var(--note-ink)" }}
    >
      <div
        className={cx("tape absolute -top-2.5 left-1/2 h-5 w-16 -translate-x-1/2 -rotate-2", onMove && "cursor-grab")}
        {...(onMove && {
          tabIndex: 0, role: "button", "aria-label": "Move note with the arrow keys",
          onKeyDown: (e: React.KeyboardEvent) => {
            const step = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
            if (step) { e.preventDefault(); onMove(step[0], step[1]); }
          },
        })}
      />
      <textarea
        ref={area} aria-label="Note" maxLength={1000} placeholder="A reminder, an idea…"
        value={draft ?? note.body}
        onChange={(e) => {
          setDraft(e.target.value);
          latest.current = e.target.value;
          clearTimeout(timer.current);
          timer.current = setTimeout(() => void save(), AUTOSAVE_MS);
        }}
        onBlur={() => void save().then(() => setDraft(null))}
        className="min-h-24 w-full flex-1 resize-none bg-transparent px-3 pt-4 font-hand text-xl leading-[1.15] font-bold placeholder:text-current placeholder:opacity-70 focus-visible:outline-offset-[-3px]"
      />
      <div className="flex items-center justify-between px-1 pb-1">
        {choosing ? (
          <div role="group" aria-label="Note colour" className="flex">
            {NOTE_COLORS.map((color) => (
              <button
                key={color} type="button" aria-label={color} aria-pressed={note.color === color}
                onClick={() => { void repo.updateNote(note.id, { color }).catch(toastError); setChoosing(false); }}
                className="grid h-8 w-7 place-items-center"
              >
                <span className={cx("size-5 rounded-full border-2", note.color === color ? "border-current" : "border-current/35")} style={{ background: `var(--note-${color})` }} />
              </button>
            ))}
          </div>
        ) : (
          <>
            <button type="button" aria-label="Change colour" title="Change colour" onClick={() => setChoosing(true)} className="grid size-9 place-items-center rounded-lg opacity-65 hover:bg-ink/10 hover:opacity-100 focus-visible:opacity-100"><Palette size={16} aria-hidden /></button>
            <button type="button" aria-label="Delete note" title="Delete note" onClick={() => void remove()} className="grid size-9 place-items-center rounded-lg opacity-65 hover:bg-ink/10 hover:opacity-100 focus-visible:opacity-100"><Trash2 size={16} aria-hidden /></button>
          </>
        )}
      </div>
    </div>
  );
}
