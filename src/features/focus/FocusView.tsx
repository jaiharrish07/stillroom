"use client";

import { ArrowLeft, Check, CloudRain, Minus, Pause, Play, Plus, RotateCcw, SkipForward } from "lucide-react";
import { useEffect, useState } from "react";
import { TickButton } from "@/components/task/TickButton";
import { useTaskActions } from "@/components/task/useTaskActions";
import { cx } from "@/lib/cx";
import { startOfWeek } from "@/lib/domain/dates";
import { formatClock, type Phase } from "@/lib/domain/pomodoro";
import { focusSecondsByDay, formatDuration, sumBetween } from "@/lib/domain/stats";
import { compareTasks, isCompleted, sectionOf } from "@/lib/domain/tasks";
import { AMBIENCES, type Ambience as AmbienceKind, type Preferences } from "@/lib/domain/types";
import { startRain, stopRain } from "@/lib/sound";
import { useClock } from "@/state/clock";
import { useRoom, useTask } from "@/state/room";
import { useRemaining, useTimer, useTimerControls } from "@/state/timer";
import { toastError } from "@/state/toasts";
import { goTo } from "@/state/view";
import { Ambience } from "./Ambience";
import { Candle } from "./Candle";

const PHASE: Record<Phase, { name: string; hint: string }> = {
  focus: { name: "Focus", hint: "One thing at a time." },
  short_break: { name: "Short break", hint: "Stand up, breathe, rest your eyes." },
  long_break: { name: "Long break", hint: "You've earned a proper rest. Leave the desk for a while." },
};

const AMBIENCE_LABEL: Record<AmbienceKind, string> = { none: "Still", rain: "Rain", fireflies: "Fireflies", snow: "Snow" };

const control = "grid size-12 place-items-center rounded-full border border-[#f1e8df]/30 transition hover:bg-[#f1e8df]/12 focus-visible:outline-[#f8d79a]";

