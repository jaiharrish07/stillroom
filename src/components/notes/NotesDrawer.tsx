"use client";

import { Plus, StickyNote as NoteIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Empty } from "@/components/ui/Empty";
import { useRoom } from "@/state/room";
import { toastError } from "@/state/toasts";
import { freePlace, nextColor } from "./place";
import { StickyNote } from "./StickyNote";

/** Phones and tablets: notes wait behind a button instead of covering tasks. */
export function NotesDrawer() {
  const { notes, repo } = useRoom();
  const [open, setOpen] = useState(false);
  const [newest, setNewest] = useState<string | null>(null);

  const add = async () => {
    try {
      setNewest((await repo.createNote(freePlace(notes), nextColor(notes.length))).id);
    } catch (error) {
      toastError(error);
    }
  };

  return (
    <>
      <button
        type="button" onClick={() => setOpen(true)}
        className="fixed right-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex min-h-12 -rotate-2 items-center gap-1.5 rounded-[4px_6px_14px_5px] px-3.5 font-hand text-xl font-bold shadow-lift md:right-6 md:bottom-6"
        style={{ background: "var(--note-butter)", color: "var(--note-ink)" }}
      >
        <NoteIcon size={18} aria-hidden /> Notes{notes.length > 0 && ` ${notes.length}`}
      </button>
      {open && (
        <Dialog title="Sticky notes" onClose={() => { setOpen(false); setNewest(null); }} footer={<Button variant="solid" className="w-full" onClick={() => void add()}><Plus size={18} aria-hidden /> New note</Button>}>
          {notes.length === 0
            ? <Empty title="No notes yet">Keep reminders, ideas and kind words to yourself here.</Empty>
            : <div className="grid grid-cols-2 gap-x-3 gap-y-6 pt-4">{notes.map((note) => <StickyNote key={note.id} note={note} autoFocus={note.id === newest} className="min-h-36" />)}</div>}
        </Dialog>
      )}
    </>
  );
}
