"use client";

import { cx } from "@/lib/cx";
import { daysBetween, type Day } from "@/lib/domain/dates";
import { daysOverdue, isMultiDay, type DayTask } from "@/lib/domain/tasks";
import { useClock } from "@/state/clock";
import { openTask } from "@/state/editor";
import { useRoom } from "@/state/room";
import type { DragProps } from "./TaskCard";
import { PRIORITY_LABEL, PriorityMark } from "./Priority";
import { overdueText, slotText } from "./TaskFacts";
import { TickButton } from "./TickButton";

/** A task as one line on a day's list. */
export function TaskRow({ item, day, drag, lifted }: { item: DayTask; day: Day; drag?: DragProps; lifted?: boolean }) {
  const { subtasks } = useRoom();
  const { today } = useClock();
  const { task, appearance } = item;
  const { setNode, setHandle, listeners, dragging } = drag ?? {};
  const done = task.completed_at !== null;
  const late = daysOverdue(task, today);
  const steps = subtasks.get(task.id) ?? [];
  const facts = [
    slotText(task),
    late > 0 ? null : isMultiDay(task) && appearance === "scheduled" && `day ${daysBetween(task.start_date, day) + 1} of ${daysBetween(task.start_date, task.end_date) + 1}`,
    steps.length > 0 && `${steps.filter((s) => s.done).length}/${steps.length} steps`,
  ].filter(Boolean);

  return (
    <div
      ref={setNode}
      {...listeners}
      className={cx(
        "group/row relative flex items-start gap-2 rounded-lg px-1.5 py-2 transition-colors select-none hover:bg-ink/5",
        dragging && "opacity-35", lifted && "bg-paper shadow-lift",
      )}
    >
      <TickButton task={task} size={22} className="mt-px" />
      <div className="min-w-0 flex-1">
        <button
          type="button" ref={setHandle} onClick={() => openTask(task.id)}
          className={cx("block w-full text-left text-[0.9375rem] leading-snug font-medium break-words before:absolute before:inset-0", done && "text-ink-soft line-through decoration-1")}
        >
          <PriorityMark priority={task.priority} size={11} className="mr-1.5 inline-block align-baseline" />
          <span className="sr-only">{PRIORITY_LABEL[task.priority]} priority: </span>
          {task.title}
        </button>
        {(facts.length > 0 || late > 0) && (
          <p className="text-xs text-ink-soft">
            {late > 0 && <strong className="text-danger">{overdueText(late)}</strong>}
            {late > 0 && facts.length > 0 && " · "}
            {facts.join(" · ")}
          </p>
        )}
      </div>
    </div>
  );
}
