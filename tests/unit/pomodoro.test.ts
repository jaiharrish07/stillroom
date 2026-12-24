import { describe, expect, it } from "vitest";
import { elapsed, finishedAt, formatClock, isFinished, newTimer, nextPhase, pause, remaining, start } from "@/lib/domain/pomodoro";

const settings = { focus_minutes: 25, short_break_minutes: 5, long_break_minutes: 15, long_break_every: 4 };
const min = 60_000;

describe("pomodoro", () => {
  it("counts only running time", () => {
    let t = start(newTimer("focus", settings), 0);
    t = pause(t, 10 * min);
    expect(remaining(t, 60 * min)).toBe(15 * min);
    t = start(t, 60 * min);
    expect(elapsed(t, 65 * min)).toBe(15 * min);
    expect(isFinished(t, 74 * min)).toBe(false);
    expect(isFinished(t, 75 * min)).toBe(true);
  });
  it("knows when it really ended after the device was asleep", () => {
    const t = start(newTimer("focus", settings), 0);
    expect(elapsed(t, 500 * min)).toBe(25 * min);
    expect(finishedAt(t, 500 * min)).toBe(25 * min);
  });
  it("never finishes before it starts", () => expect(isFinished(newTimer("focus", settings), 1e12)).toBe(false));
  it("gives a long break after four finished rounds, then resets", () => {
    let t = newTimer("focus", settings);
    const phases: string[] = [];
    for (let i = 0; i < 9; i++) { phases.push(t.phase); t = nextPhase(t, settings, true); }
    expect(phases).toEqual(["focus", "short_break", "focus", "short_break", "focus", "short_break", "focus", "long_break", "focus"]);
    expect(t.rounds).toBe(1);
  });
  it("does not count skipped rounds", () => expect(nextPhase(newTimer("focus", settings, 3), settings, false)).toMatchObject({ phase: "short_break", rounds: 3 }));
  it("formats the clock", () => { expect(formatClock(25 * min)).toBe("25:00"); expect(formatClock(59_001)).toBe("01:00"); expect(formatClock(0)).toBe("00:00"); });
});
