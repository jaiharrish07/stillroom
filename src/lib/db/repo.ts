/**
 * Every change to data goes through here. Each function validates, stamps the changed
 * fields, marks the row dirty and logs history in a single local transaction. The sync
 * engine uploads afterwards, so nothing in this file waits for the network.
 */
import { dayOf, type Day } from "../domain/dates";
import { daysOverdue, isCompleted, isOverdue, type Schedule, type Section } from "../domain/tasks";
import type {
  EventType, FocusSession, NoteColor, Preferences, RowTypes, StickyNote, SyncedRow, TableName, Task, TaskEvent,
} from "../domain/types";
import { subtaskTitle, taskInput, type TaskInput } from "../domain/validation";
import { applyPatch, freshStamps } from "../sync/merge";
import type { Local, StillroomDb } from "./local";

/** The editable part of a task. */
export const toInput = (task: Task): TaskInput => ({
  title: task.title, description: task.description, priority: task.priority,
  start_date: task.start_date, end_date: task.end_date, start_time: task.start_time, end_time: task.end_time,
  deadline_date: task.deadline_date, deadline_time: task.deadline_time,
});

type NewRow<K extends TableName> = Omit<RowTypes[K], keyof SyncedRow> & { id?: string };

export const defaultPreferences = (userId: string): Preferences => ({
  id: userId, display_name: "", theme: "system",
  focus_minutes: 25, short_break_minutes: 5, long_break_minutes: 15, long_break_every: 4,
  auto_start_breaks: true, chime: true, ambience: "rain",
  // No stamps: defaults must never win over preferences already saved on the server.
  created_at: new Date(0).toISOString(), updated_at: new Date(0).toISOString(), deleted_at: null, stamps: {}, rev: 0,
});

export class Repo {
  constructor(
    private readonly db: StillroomDb,
    private readonly now: () => Date = () => new Date(),
    /** Called after each local change, so it can be uploaded. */
    private readonly onChange: () => void = () => {},
  ) {}

  private today = (): Day => dayOf(this.now());

  private async insert<K extends TableName>(table: K, values: NewRow<K>): Promise<RowTypes[K]> {
    const at = this.now();
    const iso = at.toISOString();
    const row = {
      ...values, id: values.id ?? crypto.randomUUID(),
      created_at: iso, updated_at: iso, deleted_at: null, stamps: freshStamps(table, at.getTime()), rev: 0, _dirty: 1,
    } as unknown as Local<K>;
    await this.db.rows(table).add(row);
    this.onChange();
    return row;
  }

  /** Returns the row as it was before the change, or null if nothing changed. */
  private async patch<K extends TableName>(table: K, id: string, patch: Partial<RowTypes[K]>): Promise<RowTypes[K] | null> {
    return this.db.transaction("rw", this.db.rows(table), async () => {
      const row = await this.db.rows(table).get(id);
      if (!row) return null;
      const next = applyPatch(table, row, patch, this.now().getTime());
      if (!next) return null;
      await this.db.rows(table).put({ ...next, _dirty: 1, _error: undefined } as Local<K>);
      this.onChange();
      return row;
    });
  }

  private async log(task: Task, type: EventType, detail: TaskEvent["detail"] = {}): Promise<void> {
    await this.insert("task_events", { task_id: task.id, type, task_title: task.title, local_date: this.today(), detail });
  }

  // Tasks -------------------------------------------------------------------

  async createTask(input: TaskInput, steps: string[] = []): Promise<Task> {
    const values = taskInput.parse(input);
    const titles = steps.map((s) => s.trim()).filter(Boolean).map((s) => subtaskTitle.parse(s));
    return this.db.transaction("rw", this.db.tasks, this.db.subtasks, this.db.task_events, async () => {
      const task = await this.insert("tasks", { ...values, completed_at: null, completed_on: null, set_aside: false });
      for (const [position, title] of titles.entries()) {
        await this.insert("subtasks", { task_id: task.id, title, done: false, position });
      }
      await this.log(task, "created");
      return task;
    });
  }

  /**
   * Edits a task. Pass only the fields being changed, so an open form can't undo an edit
   * that arrives from another device meanwhile.
   */
  async updateTask(id: string, changes: Partial<TaskInput>): Promise<void> {
    const task = await this.db.tasks.get(id);
    if (!task) return;
    const values = taskInput.parse({ ...toInput(task), ...changes });
    const patch = Object.fromEntries(Object.keys(changes).map((key) => [key, values[key as keyof TaskInput]]));
    await this.changeTask(id, patch);
  }

  /** Gives a task new days. That also means it is no longer set aside. */
  async reschedule(id: string, schedule: Schedule): Promise<void> {
    const task = await this.db.tasks.get(id);
    if (!task) return;
    taskInput.parse({ ...toInput(task), ...schedule });
    await this.changeTask(id, { ...schedule, set_aside: false });
  }

  /** Changing the days is recorded, because it ends any overdue spell. */
  private async changeTask(id: string, patch: Partial<Task>): Promise<void> {
    await this.db.transaction("rw", this.db.tasks, this.db.task_events, async () => {
      const before = await this.patch("tasks", id, patch);
      if (!before) return;
      const to = { ...before, ...patch };
      if (to.start_date === before.start_date && to.end_date === before.end_date) return;
      await this.log(to, "rescheduled", {
        from_start: before.start_date, from_end: before.end_date, to_start: to.start_date, to_end: to.end_date,
        days_overdue: daysOverdue(before, this.today()),
      });
    });
  }

