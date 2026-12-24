/**
 * Pomodoro state machine. Time comes from timestamps rather than counted ticks, so the
 * timer stays right when a phone locks, a tab sleeps or the page reloads.
 */
import type { Preferences } from "./types";

export type Phase = "focus" | "short_break" | "long_break";
export type TimerSettings = Pick<
  Preferences,
  "focus_minutes" | "short_break_minutes" | "long_break_minutes" | "long_break_every"
>;

export interface Timer {
  phase: Phase;
  durationMs: number;
  /** Time already run before the last pause. */
  elapsedMs: number;
  /** When it was last started; null while paused. */
  runningSince: number | null;
  /** When this phase was first started; null if it hasn't been. */
  startedAt: number | null;
  /** Focus rounds finished since the last long break. */
  rounds: number;
}

const minutesFor = (phase: Phase, s: TimerSettings) =>
  phase === "focus" ? s.focus_minutes : phase === "short_break" ? s.short_break_minutes : s.long_break_minutes;

export const newTimer = (phase: Phase, settings: TimerSettings, rounds = 0): Timer => ({
  phase, rounds, durationMs: minutesFor(phase, settings) * 60_000, elapsedMs: 0, runningSince: null, startedAt: null,
});

export const elapsed = (t: Timer, now: number): number =>
  Math.min(t.durationMs, t.elapsedMs + (t.runningSince === null ? 0 : Math.max(0, now - t.runningSince)));

export const remaining = (t: Timer, now: number): number => t.durationMs - elapsed(t, now);

export const isFinished = (t: Timer, now: number): boolean => t.startedAt !== null && remaining(t, now) <= 0;

export const start = (t: Timer, now: number): Timer =>
  t.runningSince !== null ? t : { ...t, runningSince: now, startedAt: t.startedAt ?? now };

export const pause = (t: Timer, now: number): Timer => ({ ...t, elapsedMs: elapsed(t, now), runningSince: null });

/** The moment the phase actually ran out, even if we only noticed later. */
export const finishedAt = (t: Timer, now: number): number =>
  t.runningSince === null ? now : Math.min(now, t.runningSince + (t.durationMs - t.elapsedMs));

/** The phase that follows. Only a completed focus phase counts as a round. */
export function nextPhase(t: Timer, settings: TimerSettings, completed: boolean): Timer {
  if (t.phase !== "focus") return newTimer("focus", settings, t.phase === "long_break" ? 0 : t.rounds);
  const rounds = t.rounds + (completed ? 1 : 0);
  const long = completed && rounds >= settings.long_break_every;
  return newTimer(long ? "long_break" : "short_break", settings, rounds);
}

export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
