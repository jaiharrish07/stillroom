import type { SupabaseClient } from "@supabase/supabase-js";
import type { RowTypes, TableName } from "../domain/types";
import { normalizeRemote } from "./merge";

/** Thrown when the server understood the rows and refused them. Retrying unchanged won't help. */
export class RejectedError extends Error {}

/** The server as the sync engine sees it. */
export interface Remote {
  /** Upserts rows and returns them as merged by the server. */
  push<K extends TableName>(table: K, rows: RowTypes[K][]): Promise<RowTypes[K][]>;
  /** Rows with rev above the cursor, oldest first. */
  pull<K extends TableName>(table: K, cursor: number, limit: number): Promise<RowTypes[K][]>;
}

export class SupabaseRemote implements Remote {
  constructor(private readonly client: SupabaseClient) {}

  async push<K extends TableName>(table: K, rows: RowTypes[K][]): Promise<RowTypes[K][]> {
    const payload = rows.map(({ rev: _rev, updated_at: _updated, ...row }) => row);
    const { data, error } = await this.client.from(table).upsert(payload as never, { onConflict: "user_id,id" }).select();
    if (error) throw toError(error);
    return (data as Record<string, unknown>[]).map((row) => normalizeRemote<K>(row));
  }

  async pull<K extends TableName>(table: K, cursor: number, limit: number): Promise<RowTypes[K][]> {
    const { data, error } = await this.client.from(table).select().gt("rev", cursor).order("rev").limit(limit);
    if (error) throw toError(error);
    return (data as Record<string, unknown>[]).map((row) => normalizeRemote<K>(row));
  }
}

function toError(error: { code?: string; message: string }): Error {
  // Classes 22 and 23 are bad data and constraint violations. Everything else is worth retrying.
  return /^2[23]/.test(error.code ?? "") ? new RejectedError(error.message) : new Error(error.message);
}