/** The lights go down. Always dark, whichever theme is on. */
export function FocusView() {
  const { preferences, sessions, repo } = useRoom();
  const { today } = useClock();
  const state = useTimer();
  const left = useRemaining();
  const timer = useTimerControls();
  const [adjusting, setAdjusting] = useState(false);
  const [sound, setSound] = useState(false);

  useEffect(() => {
    if (sound) startRain(); else stopRain();
    return stopRain;
  }, [sound]);

  if (!state) return null;
  const { phase, durationMs, runningSince, startedAt, rounds } = state.timer;
  const running = runningSince !== null;
  const seconds = focusSecondsByDay(sessions);
  const finishedToday = sessions.filter((s) => s.local_date === today && s.finished).length;
  const setAmbience = (ambience: AmbienceKind) => void repo.updatePreferences({ ambience }).catch(toastError);

  return (
    <div data-theme="dark" className="relative isolate flex min-h-dvh flex-col bg-[#1f1b2a] text-[#f1e8df]" style={{ backgroundImage: "radial-gradient(ellipse 70% 60% at 50% 42%, #4a3a4a 0%, #2d2536 48%, #1f1b2a 100%)" }}>
      <Ambience kind={preferences.ambience} />
      <header className="relative flex items-center justify-between p-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:p-5">
        <button type="button" onClick={() => goTo("desk")} className="flex min-h-11 items-center gap-2 rounded-xl px-3 font-semibold hover:bg-[#f1e8df]/10 focus-visible:outline-[#f8d79a]"><ArrowLeft size={19} aria-hidden />Desk</button>
        <div className="flex items-center gap-1">
          <button type="button" aria-pressed={sound} onClick={() => setSound(!sound)} className={cx("flex min-h-11 items-center gap-2 rounded-xl px-3 font-semibold hover:bg-[#f1e8df]/10 focus-visible:outline-[#f8d79a]", sound && "bg-[#f1e8df]/15")}><CloudRain size={19} aria-hidden /><span className="sr-only sm:not-sr-only">Rain sound</span></button>
          <button type="button" aria-expanded={adjusting} onClick={() => setAdjusting(!adjusting)} className="min-h-11 rounded-xl px-3 font-semibold hover:bg-[#f1e8df]/10 focus-visible:outline-[#f8d79a]">Adjust</button>
        </div>
      </header>

      <main className="relative flex flex-1 flex-col items-center justify-center gap-5 px-4 pb-8">
        <h1 className="sr-only">Focus</h1>
        <FocusTask taskId={state.taskId} onChoose={timer.choose} />

        <div className="flex items-end gap-5 md:gap-9">
          <Candle left={left / durationMs} lit={running} />
          <div className="pb-3">
            <p className="font-hand text-2xl leading-none font-bold">{PHASE[phase].name}</p>
            <p role="timer" aria-label={`${PHASE[phase].name}, ${Math.ceil(left / 60_000)} minutes left`} className="font-display text-7xl leading-tight tabular-nums md:text-8xl">{formatClock(left)}</p>
            <p className="max-w-56 text-sm text-[#cfc2cb]">{PHASE[phase].hint}</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button type="button" className={control} aria-label="Start again" title="Start again" disabled={startedAt === null} onClick={() => void timer.reset().catch(toastError)}><RotateCcw size={19} aria-hidden /></button>
          <button
            type="button" onClick={() => { if (running) timer.pause(); else { askToNotify(); timer.start(); } }}
            className="flex min-h-14 min-w-36 items-center justify-center gap-2 rounded-[20px_24px_19px_25px] bg-[#f3cf97] px-7 text-lg font-bold text-[#33283a] shadow-lift transition hover:brightness-105 focus-visible:outline-[#fff4dd]"
          >
            {running ? <><Pause size={20} aria-hidden />Pause</> : <><Play size={20} aria-hidden />{startedAt === null ? "Begin" : "Resume"}</>}
          </button>
          <button type="button" className={control} aria-label={phase === "focus" ? "Skip to a break" : "End the break"} title={phase === "focus" ? "Skip to a break" : "End the break"} onClick={() => void timer.skip().catch(toastError)}><SkipForward size={19} aria-hidden /></button>
        </div>

        {adjusting ? <Adjust preferences={preferences} onAmbience={setAmbience} /> : (
          <dl className="grid grid-cols-2 gap-x-8 gap-y-3 text-center text-sm text-[#cfc2cb] sm:grid-cols-4">
            <Stat label="sessions today" value={String(finishedToday)} />
            <Stat label="focused today" value={formatDuration(seconds.get(today) ?? 0)} />
            <Stat label="this week" value={formatDuration(sumBetween(seconds, startOfWeek(today), today))} />
            <Stat label="until a long break" value={String(Math.max(0, preferences.long_break_every - rounds))} />
          </dl>
        )}
      </main>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="flex flex-col-reverse"><dt>{label}</dt><dd className="font-display text-xl text-[#f1e8df]">{value}</dd></div>;
}

/** The single task under the lamp, or a way to choose one. */
function FocusTask({ taskId, onChoose }: { taskId: string | null; onChoose: (id: string | null) => void }) {
  const { tasks, subtasks, repo } = useRoom();
  const { today } = useClock();
  const { complete } = useTaskActions();
  const task = useTask(taskId);
  const [choosing, setChoosing] = useState(false);
  const steps = (task && subtasks.get(task.id)) ?? [];
  const open = tasks.filter((t) => !isCompleted(t));
  const now = open.filter((t) => t.start_date <= today).sort((a, b) => Number(sectionOf(a, today) !== "todo") - Number(sectionOf(b, today) !== "todo") || compareTasks(a, b));
  const later = open.filter((t) => t.start_date > today).sort((a, b) => a.start_date.localeCompare(b.start_date));

  if (!task || choosing) {
    return (
      <div className="w-full max-w-md text-center">
        <label htmlFor="focus-task" className="font-hand text-2xl font-bold">What are you working on?</label>
        <select
          id="focus-task" className="field mt-2" value={task?.id ?? ""}
          onChange={(e) => { onChoose(e.target.value || null); setChoosing(false); }}
        >
          <option value="">Just focus, no task</option>
          {now.length > 0 && <optgroup label="Today">{now.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</optgroup>}
          {later.length > 0 && <optgroup label="Coming up">{later.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</optgroup>}
        </select>
      </div>
    );
  }
  const done = isCompleted(task);
  return (
    <div className="sheet grain w-full max-w-md p-5" style={{ borderTop: `5px solid var(--${task.priority})` }}>
      <div className="flex items-start gap-3">
        <TickButton task={task} size={30} className="mt-0.5" />
        <h2 className={cx("min-w-0 flex-1 text-2xl font-bold break-words text-ink", done && "line-through decoration-2")}>{task.title}</h2>
      </div>
      {steps.length > 0 && (
        <ul className="mt-3 max-h-40 overflow-y-auto text-ink">
          {steps.map((step) => (
            <li key={step.id}>
              <label className={cx("flex min-h-10 cursor-pointer items-center gap-3", step.done && "text-ink-soft line-through")}>
                <input type="checkbox" className="size-5 shrink-0 accent-plum" checked={step.done} onChange={(e) => void repo.updateSubtask(step.id, { done: e.target.checked }).catch(toastError)} />
                {step.title}
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex justify-between text-sm font-semibold text-ink">
        <button type="button" className="min-h-10 underline underline-offset-4" onClick={() => setChoosing(true)}>Change task</button>
        {!done && <button type="button" className="flex min-h-10 items-center gap-1.5" onClick={() => void complete(task)}><Check size={16} aria-hidden />Mark as done</button>}
      </div>
    </div>
  );
}

function Adjust({ preferences, onAmbience }: { preferences: Preferences; onAmbience: (kind: AmbienceKind) => void }) {
  return (
    <section aria-label="Adjust" className="w-full max-w-md rounded-2xl bg-[#1f1b2a]/85 p-4">
      <TimerLengths preferences={preferences} />
      <div className="mt-3 flex items-center justify-between gap-2">
        <span id="ambience" className="font-semibold">Ambience</span>
        <div role="group" aria-labelledby="ambience" className="flex">
          {AMBIENCES.map((kind) => (
            <button key={kind} type="button" aria-pressed={preferences.ambience === kind} onClick={() => onAmbience(kind)} className={cx("min-h-10 rounded-lg px-2.5 text-sm font-semibold", preferences.ambience === kind ? "bg-ink/20" : "text-ink-soft")}>{AMBIENCE_LABEL[kind]}</button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-sm text-ink-soft">New lengths apply to the next session you begin.</p>
    </section>
  );
}

const LENGTHS = [
  { key: "focus_minutes", label: "Focus", step: 5, min: 5, max: 180, unit: "min" },
  { key: "short_break_minutes", label: "Short break", step: 1, min: 1, max: 60, unit: "min" },
  { key: "long_break_minutes", label: "Long break", step: 5, min: 5, max: 120, unit: "min" },
  { key: "long_break_every", label: "Long break after", step: 1, min: 2, max: 12, unit: "rounds" },
] as const;

export function TimerLengths({ preferences }: { preferences: Preferences }) {
  const { repo } = useRoom();
  return (
    <div>
      {LENGTHS.map(({ key, label, step, min, max, unit }) => {
        const value = preferences[key];
        const set = (next: number) => void repo.updatePreferences({ [key]: Math.min(max, Math.max(min, next)) }).catch(toastError);
        return (
          <div key={key} className="flex items-center justify-between py-0.5" role="group" aria-label={label}>
            <span className="font-semibold">{label}</span>
            <span className="flex items-center">
              <button type="button" aria-label={`Less: ${label}`} disabled={value <= min} onClick={() => set(value - step)} className="grid size-11 place-items-center rounded-xl hover:bg-ink/10 disabled:opacity-35"><Minus size={17} aria-hidden /></button>
              <output className="w-20 text-center tabular-nums">{value} {unit}</output>
              <button type="button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => set(value + step)} className="grid size-11 place-items-center rounded-xl hover:bg-ink/10 disabled:opacity-35"><Plus size={17} aria-hidden /></button>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Asked at the moment it's useful: when a timer starts. Never asked twice. */
function askToNotify() {
  if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
}
