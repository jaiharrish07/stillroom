import type { FocusSession, Task, TaskEvent } from "@/lib/domain/types";
import { freshStamps } from "@/lib/sync/merge";

const at = "2026-01-01T00:00:00.000Z";

export const makeTask = (over: Partial<Task> = {}): Task => ({
  id: crypto.randomUUID(), title: "Task", description: "", priority: "medium",
  start_date: "2026-01-04", end_date: "2026-01-04", start_time: null, end_time: null,
  deadline_date: null, deadline_time: null, completed_at: null, completed_on: null, set_aside: false,
  created_at: at, updated_at: at, deleted_at: null, stamps: freshStamps("tasks", 1000), rev: 1, ...over,
});

export const done = (on: string): Partial<Task> => ({ completed_at: `${on}T10:00:00.000Z`, completed_on: on });

export const makeEvent = (over: Partial<TaskEvent>): TaskEvent => ({
  id: crypto.randomUUID(), task_id: crypto.randomUUID(), type: "rescheduled", task_title: "Task",
  local_date: "2026-01-10", detail: {}, created_at: at, updated_at: at, deleted_at: null, stamps: {}, rev: 1, ...over,
});

export const makeSession = (over: Partial<FocusSession>): FocusSession => ({
  id: crypto.randomUUID(), task_id: null, task_title: "", started_at: at, ended_at: at, local_date: "2026-01-04",
  planned_seconds: 1500, focused_seconds: 1500, finished: true,
  created_at: at, updated_at: at, deleted_at: null, stamps: {}, rev: 1, ...over,
});
