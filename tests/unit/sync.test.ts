import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { exportBackup, restoreBackup, tasksToCsv } from "@/lib/db/backup";
import { StillroomDb } from "@/lib/db/local";
import { Repo } from "@/lib/db/repo";
import { sectionOf } from "@/lib/domain/tasks";
import type { TaskInput } from "@/lib/domain/validation";
import { SyncEngine } from "@/lib/sync/engine";
import { FakeServer } from "./fake-server";
import { makeTask } from "./factories";

const input = (over: Partial<TaskInput> = {}): TaskInput => ({
  title: "Read chapter 4", description: "", priority: "medium", start_date: "2026-01-04", end_date: "2026-01-04",
  start_time: null, end_time: null, deadline_date: null, deadline_time: null, ...over,
});

let clock: Date;
let server: FakeServer;
const tick = (ms = 1000) => { clock = new Date(clock.getTime() + ms); };

function device() {
  const db = new StillroomDb(crypto.randomUUID());
  const repo = new Repo(db, () => clock);
  const engine = new SyncEngine(db, server);
  return { db, repo, sync: () => engine.sync(), task: async (id: string) => (await db.tasks.get(id))! };
}

beforeEach(() => {
  clock = new Date(2026, 0, 4, 9, 0);
  server = new FakeServer();
});

describe("repo", () => {
  it("creates a task with steps and a history entry", async () => {
    const { db, repo } = device();
    const task = await repo.createTask(input({ title: "  Essay  " }), ["Outline", " ", "Draft"]);
    expect(task.title).toBe("Essay");
    expect((await db.subtasks.toArray()).map((s) => s.title).sort()).toEqual(["Draft", "Outline"]);
    expect((await db.task_events.toArray()).map((e) => e.type)).toEqual(["created"]);
  });

  it("refuses invalid input", async () => {
    const { db, repo } = device();
    await expect(repo.createTask(input({ title: " " }))).rejects.toThrow();
    await expect(repo.createTask(input({ end_date: "2026-01-03" }))).rejects.toThrow();
    await expect(repo.createTask(input({ start_time: "10:00", end_time: "09:00" }))).rejects.toThrow();
    expect(await db.tasks.count()).toBe(0);
  });

  it("completes, restores and records both", async () => {
    const { db, repo, task } = device();
    const { id } = await repo.createTask(input());
    await repo.completeTask(id);
    await repo.completeTask(id);
    expect(await task(id)).toMatchObject({ completed_on: "2026-01-04" });
    tick();
    await repo.restoreTask(id);
    expect(await task(id)).toMatchObject({ completed_at: null, completed_on: null });
    expect((await db.task_events.toArray()).map((e) => e.type).sort()).toEqual(["completed", "created", "restored"]);
  });

  it("asks for a date before an overdue task can go back to To Do", async () => {
    const { db, repo, task } = device();
    const { id } = await repo.createTask(input());
    clock = new Date(2026, 0, 7, 0, 0, 1);
    expect(sectionOf(await task(id), "2026-01-07")).toBe("pending");
    expect(await repo.moveToSection(id, "todo")).toBe("needs-date");
    expect(await task(id)).toMatchObject({ start_date: "2026-01-04", end_date: "2026-01-04" });
    await repo.reschedule(id, { start_date: "2026-01-07", end_date: "2026-01-07" });
    expect(sectionOf(await task(id), "2026-01-07")).toBe("todo");
    const event = (await db.task_events.toArray()).find((e) => e.type === "rescheduled")!;
    expect(event.detail).toMatchObject({ from_end: "2026-01-04", days_overdue: 3 });
  });

  it("moves between sections", async () => {
    const { repo, task } = device();
    const { id } = await repo.createTask(input());
    const at = async () => sectionOf(await task(id), "2026-01-04");
    for (const section of ["pending", "todo", "completed", "pending", "completed", "todo"] as const) {
      tick();
      expect(await repo.moveToSection(id, section)).toBe("moved");
      expect(await at()).toBe(section);
    }
  });

  it("records a focus session once even if two tabs report it", async () => {
    const { db, repo } = device();
    const session = {
      id: crypto.randomUUID(), task_id: null, task_title: "", started_at: clock.toISOString(), ended_at: clock.toISOString(),
      planned_seconds: 1500, focused_seconds: 1500, finished: true,
    };
    await Promise.all([repo.recordFocus(session), repo.recordFocus(session)]);
    expect(await db.focus_sessions.count()).toBe(1);
  });
});

