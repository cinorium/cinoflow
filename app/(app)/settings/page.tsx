"use client";
import { InstallCard } from "@/components/install";
import { RemindersCard } from "@/components/reminders";
import { Card, Empty, Form, Title } from "@/components/ui";
import { parseCsv, toCsv } from "@/lib/csv";
import { duplicates, GBP, label, PRIORITIES, RULES, STATUSES } from "@/lib/domain";
import { useStore } from "@/lib/store";
import { resolveConflict } from "@/lib/sync";
import { TABLES, type Row } from "@/lib/types";

const COLS = ["name", "contact_person", "phone", "whatsapp", "email", "website_url", "gbp_url", "address", "area", "city", "status", "gbp_status", "priority", "lead_source", "notes"];

function download(name: string, content: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function Settings() {
  const { db, data, outbox, state, error, sync, add, edit, toast, signOut } = useStore();
  const ws = data.workspaces[0];

  const importCsv = async (file: File) => {
    const rows = parseCsv(await file.text());
    const known: Row[] = [...data.businesses];
    const fresh: Row[] = [];
    let skipped = 0, dup = 0;
    for (const r of rows) {
      if (!r.name) { skipped++; continue; }
      const row: Row = Object.fromEntries(COLS.filter((c) => r[c]).map((c) => [c, r[c]]));
      row.status = STATUSES.includes(row.status) ? row.status : "new";
      row.gbp_status = GBP.includes(row.gbp_status) ? row.gbp_status : "unknown";
      row.priority = PRIORITIES.includes(row.priority) ? row.priority : "medium";
      if (row.website_url) row.has_website = true;
      if (duplicates(row, known).length) { dup++; continue; }
      known.push(row);
      fresh.push(row);
    }
    if (!confirm(`Import ${fresh.length} new businesses? ${dup} possible duplicate(s) and ${skipped} row(s) without a name will be skipped.`)) return;
    for (const r of fresh) await add("businesses", r);
    toast(`${fresh.length} imported`);
  };

  return (
    <>
      <Title>Settings</Title>
      <div className="grid md:grid-cols-2 gap-4 items-start">
        <Card title="Synchronization">
          <p className="text-sm mb-2">Status: <b>{label(state)}</b> · {outbox.length} waiting</p>
          {error && <p role="alert" className="text-sm text-red-600 mb-2">{error}</p>}
          <button className="btn" onClick={() => void sync()}>Sync now</button>
          <ul className="mt-3 grid gap-3 text-sm">
            {outbox.filter((p) => p.state !== "pending").map((p) => (
              <li key={p.id} className="rounded-lg border border-line p-2 break-words">
                <p className="font-medium">{label(p.table)}: {p.patch.name ?? p.patch.title ?? data[p.table].find((r) => r._key === p.key)?.name ?? p.key}</p>
                {p.state === "failed" ? <p className="text-red-600">{p.error}</p> : (
                  <>
                    <p>This record was also changed somewhere else.</p>
                    <ul className="text-muted">{Object.keys(p.patch).filter((k) => !["id", "updated_at", "workspace_id"].includes(k)).map((k) => <li key={k}>{label(k)}: yours “{String(p.patch[k])}”, server “{String(p.server?.[k])}”</li>)}</ul>
                    <div className="flex gap-2 mt-1">
                      <button className="btn" onClick={async () => { await resolveConflict(db, p, "mine"); void sync(); }}>Keep mine</button>
                      <button className="btn" onClick={async () => { if (confirm("Discard your change to this record?")) { await resolveConflict(db, p, "server"); void sync(); } }}>Keep server</button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Card>

        <RemindersCard />

        <InstallCard />

        <Card title="Appearance and account">
          <div className="flex flex-wrap gap-2">
            {["light", "dark"].map((t) => (
              <button key={t} className="btn" onClick={() => { localStorage.theme = t; document.documentElement.classList.toggle("dark", t === "dark"); }}>{label(t)} mode</button>
            ))}
            <button className="btn" onClick={signOut}>Sign out</button>
          </div>
        </Card>

        <Card title="Import and export">
          <p className="text-sm text-muted mb-2">CSV columns: {COLS.join(", ")}</p>
          <input type="file" accept=".csv,text/csv" aria-label="Import CSV" className="input" onChange={async (e) => {
            const input = e.currentTarget;
            if (input.files?.[0]) await importCsv(input.files[0]);
            input.value = "";
          }} />
          <div className="flex flex-wrap gap-2 mt-2">
            <button className="btn" disabled={!data.businesses.length} onClick={() => download("cinoflow-leads.csv", toCsv(data.businesses, COLS), "text/csv")}>Export leads CSV</button>
            <button className="btn" onClick={() => download("cinoflow-backup.json", JSON.stringify(Object.fromEntries(Object.keys(TABLES).map((t) => [t, data[t as keyof typeof TABLES]])), null, 2), "application/json")}>Full backup (JSON)</button>
          </div>
        </Card>

        <Card title="Opportunity score points">
          {!ws ? <Empty>Not loaded.</Empty> : (
            <Form key={JSON.stringify(ws.settings)} submit="Save points"
              initial={Object.fromEntries(RULES.map((r) => [r.key, ws.settings?.weights?.[r.key] ?? r.points]))}
              fields={RULES.map((r) => ({ name: r.key, label: r.label, type: "number" as const, required: true }))}
              onSubmit={async (weights) => { await edit("workspaces", { id: ws.id, settings: { ...ws.settings, weights } }); toast("Saved"); return false; }} />
          )}
        </Card>

        <Card title="Possible duplicates" className="md:col-span-2">
          {(() => {
            const seen = new Set<string>();
            const pairs = data.businesses.flatMap((b) => duplicates(b, data.businesses).filter((d) => !seen.has(d.row.id + b.id)).map((d) => { seen.add(b.id + d.row.id); return { a: b, b: d.row, why: d.why }; }));
            return pairs.length ? <ul className="text-sm grid gap-1">{pairs.slice(0, 50).map((p) => <li key={p.a.id + p.b.id}><a className="underline" href={`/leads/view?id=${p.a.id}`}>{p.a.name}</a> and <a className="underline" href={`/leads/view?id=${p.b.id}`}>{p.b.name}</a> (same {p.why.join(", ")})</li>)}</ul> : <Empty>None found.</Empty>;
          })()}
        </Card>
      </div>
    </>
  );
}
