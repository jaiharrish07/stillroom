import type { Day } from "./dates";

export const PRIORITIES = ["urgent", "high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const NOTE_COLORS = ["butter", "blush", "sage", "sky", "lilac"] as const;
export type NoteColor = (typeof NOTE_COLORS)[number];

export const AMBIENCES = ["none", "rain", "fireflies", "snow"] as const;
export type Ambience = (typeof AMBIENCES)[number];

export const EVENT_TYPES = [
  "created", "completed", "restored", "rescheduled", "set_aside", "resumed", "deleted",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** Edit time in milliseconds for each field group. */
export type Stamps = Record<string, number>;

/** Columns every synced row has. */
export interface SyncedRow {
  id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  stamps: Stamps;
  /** Server revision; 0 until the row has been uploaded. */
  rev: number;
}

export interface Task extends SyncedRow {
  title: string;
  description: string;
  priority: Priority;
  start_date: Day;
  end_date: Day;
  start_time: string | null;
  end_time: string | null;
  deadline_date: Day | null;
  deadline_time: string | null;
  completed_at: string | null;
  completed_on: Day | null;
  set_aside: boolean;
}

export interface Subtask extends SyncedRow {
  task_id: string;
  title: string;
  done: boolean;
  position: number;
}

export interface StickyNote extends SyncedRow {
  body: string;
  color: NoteColor;
  side: "left" | "right";
  /** 0–1 across the margin. */
  x: number;
  /** Pixels from the top of the desk. */
  y: number;
}

export interface FocusSession extends SyncedRow {
  task_id: string | null;
  task_title: string;
  started_at: string;
  ended_at: string;
  local_date: Day;
  planned_seconds: number;
  focused_seconds: number;
  finished: boolean;
}

export interface TaskEvent extends SyncedRow {
  task_id: string;
  type: EventType;
  task_title: string;
  local_date: Day;
  detail: { from_start?: Day; from_end?: Day; to_start?: Day; to_end?: Day; days_overdue?: number };
}

export interface Preferences extends SyncedRow {
  display_name: string;
  theme: "system" | "light" | "dark";
  focus_minutes: number;
  short_break_minutes: number;
  long_break_minutes: number;
  long_break_every: number;
  auto_start_breaks: boolean;
  chime: boolean;
  ambience: Ambience;
}

export interface RowTypes {
  tasks: Task;
  subtasks: Subtask;
  sticky_notes: StickyNote;
  focus_sessions: FocusSession;
  task_events: TaskEvent;
  preferences: Preferences;
}
export type TableName = keyof RowTypes;

/** Upload order: tasks go before the subtasks that reference them. */
export const TABLES: TableName[] = [
  "tasks", "subtasks", "sticky_notes", "focus_sessions", "task_events", "preferences",
];