describe("sync", () => {
  it("shows a laptop task on the phone, and completion back on the laptop", async () => {
    const laptop = device(), phone = device();
    const { id } = await laptop.repo.createTask(input({ end_date: "2026-01-08" }), ["Step"]);
    await laptop.sync();
    await phone.sync();
    expect(await phone.task(id)).toMatchObject({ title: "Read chapter 4", _dirty: 0 });
    expect(await phone.db.subtasks.count()).toBe(1);
    tick();
    await phone.repo.completeTask(id);
    await phone.sync();
    await laptop.sync();
    expect((await laptop.task(id)).completed_on).toBe("2026-01-04");
    expect(await laptop.db.tasks.count()).toBe(1);
  });

  it("keeps offline work and uploads it later", async () => {
    const laptop = device(), phone = device();
    server.online = false;
    const { id } = await phone.repo.createTask(input());
    await expect(phone.sync()).rejects.toThrow("offline");
    expect((await phone.task(id))._dirty).toBe(1);
    server.online = true;
    await phone.sync();
    await laptop.sync();
    expect(await laptop.task(id)).toBeDefined();
  });

  it("merges offline edits to different fields on two devices", async () => {
    const laptop = device(), phone = device();
    const { id } = await laptop.repo.createTask(input());
    await laptop.sync();
    await phone.sync();
    tick();
    await laptop.repo.updateTask(id, input({ title: "Read chapter 5" }));
    tick();
    await phone.repo.updateTask(id, input({ priority: "urgent" }));
    await phone.sync();
    await laptop.sync();
    await phone.sync();
    for (const d of [laptop, phone]) {
      expect(await d.task(id)).toMatchObject({ title: "Read chapter 5", priority: "urgent", _dirty: 0 });
    }
  });

  it("converges on the later edit of the same field in either sync order", async () => {
    for (const order of [["a", "b"], ["b", "a"]]) {
      server = new FakeServer();
      const devices = { a: device(), b: device() } as Record<string, ReturnType<typeof device>>;
      const { id } = await devices.a.repo.createTask(input());
      await devices.a.sync();
      await devices.b.sync();
      tick();
      await devices.a.repo.updateTask(id, input({ title: "Earlier" }));
      tick();
      await devices.b.repo.updateTask(id, input({ title: "Later" }));
      for (const name of [...order, ...order]) await devices[name].sync();
      expect((await devices.a.task(id)).title).toBe("Later");
      expect((await devices.b.task(id)).title).toBe("Later");
    }
  });

  it("does not duplicate anything when a response is lost", async () => {
    const laptop = device(), phone = device();
    await laptop.repo.createTask(input());
    server.dropNextResponse = true;
    await expect(laptop.sync()).rejects.toThrow("timeout");
    await laptop.sync();
    await phone.sync();
    expect(server.rows("tasks").size).toBe(1);
    expect(await phone.db.tasks.count()).toBe(1);
    expect(await laptop.db.tasks.where("_dirty").equals(1).count()).toBe(0);
  });

  it("keeps an edit made while an upload is in flight", async () => {
    const laptop = device();
    const { id } = await laptop.repo.createTask(input());
    const push = server.push.bind(server);
    let edited = false;
    server.push = async (table, rows) => {
      const result = await push(table, rows);
      if (!edited) {
        edited = true;
        tick();
        await laptop.repo.updateTask(id, input({ title: "Edited mid-flight" }));
      }
      return result;
    };
    await laptop.sync();
    expect(await laptop.task(id)).toMatchObject({ title: "Edited mid-flight", _dirty: 1 });
    await laptop.sync();
    expect(server.rows("tasks").get(id)!.title).toBe("Edited mid-flight");
  });

  it("propagates deletion, and an edit elsewhere doesn't undo it", async () => {
    const laptop = device(), phone = device();
    const { id } = await laptop.repo.createTask(input());
    await laptop.sync();
    await phone.sync();
    tick();
    await laptop.repo.deleteTask(id);
    tick();
    await phone.repo.updateTask(id, input({ title: "Edited after" }));
    await laptop.sync();
    await phone.sync();
    expect((await phone.task(id)).deleted_at).not.toBeNull();
  });

  it("sets a refused row aside without blocking the rest", async () => {
    const laptop = device();
    const bad = await laptop.repo.createTask(input({ title: "bad" }));
    const good = await laptop.repo.createTask(input({ title: "good" }));
    server.reject = (row) => row.title === "bad";
    await laptop.sync();
    expect(await laptop.task(bad.id)).toMatchObject({ _dirty: 1, _error: "check constraint" });
    expect(await laptop.task(good.id)).toMatchObject({ _dirty: 0 });
    const pushes = server.pushes;
    await laptop.sync();
    expect(server.pushes).toBe(pushes);
    await laptop.repo.updateTask(bad.id, input({ title: "fixed" }));
    await laptop.sync();
    expect(server.rows("tasks").has(bad.id)).toBe(true);
  });

  it("downloads more than one page", async () => {
    const laptop = device(), phone = device();
    const tasks = Array.from({ length: 1201 }, () => ({ ...makeTask(), _dirty: 1 as const }));
    await laptop.db.tasks.bulkAdd(tasks);
    await laptop.sync();
    await phone.sync();
    expect(await phone.db.tasks.count()).toBe(1201);
  });

  it("does not let a new device's default preferences overwrite saved ones", async () => {
    const laptop = device();
    await laptop.repo.updatePreferences({ focus_minutes: 50 });
    await laptop.sync();
    const phone = device();
    const saved = [...server.rows("preferences").values()][0];
    server.tables.set("preferences", new Map([[phone.db.userId, { ...saved, id: phone.db.userId }]]));
    tick();
    await phone.repo.updatePreferences({ theme: "dark" });
    await phone.sync();
    expect(await phone.db.preferences.get(phone.db.userId)).toMatchObject({ focus_minutes: 50, theme: "dark" });
  });
});

