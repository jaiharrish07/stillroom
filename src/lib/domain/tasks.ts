/**
 * Task lifecycle rules. Everything here is a pure function of a task and today's date.
 * "Overdue" and "carried over" are never stored, so they cannot drift or be duplicated.
 */
import { addDays, daysBetween, type Day } from "./dates";
import { PRIORITIES, type Task } from "./types";

export type Section = "todo" | "pending" | "completed";
export type Schedule = Pick<Task, "start_date" | "end_date">;

export const isCompleted = (task: Task): boolean => task.completed_at !== null;

/** Overdue only once the final day has fully passed. */
export const isOverdue = (task: Task, today: Day): boolean => !isCompleted(task) && task.end_date < today;

export const daysOverdue = (task: Task, today: Day): number =>
  isOverdue(task, today) ? daysBetween(task.end_date, today) : 0;

export function sectionOf(task: Task, today: Day): Section {
  if (isCompleted(task)) return "completed";
  return task.set_aside || isOverdue(task, today) ? "pending" : "todo";
}

export const isMultiDay = (task: Schedule): boolean => task.start_date !== task.end_date;

/** True once the deadline has passed. Independent of being overdue. */
export function isDeadlineMissed(task: Task, today: Day, timeNow: string): boolean {
  if (isCompleted(task) || !task.deadline_date) return false;
  if (task.deadline_date < today) return true;
  return task.deadline_date === today && task.deadline_time !== null && task.deadline_time <= timeNow;
}

/**
 * How a task shows up on a given day:
 * - "scheduled": the day is inside its range.
 * - "carried": it was unfinished after its range and stayed on the list, up to today
 *   or the day it was completed. Never shown on future days.
 */
export type Appearance = "scheduled" | "carried" | null;

export function appearanceOn(task: Task, day: Day, today: Day): Appearance {
  if (task.start_date <= day && day <= task.end_date) return "scheduled";
  const carriedUntil = task.completed_on ?? today;
  return task.end_date < day && day <= carriedUntil ? "carried" : null;
}

export interface DayTask {
  task: Task;
  appearance: "scheduled" | "carried";
}

/** Each task at most once, in the order it should be read. */
export function tasksOn(tasks: Task[], day: Day, today: Day): DayTask[] {
  const result: DayTask[] = [];
  for (const task of tasks) {
    const appearance = appearanceOn(task, day, today);
    if (appearance) result.push({ task, appearance });
  }
  return result.sort((a, b) => compareTasks(a.task, b.task));
}

/** Unfinished first, then by time slot, priority and age. */
export function compareTasks(a: Task, b: Task): number {
  return (
    Number(isCompleted(a)) - Number(isCompleted(b)) ||
    (a.start_time ?? "99").localeCompare(b.start_time ?? "99") ||
    PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) ||
    a.start_date.localeCompare(b.start_date) ||
    a.created_at.localeCompare(b.created_at)
  );
}

export interface Progress {
  done: number;
  total: number;
}

export function dayProgress(items: DayTask[]): Progress {
  return { done: items.filter(({ task }) => isCompleted(task)).length, total: items.length };
}

export interface Board {
  today: Task[];
  upcoming: Task[];
  pending: Task[];
  completed: Task[];
}

/** Splits tasks into the desk's sections. Every task lands in exactly one list. */
export function buildBoard(tasks: Task[], today: Day): Board {
  const board: Board = { today: [], upcoming: [], pending: [], completed: [] };
  for (const task of tasks) {
    const section = sectionOf(task, today);
    if (section === "todo") board[task.start_date <= today ? "today" : "upcoming"].push(task);
    else board[section].push(task);
  }
  board.today.sort(compareTasks);
  board.upcoming.sort((a, b) => a.start_date.localeCompare(b.start_date) || compareTasks(a, b));
  board.pending.sort((a, b) => a.end_date.localeCompare(b.end_date) || compareTasks(a, b));
  board.completed.sort((a, b) => b.completed_at!.localeCompare(a.completed_at!));
  return board;
}

/** Moves a task by dragging it from one day to another, keeping its length. */
export function shiftSchedule(task: Task, fromDay: Day, toDay: Day, today: Day): Schedule {
  if (appearanceOn(task, fromDay, today) === "carried") return { start_date: toDay, end_date: toDay };
  const delta = daysBetween(fromDay, toDay);
  return { start_date: addDays(task.start_date, delta), end_date: addDays(task.end_date, delta) };
}
