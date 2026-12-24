"use client";

import { GripVertical } from "lucide-react";
import { motion } from "motion/react";
import { cx, tiltFor } from "@/lib/cx";
import { friendlyDay } from "@/lib/domain/dates";
import { sectionOf } from "@/lib/domain/tasks";
import type { Task } from "@/lib/domain/types";
import { useClock } from "@/state/clock";
import { openTask } from "@/state/editor";
import { useRoom } from "@/state/room";
import { PriorityChip } from "./Priority";
import { TaskFacts } from "./TaskFacts";
import { TickButton } from "./TickButton";

export interface DragProps {
  setNode: (node: HTMLElement | null) => void;
  setHandle: (node: HTMLElement | null) => void;
  /** Pointer and touch listeners for the whole card. */
  listeners: React.HTMLAttributes<HTMLElement> | undefined;
  /** Keyboard and screen reader support for the grip. */
  attributes: React.HTMLAttributes<HTMLElement>;
  dragging: boolean;
}

/** A paper card on the desk. Its material changes with the section it lies in. */
export function TaskCard({ task, drag, lifted }: { task: Task; drag?: DragProps; lifted?: boolean }) {
  const { subtasks } = useRoom();
  const { today } = useClock();
  const section = sectionOf(task, today);
  const done = section === "completed";
  const { setNode, setHandle, listeners, attributes, dragging } = drag ?? {};

  return (
    <motion.article
      ref={setNode}
      layoutId={lifted ? undefined : task.id}
      layout={lifted ? false : "position"}
      transition={{ layout: { duration: 0.32, ease: [0.25, 0.8, 0.35, 1] } }}
      {...(listeners as object)}
      className={cx("group/card relative select-none", drag && "touch-manipulation", dragging && "opacity-35")}
    >
      <div
        className={cx("sheet grain px-3 pt-2.5 pb-3 transition-shadow duration-200 hover:shadow-lift", lifted && "scale-[1.03] shadow-lift")}
        style={{ rotate: `${lifted ? 2 : tiltFor(task.id, 0.7)}deg`, borderTop: `4px solid var(--${task.priority})` }}
      >
        {section === "pending" && <Paperclip />}
        <div className="flex items-start gap-2.5">
          <TickButton task={task} className="mt-0.5" />
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => openTask(task.id)}
              // The whole card opens the task; the title is what keyboards and screen readers reach.
              className={cx("block w-full text-left leading-snug font-semibold break-words before:absolute before:inset-0", done && "text-ink-soft line-through decoration-1")}
            >
              {task.title}
            </button>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <PriorityChip priority={task.priority} />
              {task.set_aside && section === "pending" && <span className="text-[0.8125rem] text-ink-soft">set aside</span>}
              {done
                ? <span className="text-[0.8125rem] text-ink-soft">{friendlyDay(task.completed_on!, today)}</span>
                : <TaskFacts task={task} steps={subtasks.get(task.id) ?? []} />}
            </div>
          </div>
          {setHandle && (
            <button
              type="button" ref={setHandle} {...attributes} aria-label={`Move “${task.title}”`}
              className="relative z-10 -mr-2 grid h-8 w-6 shrink-0 cursor-grab place-items-center rounded-md text-ink-soft opacity-0 transition group-hover/card:opacity-70 focus-visible:opacity-100"
            >
              <GripVertical size={16} aria-hidden />
            </button>
          )}
        </div>
        {done && <Leaf />}
      </div>
    </motion.article>
  );
}

function Paperclip() {
  return (
    <svg viewBox="0 0 16 38" className="absolute -top-3 right-7 h-9 w-4" fill="none" stroke="var(--ink-soft)" strokeWidth="1.700" strokeLinecap="round" aria-hidden>
      <path d="M12 11v15a4.300 4.300 0 0 1-8.600 0V8a3 3 0 0 1 6 0v16.500a1.300 1.300 0 0 1-2.600 0V12" />
    </svg>
  );
}

/** Pressed-leaf stamp. */
function Leaf() {
  return (
    <svg viewBox="0 0 40 40" className="stamp absolute right-2 bottom-1 size-9 opacity-45" fill="none" stroke="var(--sage-deep)" strokeWidth="1.700" strokeLinecap="round" aria-hidden>
      <path d="M8 33C6 17 16 7 33 7c1 17-9 27-23 24M7 35 26 15M15 26l1-8M19 22l8-.5" />
    </svg>
  );
}
