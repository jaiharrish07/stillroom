import type { Day } from "./dates";
import { appearanceOn, compareTasks } from "./tasks";
import type { Task } from "./types";

/** One unbroken stretch of a task within a calendar week. */
export interface Bar {
  task: Task;
  appearance: "scheduled" | "carried";
  /** 0–6 within the week. */
  column: number;
  span: number;
  /** Row within the week, so a task stays level across its days. */
  lane: number;
  startsHere: boolean;
  endsHere: boolean;
}

/**
 * On the calendar a carried task is drawn on its own days, on today, and on the day it was
 * finally completed. Drawing it on every day between would bury the month.
 */
export function calendarAppearance(task: Task, day: Day, today: Day) {
  const appearance = appearanceOn(task, day, today);
  return appearance === "carried" && day !== (task.completed_on ?? today) ? null : appearance;
}

export function layoutWeek(tasks: Task[], days: Day[], today: Day): Bar[] {
  const bars: Omit<Bar, "lane">[] = [];
  for (const task of tasks) {
    let open: Omit<Bar, "lane"> | null = null;
    days.forEach((day, column) => {
      const appearance = calendarAppearance(task, day, today);
      if (appearance && open?.appearance === appearance) open.span++;
      else if (appearance) {
        open = { task, appearance, column, span: 1, startsHere: appearance === "carried" || day === task.start_date, endsHere: true };
        bars.push(open);
      } else open = null;
    });
  }
  for (const bar of bars) {
    bar.endsHere = bar.appearance === "carried" || days[bar.column + bar.span - 1] === bar.task.end_date;
  }

  // Longer bars first keeps multi-day tasks at the top, where they are easiest to follow.
  bars.sort((a, b) => a.column - b.column || b.span - a.span || compareTasks(a.task, b.task));
  const laneEnds: number[] = [];
  return bars.map((bar) => {
    let lane = laneEnds.findIndex((end) => end <= bar.column);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = bar.column + bar.span;
    return { ...bar, lane };
  });
}
