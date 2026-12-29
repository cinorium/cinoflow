import { keyOf, type LocalDB, type Pending } from "./db";
import { TABLES, VERSIONED, type Row, type Table } from "./types";

export type RemoteError = { code?: string; message: string };
export interface Remote {
  insert(table: Table, row: Row): Promise<Row>;
  /** Returns null when no row matched (deleted, or version moved on). */
  update(table: Table, match: Row, patch: Row, version?: number): Promise<Row | null>;
  get(table: Table, match: Row): Promise<Row | null>;
  remove(table: Table, match: Row): Promise<void>;
  all(table: Table): Promise<Row[]>;
}

const matchOf = (table: Table, row: Row) =>
  Object.fromEntries(TABLES[table].map((c) => [c, row[c]]));

/** Every write goes here: applied locally at once and queued for the server. */
export async function mutate(db: LocalDB, table: Table, op: Pending["op"], row: Row) {
  const key = keyOf(table, row);
  const id = `${table}:${key}`;
  await db.transaction("rw", db.rows(table), db.outbox, async () => {
    const current = await db.rows(table).get(key);
    const prev = await db.outbox.get(id);
    const now = new Date().toISOString();
    if (op === "delete") await db.rows(table).delete(key);
    else
      await db.rows(table).put({
        ...(op === "insert" ? { created_at: now, version: 1 } : current),
        ...row,
        updated_at: now,
        _key: key,
      });

    const last = await db.outbox.orderBy("seq").last();
    const next: Pending = {
      id,
      table,
      key,
      seq: prev?.seq ?? (last?.seq ?? 0) + 1,
      rev: (prev?.rev ?? 0) + 1,
      match: matchOf(table, row),
      op: op === "update" && prev?.op === "insert" ? "insert" : op,
      patch: op === "delete" ? {} : { ...(prev?.op === "delete" ? {} : prev?.patch), ...row },
      base: prev ? prev.base : current?.version,
      state: prev?.state === "conflict" ? "conflict" : "pending",
      server: prev?.server,
    };
    await db.outbox.put(next);
  });
}

export const isOffline = (e: unknown) =>
  /fetch|network|load failed|abort|timeout/i.test((e as RemoteError)?.message ?? "");

async function send(remote: Remote, p: Pending): Promise<{ row?: Row; conflict?: Row }> {
  if (p.op === "delete") {
    await remote.remove(p.table, p.match);
    return {};
  }
  if (p.op === "insert") {
    try {
      return { row: await remote.insert(p.table, p.patch) };
    } catch (e) {
      // Retry of an insert that already reached the server: update the same record.
      if ((e as RemoteError).code !== "23505") throw e;
      const row = await remote.update(p.table, p.match, p.patch);
      if (!row) throw e;
      return { row };
    }
  }
  const version = VERSIONED.includes(p.table) ? p.base : undefined;
  const row = await remote.update(p.table, p.match, p.patch, version);
  if (row) return { row };
  const server = await remote.get(p.table, p.match);
  if (!server) throw { message: "Record no longer exists on the server" };
  // Our own earlier attempt may have saved it before the reply was lost.
  const applied = Object.entries(p.patch).every(
    ([k, v]) => k === "updated_at" || JSON.stringify(server[k]) === JSON.stringify(v),
  );
  return applied ? { row: server } : { conflict: server };
}

export async function push(db: LocalDB, remote: Remote) {
  for (const p of await db.outbox.orderBy("seq").toArray()) {
    if (p.state === "conflict") continue;
    try {
      const { row, conflict } = await send(remote, p);
      await db.transaction("rw", db.rows(p.table), db.outbox, async () => {
        const now = await db.outbox.get(p.id);
        if (!now) return;
        if (conflict) await db.outbox.put({ ...now, state: "conflict", server: conflict });
        else if (now.rev === p.rev) {
          await db.outbox.delete(p.id);
          if (row) await db.rows(p.table).put({ ...row, _key: p.key });
        } else {
          // Edited again while sending: keep the newer change on top of the saved row.
          await db.outbox.put({
            ...now,
            op: now.op === "delete" ? "delete" : "update",
            base: row?.version,
            state: "pending",
          });
        }
      });
    } catch (e) {
      if (isOffline(e)) throw e;
      // Never dropped: stays queued, shown in Settings, retried on the next sync.
      await db.outbox.update(p.id, { state: "failed", error: (e as RemoteError).message });
    }
  }
}

export async function pull(db: LocalDB, remote: Remote) {
  for (const table of Object.keys(TABLES) as Table[]) {
    const rows = await remote.all(table);
    await db.transaction("rw", db.rows(table), db.outbox, async () => {
      const waiting = new Map(
        (await db.outbox.toArray()).filter((p) => p.table === table).map((p) => [p.key, p]),
      );
      const fresh = rows
        .map((r) => ({ ...r, _key: keyOf(table, r) }))
        .filter((r) => !waiting.has(r._key));
      const keep = new Set([...fresh.map((r) => r._key), ...waiting.keys()]);
      const stale = (await db.rows(table).toCollection().primaryKeys()).filter((k) => !keep.has(k));
      await db.rows(table).bulkDelete(stale);
      await db.rows(table).bulkPut(fresh);
    });
  }
}

export async function resolveConflict(db: LocalDB, p: Pending, keep: "mine" | "server") {
  await db.transaction("rw", db.rows(p.table), db.outbox, async () => {
    if (keep === "mine")
      await db.outbox.update(p.id, { state: "pending", base: p.server?.version, server: undefined });
    else {
      await db.outbox.delete(p.id);
      await db.rows(p.table).put({ ...p.server, _key: p.key });
    }
  });
}
