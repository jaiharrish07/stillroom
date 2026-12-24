"use client";

import { cx } from "@/lib/cx";
import type { Task } from "@/lib/domain/types";
import { useTaskActions } from "./useTaskActions";

/** The hand-drawn circle that completes or restores a task. */
export function TickButton({ task, size = 26, className }: { task: Task; size?: number; className?: string }) {
  const { toggle } = useTaskActions();
  const done = task.completed_at !== null;
  return (
    <button
      type="button"
      aria-label={done ? `Restore “${task.title}”` : `Complete “${task.title}”`}
      title={done ? "Restore" : "Complete"}
      onClick={(e) => { e.stopPropagation(); void toggle(task); }}
      className={cx("group/tick relative z-10 grid shrink-0 place-items-center rounded-full after:absolute after:size-11 after:rounded-full", className)}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 26 26" width={size} height={size} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path
          d="M13 2.600C19.200 2.400 23.500 7 23.400 13.100 23.300 19.300 18.800 23.500 12.800 23.400 6.700 23.300 2.500 18.900 2.600 12.900 2.700 6.900 7 2.800 13 2.600z"
          strokeWidth="1.9"
          className={cx("transition", done ? "fill-sage-deep stroke-sage-deep" : "fill-paper stroke-ink-soft group-hover/tick:fill-sage")}
        />
        {done
          ? <g className="draw-tick"><path d="M7.800 13.400l3.700 3.800 7-8" strokeWidth="2.500" className="stroke-paper" /></g>
          : <path d="M7.800 13.400l3.700 3.800 7-8" strokeWidth="2.200" className="stroke-ink opacity-0 transition group-hover/tick:opacity-60" />}
      </svg>
    </button>
  );
}
