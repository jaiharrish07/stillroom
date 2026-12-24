"use client";

import { useEffect } from "react";
import { createStore } from "./store";

interface InstallEvent extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
}

const store = createStore<InstallEvent | null>(null);
/** Null when the browser hasn't offered installation, or the app is already installed. */
export const useInstallPrompt = store.use;

export function useKeepInstallPrompt(): void {
  useEffect(() => {
    const offered = (e: Event) => { e.preventDefault(); store.set(e as InstallEvent); };
    const installed = () => store.set(null);
    window.addEventListener("beforeinstallprompt", offered);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", offered);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
}
