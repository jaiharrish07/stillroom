"use client";

import type { Day } from "@/lib/domain/dates";
import { createStore } from "./store";

/** Which task dialog is open, from anywhere in the app. */
export type EditorState =
  | { mode: "new"; day: Day; title?: string }
  | { mode: "edit"; taskId: string }
  | { mode: "reschedule"; taskId: string }
  | null;

const store = createStore<EditorState>(null);
export const useEditor = store.use;
export const openNewTask = (day: Day, title?: string) => store.set({ mode: "new", day, title });
export const openTask = (taskId: string) => store.set({ mode: "edit", taskId });
export const openReschedule = (taskId: string) => store.set({ mode: "reschedule", taskId });
export const closeEditor = () => store.set(null);
