/**
 * The on-device database. One per account, so signing in as someone else never mixes data.
 */
import Dexie, { type EntityTable, type Table } from "dexie";
import type { RowTypes, TableName } from "../domain/types";

/** Local bookkeeping kept beside each row; never uploaded. */
export interface LocalMeta {
  /** 1 while the row has edits the server hasn't accepted. */
  _dirty: 0 | 1;
  /** Set when the server refused the row, so it isn't retried forever. */
  _error?: string;
}
export type Local<K extends TableName> = RowTypes[K] & LocalMeta;

export class StillroomDb extends Dexie {
  tasks!: Table<Local<"tasks">, string>;
  subtasks!: Table<Local<"subtasks">, string>;
  sticky_notes!: Table<Local<"sticky_notes">, string>;
  focus_sessions!: Table<Local<"focus_sessions">, string>;
  task_events!: Table<Local<"task_events">, string>;
  preferences!: Table<Local<"preferences">, string>;
  meta!: EntityTable<{ key: string; value: unknown }, "key">;

  constructor(public readonly userId: string) {
    super(databaseName(userId));
    this.version(1).stores({
      tasks: "id, _dirty",
      subtasks: "id, task_id, _dirty",
      sticky_notes: "id, _dirty",
      focus_sessions: "id, _dirty",
      task_events: "id, _dirty",
      preferences: "id, _dirty",
      meta: "key",
    });
  }

  rows<K extends TableName>(name: K): Table<Local<K>, string> {
    return this.table(name);
  }
}

export const databaseName = (userId: string) => `stillroom-${userId}`;

export function stripMeta<K extends TableName>(row: Local<K>): RowTypes[K] {
  const copy: Partial<LocalMeta> & Record<string, unknown> = { ...row };
  delete copy._dirty;
  delete copy._error;
  return copy as unknown as RowTypes[K];
}
