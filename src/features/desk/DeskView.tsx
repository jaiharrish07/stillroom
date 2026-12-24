"use client";

import { Plus } from "lucide-react";
import { AnimatePresence, LayoutGroup } from "motion/react";
import { useMemo, useRef, useState } from "react";
import { Draggable, DragArea, DropArea } from "@/components/dnd";
import { MobileCorner } from "@/components/Nav";
import { NotesDrawer } from "@/components/notes/NotesDrawer";
import { NotesMargins } from "@/components/notes/NotesMargins";
import { deskHeightFor } from "@/components/notes/place";
import { WindowScene } from "@/components/scene/WindowScene";
import { TaskCard } from "@/components/task/TaskCard";
import { useTaskActions } from "@/components/task/useTaskActions";
import { Button } from "@/components/ui/Button";
import { Empty } from "@/components/ui/Empty";
import { cx } from "@/lib/cx";
import { addDays, formatDay } from "@/lib/domain/dates";
import { buildBoard, dayProgress, sectionOf, tasksOn, type Section } from "@/lib/domain/tasks";
import type { Task } from "@/lib/domain/types";
import { useClock } from "@/state/clock";
import { openNewTask } from "@/state/editor";
import { useMedia } from "@/state/media";
import { useRoom } from "@/state/room";
import { goTo } from "@/state/view";
import { QuickAdd } from "./QuickAdd";

const NAMES: Record<Section, string> = { todo: "To Do", pending: "Pending", completed: "Completed" };
const SECTIONS = Object.keys(NAMES) as Section[];
/** The tray holds the last week; everything older is in History. */
const TRAY_DAYS = 7;

export function DeskView() {
  const { tasks, notes, preferences } = useRoom();
  const { today, time } = useClock();
  const { move } = useTaskActions();
  const roomForNotes = useMedia("(min-width: 1180px)");
  const isPhone = useMedia("(max-width: 767px)");
  const deskRef = useRef<HTMLDivElement>(null);
  const board = useMemo(() => buildBoard(tasks, today), [tasks, today]);
  const recent = board.completed.filter((t) => t.completed_on! > addDays(today, -TRAY_DAYS));
  const counts: Record<Section, number> = { todo: board.today.length + board.upcoming.length, pending: board.pending.length, completed: recent.length };

  const sheets: Record<Section, React.ReactNode> = {
    todo: <ToDo today={board.today} upcoming={board.upcoming} />,
    pending: <Pending tasks={board.pending} />,
    completed: <Completed tasks={recent} older={board.completed.length - recent.length} />,
  };

  return (
    <>
      <div className="relative">
        <WindowScene><Greeting name={preferences.display_name} time={time} /></WindowScene>
        <MobileCorner />
      </div>
      <DragArea
        overlay={(id) => { const task = tasks.find((t) => t.id === id); return task && <TaskCard task={task} lifted />; }}
        onDrop={(id, over) => {
          const task = tasks.find((t) => t.id === id);
          const section = over.replace("tab:", "") as Section;
          if (task && sectionOf(task, today) !== section) void move(task, section);
        }}
        describe={(id) => NAMES[id.replace("tab:", "") as Section] ?? tasks.find((t) => t.id === id)?.title ?? ""}
      >
        <main ref={deskRef} className="desk grain relative flex-1 px-3 pt-4 pb-24 md:px-6 md:pt-8 md:pb-16" style={roomForNotes ? { minHeight: deskHeightFor(notes) } : undefined}>
          <h1 className="sr-only">Your desk</h1>
          <LayoutGroup>
            {isPhone
              ? <PhoneBoard counts={counts} sheets={sheets} />
              : <div className={cx("mx-auto grid grid-cols-3 items-start gap-5", roomForNotes ? "max-w-[min(1160px,calc(100%-392px))]" : "max-w-[1160px]")}>{SECTIONS.map((s) => <div key={s}>{sheets[s]}</div>)}</div>}
          </LayoutGroup>
          {roomForNotes ? <NotesMargins desk={deskRef} /> : <NotesDrawer />}
        </main>
      </DragArea>
    </>
  );
}

function Greeting({ name, time }: { name: string; time: string }) {
  const { tasks } = useRoom();
  const { today } = useClock();
  const hour = Number(time.slice(0, 2));
  const hello = hour < 5 ? "Still up" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const { done, total } = dayProgress(tasksOn(tasks, today, today));
  const summary = total === 0 ? "Nothing planned for today." : done === total ? "Everything for today is done." : `${done} of ${total} done today.`;
  return (
    <>
      <p className="font-hand text-xl leading-none font-bold md:text-2xl">{formatDay(today, { weekday: "long", day: "numeric", month: "long" })}</p>
      <p className="mt-1 font-display text-2xl font-bold md:text-4xl">{hello}{name && `, ${name}`}{hour < 5 && "?"}</p>
      <p className="mt-0.5 text-sm font-medium md:text-base">{summary}</p>
    </>
  );
}

