"use client";

import { Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHead } from "@/components/PageHead";
import { PriorityChip } from "@/components/task/Priority";
import { TickButton } from "@/components/task/TickButton";
import { useTaskActions } from "@/components/task/useTaskActions";
import { Button, IconButton } from "@/components/ui/Button";
import { Empty } from "@/components/ui/Empty";
import { Segmented } from "@/components/ui/Segmented";
import { formatDay, friendlyDay, friendlyRange, shortDay, startOfWeek, type Day } from "@/lib/domain/dates";
import { completionsByDay, dailySeries, focusSecondsByDay, formatDuration, pendingHistory, sumBetween, weeklySeries } from "@/lib/domain/stats";
import { PRIORITIES, type FocusSession, type Priority, type Task } from "@/lib/domain/types";
import { useClock } from "@/state/clock";
import { openTask } from "@/state/editor";
import { useRoom } from "@/state/room";
import { toastError } from "@/state/toasts";
import { BarChart, dayTitle, Heatmap, weekTitle } from "./charts";

type Tab = "overview" | "archive" | "pending" | "focus";
const TABS: { value: Tab; label: string }[] = [
  { value: "overview", label: "Overview" }, { value: "archive", label: "Archive" },
  { value: "pending", label: "Pending" }, { value: "focus", label: "Focus" },
];
const PAGE = 40;

export function HistoryView() {
  const [tab, setTab] = useState<Tab>("overview");
  return (
    <>
      <PageHead title="History" note="look how far you've come" />
      <main className="mx-auto w-full max-w-4xl flex-1 px-3 py-4 md:px-6 md:py-6">
        <Segmented name="history" label="Show" value={tab} options={TABS} onChange={setTab} className="mb-4 flex w-full sm:inline-flex sm:w-auto" />
        {tab === "overview" && <Overview />}
        {tab === "archive" && <Archive />}
        {tab === "pending" && <PendingLog />}
        {tab === "focus" && <FocusLog />}
      </main>
    </>
  );
}

const Sheet = ({ children, label }: { children: React.ReactNode; label: string }) => (
  <section aria-label={label} className="sheet grain p-4 md:p-6">{children}</section>
);

function Overview() {
  const { tasks, sessions } = useRoom();
  const { today } = useClock();
  const [scale, setScale] = useState<"daily" | "weekly">("daily");
  const counts = useMemo(() => completionsByDay(tasks), [tasks]);
  const focus = useMemo(() => focusSecondsByDay(sessions), [sessions]);
  const monday = startOfWeek(today);
  const figures = [
    { label: "completed today", value: String(counts.get(today) ?? 0) },
    { label: "completed this week", value: String(sumBetween(counts, monday, today)) },
    { label: "completed in all", value: String(tasks.filter((t) => t.completed_at).length) },
    { label: "focused this week", value: formatDuration(sumBetween(focus, monday, today)) },
  ];
  return (
    <div className="space-y-4">
      <Sheet label="Summary">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {figures.map(({ label, value }) => <div key={label} className="flex flex-col-reverse"><dt className="text-sm text-ink-soft">{label}</dt><dd className="font-display text-3xl font-bold">{value}</dd></div>)}
        </dl>
      </Sheet>
      <Sheet label="Completed tasks over time">
        <Segmented name="scale" label="Group by" value={scale} options={[{ value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }]} onChange={setScale} className="mb-4" />
        {scale === "daily"
          ? <BarChart buckets={dailySeries(counts, today, 14)} caption="Tasks completed each day" titleFor={dayTitle} labelFor={(d, i) => (i % 2 ? formatDay(d, { day: "numeric" }) : "")} />
          : <BarChart buckets={weeklySeries(counts, today, 12)} caption="Tasks completed each week" titleFor={weekTitle} labelFor={(d, i) => (i % 3 === 2 ? shortDay(d) : "")} />}
      </Sheet>
      <Sheet label="Activity"><Heatmap counts={counts} today={today} /></Sheet>
    </div>
  );
}

