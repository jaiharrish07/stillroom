import { describe, expect, it } from "vitest";
import { layoutWeek } from "@/lib/domain/calendar";
import { weekDays } from "@/lib/domain/dates";
import { done, makeTask } from "./factories";

const cnn = makeTask({ start_date: "2026-01-04", end_date: "2026-01-08" });
const week1 = weekDays("2026-01-04");
const week2 = weekDays("2026-01-05");

describe("calendar bars", () => {
  it("splits a task across weeks and joins the pieces visually", () => {
    expect(layoutWeek([cnn], week1, "2026-01-05")).toMatchObject([{ column: 6, span: 1, startsHere: true, endsHere: false }]);
    expect(layoutWeek([cnn], week2, "2026-01-05")).toMatchObject([{ column: 0, span: 4, startsHere: false, endsHere: true }]);
  });

  it("shows an overdue task on its own days and on today, not on every day between", () => {
    const bars = layoutWeek([cnn], week2, "2026-01-11");
    expect(bars.map((b) => [b.appearance, b.column, b.span])).toEqual([["scheduled", 0, 4], ["carried", 6, 1]]);
  });

  it("leaves a late task on the day it was completed", () => {
    const late = { ...cnn, ...done("2026-01-10") };
    expect(layoutWeek([late], week2, "2026-02-01").map((b) => [b.appearance, b.column])).toEqual([["scheduled", 0], ["carried", 5]]);
  });

  it("never puts two tasks in the same cell of the same lane", () => {
    const tasks = Array.from({ length: 40 }, (_, i) => {
      const start = 5 + (i * 7) % 7, length = (i * 3) % 4;
      const day = (d: number) => `2026-01-${String(d).padStart(2, "0")}`;
      return makeTask({ start_date: day(start), end_date: day(start + length) });
    });
    const taken = new Set<string>();
    for (const bar of layoutWeek(tasks, week2, "2026-01-05")) {
      for (let c = bar.column; c < bar.column + bar.span; c++) {
        expect(taken.has(`${bar.lane}:${c}`)).toBe(false);
        taken.add(`${bar.lane}:${c}`);
      }
    }
  });
});
