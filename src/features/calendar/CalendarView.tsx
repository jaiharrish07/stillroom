"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHead } from "@/components/PageHead";
import { PRIORITY_LABEL, PriorityMark } from "@/components/task/Priority";
import { TaskRow } from "@/components/task/TaskRow";
import { Button, IconButton } from "@/components/ui/Button";
import { Empty } from "@/components/ui/Empty";
import { cx } from "@/lib/cx";
import { layoutWeek, type Bar } from "@/lib/domain/calendar";
import { addMonths, formatDay, friendlyDay, monthGrid, startOfMonth, type Day } from "@/lib/domain/dates";
import { isOverdue, tasksOn } from "@/lib/domain/tasks";
import { PRIORITIES } from "@/lib/domain/types";
import { useClock } from "@/state/clock";
import { openNewTask, openTask } from "@/state/editor";
import { useMedia } from "@/state/media";
import { useRoom } from "@/state/room";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MAX_LANES = 3;

export function CalendarView() {
  const { tasks } = useRoom();
  const { today } = useClock();
  const isPhone = useMedia("(max-width: 767px)");
  const [month, setMonth] = useState<Day>(() => startOfMonth(today));
  const [selected, setSelected] = useState<Day>(today);

  const weeks = useMemo(() => {
    const days = monthGrid(month);
    return Array.from({ length: days.length / 7 }, (_, i) => {
      const week = days.slice(i * 7, i * 7 + 7);
      return { days: week, bars: layoutWeek(tasks, week, today) };
    });
  }, [month, tasks, today]);

  const turn = (amount: number) => {
    const next = addMonths(month, amount);
    setMonth(next);
    setSelected(next === startOfMonth(today) ? today : next);
  };

  const onKey = (event: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!step || !(event.target as HTMLElement).dataset.day) return;
    event.preventDefault();
    const all = weeks.flatMap((w) => w.days);
    const next = all[all.indexOf(selected) + step];
    if (!next) return;
    setSelected(next);
    event.currentTarget.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus();
  };

  return (
    <>
      <PageHead title="Calendar" />
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-3 py-4 md:px-6 md:py-6">
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section className="sheet grain p-2 pb-3 md:p-4" aria-label={formatDay(month, { month: "long", year: "numeric" })}>
            <div className="mb-2 flex items-center gap-1">
              <h2 className="mr-auto pl-2 text-xl font-bold md:text-2xl" aria-live="polite">{formatDay(month, { month: "long", year: "numeric" })}</h2>
              <Button variant="quiet" onClick={() => { setMonth(startOfMonth(today)); setSelected(today); }}>Today</Button>
              <IconButton icon={ChevronLeft} label="Previous month" onClick={() => turn(-1)} />
              <IconButton icon={ChevronRight} label="Next month" onClick={() => turn(1)} />
            </div>
            <div className="grid grid-cols-7" aria-hidden>
              {WEEKDAYS.map((name) => <span key={name} className="py-1 text-center font-hand text-lg leading-none font-bold">{name.slice(0, 3)}</span>)}
            </div>
            <div className="overflow-hidden rounded-xl border border-line" onKeyDown={onKey}>
              {weeks.map(({ days, bars }) => (
                <div key={days[0]} className="relative grid grid-cols-7 border-line not-last:border-b">
                  {days.map((day, column) => {
                    const here = bars.filter((b) => b.column <= column && column < b.column + b.span);
                    return (
                      <DayCell
                        key={day} day={day} bars={here} compact={isPhone} column={column}
                        isToday={day === today} isSelected={day === selected} outside={day.slice(0, 7) !== month.slice(0, 7)}
                        onSelect={() => setSelected(day)}
                      />
                    );
                  })}
                  {!isPhone && (
                    <div className="pointer-events-none absolute inset-x-0 top-9 grid auto-rows-[24px] grid-cols-7">
                      {bars.filter((b) => b.lane < MAX_LANES).map((bar) => <TaskBar key={`${bar.task.id}${bar.column}`} bar={bar} today={today} />)}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <Legend />
          </section>
          <DayPanel day={selected} />
        </div>
      </main>
    </>
  );
}

function DayCell({ day, bars, column, compact, isToday, isSelected, outside, onSelect }: {
  day: Day; bars: Bar[]; column: number; compact: boolean; isToday: boolean; isSelected: boolean; outside: boolean; onSelect: () => void;
}) {
  const hidden = bars.filter((b) => b.lane >= MAX_LANES).length;
  const label = `${formatDay(day, { weekday: "long", day: "numeric", month: "long" })}, ${bars.length === 0 ? "no tasks" : `${bars.length} task${bars.length === 1 ? "" : "s"}`}`;
  return (
    <div className={cx("group relative border-line", column < 6 && "border-r", compact ? "h-14" : "h-32", outside && "bg-paper-dim/70")}>
      <button
        type="button" data-day={day} aria-label={label} aria-pressed={isSelected} aria-current={isToday ? "date" : undefined}
        tabIndex={isSelected ? 0 : -1} onClick={onSelect} onDoubleClick={() => openNewTask(day)}
        className={cx("absolute inset-0 flex flex-col p-1 transition focus-visible:-outline-offset-2", compact ? "items-center" : "items-start", isSelected ? "bg-plum-soft/70" : "hover:bg-ink/4")}
      >
        <span className={cx("grid size-7 place-items-center rounded-full text-sm font-semibold tabular-nums", isToday && "bg-plum font-bold text-on-plum", outside && !isToday && "text-ink-soft")}>
          {Number(day.slice(8))}
        </span>
        {compact && bars.length > 0 && (
          <span className="mt-0.5 flex gap-0.5">
            {bars.slice(0, 4).map((b) => <PriorityMark key={b.task.id} priority={b.task.priority} size={9} className={b.task.completed_at ? "opacity-40" : undefined} />)}
          </span>
        )}
        {!compact && hidden > 0 && <span className="absolute bottom-1 left-2 text-xs font-semibold text-ink-soft">+{hidden} more</span>}
      </button>
      {!compact && (
        <button
          type="button" aria-label={`Add a task on ${formatDay(day, { day: "numeric", month: "long" })}`} tabIndex={-1}
          onClick={() => { onSelect(); openNewTask(day); }}
          className="absolute top-1 right-1 grid size-7 place-items-center rounded-lg opacity-0 transition group-hover:opacity-80 hover:bg-ink/10 focus-visible:opacity-100"
        >
          <Plus size={16} aria-hidden />
        </button>
      )}
    </div>
  );
}

function TaskBar({ bar, today }: { bar: Bar; today: Day }) {
  const { task } = bar;
  const done = task.completed_at !== null;
  const late = isOverdue(task, today);
  return (
    <button
      type="button" tabIndex={-1} onClick={() => openTask(task.id)}
      title={`${task.title} (${PRIORITY_LABEL[task.priority]}${done ? ", completed" : late ? ", overdue" : ""})`}
      className={cx(
        "pointer-events-auto mx-0.5 mb-0.5 flex min-w-0 items-center gap-1 border px-1.5 text-left text-[0.8125rem] font-semibold transition hover:brightness-95",
        bar.startsHere ? "rounded-l-md" : "-ml-px border-l-0", bar.endsHere ? "rounded-r-md" : "-mr-px border-r-0",
        done && "opacity-60", late && "border-dashed",
      )}
      style={{
        gridColumn: `${bar.column + 1} / span ${bar.span}`, gridRow: bar.lane + 1,
        background: done ? "transparent" : `var(--${task.priority}-wash)`,
        borderColor: late ? "var(--danger)" : `var(--${task.priority})`,
      }}
    >
      {late ? <strong className="text-danger" aria-hidden>!</strong> : <PriorityMark priority={task.priority} size={9} />}
      <span className={cx("truncate", done && "line-through")}>{task.title}</span>
    </button>
  );
}

function Legend() {
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 px-2 text-sm text-ink-soft">
      {PRIORITIES.map((p) => <span key={p} className="inline-flex items-center gap-1.5"><PriorityMark priority={p} />{PRIORITY_LABEL[p]}</span>)}
      <span className="hidden items-center gap-1.5 md:inline-flex"><span className="h-3.5 w-6 rounded border border-dashed border-danger" />Overdue</span>
      <span className="hidden line-through md:inline">Completed</span>
    </div>
  );
}

function DayPanel({ day }: { day: Day }) {
  const { tasks } = useRoom();
  const { today } = useClock();
  const items = tasksOn(tasks, day, today);
  return (
    <section className="sheet grain p-4 lg:sticky lg:top-20" aria-label="Selected day">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{friendlyDay(day, today)}<span className="block font-hand text-lg leading-tight">{formatDay(day, { weekday: "long", day: "numeric", month: "long" })}</span></h2>
        <Button variant="solid" onClick={() => openNewTask(day)}><Plus size={18} aria-hidden /> Add</Button>
      </div>
      <div className="mt-3 divide-y divide-line">
        {items.length === 0 && <Empty title="Nothing on this day" />}
        {items.map((item) => <TaskRow key={item.task.id} item={item} day={day} />)}
      </div>
    </section>
  );
}
