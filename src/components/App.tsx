"use client";

import { useEffect } from "react";
import { AuthScreen } from "@/features/auth/AuthScreen";
import { SetupNeeded } from "@/features/auth/SetupNeeded";
import { CalendarView } from "@/features/calendar/CalendarView";
import { DeskView } from "@/features/desk/DeskView";
import { FocusView } from "@/features/focus/FocusView";
import { HistoryView } from "@/features/history/HistoryView";
import { SettingsView } from "@/features/settings/SettingsView";
import { WeekView } from "@/features/week/WeekView";
import { formatClock } from "@/lib/domain/pomodoro";
import { useAuth, useKeepAuth } from "@/state/auth";
import { useKeepClock } from "@/state/clock";
import { useKeepInstallPrompt } from "@/state/install";
import { RoomProvider } from "@/state/room";
import { useKeepTimer, useRemaining, useTimer } from "@/state/timer";
import { useView } from "@/state/view";
import { Logo } from "./Logo";
import { BottomNav, TopNav } from "./Nav";
import { TaskDialogs } from "./task/TaskEditor";
import { Toasts } from "./ui/Toasts";

export function App() {
  useKeepClock();
  useKeepAuth();
  useKeepInstallPrompt();
  const { status, account } = useAuth();

  useEffect(() => {
    if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(console.warn);
  }, []);

  if (status === "loading") return <Opening />;
  if (status === "unconfigured") return <SetupNeeded />;
  if (status === "signed-out" || !account) return <AuthScreen />;
  if (status === "new-password") return <AuthScreen choosingPassword />;
  return (
    <RoomProvider key={account.id} userId={account.id} loading={<Opening />}>
      <Rooms />
    </RoomProvider>
  );
}

function Opening() {
  return (
    <main className="grid min-h-dvh place-items-center" aria-busy="true">
      <div className="text-center"><Logo size={56} /><p className="sr-only">Opening Stillroom</p></div>
    </main>
  );
}

const TITLES = { desk: "Desk", week: "Week", calendar: "Calendar", focus: "Focus", history: "History", settings: "Settings" };

function Rooms() {
  useKeepTimer();
  const view = useView();
  return (
    <>
      <PageTitle title={TITLES[view]} />
      {view === "focus" ? <FocusView /> : (
        <div className="flex min-h-dvh flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
          <TopNav />
          {view === "desk" && <DeskView />}
          {view === "week" && <WeekView />}
          {view === "calendar" && <CalendarView />}
          {view === "history" && <HistoryView />}
          {view === "settings" && <SettingsView />}
          <BottomNav />
        </div>
      )}
      <TaskDialogs />
      <Toasts />
    </>
  );
}

/** Shows the countdown in the browser tab while the timer runs. */
function PageTitle({ title }: { title: string }) {
  const running = useTimer()?.timer.runningSince != null;
  const left = useRemaining();
  useEffect(() => {
    document.title = running ? `${formatClock(left)} · Stillroom` : `${title} · Stillroom`;
  }, [running, left, title]);
  return null;
}
