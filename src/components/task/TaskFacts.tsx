"use client";

import { AlarmClock, CalendarDays, Clock3, ListChecks } from "lucide-react";
import { friendlyDay, friendlyRange, friendlyTime, shortDay, type Day } from "@/lib/domain/dates";
import { daysOverdue, isDeadlineMissed } from "@/lib/domain/tasks";
import type { Subtask, Task } from "@/lib/domain/types";
import { useClock } from "@/state/clock";

export const overdueText = (days: number) => `${days} day${days === 1 ? "" : "s"} overdue`;

export const slotText = (task: Task) =>
  task.start_time ? friendlyTime(task.start_time) + (task.end_time ? ` – ${friendlyTime(task.end_time)}` : "") : null;

function Fact({ icon: Icon, children, strong }: { icon: typeof Clock3; children: React.ReactNode; strong?: boolean }) {
  return (
    <span className={strong ? "inline-flex items-center gap-1 font-bold text-danger" : "inline-flex items-center gap-1"}>
      <Icon size={13} aria-hidden />{children}
    </span>
  );
}

/** Only facts that are set, so a simple task stays a simple card. */
export function TaskFacts({ task, steps, showDates = true }: { task: Task; steps: Subtask[]; showDates?: boolean }) {
  const { today, time } = useClock();
  const late = daysOverdue(task, today);
  const slot = slotText(task);
  const missed = isDeadlineMissed(task, today, time);
  const deadline = task.deadline_date as Day | null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem] text-ink-soft">
      {late > 0 && <Fact icon={AlarmClock} strong>{overdueText(late)}</Fact>}
      {showDates && <Fact icon={CalendarDays}>{late ? `was due ${shortDay(task.end_date)}` : friendlyRange(task.start_date, task.end_date, today)}</Fact>}
      {slot && <Fact icon={Clock3}>{slot}</Fact>}
      {deadline && !task.completed_at && (
        <Fact icon={AlarmClock} strong={missed}>
          {missed ? "deadline passed" : `deadline ${friendlyDay(deadline, today)}${task.deadline_time ? `, ${friendlyTime(task.deadline_time)}` : ""}`}
        </Fact>
      )}
      {steps.length > 0 && <Fact icon={ListChecks}>{steps.filter((s) => s.done).length}/{steps.length}<span className="sr-only"> steps done</span></Fact>}
    </div>
  );
}
