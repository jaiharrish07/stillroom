/**
 * Keeps the on-device database and the server in step.
 *
 * A cycle uploads dirty rows, then downloads everything newer than the last seen revision.
 * Both halves are idempotent: a cycle can be interrupted anywhere and simply run again.
 */
import { stripMeta, type Local, type StillroomDb } from "../db/local";
import { TABLES, type RowTypes, type TableName } from "../domain/types";
import { mergeRows } from "./merge";
import { RejectedError, type Remote } from "./remote";

const PUSH_BATCH = 100;
const PULL_BATCH = 500;

export class SyncEngine {
  private running: Promise<void> | null = null;
  private again = false;

  constructor(private readonly db: StillroomDb, private readonly remote: Remote) {}

  /** Runs one cycle. Calls made while one is running share a single follow-up cycle. */
  sync(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.again = false;
        for (const table of TABLES) await this.push(table);
        for (const table of TABLES) await this.pull(table);
      } while (this.again);
    })().finally(() => { this.running = null; });
    return this.running;
  }

  private async push<K extends TableName>(table: K): Promise<void> {
    const dirty = (await this.db.rows(table).where("_dirty").equals(1).toArray()).filter((row) => !row._error);
    for (let i = 0; i < dirty.length; i += PUSH_BATCH) {
      const batch = dirty.slice(i, i + PUSH_BATCH).map((row) => stripMeta<K>(row));
      try {
        await this.acknowledge(table, batch, await this.remote.push(table, batch));
      } catch (error) {
        if (!(error instanceof RejectedError)) throw error;
        await this.pushOneByOne(table, batch);
      }
    }
  }

  /** One bad row must not hold back the good ones. */
  private async pushOneByOne<K extends TableName>(table: K, rows: RowTypes[K][]): Promise<void> {
    for (const row of rows) {
      try {
        await this.acknowledge(table, [row], await this.remote.push(table, [row]));
      } catch (error) {
        if (!(error instanceof RejectedError)) throw error;
        await this.db.rows(table).where("id").equals(row.id).modify((r) => { r._error = error.message; });
      }
    }
  }

  private async acknowledge<K extends TableName>(table: K, sent: RowTypes[K][], merged: RowTypes[K][]): Promise<void> {
    const sentById = new Map(sent.map((row) => [row.id, row]));
    await this.db.transaction("rw", this.db.rows(table), async () => {
      for (const server of merged) {
        const local = await this.db.rows(table).get(server.id);
        const pushed = sentById.get(server.id);
        const unchanged = local && pushed && sameStamps(local.stamps, pushed.stamps);
        // Unchanged since we sent it: the server's answer is final, even if it capped our clock.
        await this.store(table, unchanged ? undefined : local, server);
      }
    });
  }

  private async pull<K extends TableName>(table: K): Promise<void> {
    const key = `cursor:${table}`;
    let cursor = ((await this.db.meta.get(key))?.value as number | undefined) ?? 0;
    for (;;) {
      const rows = await this.remote.pull(table, cursor, PULL_BATCH);
      if (rows.length === 0) return;
      cursor = rows[rows.length - 1].rev;
      // The cursor moves in the same transaction as the rows, so a crash can't skip any.
      await this.db.transaction("rw", this.db.rows(table), this.db.meta, async () => {
        for (const row of rows) {
          const local = await this.db.rows(table).get(row.id);
          if (local && local.rev >= row.rev) continue;
          await this.store(table, local?._dirty ? local : undefined, row);
        }
        await this.db.meta.put({ key, value: cursor });
      });
      if (rows.length < PULL_BATCH) return;
    }
  }

  private async store<K extends TableName>(table: K, edited: Local<K> | undefined, server: RowTypes[K]): Promise<void> {
    const { row, dirty } = edited ? mergeRows(table, stripMeta<K>(edited), server) : { row: server, dirty: false };
    await this.db.rows(table).put({ ...row, _dirty: dirty ? 1 : 0 } as unknown as Local<K>);
  }
}

const sameStamps = (a: Record<string, number>, b: Record<string, number>) =>
  Object.keys({ ...a, ...b }).every((key) => a[key] === b[key]);
