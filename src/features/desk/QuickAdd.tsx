"use client";

import { useState } from "react";
import { cx } from "@/lib/cx";
import type { Day } from "@/lib/domain/dates";
import { useRoom } from "@/state/room";
import { toastError } from "@/state/toasts";

/** Type, press Enter, done. Details can be added later by opening the task. */
export function QuickAdd({ day, placeholder, className }: { day: Day; placeholder: string; className?: string }) {
  const { repo } = useRoom();
  const [title, setTitle] = useState("");
  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    const text = title;
    setTitle("");
    try {
      await repo.createTask({
        title: text, description: "", priority: "medium", start_date: day, end_date: day,
        start_time: null, end_time: null, deadline_date: null, deadline_time: null,
      });
    } catch (error) {
      setTitle(text);
      toastError(error);
    }
  };
  return (
    <form onSubmit={add} className={cx("min-w-0 flex-1", className)}>
      <input className="field" enterKeyHint="done" aria-label={placeholder} placeholder={placeholder} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
    </form>
  );
}
