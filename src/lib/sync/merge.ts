/**
 * Conflict resolution: last write wins per field group. This mirrors the merge_row()
 * trigger in Postgres; the integration tests check that the two agree.
 */
import type { RowTypes, Stamps, SyncedRow, TableName } from "../domain/types";

type Groups<T> = Record<string, (keyof T)[]>;

export const FIELD_GROUPS: { [K in TableName]: Groups<RowTypes[K]> } = {
  tasks: {
    title: ["title"],
    description: ["description"],
    priority: ["priority"],
    schedule: ["start_date", "end_date", "start_time", "end_time", "deadline_date", "deadline_time"],
    progress: ["completed_at", "completed_on", "set_aside"],
    deleted: ["deleted_at"],
  },
  subtasks: { title: ["title"], done: ["done"], position: ["position"], deleted: ["deleted_at"] },
  sticky_notes: { body: ["body"], color: ["color"], place: ["side", "x", "y"], deleted: ["deleted_at"] },
  focus_sessions: { deleted: ["deleted_at"] },
  task_events: { deleted: ["deleted_at"] },
  preferences: {
    display_name: ["display_name"],
    theme: ["theme"],
    timer: ["focus_minutes", "short_break_minutes", "long_break_minutes", "long_break_every"],
    auto_start_breaks: ["auto_start_breaks"],
    chime: ["chime"],
    ambience: ["ambience"],
  },
};

const groupsOf = (table: TableName) => Object.entries(FIELD_GROUPS[table]) as [string, string[]][];

/** A stamp that beats everything this row has seen, even if this device's clock is behind. */
export const nextStamp = (stamps: Stamps, now: number): number => Math.max(now, ...Object.values(stamps).map((s) => s + 1));

/** Stamps for a brand-new row. */
export const freshStamps = (table: TableName, now: number): Stamps =>
  Object.fromEntries(groupsOf(table).map(([group]) => [group, now]));

/** Applies a local edit, stamping only the groups that really changed. Returns null if nothing did. */
export function applyPatch<K extends TableName>(
  table: K, row: RowTypes[K], patch: Partial<RowTypes[K]>, now: number,
): RowTypes[K] | null {
  const before = row as unknown as Record<string, unknown>;
  const changes = patch as Record<string, unknown>;
  const stamp = nextStamp(row.stamps, now);
  const stamps: Stamps = { ...row.stamps };
  let changed = false;
  for (const [group, fields] of groupsOf(table)) {
    if (fields.some((f) => f in changes && changes[f] !== before[f])) {
      stamps[group] = stamp;
      changed = true;
    }
  }
  return changed ? { ...row, ...patch, stamps, updated_at: new Date(now).toISOString() } : null;
}

/** Folds a server row into a local one that still has unsent edits. */
export function mergeRows<K extends TableName>(
  table: K, local: RowTypes[K], remote: RowTypes[K],
): { row: RowTypes[K]; dirty: boolean } {
  const result = { ...remote } as unknown as Record<string, unknown>;
  const mine = local as unknown as Record<string, unknown>;
  const stamps: Stamps = { ...remote.stamps };
  let dirty = false;
  for (const [group, fields] of groupsOf(table)) {
    const localStamp = local.stamps[group] ?? 0;
    if (localStamp > (remote.stamps[group] ?? 0)) {
      for (const field of fields) result[field] = mine[field];
      stamps[group] = localStamp;
      dirty = true;
    }
  }
  return { row: { ...result, stamps } as unknown as RowTypes[K], dirty };
}

/** Postgres returns "09:30:00" and "+00:00"; the app uses "09:30" and "Z" throughout. */
export function normalizeRemote<K extends TableName>(row: Record<string, unknown>): RowTypes[K] {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (key === "user_id") continue;
    if (typeof value === "string" && key.endsWith("_time")) out[key] = value.slice(0, 5);
    else if (typeof value === "string" && key.endsWith("_at")) out[key] = new Date(value).toISOString();
    else out[key] = value;
  }
  return out as unknown as RowTypes[K];
}

export type { SyncedRow };
