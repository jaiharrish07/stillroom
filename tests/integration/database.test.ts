import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import type { RowTypes, Task } from "@/lib/domain/types";
import { applyPatch, FIELD_GROUPS, mergeRows, normalizeRemote } from "@/lib/sync/merge";
import { asUser, createDatabase } from "../support/database";
import { makeTask } from "../unit/factories";

let db: PGlite;
let alice: string;
let bob: string;

beforeAll(async () => {
  db = await createDatabase();
  const add = async (email: string) =>
    (await db.query<{ id: string }>("insert into auth.users (email) values ($1) returning id", [email])).rows[0].id;
  alice = await add("alice@example.test");
  bob = await add("bob@example.test");
});

async function push(userId: string | null, task: Partial<Task> & { user_id?: string }): Promise<Task> {
  const { rev: _r, updated_at: _u, ...row } = task;
  const columns = Object.keys(row);
  const rows = await asUser<{ row: Record<string, unknown> }>(db, userId,
    `insert into public.tasks as t (${columns}) select ${columns} from jsonb_populate_record(null::public.tasks, $1::jsonb)
     on conflict (user_id, id) do update set ${columns.map((c) => `${c} = excluded.${c}`)} returning to_jsonb(t) as row`,
    [JSON.stringify(row)]);
  return normalizeRemote<"tasks">(rows[0].row);
}

describe("row level security", () => {
  it("hides one person's tasks from another and from anonymous visitors", async () => {
    const task = await push(alice, makeTask({ title: "Private" }));
    const find = (user: string | null) => asUser(db, user, "select id from public.tasks where id = $1", [task.id]);
    expect(await find(alice)).toHaveLength(1);
    expect(await find(bob)).toHaveLength(0);
    await expect(find(null)).rejects.toThrow("permission denied");
  });

  it("stops writes to someone else's rows", async () => {
    const task = await push(alice, makeTask({ title: "Mine" }));
    expect(await asUser(db, bob, "update public.tasks set title = 'Hacked' where id = $1 returning id", [task.id])).toHaveLength(0);
    // Reusing the id, or claiming to be Alice, only ever creates Bob's own row.
    await push(bob, { ...task, title: "Copy", user_id: alice });
    const rows = (await db.query<{ user_id: string; title: string }>("select user_id, title from public.tasks where id = $1", [task.id])).rows;
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.user_id === alice)!.title).toBe("Mine");
  });

  it("protects every table, with no hard deletes", async () => {
    const tables = (await db.query<{ relname: string; relrowsecurity: boolean }>(
      "select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'")).rows;
    expect(tables.map((t) => t.relname).sort()).toEqual(Object.keys(FIELD_GROUPS).sort());
    for (const { relname, relrowsecurity } of tables) {
      expect(relrowsecurity).toBe(true);
      await expect(asUser(db, null, `select 1 from public.${relname}`)).rejects.toThrow("permission denied");
      await expect(asUser(db, alice, `delete from public.${relname}`)).rejects.toThrow("permission denied");
    }
  });
});

describe("constraints", () => {
  const cases: [string, Partial<Task>][] = [
    ["blank title", { title: "  " }], ["long title", { title: "x".repeat(201) }],
    ["unknown priority", { priority: "extreme" as never }], ["backwards range", { end_date: "2025-01-01" }],
    ["end time without a start", { end_time: "10:00" }], ["backwards slot", { start_time: "10:00", end_time: "09:00" }],
    ["half-completed", { completed_at: "2026-01-04T10:00:00Z" }],
  ];
  it.each(cases)("rejects %s", async (_name, over) => {
    await expect(push(alice, makeTask(over))).rejects.toMatchObject({ code: "23514" });
  });
});

describe("merge trigger", () => {
  it("agrees with the client's merge for random concurrent edits", async () => {
    const edits: Partial<Task>[] = [
      { title: "A" }, { title: "B" }, { priority: "urgent" }, { priority: "low" }, { description: "note" },
      { start_date: "2026-02-01", end_date: "2026-02-03" }, { end_date: "2026-02-09" }, { start_time: "09:00", end_time: "10:30" },
      { completed_at: "2026-01-05T08:00:00.000Z", completed_on: "2026-01-05" }, { set_aside: true }, { deleted_at: "2026-01-05T08:00:00.000Z" },
    ];
    const pick = () => edits[Math.floor(Math.random() * edits.length)];
    const comparable = ({ rev: _r, updated_at: _u, ...row }: RowTypes["tasks"]) => row;
    for (let i = 0; i < 300; i++) {
      const base = await push(alice, makeTask());
      const edit = () => [pick(), pick()].reduce<Task>(
        (row, patch) => applyPatch("tasks", row, patch, 2000 + Math.floor(Math.random() * 50) * 2) ?? row, base);
      const a = edit();
      const b = edit();
      // Equal stamps are a coin toss that the server settles, so only compare distinct ones.
      if (Object.keys(FIELD_GROUPS.tasks).some((g) => a.stamps[g] === b.stamps[g] && a.stamps[g] !== base.stamps[g])) continue;
      const first = await push(alice, a);
      const server = await push(alice, b);
      expect(comparable(server)).toEqual(comparable(mergeRows("tasks", b, first).row));
    }
  });

  it("is idempotent and always moves the revision forward", async () => {
    const task = makeTask();
    const one = await push(alice, task);
    const two = await push(alice, task);
    expect(two.rev).toBeGreaterThan(one.rev);
    expect({ ...two, rev: 0, updated_at: "" }).toEqual({ ...one, rev: 0, updated_at: "" });
  });

  it("caps clocks set far in the future", async () => {
    const wild = Date.now() + 10 * 365 * 86_400_000;
    const saved = await push(alice, makeTask({ stamps: { title: wild } }));
    expect(saved.stamps.title).toBeLessThan(Date.now() + 180_000);
  });

  it("removes everything when the account is deleted", async () => {
    const task = await push(bob, makeTask());
    await db.query("delete from auth.users where id = $1", [bob]);
    expect((await db.query("select 1 from public.tasks where user_id = $1", [bob])).rows).toHaveLength(0);
    expect(task.id).toBeDefined();
  });
});
