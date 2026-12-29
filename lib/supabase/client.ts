import { createBrowserClient } from "@supabase/ssr";
import type { Remote } from "../sync";
import type { Row, Table } from "../types";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const configured = Boolean(SUPABASE_URL && SUPABASE_KEY);

export const supabase = () => createBrowserClient(SUPABASE_URL!, SUPABASE_KEY!);

export function supabaseRemote(): Remote {
  const db = supabase();
  const check = <T>({ data, error }: { data: T; error: unknown }) => {
    if (error) throw error;
    return data;
  };
  return {
    insert: async (t, row) => check(await db.from(t).insert(row).select().single()) as Row,
    update: async (t: Table, match, patch, version) => {
      let q = db.from(t).update(patch).match(match);
      if (version !== undefined) q = q.eq("version", version);
      return check(await q.select().maybeSingle()) as Row | null;
    },
    get: async (t, match) => check(await db.from(t).select().match(match).maybeSingle()) as Row | null,
    remove: async (t, match) => {
      check(await db.from(t).delete().match(match));
    },
    all: async (t) => {
      const out: Row[] = [];
      for (let from = 0; ; from += 1000) {
        const q = db.from(t).select().range(from, from + 999);
        const ordered = t === "business_tags" ? q.order("business_id").order("tag_id")
          : t === "business_services" ? q.order("business_id").order("service_id")
          : t === "campaign_businesses" ? q.order("campaign_id").order("business_id")
          : q.order("id");
        const page = (check(await ordered) ?? []) as Row[];
        out.push(...page);
        if (page.length < 1000) return out;
      }
    },
  };
}