describe("backup", () => {
  it("restores deleted and missing rows but leaves newer work alone", async () => {
    const a = device();
    const kept = await a.repo.createTask(input({ title: "Kept" }), ["Step"]);
    const lost = await a.repo.createTask(input({ title: "Lost" }));
    await a.repo.updatePreferences({ display_name: "Sam" });
    const file = await exportBackup(a.db);
    tick();
    await a.repo.updateTask(kept.id, input({ title: "Newer title" }));
    await a.repo.deleteTask(lost.id);
    await restoreBackup(a.db, file);
    expect((await a.task(kept.id)).title).toBe("Newer title");
    expect((await a.task(lost.id)).deleted_at).toBeNull();

    const b = device();
    await restoreBackup(b.db, file);
    expect(await b.db.tasks.count()).toBe(2);
    expect((await b.db.preferences.get(b.db.userId))!.display_name).toBe("Sam");
  });

  it("changes nothing when the file is damaged", async () => {
    const a = device();
    await a.repo.createTask(input());
    const file = JSON.parse(await exportBackup(a.db));
    file.data.tasks[0].end_date = "2020-01-01";
    const b = device();
    await expect(restoreBackup(b.db, JSON.stringify(file))).rejects.toThrow("damaged");
    await expect(restoreBackup(b.db, "{}")).rejects.toThrow("isn't a Stillroom backup");
    await expect(restoreBackup(b.db, "nope")).rejects.toThrow("valid JSON");
    expect(await b.db.tasks.count()).toBe(0);
  });

  it("escapes CSV and disarms formulas", () => {
    const csv = tasksToCsv([makeTask({ title: '=1+1, "quoted"' })]);
    expect(csv.split("\r\n")[1]).toContain(`"'=1+1, ""quoted"""`);
  });
});