/** One section at a time. Swipe, tap a tab, or drag a card onto a tab. */
function PhoneBoard({ counts, sheets }: { counts: Record<Section, number>; sheets: Record<Section, React.ReactNode> }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState<Section>("todo");
  const show = (index: number) => scroller.current?.scrollTo({ left: index * scroller.current.clientWidth, behavior: "smooth" });
  return (
    <>
      <div role="group" aria-label="Section" className="sticky top-2 z-20 mb-3 grid grid-cols-3 gap-1.5">
        {SECTIONS.map((section, i) => (
          <DropArea key={section} id={`tab:${section}`} className="rounded-xl transition" overClassName="scale-105 outline-3 outline-plum">
            <button
              type="button" aria-pressed={current === section} onClick={() => show(i)}
              className={cx("flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-bold shadow-paper transition",
                current === section ? "bg-ink text-paper" : "bg-paper text-ink")}
            >
              {NAMES[section]}<span className="tabular-nums opacity-75">{counts[section]}</span>
            </button>
          </DropArea>
        ))}
      </div>
      <div
        ref={scroller} className="swipe -mx-3"
        onScroll={(e) => {
          const index = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth);
          if (SECTIONS[index] !== current) setCurrent(SECTIONS[index]);
        }}
      >
        {/* Off-screen sections are inert so focus can't wander into them. */}
        {SECTIONS.map((s) => <div key={s} className="px-3 pt-3 pb-4" inert={s !== current}>{sheets[s]}</div>)}
      </div>
    </>
  );
}

function Cards({ tasks }: { tasks: Task[] }) {
  return (
    <div className="space-y-3">
      <AnimatePresence initial={false}>
        {tasks.map((task) => <Draggable key={task.id} id={task.id}>{(drag) => <TaskCard task={task} drag={drag} />}</Draggable>)}
      </AnimatePresence>
    </div>
  );
}

function Heading({ children, count, note }: { children: React.ReactNode; count: number; note: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-2">
      <h2 className="text-xl font-bold">{children} <span className="font-sans text-sm font-semibold tabular-nums opacity-70">{count}</span></h2>
      <p className="truncate font-hand text-lg leading-none md:max-lg:hidden">{note}</p>
    </div>
  );
}

const OVER = "outline-3 outline-offset-3 outline-dashed outline-plum";

function ToDo({ today, upcoming }: { today: Task[]; upcoming: Task[] }) {
  const { today: day } = useClock();
  return (
    <DropArea id="todo" aria-label="To Do" className="notepad grain min-h-72 px-4 pb-5" overClassName={OVER}>
      <div className="holes" aria-hidden />
      <Heading count={today.length + upcoming.length} note="today & ahead">To Do</Heading>
      <div className="mb-4 flex gap-2">
        <QuickAdd day={day} placeholder="Jot down a task" />
        <Button variant="solid" onClick={() => openNewTask(day)} aria-label="New task with details" title="New task with details" className="px-3"><Plus size={20} aria-hidden /></Button>
      </div>
      {today.length + upcoming.length === 0 && <Empty title="A clear page">Write a task above, or press + to plan one with dates and steps.</Empty>}
      <Cards tasks={today} />
      {upcoming.length > 0 && <h3 className="mt-5 mb-2 font-hand text-xl font-bold">Coming up</h3>}
      <Cards tasks={upcoming} />
    </DropArea>
  );
}

function Pending({ tasks }: { tasks: Task[] }) {
  return (
    <DropArea id="pending" aria-label="Pending" className="folder grain min-h-72 px-4 pt-4 pb-5" overClassName={OVER}>
      <div className="folder-tab" aria-hidden />
      <Heading count={tasks.length} note="still open">Pending</Heading>
      {tasks.length === 0 ? <Empty title="Nothing waiting">Tasks you don&rsquo;t finish in time are kept here, so none get lost.</Empty> : <div className="pt-1"><Cards tasks={tasks} /></div>}
    </DropArea>
  );
}

function Completed({ tasks, older }: { tasks: Task[]; older: number }) {
  return (
    <DropArea id="completed" aria-label="Completed" className="tray grain min-h-72 px-4 pt-4 pb-5" overClassName={OVER}>
      <Heading count={tasks.length} note="the last 7 days">Completed</Heading>
      {tasks.length === 0 && <Empty title="Room for good work">Tick a task or drag it here when it&rsquo;s done.</Empty>}
      <Cards tasks={tasks} />
      {older > 0 && <Button variant="quiet" className="mt-3 w-full" onClick={() => goTo("history")}>{older} older in History</Button>}
    </DropArea>
  );
}
