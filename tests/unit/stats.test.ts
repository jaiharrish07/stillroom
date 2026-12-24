import { describe, expect, it } from "vitest";
import { completionsByDay, dailySeries, focusSecondsByDay, formatDuration, heatLevel, pendingHistory, weeklySeries } from "@/lib/domain/stats";
import { done, makeEvent, makeSession, makeTask } from "./factories";

describe("stats", () => {
  const tasks = [makeTask(done("2026-01-04")), makeTask(done("2026-01-04")), makeTask(done("2026-01-06")), makeTask()];
  it("counts completions by local day and by Monday-based week", () => {
    const counts = completionsByDay(tasks);
    expect(dailySeries(counts, "2026-01-06", 3).map((b) => b.count)).toEqual([2, 0, 1]);
    expect(weeklySeries(counts, "2026-01-06", 2)).toEqual([{ start: "2025-12-29", count: 2 }, { start: "2026-01-05", count: 1 }]);
  });
  it("totals focus time", () => {
    const totals = focusSecondsByDay([makeSession({}), makeSession({ focused_seconds: 300 })]);
    expect(totals.get("2026-01-04")).toBe(1800);
    expect(formatDuration(5400)).toBe("1h 30m");
    expect(formatDuration(0)).toBe("0m");
  });
  it("has gentle heat levels", () => expect([0, 1, 2, 3, 5, 9].map(heatLevel)).toEqual([0, 1, 2, 2, 3, 4]));
});

describe("pending history", () => {
  it("lists open, late and rescheduled tasks, and ignores tasks done on time", () => {
    const open = makeTask({ end_date: "2026-01-05" });
    const late = makeTask(done("2026-01-07"));
    const moved = makeTask({ start_date: "2026-01-20", end_date: "2026-01-20" });
    const event = makeEvent({ task_id: moved.id, detail: { from_end: "2026-01-06", days_overdue: 4 } });
    const early = makeEvent({ task_id: moved.id, detail: { from_end: "2026-01-30", days_overdue: 0 } });
    const orphan = makeEvent({ detail: { from_end: "2026-01-06", days_overdue: 4 } });
    const records = pendingHistory([open, late, moved, makeTask(done("2026-01-04"))], [event, early, orphan], "2026-01-10");
    expect(records.map((r) => [r.outcome, r.daysLate])).toEqual([["open", 5], ["rescheduled", 4], ["completed", 3]]);
  });
});
