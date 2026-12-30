"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { LocalDB, type Pending } from "./db";
import { supabase, supabaseRemote } from "./supabase/client";
import { isOffline, mutate, pull, push } from "./sync";
import { TABLES, type Row, type Table } from "./types";
import { uid } from "./domain";

export type SyncState = "offline" | "syncing" | "failed" | "pending" | "synced";

type Store = {
  db: LocalDB;
  data: Record<Table, Row[]>;
  outbox: Pending[];
  state: SyncState;
  error: string;
  sync: () => Promise<void>;
  add: (table: Table, row: Row) => Promise<string>;
  edit: (table: Table, row: Row) => Promise<void>;
  remove: (table: Table, row: Row) => Promise<void>;
  toast: (message: string) => void;
  signOut: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;

const USER = "cinoflow-user";
// one sync at a time per tab
const lock = { busy: false, again: false };

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<LocalDB | null>(null);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let live = true;
    let opened: LocalDB | undefined;
    const open = (id: string) => {
      localStorage.setItem(USER, id);
      opened = new LocalDB(`cinoflow-${id}`);
      if (live) setDb(opened);
    };
    // Open this device's data at once. Checking an expired login offline can take half a minute.
    const known = localStorage.getItem(USER);
    const timer = known ? setTimeout(() => open(known)) : undefined;
    supabase().auth.getSession().then(({ data }) => {
      const id = data.session?.user.id;
      if (!known) {
        if (id) open(id);
        else location.replace("/login");
      } else if (id && id !== known) {
        localStorage.setItem(USER, id);
        location.reload(); // a different account signed in on this device
      }
    });
    // ask the browser not to evict unsynced work when storage runs low
    void navigator.storage?.persist?.();
    return () => {
      live = false;
      clearTimeout(timer);
      opened?.close();
    };
  }, []);

  const sync = useCallback(async () => {
    if (!db || !navigator.onLine) return;
    if (lock.busy) return void (lock.again = true);
    lock.busy = true;
    setSyncing(true);
    try {
      do {
        lock.again = false;
        const { data } = await supabase().auth.getSession();
        if (!data.session) throw new Error("Session expired. Sign in again to sync; local changes are kept.");
        const remote = supabaseRemote();
        await push(db, remote);
        await pull(db, remote);
      } while (lock.again);
      setError("");
    } catch (e) {
      setError(isOffline(e) ? "Could not reach the server" : (e as Error).message);
    } finally {
      lock.busy = false;
      setSyncing(false);
    }
  }, [db]);

  useEffect(() => {
    const update = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) void sync();
    };
    const visible = () => document.visibilityState === "visible" && void sync();
    const first = setTimeout(update);
    const timer = setInterval(() => void sync(), 60_000);
    addEventListener("online", update);
    addEventListener("offline", update);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      removeEventListener("online", update);
      removeEventListener("offline", update);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [sync]);

  const data = useLiveQuery(async () => {
    if (!db) return undefined;
    const names = Object.keys(TABLES) as Table[];
    const all = await Promise.all(names.map((n) => db.rows(n).toArray()));
    return Object.fromEntries(names.map((n, i) => [n, all[i]])) as Record<Table, Row[]>;
  }, [db]);
  const outbox = useLiveQuery(async () => db?.outbox.orderBy("seq").toArray(), [db]);

  const toast = useCallback((m: string) => {
    setMessage(m);
    setTimeout(() => setMessage(""), 3000);
  }, []);

  const value = useMemo<Store | null>(() => {
    if (!db || !data || !outbox) return null;
    const workspace_id = data.workspaces[0]?.id;
    const write = async (table: Table, op: Pending["op"], row: Row) => {
      await mutate(db, table, op, row);
      void sync();
    };
    return {
      db,
      data,
      outbox,
      error,
      sync,
      toast,
      state: !online ? "offline" : syncing ? "syncing" : error || outbox.some((p) => p.state !== "pending") ? "failed" : outbox.length ? "pending" : "synced",
      add: async (table, row) => {
        const full: Row = { ...row, workspace_id };
        if (TABLES[table][0] === "id") full.id ??= uid();
        await write(table, "insert", full);
        return full.id;
      },
      edit: (table, row) => write(table, "update", row),
      remove: (table, row) => write(table, "delete", row),
      signOut: async () => {
        if (outbox.length && !confirm(`${outbox.length} change(s) are not synced yet. They stay on this device until you sign in again. Sign out?`)) return;
        await supabase().auth.signOut();
        localStorage.removeItem(USER);
        if (!outbox.length) await db.delete();
        location.replace("/login");
      },
    };
  }, [db, data, outbox, online, syncing, error, sync, toast]);

  if (!value) return <p className="p-8 text-muted" role="status">Loading your workspace…</p>;
  if (!value.data.workspaces.length)
    return (
      <div className="p-8 max-w-md" role="status">
        <h1 className="text-lg font-semibold">Setting up this device</h1>
        <p className="mt-2 text-muted">
          {error || (online ? "Downloading your workspace… If this does not finish, check that both database migrations were run." : "Connect to the internet once to download your workspace.")}
        </p>
        <button className="btn mt-4" onClick={() => void sync()}>Retry</button>
      </div>
    );
  return (
    <Ctx.Provider value={value}>
      {children}
      {message && <div role="status" className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-fg text-bg px-4 py-2 text-sm shadow-lg">{message}</div>}
    </Ctx.Provider>
  );
}
