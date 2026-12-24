"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { StillroomDb, type Local } from "@/lib/db/local";
import { defaultPreferences, Repo } from "@/lib/db/repo";
import { TABLES, type FocusSession, type Preferences, type StickyNote, type Subtask, type TableName, type Task, type TaskEvent } from "@/lib/domain/types";
import { useAuth } from "./auth";
import { SyncScheduler } from "./sync";
import { applyTheme } from "./theme";

interface Room {
  tasks: Task[];
  subtasks: Map<string, Subtask[]>;
  notes: StickyNote[];
  sessions: FocusSession[];
  events: TaskEvent[];
  preferences: Preferences;
  /** Rows the server refused, and why. */
  problems: { table: TableName; id: string; title: string; reason: string }[];
  repo: Repo;
  db: StillroomDb;
  scheduler: SyncScheduler;
}

const RoomContext = createContext<Room | null>(null);

export function useRoom(): Room {
  const room = useContext(RoomContext);
  if (!room) throw new Error("useRoom must be used inside RoomProvider");
  return room;
}

/** Looks a task up by id; undefined once deleted. */
export const useTask = (id: string | null): Task | undefined => useRoom().tasks.find((t) => t.id === id);

const live = <K extends TableName>(db: StillroomDb, table: K): Promise<Local<K>[]> =>
  db.rows(table).filter((row) => row.deleted_at === null).toArray();

/** Loads one account's data and keeps it live. Mount with key={userId}. */
export function RoomProvider({ userId, loading, children }: { userId: string; loading: React.ReactNode; children: React.ReactNode }) {
  const { hasSession } = useAuth();
  const [{ db, repo, scheduler }] = useState(() => {
    const db = new StillroomDb(userId);
    const scheduler = new SyncScheduler(db);
    return { db, scheduler, repo: new Repo(db, undefined, () => scheduler.request()) };
  });

  useEffect(() => {
    scheduler.start();
    return () => scheduler.stop();
  }, [scheduler]);

  useEffect(() => scheduler.setSession(hasSession), [scheduler, hasSession]);

  const tasks = useLiveQuery(() => live(db, "tasks"), [db]);
  const subtaskRows = useLiveQuery(() => live(db, "subtasks"), [db]);
  const notes = useLiveQuery(() => live(db, "sticky_notes"), [db]);
  const sessions = useLiveQuery(() => live(db, "focus_sessions"), [db]);
  const events = useLiveQuery(() => live(db, "task_events"), [db]);
  const saved = useLiveQuery(async () => (await db.preferences.get(userId)) ?? null, [db, userId]);
  const problems = useLiveQuery(async () => {
    const found: Room["problems"] = [];
    for (const table of TABLES) {
      const rows = await db.rows(table).where("_dirty").equals(1).filter((r) => Boolean(r._error)).toArray();
      for (const row of rows) {
        const title = "title" in row ? row.title : "body" in row ? row.body : table.replace("_", " ");
        found.push({ table, id: row.id, title, reason: row._error! });
      }
    }
    return found;
  }, [db]);

  const subtasks = useMemo(() => {
    const byTask = new Map<string, Subtask[]>();
    for (const row of [...(subtaskRows ?? [])].sort((a, b) => a.position - b.position)) {
      byTask.set(row.task_id, [...(byTask.get(row.task_id) ?? []), row]);
    }
    return byTask;
  }, [subtaskRows]);

  const preferences = useMemo(() => saved ?? defaultPreferences(userId), [saved, userId]);
  const theme = saved === undefined ? null : preferences.theme;
  useEffect(() => (theme ? applyTheme(theme) : undefined), [theme]);

  const room = useMemo(
    () => tasks && subtaskRows && notes && sessions && events && saved !== undefined
      ? { tasks, subtasks, notes, sessions, events, preferences, problems: problems ?? [], repo, db, scheduler }
      : null,
    [tasks, subtaskRows, subtasks, notes, sessions, events, saved, preferences, problems, repo, db, scheduler],
  );

  return room ? <RoomContext.Provider value={room}>{children}</RoomContext.Provider> : loading;
}
