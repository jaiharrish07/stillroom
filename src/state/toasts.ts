import { createStore } from "./store";

export interface Toast {
  id: number;
  text: string;
  tone: "calm" | "problem";
  action?: { label: string; run: () => void };
}

const store = createStore<Toast[]>([]);
let nextId = 1;

export const useToasts = store.use;
export const dismissToast = (id: number) => store.set(store.get().filter((t) => t.id !== id));

export function toast(text: string, options: Partial<Pick<Toast, "tone" | "action">> = {}): void {
  const id = nextId++;
  store.set([...store.get().slice(-2), { id, text, tone: options.tone ?? "calm", action: options.action }]);
  setTimeout(() => dismissToast(id), options.action ? 7000 : 4500);
}

/** Reports a failed action in plain words. */
export const toastError = (error: unknown): void =>
  toast(error instanceof Error && error.message.length < 160 ? error.message : "That didn't save. Please try again.", { tone: "problem" });
