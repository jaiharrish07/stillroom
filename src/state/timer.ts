"use client";

import { useEffect, useState } from "react";
import * as pomodoro from "@/lib/domain/pomodoro";
import type { Preferences } from "@/lib/domain/types";
import { ringChime } from "@/lib/sound";
import { useRoom } from "./room";
import { createStore } from "./store";
import { toast } from "./toasts";

/** Shorter unfinished focus isn't worth keeping in the history. */
const MIN_RECORDED_MS = 60_000;

interface TimerState {
  timer: pomodoro.Timer;
  /** Becomes the session's id, so the same finish is never recorded twice. */
  sessionId: string;
  taskId: string | null;
}

const store = createStore<TimerState | null>(null);
export const useTimer = store.use;

// The running timer belongs to this device, so it stays in localStorage rather than syncing.
const keyFor = (userId: string) => `stillroom:timer:${userId}`;

function load(userId: string): TimerState | null {
  try {
    const value = JSON.parse(localStorage.getItem(keyFor(userId)) ?? "null") as TimerState | null;
    return typeof value?.timer?.durationMs === "number" && typeof value.sessionId === "string" ? value : null;
  } catch {
    return null;
  }
}

const fresh = (timer: pomodoro.Timer, taskId: string | null): TimerState => ({ timer, taskId, sessionId: crypto.randomUUID() });

function save(userId: string, state: TimerState): void {
  localStorage.setItem(keyFor(userId), JSON.stringify(state));
  store.set(state);
}

export function useTimerControls() {
  const { db, repo, tasks, preferences } = useRoom();
  const userId = db.userId;
  const current = (): TimerState => store.get() ?? fresh(pomodoro.newTimer("focus", preferences), null);

  const record = async (state: TimerState, finished: boolean, now: number) => {
    const { timer } = state;
    if (timer.phase !== "focus" || timer.startedAt === null) return;
    const focusedMs = pomodoro.elapsed(timer, now);
    if (!finished && focusedMs < MIN_RECORDED_MS) return;
    await repo.recordFocus({
      id: state.sessionId, task_id: state.taskId,
      task_title: tasks.find((t) => t.id === state.taskId)?.title ?? "",
      started_at: new Date(timer.startedAt).toISOString(),
      ended_at: new Date(Math.max(timer.startedAt, pomodoro.finishedAt(timer, now))).toISOString(),
      planned_seconds: Math.round(timer.durationMs / 1000), focused_seconds: Math.round(focusedMs / 1000), finished,
    });
  };

  return {
    start: () => {
      const state = current();
      save(userId, { ...state, timer: pomodoro.start(state.timer, Date.now()) });
    },
    pause: () => {
      const state = current();
      save(userId, { ...state, timer: pomodoro.pause(state.timer, Date.now()) });
    },
    /** Moves on early. Focus time so far is kept in the history. */
    skip: async () => {
      const state = current();
      await record(state, false, Date.now());
      save(userId, fresh(pomodoro.nextPhase(state.timer, preferences, false), state.taskId));
    },
    /** Back to the start of a focus round. */
    reset: async () => {
      const state = current();
      await record(state, false, Date.now());
      save(userId, fresh(pomodoro.newTimer("focus", preferences), state.taskId));
    },
    choose: (taskId: string | null) => save(userId, { ...current(), taskId }),
    finish: async () => {
      const state = current();
      const now = Date.now();
      if (!pomodoro.isFinished(state.timer, now)) return;
      let timer = pomodoro.nextPhase(state.timer, preferences, true);
      const wasFocus = state.timer.phase === "focus";
      if (wasFocus && preferences.auto_start_breaks) timer = pomodoro.start(timer, pomodoro.finishedAt(state.timer, now));
      save(userId, fresh(timer, state.taskId));
      await record(state, true, now);
      announce(wasFocus, timer, preferences);
    },
  };
}

function announce(wasFocus: boolean, next: pomodoro.Timer, preferences: Preferences): void {
  const minutes = Math.round(next.durationMs / 60_000);
  const text = wasFocus
    ? `Time to rest. Take ${minutes} minute${minutes === 1 ? "" : "s"}, stretch, look out of the window.`
    : "Break's over. Come back when you're ready.";
  if (preferences.chime) ringChime();
  toast(text);
  if (document.visibilityState === "hidden" && "Notification" in window && Notification.permission === "granted") {
    // Android only allows notifications through the service worker.
    void navigator.serviceWorker?.ready.then((r) => r.showNotification("Stillroom", { body: text, icon: "/icons/icon-192.png", tag: "timer" }));
  }
}

/** Mount once. Watches for the end of a phase on every view, and follows other tabs. */
export function useKeepTimer(): void {
  const { db, preferences } = useRoom();
  const { finish } = useTimerControls();
  const state = useTimer();
  const { focus_minutes, short_break_minutes, long_break_minutes, long_break_every } = preferences;

  useEffect(() => {
    store.set(load(db.userId));
    const onStorage = (e: StorageEvent) => { if (e.key === keyFor(db.userId)) store.set(load(db.userId)); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [db.userId]);

  // A round that hasn't started picks up new lengths straight away.
  useEffect(() => {
    const now = store.get();
    if (now && now.timer.startedAt !== null) return;
    const settings = { focus_minutes, short_break_minutes, long_break_minutes, long_break_every };
    store.set(fresh(pomodoro.newTimer(now?.timer.phase ?? "focus", settings, now?.timer.rounds), now?.taskId ?? null));
  }, [focus_minutes, short_break_minutes, long_break_minutes, long_break_every]);

  const running = state?.timer.runningSince != null;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void finish(), 500);
    return () => clearInterval(timer);
  });
}

/** Milliseconds left, refreshed while running. */
export function useRemaining(): number {
  const state = useTimer();
  const [now, setNow] = useState(0);
  const running = state?.timer.runningSince != null;
  useEffect(() => {
    if (!running) return;
    const update = () => setNow(Date.now());
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [running]);
  if (!state) return 0;
  return pomodoro.remaining(state.timer, Math.max(now, state.timer.runningSince ?? 0));
}
