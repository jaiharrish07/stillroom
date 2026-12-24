import type { RowTypes, TableName } from "@/lib/domain/types";
import { RejectedError, type Remote } from "@/lib/sync/remote";
import { FIELD_GROUPS } from "@/lib/sync/merge";

type Row = Record<string, unknown> & { id: string; rev: number; stamps: Record<string, number> };

/** In-memory stand-in for Postgres with the same merge rule as the trigger. */
export class FakeServer implements Remote {
  tables = new Map<TableName, Map<string, Row>>();
  rev = 0;
  online = true;
  /** Applies the write, then loses the response. */
  dropNextResponse = false;
  reject: (row: Row) => boolean = () => false;
  pushes = 0;

  rows = (table: TableName) => this.tables.get(table) ?? this.tables.set(table, new Map()).get(table)!;

  async push<K extends TableName>(table: K, rows: RowTypes[K][]): Promise<RowTypes[K][]> {
    if (!this.online) throw new Error("offline");
    this.pushes++;
    const incoming = structuredClone(rows) as unknown as Row[];
    if (incoming.some(this.reject)) throw new RejectedError("check constraint");
    const merged = incoming.map((row) => {
      const old = this.rows(table).get(row.id);
      const next: Row = old ? { ...old, stamps: { ...old.stamps } } : row;
      if (old) {
        for (const [group, fields] of Object.entries(FIELD_GROUPS[table]) as [string, string[]][]) {
          if ((row.stamps[group] ?? 0) < (old.stamps[group] ?? 0)) continue;
          for (const f of fields) next[f] = row[f];
          next.stamps[group] = row.stamps[group] ?? 0;
        }
      }
      next.rev = ++this.rev;
      this.rows(table).set(row.id, next);
      return structuredClone(next);
    });
    if (this.dropNextResponse) {
      this.dropNextResponse = false;
      throw new Error("timeout");
    }
    return merged as unknown as RowTypes[K][];
  }

  async pull<K extends TableName>(table: K, cursor: number, limit: number): Promise<RowTypes[K][]> {
    if (!this.online) throw new Error("offline");
    const rows = [...this.rows(table).values()].filter((r) => r.rev > cursor).sort((a, b) => a.rev - b.rev);
    return structuredClone(rows.slice(0, limit)) as unknown as RowTypes[K][];
  }
}
