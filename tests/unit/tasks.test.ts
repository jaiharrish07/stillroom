import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/domain/dates";
import {
  appearanceOn, buildBoard, dayProgress, daysOverdue, isDeadlineMissed, isOverdue, sectionOf, shiftSchedule, tasksOn,
} from "@/lib/domain/tasks";
import { PRIORITIES } from "@/lib/domain/types";
import { done, makeTask } from "./factories";

const cnn = makeTask({ title: "Learn Convolutional Neural Networks", start_date: "2026-01-04", end_date: "2026-01-08" });
const range = ["2026-01-04", "2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08"];

describe("multi-day tasks", () => {
  it("appear on every day of the range and nowhere else", () => {
    const today = "2026-01-05";
    expect(tasksOn([cnn], "2026-01-03", today)).toEqual([]);
    for (const day of range) expect(tasksOn([cnn], day, today)).toHaveLength(1);
    expect(tasksOn([cnn], "2026-01-09", today)).toEqual([]);
  });

  it("are the same record on every day", () => {
    for (const day of range) expect(tasksOn([cnn], day, "2026-01-05")[0].task).toBe(cnn);
  });

  it("show as completed on every day once completed on the 6th", () => {
    const finished = { ...cnn, ...done("2026-01-06") };
    for (const day of range) {
      expect(dayProgress(tasksOn([finished], day, "2026-01-06"))).toEqual({ done: 1, total: 1 });
    }
    expect(tasksOn([finished], "2026-01-09", "2026-01-20")).toEqual([]);
  });

  it("stay active until the final day has passed", () => {
    for (const day of range) {
      expect(isOverdue(cnn, day)).toBe(false);
      expect(sectionOf(cnn, day)).toBe("todo");
    }
    expect(isOverdue(cnn, "2026-01-09")).toBe(true);
  });
});

describe("carryover", () => {
  it("moves an unfinished task into Pending the next day and counts up", () => {
    expect(sectionOf(cnn, "2026-01-09")).toBe("pending");
    expect(daysOverdue(cnn, "2026-01-08")).toBe(0);
    expect(daysOverdue(cnn, "2026-01-09")).toBe(1);
    expect(daysOverdue(cnn, "2026-02-08")).toBe(31);
  });

  it("puts it on each following day's list, exactly once, until today", () => {
    for (let i = 0; i < 40; i++) {
      const today = addDays("2026-01-09", i);
      const list = tasksOn([cnn], today, today);
      expect(list).toEqual([{ task: cnn, appearance: "carried" }]);
      expect(tasksOn([cnn], addDays(today, 1), today)).toEqual([]);
    }
  });

  it("never changes the original dates or completes the task", () => {
    const before = structuredClone(cnn);
    buildBoard([cnn], "2026-03-01");
    tasksOn([cnn], "2026-03-01", "2026-03-01");
    expect(cnn).toEqual(before);
    expect(cnn.completed_at).toBeNull();
  });

  it("stops on the day it is completed", () => {
    const late = { ...cnn, ...done("2026-01-11") };
    expect(appearanceOn(late, "2026-01-11", "2026-01-15")).toBe("carried");
    expect(appearanceOn(late, "2026-01-12", "2026-01-15")).toBeNull();
    expect(sectionOf(late, "2026-01-15")).toBe("completed");
  });

  it("ends when it is rescheduled", () => {
    const moved = { ...cnn, start_date: "2026-01-20", end_date: "2026-01-20" };
    expect(sectionOf(moved, "2026-01-12")).toBe("todo");
    expect(tasksOn([moved], "2026-01-12", "2026-01-12")).toEqual([]);
  });
});

describe("board", () => {
  it("places every task in exactly one section", () => {
    const today = "2026-01-09";
    const tasks = [
      cnn, makeTask({ start_date: today, end_date: today }), makeTask({ start_date: "2026-02-01", end_date: "2026-02-02" }),
      makeTask({ start_date: today, end_date: today, set_aside: true }), makeTask({ ...done(today), set_aside: true }),
    ];
    const board = buildBoard(tasks, today);
    expect([board.today.length, board.upcoming.length, board.pending.length, board.completed.length]).toEqual([1, 1, 2, 1]);
    expect(new Set(Object.values(board).flat().map((t) => t.id)).size).toBe(tasks.length);
  });

  it("keeps status independent of priority", () => {
    for (const priority of PRIORITIES) {
      expect(sectionOf({ ...cnn, priority }, "2026-01-05")).toBe("todo");
      expect(sectionOf({ ...cnn, priority }, "2026-01-09")).toBe("pending");
      expect(sectionOf({ ...cnn, priority, ...done("2026-01-05") }, "2026-01-09")).toBe("completed");
    }
  });
});

describe("deadlines", () => {
  const task = makeTask({ deadline_date: "2026-01-06", deadline_time: "17:00", end_date: "2026-01-04" });
  it("are separate from being overdue", () => {
    expect(isOverdue(task, "2026-01-05")).toBe(true);
    expect(isDeadlineMissed(task, "2026-01-05", "10:00")).toBe(false);
    expect(isDeadlineMissed(task, "2026-01-06", "16:59")).toBe(false);
    expect(isDeadlineMissed(task, "2026-01-06", "17:00")).toBe(true);
    expect(isDeadlineMissed({ ...task, ...done("2026-01-05") }, "2026-01-09", "10:00")).toBe(false);
  });
});

describe("dragging between days", () => {
  it("keeps the length of the task", () => {
    expect(shiftSchedule(cnn, "2026-01-06", "2026-01-07", "2026-01-05")).toEqual({ start_date: "2026-01-05", end_date: "2026-01-09" });
  });
  it("gives a carried task a single new day", () => {
    expect(shiftSchedule(cnn, "2026-01-10", "2026-01-12", "2026-01-10")).toEqual({ start_date: "2026-01-12", end_date: "2026-01-12" });
  });
});
