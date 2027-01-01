import Dexie, { type Table as DTable } from "dexie";
import { TABLES, type Row, type Table } from "./types";

export type Pending = {
  id: string; // table + record key: at most one pending change per record
  seq: number; // push order, so parents go before children
  rev: number; // bumps when edited again while a push is in flight
  table: Table;
  key: string;
  op: "insert" | "update" | "delete";
  match: Row; // primary key columns
  patch: Row;
  base?: number; // server version the edit started from
  state: "pending" | "conflict" | "failed";
  error?: string;
  server?: Row;
};

export class LocalDB extends Dexie {
  outbox!: DTable<Pending, string>;
  constructor(name: string) {
    super(name);
    const stores: Record<string, string> = { outbox: "id, seq" };
    for (const t of Object.keys(TABLES)) stores[t] = "_key";
    this.version(2).stores(stores); // bump whenever TABLES gains a table
  }
  rows(table: Table) {
    return this.table<Row, string>(table);
  }
}

export const keyOf = (table: Table, row: Row) => TABLES[table].map((c) => row[c]).join("|");
