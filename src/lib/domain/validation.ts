import { z } from "zod";
import { isDay } from "./dates";
import { AMBIENCES, EVENT_TYPES, NOTE_COLORS, PRIORITIES, type TableName } from "./types";

// The year limits also catch half-typed dates such as 0002-01-04.
const day = z.string().refine((v) => isDay(v) && v >= "1970-01-01" && v < "2200-01-01", "Choose a valid date");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a valid time");
const moment = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date and time");
const title = z.string().trim().min(1, "Give it a name").max(200, "Keep this under 200 characters");

const taskFields = z.object({
  title,
  description: z.string().max(5000, "Keep this under 5,000 characters"),
  priority: z.enum(PRIORITIES),
  start_date: day,
  end_date: day,
  start_time: time.nullable(),
  end_time: time.nullable(),
  deadline_date: day.nullable(),
  deadline_time: time.nullable(),
});
export type TaskInput = z.infer<typeof taskFields>;

type Issues = { addIssue: (issue: { code: "custom"; path: string[]; message: string }) => void };
function checkSchedule(v: Omit<TaskInput, "title" | "description" | "priority">, ctx: Issues) {
  const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
  if (v.end_date < v.start_date) issue("end_date", "This is before the start date");
  if (v.end_time && !v.start_time) issue("start_time", "Add a start time too");
  if (v.end_time && v.start_time && v.end_time <= v.start_time) issue("end_time", "This is before the start time");
  if (v.deadline_time && !v.deadline_date) issue("deadline_date", "Add a deadline date too");
}

export const taskInput = taskFields.superRefine(checkSchedule);
export const subtaskTitle = title;

export type FieldErrors = Partial<Record<keyof TaskInput, string>>;

export function validateTask(input: TaskInput): { ok: true; value: TaskInput } | { ok: false; errors: FieldErrors } {
  const result = taskInput.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) errors[issue.path[0] as keyof TaskInput] ??= issue.message;
  return { ok: false, errors };
}

export const credentials = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(8, "Use at least 8 characters").max(72, "Use at most 72 characters"),
});

const synced = {
  id: z.uuid(),
  created_at: moment,
  updated_at: moment,
  deleted_at: moment.nullable(),
  stamps: z.record(z.string(), z.number()),
  rev: z.number(),
};

/** Full-row schemas, used when restoring a backup. Unknown keys are dropped. */
export const rowSchemas = {
  tasks: taskFields
    .extend({ ...synced, completed_at: moment.nullable(), completed_on: day.nullable(), set_aside: z.boolean() })
    .superRefine((v, ctx) => {
      checkSchedule(v, ctx);
      if ((v.completed_at === null) !== (v.completed_on === null))
        ctx.addIssue({ code: "custom", path: ["completed_on"], message: "Completion is incomplete" });
    }),
  subtasks: z.object({ ...synced, task_id: z.uuid(), title, done: z.boolean(), position: z.number() }),
  sticky_notes: z.object({
    ...synced,
    body: z.string().max(1000),
    color: z.enum(NOTE_COLORS),
    side: z.enum(["left", "right"]),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(20000),
  }),
  focus_sessions: z.object({
    ...synced,
    task_id: z.uuid().nullable(),
    task_title: z.string().max(200),
    started_at: moment,
    ended_at: moment,
    local_date: day,
    planned_seconds: z.number().int().min(1).max(14400),
    focused_seconds: z.number().int().min(0).max(14400),
    finished: z.boolean(),
  }),
  task_events: z.object({
    ...synced,
    task_id: z.uuid(),
    type: z.enum(EVENT_TYPES),
    task_title: z.string().max(200),
    local_date: day,
    detail: z.object({
      from_start: day.optional(), from_end: day.optional(),
      to_start: day.optional(), to_end: day.optional(),
      days_overdue: z.number().optional(),
    }),
  }),
  preferences: z.object({
    ...synced,
    display_name: z.string().max(60),
    theme: z.enum(["system", "light", "dark"]),
    focus_minutes: z.number().int().min(1).max(180),
    short_break_minutes: z.number().int().min(1).max(60),
    long_break_minutes: z.number().int().min(1).max(120),
    long_break_every: z.number().int().min(2).max(12),
    auto_start_breaks: z.boolean(),
    chime: z.boolean(),
    ambience: z.enum(AMBIENCES),
  }),
} satisfies Record<TableName, z.ZodType>;
