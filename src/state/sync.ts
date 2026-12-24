"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import type { StillroomDb } from "@/lib/db/local";
import { supabase } from "@/lib/supabase";
import { SyncEngine } from "@/lib/sync/engine";
import { SupabaseRemote } from "@/lib/sync/remote";
import { createStore } from "./store";

export interface SyncStatus {
  state: "starting" | "syncing" | "synced" | "offline" | "error" | "signed-out";
  /** Epoch milliseconds of the last full sync in this tab. */
  lastSynced: number | null;
}

const status = createStore<SyncStatus>({ state: "starting", lastSynced: null });
export const useSyncStatus = status.use;

const DEBOUNCE_MS = 500;
const POLL_MS = 60_000;
const MAX_BACKOFF_MS = 5 * 60_000;

/** Decides when to sync. The engine decides how. */
export class SyncScheduler {
  private readonly engine: SyncEngine;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** When the timer fires, or Infinity when none is set. */
  private dueAt = Infinity;
  private failures = 0;
  private stopped = false;
  /** null until the auth library has reported. */
  private hasSession: boolean | null = null;
  private channel: RealtimeChannel | undefined;
  private cleanups: (() => void)[] = [];

  constructor(private readonly db: StillroomDb) {
    this.engine = new SyncEngine(db, new SupabaseRemote(supabase()));
  }

  start(): void {
    this.stopped = false;
    const now = () => { this.failures = 0; this.request(0); };
    const onVisible = () => { if (document.visibilityState === "visible") now(); };
    const onOffline = () => this.setState("offline");
    window.addEventListener("online", now);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);
    this.cleanups.push(() => {
      window.removeEventListener("online", now);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
    });
    if (this.hasSession) this.listen();
    this.request(0);
  }

  /** Realtime is a nudge only: the row itself still arrives through a normal pull. */
  private listen(): void {
    const channel = supabase()
      .channel(`room-${this.db.userId}`)
      .on("postgres_changes", { event: "*", schema: "public" }, (change) => void this.onRemoteChange(change))
      .subscribe();
    this.channel = channel;
    this.cleanups.push(() => {
      this.channel = undefined;
      void supabase().removeChannel(channel);
    });
  }

  stop(): void {
    this.stopped = true;
    clearTimeout(this.timer);
    for (const cleanup of this.cleanups.splice(0)) cleanup();
  }

  setSession(hasSession: boolean | null): void {
    this.hasSession = hasSession;
    if (hasSession && !this.channel && !this.stopped) this.listen();
    this.request(0);
  }

  /** Call after any local change. */
  request(delay = DEBOUNCE_MS): void {
    if (this.stopped) return;
    clearTimeout(this.timer);
    this.dueAt = Date.now() + delay;
    this.timer = setTimeout(() => void this.run(), delay);
  }

  /** Like request, but keeps a run that is already due sooner. */
  private requestWithin(delay: number): void {
    if (Date.now() + delay < this.dueAt) this.request(delay);
  }

  /** Runs now and resolves to whether everything reached the server. */
  async flush(): Promise<boolean> {
    await this.run();
    return status.get().state === "synced";
  }

  private async run(): Promise<void> {
    clearTimeout(this.timer);
    this.dueAt = Infinity;
    if (this.hasSession === null) return;
    if (!navigator.onLine) this.setState("offline");
    else if (!this.hasSession) this.setState("signed-out");
    else {
      this.setState("syncing");
      try {
        await this.exclusively(() => this.engine.sync());
        this.failures = 0;
        status.set({ state: "synced", lastSynced: Date.now() });
      } catch (error) {
        if (this.stopped) return;
        console.warn("Sync failed, will retry:", error);
        this.failures++;
        this.setState(navigator.onLine ? "error" : "offline");
      }
    }
    // An edit made during this run has already asked for the next one; don't push that back.
    this.requestWithin(this.failures ? Math.min(MAX_BACKOFF_MS, 2000 * 2 ** this.failures) : POLL_MS);
  }

  /** Tabs share one local database, so only one of them syncs at a time. */
  private async exclusively(work: () => Promise<void>): Promise<void> {
    if (navigator.locks) await navigator.locks.request(`sync-${this.db.userId}`, work);
    else await work();
  }

  private async onRemoteChange(change: { table: string; new: object }): Promise<void> {
    const rev = (change.new as { rev?: number }).rev;
    const cursor = (await this.db.meta.get(`cursor:${change.table}`))?.value as number | undefined;
    // Skip the echo of our own upload.
    if (rev === undefined || rev > (cursor ?? 0)) this.request(150);
  }

  private setState(state: SyncStatus["state"]): void {
    status.set({ ...status.get(), state });
  }
}
