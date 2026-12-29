"use client";
import Link from "next/link";
import { useState } from "react";
import { Badge, Empty, options } from "./ui";
import { GBP, label, PRIORITIES, score, STATUSES, waLink } from "@/lib/domain";
import { useStore } from "@/lib/store";
import type { Row } from "@/lib/types";

export type Filters = Partial<Record<"q" | "status" | "gbp_status" | "market_id" | "category_id" | "priority" | "show" | "sort", string>>;
const SIZE = 25;

export function applyFilters(rows: Row[], f: Filters, markets: Row[], weights: Row) {
  const q = (f.q ?? "").toLowerCase().trim();
  const marketName = new Map(markets.map((m) => [m.id, m.name]));
  const out = rows.filter((b) =>
    (f.show === "archived" ? b.archived_at : !b.archived_at) &&
    (!f.status || b.status === f.status) &&
    (!f.gbp_status || b.gbp_status === f.gbp_status) &&
    (!f.market_id || b.market_id === f.market_id) &&
    (!f.category_id || b.category_id === f.category_id) &&
    (!f.priority || b.priority === f.priority) &&
    (!q || [b.name, b.phone, b.whatsapp, b.email, b.website_url, b.contact_person, b.area, marketName.get(b.market_id)]
      .some((v) => v?.toLowerCase().includes(q))));
  return out.sort((a, b) =>
    f.sort === "name" ? a.name.localeCompare(b.name)
    : f.sort === "score" ? score(b, weights).total - score(a, weights).total
    : (b.created_at ?? "").localeCompare(a.created_at ?? ""));
}

export function Contact({ lead }: { lead: Row }) {
  const wa = waLink(lead.whatsapp || lead.phone);
  return (
    <span className="flex gap-2">
      {lead.phone && <a className="btn" href={`tel:${lead.phone}`}>Call</a>}
      {wa && <a className="btn" href={wa} target="_blank" rel="noreferrer">WhatsApp</a>}
    </span>
  );
}

export function LeadList({ rows, initial = {}, fixed = {} }: { rows: Row[]; initial?: Filters; fixed?: Filters }) {
  const { data, add, remove, toast } = useStore();
  const [filters, setFilters] = useState<Filters>(initial);
  const [page, setPage] = useState(0);
  const set = (k: keyof Filters, v: string) => { setFilters({ ...filters, [k]: v }); setPage(0); };
  const weights = data.workspaces[0]?.settings?.weights;
  const found = applyFilters(rows, { ...filters, ...fixed }, data.markets, weights);
  const pages = Math.max(1, Math.ceil(found.length / SIZE));
  const current = Math.min(page, pages - 1);
  const shown = found.slice(current * SIZE, (current + 1) * SIZE);
  const market = (id: string) => data.markets.find((m) => m.id === id)?.name ?? "—";

  const select = (k: keyof Filters, all: string, opts: { value: string; label: string }[]) =>
    k in fixed ? null : (
      <select aria-label={all} className="input !mt-0 !w-auto" value={filters[k] ?? ""} onChange={(e) => set(k, e.target.value)}>
        <option value="">{all}</option>
        {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  const list = (v: string[]) => v.map((value) => ({ value, label: label(value) }));

  return (
    <>
      <div className="flex flex-wrap gap-2 mb-3">
        <input type="search" aria-label="Search" placeholder="Name, phone, email, website, market…" className="input !mt-0 !w-full sm:!w-72" value={filters.q ?? ""} onChange={(e) => set("q", e.target.value)} />
        {select("status", "All statuses", list(STATUSES))}
        {select("gbp_status", "Any GBP", list(GBP))}
        {select("market_id", "All markets", options(data.markets))}
        {select("category_id", "All categories", options(data.business_categories))}
        {select("priority", "Any priority", list(PRIORITIES))}
        {select("show", "Active", [{ value: "archived", label: "Archived" }])}
        {select("sort", "Newest first", [{ value: "name", label: "Name" }, { value: "score", label: "Opportunity score" }])}
      </div>
      <div className="flex flex-wrap items-center gap-2 mb-3 text-sm">
        <span className="text-muted">{found.length} result(s)</span>
        {data.saved_views.map((v) => (
          <span key={v.id} className="inline-flex rounded-full border border-line">
            <button className="px-3 py-1 cursor-pointer" onClick={() => { setFilters(v.filters); setPage(0); }}>{v.name}</button>
            <button aria-label={`Delete view ${v.name}`} className="pr-3 text-muted cursor-pointer" onClick={() => confirm(`Delete view "${v.name}"?`) && remove("saved_views", v)}>×</button>
          </span>
        ))}
        <button className="underline cursor-pointer" onClick={async () => {
          const name = prompt("Name for this filter view")?.trim();
          if (name) { await add("saved_views", { name, filters }); toast("View saved"); }
        }}>Save view</button>
      </div>

      {!found.length ? <div className="card"><Empty>No businesses match. <Link className="underline" href="/leads/new">Add a lead</Link></Empty></div> : (
        <>
          <div className="card overflow-x-auto hidden md:block">
            <table className="w-full text-sm text-left">
              <thead className="text-muted border-b border-line">
                <tr>{["Business", "Market", "Phone", "Status", "GBP", "Priority", "Score"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>
                {shown.map((b) => (
                  <tr key={b.id} className="border-b border-line last:border-0">
                    <td className="p-3"><Link className="font-medium hover:underline" href={`/leads/view?id=${b.id}`}>{b.name}</Link></td>
                    <td className="p-3">{market(b.market_id)}</td>
                    <td className="p-3 whitespace-nowrap">{b.phone || "—"}</td>
                    <td className="p-3"><Badge value={b.status} /></td>
                    <td className="p-3"><Badge value={b.gbp_status} /></td>
                    <td className="p-3"><Badge value={b.priority} /></td>
                    <td className="p-3">{score(b, weights).total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="md:hidden grid gap-3">
            {shown.map((b) => (
              <li key={b.id} className="card p-3">
                <Link className="font-medium block break-words" href={`/leads/view?id=${b.id}`}>{b.name}</Link>
                <p className="text-sm text-muted">{market(b.market_id)} · Score {score(b, weights).total}</p>
                <div className="flex flex-wrap gap-1 my-2"><Badge value={b.status} /><Badge value={b.gbp_status} /></div>
                <Contact lead={b} />
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <div className="flex items-center justify-center gap-3 mt-4 text-sm">
              <button className="btn" disabled={!current} onClick={() => setPage(current - 1)}>Previous</button>
              Page {current + 1} of {pages}
              <button className="btn" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</button>
            </div>
          )}
        </>
      )}
    </>
  );
}
