/**
 * Calendar-day helpers. A day is a plain "YYYY-MM-DD" string in the user's local time.
 * Arithmetic goes through whole day numbers, so daylight-saving changes cannot shift a date.
 */
export type Day = string;

const MS_PER_DAY = 86_400_000;

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** The local calendar day of a moment. */
export function dayOf(date: Date): Day {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return fromDayNumber(toDayNumber(value)) === value;
}

function toDayNumber(day: Day): number {
  const [y, m, d] = day.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

function fromDayNumber(n: number): Day {
  const date = new Date(n * MS_PER_DAY);
  if (Number.isNaN(date.getTime())) return "";
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export const addDays = (day: Day, amount: number): Day => fromDayNumber(toDayNumber(day) + amount);

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export const daysBetween = (from: Day, to: Day): number => toDayNumber(to) - toDayNumber(from);

export const minDay = (a: Day, b: Day): Day => (a < b ? a : b);

/** 0 = Monday … 6 = Sunday. Day number 0 (1 Jan 1970) was a Thursday. */
export const weekdayIndex = (day: Day): number => (((toDayNumber(day) + 3) % 7) + 7) % 7;

export const startOfWeek = (day: Day): Day => addDays(day, -weekdayIndex(day));

export function weekDays(anyDay: Day): Day[] {
  const monday = startOfWeek(anyDay);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export const startOfMonth = (day: Day): Day => `${day.slice(0, 7)}-01`;

/** Moves to the first of the month `amount` months away. */
export function addMonths(day: Day, amount: number): Day {
  const [y, m] = day.split("-").map(Number);
  const index = y * 12 + (m - 1) + amount;
  return `${pad(Math.floor(index / 12), 4)}-${pad((index % 12) + 1)}-01`;
}

/** Whole Monday-to-Sunday weeks covering the month. */
export function monthGrid(anyDay: Day): Day[] {
  const first = startOfWeek(startOfMonth(anyDay));
  const last = addDays(startOfWeek(addDays(addMonths(anyDay, 1), -1)), 6);
  return Array.from({ length: daysBetween(first, last) + 1 }, (_, i) => addDays(first, i));
}

/** Milliseconds until the local calendar day changes. */
export function msUntilTomorrow(now: Date): number {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return midnight.getTime() - now.getTime();
}

/** Formats a day without any time-zone conversion. */
export function formatDay(day: Day, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(
    new Date(toDayNumber(day) * MS_PER_DAY),
  );
}

export const shortDay = (day: Day): string => formatDay(day, { day: "numeric", month: "short" });

/** "Today", "Tomorrow", "Yesterday", or a short date. */
export function friendlyDay(day: Day, today: Day): string {
  const diff = daysBetween(today, day);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  return formatDay(day, { weekday: "short", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

export function friendlyRange(start: Day, end: Day, today: Day): string {
  if (start === end) return friendlyDay(start, today);
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  return `${sameMonth ? Number(start.slice(8)) : shortDay(start)} – ${shortDay(end)}`;
}

/** "14:30" → "2:30 pm" */
export function friendlyTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${pad(m)}` : ""} ${h < 12 ? "am" : "pm"}`;
}
