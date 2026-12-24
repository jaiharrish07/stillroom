import { addDays, daysBetween, startOfWeek, type Day } from "./dates";
import { daysOverdue, isOverdue } from "./tasks";
import type { FocusSession, Task, TaskEvent } from "./types";

export type DayCounts = Map<Day, number>;

/** Completed tasks per local day. */
export function completionsByDay(tasks: Task[]): DayCounts {
  const counts: DayCounts = new Map();
  for (const { completed_on } of tasks) {
    if (completed_on) counts.set(completed_on, (counts.get(completed_on) ?? 0) + 1);
  }
  return counts;
}

export function focusSecondsByDay(sessions: FocusSession[]): DayCounts {
  const totals: DayCounts = new Map();
  for (const s of sessions) totals.set(s.local_date, (totals.get(s.local_date) ?? 0) + s.focused_seconds);
  return totals;
}

export function sumBetween(counts: DayCounts, from: Day, to: Day): number {
  let total = 0;
  for (const [day, n] of counts) if (day >= from && day <= to) total += n;
  return total;
}

export interface Bucket {
  start: Day;
  count: number;
}

export function dailySeries(counts: DayCounts, today: Day, days: number): Bucket[] {
  return Array.from({ length: days }, (_, i) => {
    const start = addDays(today, i - days + 1);
    return { start, count: counts.get(start) ?? 0 };
  });
}

export function weeklySeries(counts: DayCounts, today: Day, weeks: number): Bucket[] {
  const thisWeek = startOfWeek(today);
  return Array.from({ length: weeks }, (_, i) => {
    const start = addDays(thisWeek, (i - weeks + 1) * 7);
    return { start, count: sumBetween(counts, start, addDays(start, 6)) };
  });
}

/** 0 for none, then 1–4. Fixed steps, so a quiet month doesn't look like a failure. */
export const heatLevel = (count: number): 0 | 1 | 2 | 3 | 4 =>
  count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 5 ? 3 : 4;

export interface PendingRecord {
  key: string;
  taskId: string;
  title: string;
  dueOn: Day;
  daysLate: number;
  outcome: "open" | "completed" | "rescheduled";
  /** When it stopped being overdue; null while still open. */
  resolvedOn: Day | null;
}

/** Every time a task ran past its final day, and how that ended. */
export function pendingHistory(tasks: Task[], events: TaskEvent[], today: Day): PendingRecord[] {
  const records: PendingRecord[] = [];
  for (const task of tasks) {
    const base = { key: task.id, taskId: task.id, title: task.title, dueOn: task.end_date };
    if (isOverdue(task, today)) {
      records.push({ ...base, daysLate: daysOverdue(task, today), outcome: "open", resolvedOn: null });
    } else if (task.completed_on && task.completed_on > task.end_date) {
      const daysLate = daysBetween(task.end_date, task.completed_on);
      records.push({ ...base, daysLate, outcome: "completed", resolvedOn: task.completed_on });
    }
  }
  const known = new Set(tasks.map((t) => t.id));
  for (const event of events) {
    const { days_overdue, from_end } = event.detail;
    if (event.type !== "rescheduled" || !days_overdue || !from_end || !known.has(event.task_id)) continue;
    records.push({
      key: event.id, taskId: event.task_id, title: event.task_title, dueOn: from_end,
      daysLate: days_overdue, outcome: "rescheduled", resolvedOn: event.local_date,
    });
  }
  return records.sort((a, b) => (b.resolvedOn ?? "9999").localeCompare(a.resolvedOn ?? "9999") || a.dueOn.localeCompare(b.dueOn));
}

/** 5400 → "1h 30m" */
export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`;
}
