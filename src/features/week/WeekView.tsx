"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Draggable, DragArea, DropArea } from "@/components/dnd";
import { PageHead } from "@/components/PageHead";
import { TaskRow } from "@/components/task/TaskRow";
import { Button, IconButton } from "@/components/ui/Button";
import { QuickAdd } from "@/features/desk/QuickAdd";
import { cx } from "@/lib/cx";
import { addDays, formatDay, friendlyRange, startOfWeek, weekDays, weekdayIndex, type Day } from "@/lib/domain/dates";
import { appearanceOn, dayProgress, shiftSchedule, tasksOn, type DayTask, type Progress } from "@/lib/domain/tasks";
import { useClock } from "@/state/clock";
import { openNewTask } from "@/state/editor";
import { useMedia } from "@/state/media";
import { useRoom } from "@/state/room";
import { toastError } from "@/state/toasts";

export function WeekView() {
  const { today } = useClock();
  const [selected, setSelected] = useState<Day>(today);
  const wide = useMedia("(min-width: 1100px)");
  const days = weekDays(selected);
  const thisWeek = startOfWeek(today) === days[0];

  return (
    <>
      <PageHead title="Week" note={friendlyRange(days[0], days[6], today)} />
      <main className="mx-auto flex w-full max-w-[1560px] flex-1 flex-col px-3 py-4 md:px-6 md:py-6">
        <div className="mb-3 flex items-center gap-1">
          <IconButton icon={ChevronLeft} label="Previous week" onClick={() => setSelected(addDays(days[0], -7))} />
          <IconButton icon={ChevronRight} label="Next week" onClick={() => setSelected(addDays(days[0], 7))} />
          <Button variant={thisWeek && (wide || selected === today) ? "quiet" : "outline"} onClick={() => setSelected(today)}>Today</Button>
          <Button variant="solid" className="ml-auto" onClick={() => openNewTask(wide ? (thisWeek ? today : days[0]) : selected)}><Plus size={18} aria-hidden /> Add task</Button>
        </div>
        {wide ? <WeekSpread days={days} /> : <DayPager days={days} selected={selected} onSelect={setSelected} />}
      </main>
    </>
  );
}

/** Laptop: an open planner. Drag a task to another day to move it. */
function WeekSpread({ days }: { days: Day[] }) {
  const { tasks, repo } = useRoom();
  const { today } = useClock();
  // A multi-day task appears in several columns, so a drag id names the day as well.
  const parse = (id: string) => ({ day: id.slice(0, 10), task: tasks.find((t) => t.id === id.slice(11)) });
  return (
    <DragArea
      overlay={(id) => {
        const { day, task } = parse(id);
        const appearance = task && appearanceOn(task, day, today);
        return appearance && <TaskRow item={{ task, appearance }} day={day} lifted />;
      }}
      onDrop={(id, target) => {
        const { day, task } = parse(id);
        if (task && day !== target) void repo.reschedule(task.id, shiftSchedule(task, day, target, today)).catch(toastError);
      }}
      describe={(id) => (id.length === 10 ? formatDay(id, { weekday: "long", day: "numeric", month: "long" }) : parse(id).task?.title ?? "")}
    >
      <div className="sheet grain grid flex-1 grid-cols-7 overflow-hidden">
        {days.map((day) => (
          <DropArea
            key={day} id={day} aria-label={formatDay(day, { weekday: "long", day: "numeric", month: "long" })}
            className={cx("flex min-h-[26rem] min-w-0 flex-col border-line px-2 pb-4 not-last:border-r", day === today && "bg-plum-soft/45")}
            overClassName="outline-3 -outline-offset-3 outline-dashed outline-plum"
          >
            <DayHeading day={day} />
            <DayList day={day} draggable />
          </DropArea>
        ))}
      </div>
    </DragArea>
  );
}

function DayHeading({ day }: { day: Day }) {
  const { tasks } = useRoom();
  const { today } = useClock();
  const progress = dayProgress(tasksOn(tasks, day, today));
  return (
    <header className="px-1 pt-3 pb-2">
      <h2 className="flex items-baseline justify-between gap-1">
        <span className="text-lg font-bold">{formatDay(day, { weekday: "short" })}</span>
        <span className={cx("font-hand text-2xl leading-none font-bold", day === today && "rounded-full bg-plum px-2 text-on-plum")}>{Number(day.slice(8))}</span>
      </h2>
      <ProgressLine progress={progress} />
    </header>
  );
}

