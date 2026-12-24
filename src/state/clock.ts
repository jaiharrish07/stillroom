"use client";

import { useEffect } from "react";
import { dayOf, msUntilTomorrow, type Day } from "@/lib/domain/dates";
import { createStore } from "./store";

interface Clock {
  today: Day;
  /** Local "HH:MM". */
  time: string;
}

const read = (): Clock => {
  const now = new Date();
  return { today: dayOf(now), time: now.toTimeString().slice(0, 5) };
};

const clock = createStore<Clock>({ today: "2026-01-01", time: "09:00" });

function refresh() {
  const next = read();
  const current = clock.get();
  if (next.today !== current.today || next.time !== current.time) clock.set(next);
}

export const useClock = clock.use;

/**
 * Keeps the local date and time current. A timer lands just after midnight, and because
 * timers sleep with the device, every return to the app checks again.
 */
export function useKeepClock(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      refresh();
      const now = new Date();
      const toNextMinute = 60_000 - (now.getTime() % 60_000);
      timer = setTimeout(tick, Math.min(toNextMinute, msUntilTomorrow(now)) + 50);
    };
    tick();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
}
