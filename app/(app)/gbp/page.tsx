"use client";
import Link from "next/link";
import { useState } from "react";
import { LeadList } from "@/components/lead-list";
import { Card, Form, options, Title } from "@/components/ui";
import { duplicates, GBP, GBP_ISSUES, label, safeUrl } from "@/lib/domain";
import { useStore } from "@/lib/store";

export default function Gbp() {
  const { data, add, edit, toast } = useStore();
  const [group, setGroup] = useState("missing");
  const [assess, setAssess] = useState("");
  const [draft, setDraft] = useState<{ url: string; name: string } | null>(null);
  const live = data.businesses.filter((b) => !b.archived_at);
  const selected = live.find((b) => b.id === assess);

  return (
    <>
      <Title>Google Business Profiles</Title>

      <Card title="Add from a Maps link" className="mb-4">
        <p className="text-sm text-muted mb-3">Paste a link, open it, then type the details you verify. Details are not fetched automatically.</p>
        {!draft ? (
          <Form submit="Review" fields={[{ name: "url", label: "Google Maps / profile URL", required: true, wide: true }]} onSubmit={({ url }) => {
            const safe = safeUrl(url);
            if (!safe || !/(^|\.)(google\.[a-z.]+|goo\.gl|g\.page)$/.test(new URL(safe).hostname)) throw new Error("That is not a Google Maps or Business Profile link");
            // long Maps links carry the business name in the path
            const found = new URL(safe).pathname.match(/\/place\/([^/]+)/)?.[1];
            let name = "";
            try { name = found ? decodeURIComponent(found.replace(/\+/g, " ")) : ""; } catch {}
            setDraft({ url: safe, name });
          }} />
        ) : (
          <>
            <p className="text-sm mb-3"><a className="underline" href={draft.url} target="_blank" rel="noreferrer">Open the profile</a> and check the details.</p>
            <Form submit="Save as lead" onCancel={() => setDraft(null)} initial={{ name: draft.name, gbp_status: "existing" }} fields={[
              { name: "name", label: "Business name", required: true },
              { name: "phone", type: "tel" },
              { name: "website_url", label: "Website" },
              { name: "address" },
              { name: "market_id", label: "Market", type: "select", options: options(data.markets) },
              { name: "gbp_status", label: "Profile", type: "select", options: ["existing", "needs_improvement"], required: true },
            ]} onSubmit={async (v) => {
              const row = { ...v, gbp_url: draft.url, has_website: v.website_url ? true : null, status: "new", priority: "medium" };
              const dup = duplicates(row, data.businesses);
              if (dup.length && !confirm(`Possible duplicate of ${dup.map((d) => d.row.name).join(", ")}. Save anyway?`)) return false;
              await add("businesses", row);
              setDraft(null);
              toast("Lead saved");
            }} />
          </>
        )}
      </Card>

      <Card title="Assess a profile" className="mb-4">
        <select aria-label="Business to assess" className="input" value={assess} onChange={(e) => setAssess(e.target.value)}>
          <option value="">Choose a business…</option>
          {options(live).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {selected && (
          <form key={selected.id} className="mt-3 grid gap-2 text-sm" onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            await edit("businesses", { id: selected.id, gbp_status: String(f.get("status")), gbp_issues: f.getAll("issue").map(String) });
            toast("Assessment saved");
          }}>
            <select name="status" aria-label="Profile status" className="input" defaultValue={selected.gbp_status}>
              {GBP.map((g) => <option key={g} value={g}>{label(g)}</option>)}
            </select>
            <fieldset className="grid sm:grid-cols-2 gap-1">
              <legend className="text-muted mb-1">Observations you have verified</legend>
              {GBP_ISSUES.map((i) => <label key={i} className="flex items-center gap-2 min-h-8"><input type="checkbox" name="issue" value={i} defaultChecked={selected.gbp_issues?.includes(i)} />{i}</label>)}
            </fieldset>
            <div className="flex gap-3 items-center"><button className="btn btn-primary">Save assessment</button><Link className="underline" href={`/leads/view?id=${selected.id}`}>Open record</Link></div>
          </form>
        )}
      </Card>

      <div className="flex flex-wrap gap-2 mb-3">
        {["missing", "existing", "needs_improvement", "unknown"].map((g) => (
          <button key={g} className={`btn ${group === g ? "btn-primary" : ""}`} aria-pressed={group === g} onClick={() => setGroup(g)}>
            {g === "unknown" ? "Not checked" : `GBP ${label(g)}`} ({live.filter((b) => (b.gbp_status ?? "unknown") === g).length})
          </button>
        ))}
      </div>
      <LeadList key={group} rows={data.businesses} fixed={{ gbp_status: group }} />
    </>
  );
}