function ProgressLine({ progress: { done, total } }: { progress: Progress }) {
  return (
    <div className="mt-1.5">
      <div className="h-1.5 overflow-hidden rounded-full bg-ink/10">
        <div className="h-full origin-left rounded-full bg-sage-deep transition-transform duration-500" style={{ transform: `scaleX(${total ? done / total : 0})` }} />
      </div>
      <p className="mt-1 text-xs font-medium text-ink-soft">{total ? `${done} of ${total} done` : "Free"}</p>
    </div>
  );
}

function DayList({ day, draggable }: { day: Day; draggable?: boolean }) {
  const { tasks } = useRoom();
  const { today } = useClock();
  const items = tasksOn(tasks, day, today);
  const planned = items.filter((i) => i.appearance === "scheduled");
  const carried = items.filter((i) => i.appearance === "carried");
  const row = (item: DayTask) => (
    <Draggable key={item.task.id} id={`${day}:${item.task.id}`} disabled={!draggable || item.task.completed_at !== null}>
      {(drag) => <TaskRow item={item} day={day} drag={drag} />}
    </Draggable>
  );
  return (
    <>
      {carried.length > 0 && (
        <div className="mb-2 rounded-xl bg-kraft/30 px-1 pt-1.5 pb-0.5">
          <h3 className="px-1.5 font-hand text-lg leading-none font-bold">Carried over</h3>
          {carried.map(row)}
        </div>
      )}
      <div className="mb-2">{planned.map(row)}</div>
      <QuickAdd day={day} placeholder="Add a task" className="flex-none" />
    </>
  );
}

/** Phone and tablet: one day per page, with a strip of days to jump between. */
function DayPager({ days, selected, onSelect }: { days: Day[]; selected: Day; onSelect: (day: Day) => void }) {
  const { tasks } = useRoom();
  const { today } = useClock();
  const scroller = useRef<HTMLDivElement>(null);
  const index = weekdayIndex(selected);
  /** The page last settled on, by a swipe or by us. */
  const settled = useRef(-1);
  /** Set while we scroll to a chosen day, so pages passed on the way aren't selected. */
  const heading = useRef<number | null>(null);

  useEffect(() => {
    const el = scroller.current;
    if (!el || settled.current === index) return;
    const first = settled.current === -1;
    settled.current = index;
    heading.current = first ? null : index;
    el.scrollTo({ left: index * el.clientWidth, behavior: first ? "instant" : "smooth" });
  }, [index]);

  return (
    <>
      <div className="mb-3 grid grid-cols-7 gap-1" role="group" aria-label="Days">
        {days.map((day) => {
          const { done, total } = dayProgress(tasksOn(tasks, day, today));
          return (
            <button
              key={day} type="button" aria-pressed={day === selected} onClick={() => onSelect(day)}
              aria-label={`${formatDay(day, { weekday: "long", day: "numeric", month: "long" })}, ${done} of ${total} done`}
              className={cx("flex min-h-16 flex-col items-center justify-center rounded-xl text-sm font-semibold transition",
                day === selected ? "bg-ink text-paper shadow-paper" : day === today ? "bg-plum-soft" : "bg-paper")}
            >
              <span className="text-xs">{formatDay(day, { weekday: "short" })}</span>
              <span className="text-lg leading-tight tabular-nums">{Number(day.slice(8))}</span>
              <span className="mt-0.5 h-1 w-6 overflow-hidden rounded-full bg-current/25"><span className="block h-full bg-current" style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></span>
            </button>
          );
        })}
      </div>
      <div
        ref={scroller} className="swipe -mx-3 flex-1 md:-mx-6"
        onTouchStart={() => { heading.current = null; }}
        onScroll={(e) => {
          const page = e.currentTarget.scrollLeft / e.currentTarget.clientWidth;
          const nearest = Math.round(page);
          if (Math.abs(page - nearest) > 0.05) return;
          if (heading.current === nearest) heading.current = null;
          else if (heading.current === null && nearest !== settled.current) {
            settled.current = nearest;
            onSelect(days[nearest]);
          }
        }}
      >
        {days.map((day) => (
          <section key={day} inert={day !== selected} aria-label={formatDay(day, { weekday: "long" })} className="px-3 pb-6 md:px-6">
            <div className="sheet grain min-h-72 p-4">
              <h2 className="text-xl font-bold">{formatDay(day, { weekday: "long" })} <span className="font-hand">{formatDay(day, { day: "numeric", month: "long" })}</span></h2>
              <ProgressLine progress={dayProgress(tasksOn(tasks, day, today))} />
              <div className="mt-3"><DayList day={day} /></div>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