  async completeTask(id: string): Promise<void> {
    await this.setProgress(id, "completed", (task) =>
      isCompleted(task) ? null : { completed_at: this.now().toISOString(), completed_on: this.today(), set_aside: false });
  }

  async restoreTask(id: string, setAside = false): Promise<void> {
    await this.setProgress(id, "restored", (task) =>
      isCompleted(task) ? { completed_at: null, completed_on: null, set_aside: setAside } : null);
  }

  async setAside(id: string, value: boolean): Promise<void> {
    await this.setProgress(id, value ? "set_aside" : "resumed", (task) =>
      isCompleted(task) || task.set_aside === value ? null : { set_aside: value });
  }

  private async setProgress(id: string, event: EventType, change: (task: Task) => Partial<Task> | null): Promise<void> {
    await this.db.transaction("rw", this.db.tasks, this.db.task_events, async () => {
      const task = await this.db.tasks.get(id);
      const patch = task && change(task);
      if (!task || !patch) return;
      await this.patch("tasks", id, patch);
      await this.log(task, event, isOverdue(task, this.today()) ? { days_overdue: daysOverdue(task, this.today()) } : {});
    });
  }

  /**
   * Drops a card on a section. An overdue task can only return to To Do with a new date,
   * so the caller has to ask for one.
   */
  async moveToSection(id: string, section: Section): Promise<"moved" | "needs-date"> {
    const task = await this.db.tasks.get(id);
    if (!task) return "moved";
    if (section === "completed") await this.completeTask(id);
    else if (isCompleted(task)) await this.restoreTask(id, section === "pending" && task.end_date >= this.today());
    else if (section === "pending") await this.setAside(id, !isOverdue(task, this.today()));
    else if (isOverdue(task, this.today())) return "needs-date";
    else await this.setAside(id, false);
    return "moved";
  }

  async deleteTask(id: string): Promise<void> {
    await this.db.transaction("rw", this.db.tasks, this.db.task_events, async () => {
      const before = await this.patch("tasks", id, { deleted_at: this.now().toISOString() });
      if (before) await this.log(before, "deleted");
    });
  }

  async undeleteTask(id: string): Promise<void> {
    await this.patch("tasks", id, { deleted_at: null });
  }

  // Subtasks ----------------------------------------------------------------

  async addSubtask(taskId: string, title: string): Promise<void> {
    const siblings = await this.db.subtasks.where("task_id").equals(taskId).toArray();
    const position = Math.max(-1, ...siblings.map((s) => s.position)) + 1;
    await this.insert("subtasks", { task_id: taskId, title: subtaskTitle.parse(title), done: false, position });
  }

  async updateSubtask(id: string, patch: { title?: string; done?: boolean }): Promise<void> {
    if (patch.title !== undefined) patch = { ...patch, title: subtaskTitle.parse(patch.title) };
    await this.patch("subtasks", id, patch);
  }

  async deleteSubtask(id: string): Promise<void> {
    await this.patch("subtasks", id, { deleted_at: this.now().toISOString() });
  }

  // Sticky notes ------------------------------------------------------------

  async createNote(place: Pick<StickyNote, "side" | "x" | "y">, color: NoteColor, body = ""): Promise<StickyNote> {
    return this.insert("sticky_notes", { body: body.slice(0, 1000), color, ...clampPlace(place) });
  }

  async updateNote(id: string, patch: { body?: string; color?: NoteColor }): Promise<void> {
    if (patch.body !== undefined) patch = { ...patch, body: patch.body.slice(0, 1000) };
    await this.patch("sticky_notes", id, patch);
  }

  async moveNote(id: string, place: Pick<StickyNote, "side" | "x" | "y">): Promise<void> {
    await this.patch("sticky_notes", id, clampPlace(place));
  }

  async deleteNote(id: string): Promise<void> {
    await this.patch("sticky_notes", id, { deleted_at: this.now().toISOString() });
  }

  async undeleteNote(id: string): Promise<void> {
    await this.patch("sticky_notes", id, { deleted_at: null });
  }

  // Focus and preferences ---------------------------------------------------

  async recordFocus(session: Omit<FocusSession, keyof SyncedRow | "local_date"> & { id: string }): Promise<void> {
    // The timer supplies the id, so two tabs noticing the same finish record it once.
    await this.db.transaction("rw", this.db.focus_sessions, async () => {
      if (await this.db.focus_sessions.get(session.id)) return;
      await this.insert("focus_sessions", { ...session, local_date: dayOf(new Date(session.started_at)) });
    });
  }

  async deleteFocusSession(id: string): Promise<void> {
    await this.patch("focus_sessions", id, { deleted_at: this.now().toISOString() });
  }

  async updatePreferences(patch: Partial<Preferences>): Promise<void> {
    await this.db.transaction("rw", this.db.preferences, async () => {
      const id = this.db.userId;
      const current = (await this.db.preferences.get(id)) ?? { ...defaultPreferences(id), _dirty: 0 as const };
      const next = applyPatch("preferences", current, patch, this.now().getTime());
      if (!next) return;
      await this.db.preferences.put({ ...next, _dirty: 1, _error: undefined });
      this.onChange();
    });
  }
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const clampPlace = ({ side, x, y }: Pick<StickyNote, "side" | "x" | "y">) => ({
  side, x: clamp(x, 0, 1), y: clamp(Math.round(y), 0, 20000),
});
