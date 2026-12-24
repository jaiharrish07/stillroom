"use client";

import { BookOpen, CalendarDays, CloudOff, Columns3, Lamp, NotebookPen, RefreshCw, Settings, TriangleAlert, type LucideIcon } from "lucide-react";
import { cx } from "@/lib/cx";
import { formatClock } from "@/lib/domain/pomodoro";
import { pathFor, type View } from "@/lib/views";
import { useSyncStatus, type SyncStatus } from "@/state/sync";
import { useRemaining, useTimer } from "@/state/timer";
import { goTo, useView } from "@/state/view";
import { Logo } from "./Logo";

const TABS: { view: View; label: string; icon: LucideIcon }[] = [
  { view: "desk", label: "Desk", icon: NotebookPen },
  { view: "week", label: "Week", icon: Columns3 },
  { view: "calendar", label: "Calendar", icon: CalendarDays },
  { view: "focus", label: "Focus", icon: Lamp },
  { view: "history", label: "History", icon: BookOpen },
];

function ViewLink({ view, children, ...props }: { view: View } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  const current = useView() === view;
  return (
    <a
      href={pathFor(view)}
      aria-current={current ? "page" : undefined}
      onClick={(e) => {
        // Let the browser handle "open in new tab".
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        goTo(view);
      }}
      {...props}
    >
      {children}
    </a>
  );
}

function RunningClock() {
  const state = useTimer();
  const left = useRemaining();
  if (state?.timer.runningSince == null) return null;
  return <span className="rounded-md bg-plum-soft px-1.5 text-xs font-bold tabular-nums">{formatClock(left)}</span>;
}

/** Laptop: paper tabs under the window sill. */
export function TopNav() {
  return (
    <nav aria-label="Main" className="sticky top-0 z-30 hidden border-b border-line bg-paper shadow-paper md:block">
      <div className="mx-auto flex max-w-[1560px] items-center gap-1 px-6">
        <ViewLink view="desk" className="mr-3 flex items-center gap-2 py-2 font-display text-lg font-bold"><Logo />Stillroom</ViewLink>
        {TABS.map(({ view, label, icon: Icon }) => (
          <ViewLink key={view} view={view} className="relative flex min-h-12 items-center gap-2 px-3.5 font-semibold text-ink-soft transition hover:text-ink aria-[current=page]:text-ink aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-2 aria-[current=page]:after:-bottom-px aria-[current=page]:after:h-1 aria-[current=page]:after:rounded-t-full aria-[current=page]:after:bg-plum">
            <Icon size={18} aria-hidden />{label}{view === "focus" && <RunningClock />}
          </ViewLink>
        ))}
        <div className="ml-auto flex items-center gap-1">
          <SyncBadge />
          <ViewLink view="settings" aria-label="Settings" title="Settings" className="grid size-11 place-items-center rounded-xl hover:bg-ink/8 aria-[current=page]:bg-plum-soft"><Settings size={20} aria-hidden /></ViewLink>
        </div>
      </div>
    </nav>
  );
}

/** Phone: five places within thumb's reach. */
export function BottomNav() {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="grid grid-cols-5">
        {TABS.map(({ view, label, icon: Icon }) => (
          <ViewLink key={view} view={view} className="group flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold text-ink-soft aria-[current=page]:text-ink">
            <span className="grid h-7 w-14 place-items-center rounded-full transition group-aria-[current=page]:bg-plum-soft"><Icon size={20} aria-hidden /></span>
            {view === "focus" ? <FocusLabel /> : label}
          </ViewLink>
        ))}
      </div>
    </nav>
  );
}

function FocusLabel() {
  const running = useTimer()?.timer.runningSince != null;
  return running ? <RunningClock /> : "Focus";
}

/** Phone: sync state and settings, over the window scene. */
export function MobileCorner() {
  return (
    <div className="absolute top-[max(0.5rem,env(safe-area-inset-top))] right-2 z-20 flex items-center rounded-2xl bg-paper/90 text-ink shadow-paper md:hidden">
      <SyncBadge quiet />
      <ViewLink view="settings" aria-label="Settings" className="grid size-11 place-items-center"><Settings size={20} aria-hidden /></ViewLink>
    </div>
  );
}

const SYNC: Record<SyncStatus["state"], { text: string; icon?: LucideIcon }> = {
  starting: { text: "" },
  syncing: { text: "" },
  synced: { text: "" },
  offline: { text: "Offline, saved here", icon: CloudOff },
  error: { text: "Saved here, will retry", icon: RefreshCw },
  "signed-out": { text: "Sign in to sync", icon: TriangleAlert },
};

/** Says something only when there's something to know. */
function SyncBadge({ quiet }: { quiet?: boolean }) {
  const { state } = useSyncStatus();
  const { text, icon: Icon } = SYNC[state];
  if (!Icon) return null;
  return (
    <ViewLink view="settings" className="flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold text-ink-soft hover:bg-ink/8" title={text}>
      <Icon size={17} aria-hidden /><span className={cx(quiet && "sr-only")}>{text}</span>
    </ViewLink>
  );
}