function Archive() {
  const { tasks, subtasks } = useRoom();
  const { today } = useClock();
  const { remove } = useTaskActions();
  const [query, setQuery] = useState("");
  const [priority, setPriority] = useState<Priority | "all">("all");
  const [limit, setLimit] = useState(PAGE);

  const found = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const textOf = (t: Task) => [t.title, t.description, ...(subtasks.get(t.id) ?? []).map((s) => s.title)].join(" ").toLowerCase();
    return tasks
      .filter((t) => t.completed_at && (priority === "all" || t.priority === priority))
      .filter((t) => { const text = textOf(t); return words.every((w) => text.includes(w)); })
      .sort((a, b) => b.completed_at!.localeCompare(a.completed_at!));
  }, [tasks, subtasks, query, priority]);

  const byDay = new Map<Day, Task[]>();
  for (const task of found.slice(0, limit)) byDay.set(task.completed_on!, [...(byDay.get(task.completed_on!) ?? []), task]);

  return (
    <Sheet label="Completed tasks">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search size={18} aria-hidden className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-soft" />
          <input type="search" aria-label="Search completed tasks" placeholder="Search titles, notes and steps" className="field pl-10!" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
        </div>
        <select aria-label="Priority" className="field sm:w-44" value={priority} onChange={(e) => { setPriority(e.target.value as Priority | "all"); setLimit(PAGE); }}>
          <option value="all">Any priority</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}
        </select>
      </div>
      <p className="mt-3 text-sm text-ink-soft" role="status">{found.length} completed task{found.length === 1 ? "" : "s"}</p>
      {found.length === 0 && (query || priority !== "all"
        ? <Empty title="Nothing matches">Try fewer words or another priority.</Empty>
        : <Empty title="Your story starts here">Finished tasks are kept in this archive.</Empty>)}
      {[...byDay].map(([day, items]) => (
        <section key={day} className="mt-4">
          <h2 className="font-hand text-xl font-bold">{friendlyDay(day, today)}</h2>
          <ul className="divide-y divide-line">
            {items.map((task) => (
              <li key={task.id} className="relative flex items-center gap-3 py-2">
                <TickButton task={task} size={22} />
                <button type="button" onClick={() => openTask(task.id)} className="min-h-10 min-w-0 flex-1 text-left font-medium break-words hover:underline">{task.title}</button>
                <span className="hidden sm:inline"><PriorityChip priority={task.priority} /></span>
                <IconButton icon={Trash2} size={17} label={`Delete “${task.title}” from history`} onClick={() => void remove(task)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {found.length > limit && <Button className="mt-4 w-full" onClick={() => setLimit(limit + PAGE)}>Show more</Button>}
    </Sheet>
  );
}

const OUTCOME = { open: "Still open", completed: "Completed late", rescheduled: "Rescheduled" };

function PendingLog() {
  const { tasks, events } = useRoom();
  const { today } = useClock();
  const records = pendingHistory(tasks, events, today);
  return (
    <Sheet label="Pending history">
      <p className="text-sm text-ink-soft">Every task that ran past its last day, and what became of it.</p>
      {records.length === 0 && <Empty title="Nothing has slipped" />}
      <ul className="mt-2 divide-y divide-line">
        {records.map((r) => (
          <li key={r.key} className="flex flex-wrap items-baseline gap-x-3 py-3">
            <button type="button" onClick={() => openTask(r.taskId)} className="min-w-0 flex-1 basis-52 text-left font-medium break-words hover:underline">{r.title}</button>
            <span className="text-sm text-ink-soft">due {shortDay(r.dueOn)}, {r.daysLate} day{r.daysLate === 1 ? "" : "s"} over</span>
            <span className={r.outcome === "open" ? "text-sm font-bold text-danger" : "text-sm font-semibold"}>{OUTCOME[r.outcome]}{r.resolvedOn && ` ${shortDay(r.resolvedOn)}`}</span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function FocusLog() {
  const { sessions, repo } = useRoom();
  const { today } = useClock();
  const [limit, setLimit] = useState(PAGE);
  const sorted = [...sessions].sort((a, b) => b.started_at.localeCompare(a.started_at));
  const byDay = new Map<Day, FocusSession[]>();
  for (const s of sorted.slice(0, limit)) byDay.set(s.local_date, [...(byDay.get(s.local_date) ?? []), s]);
  const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const total = sessions.reduce((sum, s) => sum + s.focused_seconds, 0);
  return (
    <Sheet label="Focus sessions">
      {sessions.length === 0
        ? <Empty title="No sessions yet">Light the candle in Focus and your time will be noted here.</Empty>
        : <p className="text-sm text-ink-soft">{formatDuration(total)} of focus since {friendlyRange(sorted[sorted.length - 1].local_date, sorted[sorted.length - 1].local_date, today)}</p>}
      {[...byDay].map(([day, items]) => (
        <section key={day} className="mt-4">
          <h2 className="font-hand text-xl font-bold">{friendlyDay(day, today)} · {formatDuration(items.reduce((sum, s) => sum + s.focused_seconds, 0))}</h2>
          <ul className="divide-y divide-line">
            {items.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-1">
                <span className="w-20 shrink-0 text-sm text-ink-soft tabular-nums">{clock(s.started_at)}</span>
                <span className="min-w-0 flex-1 font-medium break-words">{s.task_title || "Open focus"}</span>
                <span className="text-sm">{formatDuration(s.focused_seconds)}{!s.finished && " (ended early)"}</span>
                <IconButton icon={Trash2} size={17} label={`Delete session at ${clock(s.started_at)}`} onClick={() => void repo.deleteFocusSession(s.id).catch(toastError)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {sessions.length > limit && <Button className="mt-4 w-full" onClick={() => setLimit(limit + PAGE)}>Show more</Button>}
    </Sheet>
  );
}
