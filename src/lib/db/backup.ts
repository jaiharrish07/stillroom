import { z } from "zod";
import { TABLES, type RowTypes, type TableName, type Task } from "../domain/types";
import { rowSchemas } from "../domain/validation";
import { freshStamps, nextStamp } from "../sync/merge";
import { stripMeta, type Local, type StillroomDb } from "./local";

const FORMAT = "stillroom-backup";

/** Everything that hasn't been deleted, as readable JSON. */
export async function exportBackup(db: StillroomDb): Promise<string> {
  const data: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    data[table] = (await db.rows(table).toArray()).filter((row) => !row.deleted_at).map((row) => stripMeta(row));
  }
  return JSON.stringify({ format: FORMAT, version: 1, exported_at: new Date().toISOString(), data }, null, 2);
}

const envelope = z.object({
  format: z.literal(FORMAT),
  version: z.literal(1),
  data: z.partialRecord(z.enum(TABLES as [TableName, ...TableName[]]), z.array(z.unknown())),
});

/**
 * Brings back rows that are missing or deleted here. Rows that still exist are left alone,
 * so restoring an old backup can't undo newer work.
 */
export async function restoreBackup(db: StillroomDb, text: string): Promise<{ restored: number; kept: number }> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
  const parsed = envelope.safeParse(json);
  if (!parsed.success) throw new Error("That file isn't a Stillroom backup.");

  // Validate everything before writing anything.
  const rows = TABLES.map((table) => {
    const result = z.array(rowSchemas[table]).safeParse(parsed.data.data[table] ?? []);
    if (!result.success) throw new Error(`The backup has damaged ${table.replace("_", " ")}, so nothing was restored.`);
    return { table, rows: result.data as RowTypes[typeof table][] };
  });

  let restored = 0;
  let kept = 0;
  const now = Date.now();
  await db.transaction("rw", TABLES.map((t) => db.rows(t)), async () => {
    for (const { table, rows: incoming } of rows) {
      for (const row of incoming) {
        const id = table === "preferences" ? db.userId : row.id;
        const existing = await db.rows(table).get(id);
        if (existing && !existing.deleted_at) {
          kept++;
          continue;
        }
        const stamps = freshStamps(table, nextStamp(existing?.stamps ?? {}, now));
        await db.rows(table).put({
          ...row, id, deleted_at: null, stamps, rev: existing?.rev ?? 0, _dirty: 1,
        } as unknown as Local<typeof table>);
        restored++;
      }
    }
  });
  return { restored, kept };
}

const CSV_COLUMNS: (keyof Task)[] = [
  "title", "priority", "start_date", "end_date", "start_time", "end_time",
  "deadline_date", "deadline_time", "completed_on", "description",
];

export function tasksToCsv(tasks: Task[]): string {
  const cell = (value: unknown) => {
    let text = value === null || value === undefined ? "" : String(value);
    // Stop spreadsheets treating a title like "=SUM(A1)" as a formula.
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [CSV_COLUMNS.join(","), ...tasks.map((t) => CSV_COLUMNS.map((c) => cell(t[c])).join(","))].join("\r\n");
}
