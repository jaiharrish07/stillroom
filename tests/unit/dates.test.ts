import { afterEach, describe, expect, it } from "vitest";
import {
  addDays, addMonths, dayOf, daysBetween, friendlyDay, friendlyRange, friendlyTime, isDay, monthGrid,
  msUntilTomorrow, startOfWeek, weekDays, weekdayIndex,
} from "@/lib/domain/dates";

const originalTz = process.env.TZ;
afterEach(() => { process.env.TZ = originalTz; });

describe("calendar days", () => {
  it("uses the local day, not the UTC day", () => {
    // 20:00 UTC on the 4th is already 01:30 on the 5th in India.
    expect(dayOf(new Date("2026-01-04T20:00:00Z"))).toBe("2026-01-05");
    process.env.TZ = "America/Los_Angeles";
    expect(dayOf(new Date("2026-01-05T07:00:00Z"))).toBe("2026-01-04");
  });

  it("crosses months, years and leap days", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-01-04", "2026-01-08")).toBe(4);
    expect(daysBetween("2026-01-08", "2026-01-04")).toBe(-4);
  });

  it("rejects impossible dates", () => {
    expect(isDay("2026-02-29")).toBe(false);
    expect(isDay("2028-02-29")).toBe(true);
    expect(isDay("2026-13-01")).toBe(false);
    expect(isDay("4 Jan")).toBe(false);
  });

  it("starts weeks on Monday", () => {
    expect(weekdayIndex("2026-01-05")).toBe(0);
    expect(weekdayIndex("2026-01-04")).toBe(6);
    expect(startOfWeek("2026-01-04")).toBe("2025-12-29");
    expect(weekDays("2026-01-07")).toEqual(
      ["2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08", "2026-01-09", "2026-01-10", "2026-01-11"]);
    expect(weekdayIndex("1969-12-29")).toBe(0);
  });

  it("builds month grids of whole weeks", () => {
    for (let m = 0; m < 24; m++) {
      const month = addMonths("2026-01-15", m);
      const grid = monthGrid(month);
      expect(grid.length % 7).toBe(0);
      expect(weekdayIndex(grid[0])).toBe(0);
      expect(grid).toContain(month);
      expect(grid).toContain(addDays(addMonths(month, 1), -1));
    }
    expect(addMonths("2026-01-31", -1)).toBe("2025-12-01");
    expect(addMonths("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("finds midnight on days that are 23 or 25 hours long", () => {
    process.env.TZ = "America/New_York";
    const hours = (local: Date) => msUntilTomorrow(local) / 3_600_000;
    expect(hours(new Date(2026, 2, 8, 0, 0))).toBe(23);
    expect(hours(new Date(2026, 10, 1, 0, 0))).toBe(25);
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(addDays("2026-11-01", 1)).toBe("2026-11-02");
  });

  it("formats for people", () => {
    expect(friendlyDay("2026-01-05", "2026-01-04")).toBe("Tomorrow");
    expect(friendlyDay("2026-01-03", "2026-01-04")).toBe("Yesterday");
    expect(friendlyRange("2026-01-04", "2026-01-08", "2026-01-01")).toBe("4 – 8 Jan");
    expect(friendlyRange("2026-01-30", "2026-02-02", "2026-01-01")).toBe("30 Jan – 2 Feb");
    expect(friendlyTime("00:05")).toBe("12:05 am");
    expect(friendlyTime("12:00")).toBe("12 pm");
    expect(friendlyTime("14:30")).toBe("2:30 pm");
  });
});
