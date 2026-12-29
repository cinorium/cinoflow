"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { applyFilters, LeadList } from "@/components/lead-list";
import { Card, Empty, Form, options, Title } from "@/components/ui";
import { label } from "@/lib/domain";
import { useStore } from "@/lib/store";

const STATES = ["planned", "active", "paused", "completed"];
const REACHED = ["contacted", "interested", "follow_up_required", "proposal_sent", "negotiation", "converted", "not_interested", "lost"];

function Campaigns() {
  const id = useSearchParams().get("id");
  const { data, add, edit, remove, toast } = useStore();
  const members = (cid: string) => {
    const ids = new Set(data.campaign_businesses.filter((l) => l.campaign_id === cid).map((l) => l.business_id));
    return data.businesses.filter((b) => ids.has(b.id) && !b.archived_at);
  };
  const stats = (cid: string) => {
    const m = members(cid);
    const reached = m.filter((b) => REACHED.includes(b.status)).length;
    return `${m.length} businesses · ${reached} contacted · ${m.filter((b) => b.status === "converted").length} converted · ${m.length ? Math.round((reached / m.length) * 100) : 0}% progress`;
  };
  const campaign = data.campaigns.find((c) => c.id === id);

  if (campaign) {
    const current = members(campaign.id);
    const inIt = new Set(current.map((b) => b.id));
    const available = applyFilters(data.businesses, { sort: "name" }, data.markets, {}).filter((b) => !inIt.has(b.id));
    const fromMarket = available.filter((b) => b.market_id === campaign.market_id);
    return (
      <>
        <Title action={<Link className="btn" href="/campaigns">All campaigns</Link>}>{campaign.name}</Title>
        <Card className="mb-4">
          <p className="text-sm mb-2">{stats(campaign.id)}</p>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Campaign state" className="input !w-auto" value={campaign.state} onChange={(e) => edit("campaigns", { id: campaign.id, state: e.target.value })}>
              {STATES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
            </select>
            <select aria-label="Add business" className="input !w-full sm:!w-72" value="" onChange={(e) => e.target.value && add("campaign_businesses", { campaign_id: campaign.id, business_id: e.target.value })}>
              <option value="">+ Add a business…</option>
              {options(available).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <button className="btn mt-1" disabled={!fromMarket.length} onClick={async () => {
              for (const b of fromMarket) await add("campaign_businesses", { campaign_id: campaign.id, business_id: b.id });
              toast(`${fromMarket.length} added`);
            }}>Add all from this market ({fromMarket.length})</button>
          </div>
          {current.length > 0 && (
            <select aria-label="Remove business" className="input sm:!w-72" value="" onChange={(e) => e.target.value && confirm("Remove from this campaign? The lead is kept.") && remove("campaign_businesses", { campaign_id: campaign.id, business_id: e.target.value })}>
              <option value="">Remove a business from campaign…</option>
              {options(current).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          )}
        </Card>
        <LeadList rows={current} />
      </>
    );
  }

  return (
    <>
      <Title>Markets & Campaigns</Title>
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <div className="grid gap-4">
          <Card title="Campaigns">
            {!data.campaigns.length && <Empty>No campaigns yet. Add a market first, then a campaign.</Empty>}
            <ul className="grid gap-3">
              {data.campaigns.map((c) => (
                <li key={c.id} className="text-sm">
                  <Link className="font-medium underline" href={`/campaigns?id=${c.id}`}>{c.name}</Link> <span className="text-muted">({label(c.state)})</span>
                  <p className="text-muted">{data.markets.find((m) => m.id === c.market_id)?.name} · {stats(c.id)}</p>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="New campaign">
            <Form submit="Create campaign" initial={{ state: "active" }} fields={[
              { name: "name", required: true, wide: true },
              { name: "market_id", label: "Market", type: "select", options: options(data.markets), required: true },
              { name: "service_id", label: "Service", type: "select", options: options(data.services.filter((s) => s.is_active !== false)) },
              { name: "state", type: "select", options: STATES, required: true },
              { name: "notes", type: "textarea" },
            ]} onSubmit={async (v) => { await add("campaigns", v); toast("Campaign created"); }} />
          </Card>
        </div>
        <Card title="Markets">
          <ul className="mb-4 grid gap-2 text-sm">
            {data.markets.map((m) => (
              <li key={m.id}><Link className="underline" href={`/leads?market_id=${m.id}`}>{m.name}</Link> <span className="text-muted">{m.city} · {data.businesses.filter((b) => b.market_id === m.id && !b.archived_at).length} businesses</span></li>
            ))}
          </ul>
          <Form submit="Add market" initial={{ city: "Karachi", country: "Pakistan" }} fields={[{ name: "name", required: true, wide: true }, { name: "city" }, { name: "country" }]}
            onSubmit={async (v) => { await add("markets", v); toast("Market added"); }} />
        </Card>
      </div>
    </>
  );
}
export default function Page() {
  return <Suspense><Campaigns /></Suspense>;
}
