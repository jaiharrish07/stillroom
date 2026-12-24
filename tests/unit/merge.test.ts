import { describe, expect, it } from "vitest";
import { applyPatch, mergeRows, nextStamp, normalizeRemote } from "@/lib/sync/merge";
import { makeTask } from "./factories";

describe("applyPatch", () => {
  const task = makeTask();
  it("stamps only the groups that changed", () => {
    const next = applyPatch("tasks", task, { title: "New" }, 5000)!;
    expect(next.stamps).toEqual({ ...task.stamps, title: 5000 });
  });
  it("is a no-op when nothing changed", () => expect(applyPatch("tasks", task, { title: task.title }, 5000)).toBeNull());
  it("beats an earlier edit even when this clock is behind", () => {
    const ahead = { ...task, stamps: { ...task.stamps, title: 9_000 } };
    expect(applyPatch("tasks", ahead, { title: "New" }, 5000)!.stamps.title).toBe(9_001);
    expect(nextStamp({}, 5)).toBe(5);
  });
});

describe("mergeRows", () => {
  const base = makeTask();
  const laptop = applyPatch("tasks", base, { title: "Laptop title" }, 2000)!;
  const phone = applyPatch("tasks", base, { priority: "urgent" }, 3000)!;

  it("keeps edits to different fields from both devices", () => {
    const { row, dirty } = mergeRows("tasks", laptop, phone);
    expect(row).toMatchObject({ title: "Laptop title", priority: "urgent" });
    expect(dirty).toBe(true);
  });
  it("lets the later edit win for the same field, whichever side merges", () => {
    const later = applyPatch("tasks", base, { title: "Later" }, 4000)!;
    expect(mergeRows("tasks", laptop, later)).toMatchObject({ row: { title: "Later" }, dirty: false });
    expect(mergeRows("tasks", later, laptop)).toMatchObject({ row: { title: "Later" }, dirty: true });
  });
  it("moves start and end dates together so a merge cannot make an invalid range", () => {
    const a = applyPatch("tasks", base, { start_date: "2026-03-01", end_date: "2026-03-05" }, 2000)!;
    const b = applyPatch("tasks", base, { end_date: "2026-01-06" }, 3000)!;
    const { row } = mergeRows("tasks", a, b);
    expect([row.start_date, row.end_date]).toEqual(["2026-01-04", "2026-01-06"]);
  });
  it("does not bring a deleted task back when another device edits it", () => {
    const deleted = applyPatch("tasks", base, { deleted_at: "2026-01-05T00:00:00.000Z" }, 2000)!;
    expect(mergeRows("tasks", phone, deleted).row.deleted_at).not.toBeNull();
  });
});

it("normalises Postgres values", () => {
  expect(normalizeRemote<"tasks">({ user_id: "x", start_time: "09:30:00", created_at: "2026-01-01T05:30:00+05:30", deleted_at: null }))
    .toEqual({ start_time: "09:30", created_at: "2026-01-01T00:00:00.000Z", deleted_at: null });
});
