"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { FollowUps } from "@/components/follow-ups";
import { Contact } from "@/components/lead-list";
import { Badge, Card, Empty, Form, options, Title } from "@/components/ui";
import { ACTIVITY_TYPES, label, safeUrl, score, STATUSES, uid, when } from "@/lib/domain";
import { useStore } from "@/lib/store";

function View() {
  const id = useSearchParams().get("id");
  const { data, add, edit, remove, toast } = useStore();
  const b = data.businesses.find((x) => x.id === id);
  if (!b) return <Empty>Lead not found on this device.</Empty>;

  const client = data.clients.find((c) => c.business_id === b.id);
  const mine = <T extends { business_id?: string }>(rows: T[]) => rows.filter((r) => r.business_id === b.id);
  const activities = mine(data.activities).sort((x, y) => (y as { occurred_at: string }).occurred_at.localeCompare((x as { occurred_at: string }).occurred_at));
  const s = score(b, data.workspaces[0]?.settings?.weights);
  const name = (rows: { id?: string; name?: string }[], key: string) => rows.find((r) => r.id === key)?.name;

  const convert = async () => {
    if (!confirm(`Convert ${b.name} to a client? The record and history stay the same.`)) return;
    await edit("businesses", { id: b.id, status: "converted" });
    if (!client) await add("clients", { business_id: b.id, is_active: true, converted_at: new Date().toISOString() });
    toast("Converted to client");
  };

  const info: [string, string | undefined][] = [
    ["Contact", b.contact_person], ["Phone", b.phone], ["WhatsApp", b.whatsapp], ["Email", b.email],
    ["Category", name(data.business_categories, b.category_id)], ["Market", name(data.markets, b.market_id)],
    ["Address", [b.address, b.area, b.city, b.postal_code].filter(Boolean).join(", ")], ["Type", b.business_type],
    ["Lead source", b.lead_source], ["Website available", b.has_website == null ? "Not checked" : b.has_website ? "Yes" : "No"],
    ["Online presence", b.online_presence], ["Description", b.description], ["Notes", b.notes],
    ["Next follow-up", b.next_follow_up_at && when(b.next_follow_up_at)], ["Added", when(b.created_at)], ["Updated", when(b.updated_at)],
  ];
  const links = [["Website", b.website_url], ["Google profile", b.gbp_url], ...Object.entries(b.social_links ?? {})] as [string, string][];

  return (
    <>
      <Title action={
        <div className="flex flex-wrap gap-2">
          <Contact lead={b} />
          <Link className="btn" href={`/leads/edit?id=${b.id}`}>Edit</Link>
          {!client && <button className="btn btn-primary" onClick={convert}>Convert to Client</button>}
          <button className="btn" onClick={async () => {
            if (b.archived_at || confirm(`Archive ${b.name}? You can restore it later.`))
              await edit("businesses", { id: b.id, archived_at: b.archived_at ? null : new Date().toISOString() });
          }}>{b.archived_at ? "Restore" : "Archive"}</button>
        </div>
      }>{b.name}</Title>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <label className="text-sm">Status{" "}
          <select className="input !inline-block !w-auto" value={b.status} onChange={(e) => edit("businesses", { id: b.id, status: e.target.value })}>
            {STATUSES.map((v) => <option key={v} value={v}>{label(v)}</option>)}
          </select>
        </label>
        <Badge value={b.gbp_status} />
        {client && <Link className="underline text-sm" href="/clients">Client since {when(client.converted_at)}</Link>}
        {b.archived_at && <Badge value="archived" />}
      </div>

      <div className="grid gap-4 lg:grid-cols-2 items-start">
        <div className="grid gap-4 min-w-0">
          <Card title="Details">
            <dl className="text-sm grid grid-cols-[8rem_minmax(0,1fr)] gap-y-2">
              {info.filter(([, v]) => v).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="break-words whitespace-pre-wrap">{v}</dd></div>)}
            </dl>
            <p className="flex flex-wrap gap-3 mt-3 text-sm">
              {links.map(([k, v]) => safeUrl(v) && <a key={k} className="underline" href={safeUrl(v)} target="_blank" rel="noreferrer">{label(k)}</a>)}
            </p>
          </Card>

          <Card title={`Opportunity score: ${s.total}/100`}>
            {s.reasons.length ? <ul className="text-sm">{s.reasons.map((r) => <li key={r.label}>+{r.points} {r.label}</li>)}</ul> : <Empty>Record GBP and website status to see opportunities.</Empty>}
          </Card>

          {b.gbp_status === "needs_improvement" && b.gbp_issues?.length > 0 && (
            <Card title="Profile observations"><ul className="text-sm list-disc pl-4">{b.gbp_issues.map((i: string) => <li key={i}>{i}</li>)}</ul></Card>
          )}

          <Card title="Services">
            {mine(data.business_services).map((link) => (
              <div key={link.service_id} className="flex flex-wrap items-center gap-2 mb-2 text-sm">
                <span className="flex-1">{name(data.services, link.service_id)}</span>
                <select aria-label="Service state" className="input !mt-0 !w-auto" value={link.state} onChange={(e) => edit("business_services", { business_id: b.id, service_id: link.service_id, state: e.target.value })}>
                  {["interested", "active", "completed"].map((v) => <option key={v} value={v}>{label(v)}</option>)}
                </select>
                <input type="date" aria-label="Renewal date" title="Renewal date" className="input !mt-0 !w-auto" value={link.renewal_date ?? ""} onChange={(e) => edit("business_services", { business_id: b.id, service_id: link.service_id, renewal_date: e.target.value || null })} />
                <button className="btn" onClick={() => confirm("Remove this service?") && remove("business_services", link)}>Remove</button>
              </div>
            ))}
            <select aria-label="Add service" className="input" value="" onChange={(e) => e.target.value && add("business_services", { business_id: b.id, service_id: e.target.value, state: "interested" })}>
              <option value="">+ Add service</option>
              {options(data.services.filter((x) => x.is_active !== false && !mine(data.business_services).some((l) => l.service_id === x.id))).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Card>

          <Card title="Tags">
            <div className="flex flex-wrap gap-2 mb-2">
              {mine(data.business_tags).map((l) => (
                <button key={l.tag_id} className="btn" aria-label={`Remove tag ${name(data.tags, l.tag_id)}`} onClick={() => remove("business_tags", l)}>{name(data.tags, l.tag_id)} ×</button>
              ))}
            </div>
            <Form submit="Add tag" fields={[{ name: "tag", required: true, wide: true }]} onSubmit={async ({ tag }) => {
              const tagId = data.tags.find((t) => t.name.toLowerCase() === tag.toLowerCase())?.id ?? (await add("tags", { id: uid(), name: tag }));
              if (!mine(data.business_tags).some((l) => l.tag_id === tagId)) await add("business_tags", { business_id: b.id, tag_id: tagId });
            }} />
          </Card>
        </div>

        <div className="grid gap-4 min-w-0">
          <Card title="Record activity">
            <Form submit="Add activity" fields={[
              { name: "type", type: "select", options: ACTIVITY_TYPES, required: true },
              { name: "occurred_at", label: "Date and time", type: "datetime-local" },
              { name: "description", required: true, wide: true },
              { name: "notes", type: "textarea" },
              { name: "next_follow_up_at", label: "Next follow-up", type: "datetime-local", wide: true },
            ]} initial={{ type: "phone_call" }} onSubmit={async (v) => {
              await add("activities", { ...v, business_id: b.id, occurred_at: v.occurred_at ?? new Date().toISOString() });
              if (v.next_follow_up_at) await edit("businesses", { id: b.id, next_follow_up_at: v.next_follow_up_at });
              toast("Activity recorded");
            }} />
          </Card>
          <Card title="Timeline">
            {!activities.length && <Empty>No activity yet.</Empty>}
            <ol className="border-l border-line pl-4 grid gap-3">
              {activities.map((a) => {
                const x = a as Record<string, string>;
                return (
                  <li key={x.id} className="text-sm">
                    <p className="text-muted">{when(x.occurred_at)} · {label(x.type)}</p>
                    <p className="break-words">{x.type === "status_change" ? x.description.replace(/_/g, " ") : x.description}</p>
                    {x.notes && <p className="text-muted whitespace-pre-wrap break-words">{x.notes}</p>}
                  </li>
                );
              })}
            </ol>
          </Card>
          <Card title="Tasks">
            {mine(data.tasks).map((t) => <p key={t.id} className="text-sm mb-1">{t.status === "done" ? "✓" : "○"} {t.title} <span className="text-muted">{t.due_at && when(t.due_at)}</span></p>)}
            <Link className="underline text-sm" href={`/tasks?business=${b.id}`}>Add or manage tasks</Link>
          </Card>
          <FollowUps lead={b} />
        </div>
      </div>
    </>
  );
}
export default function Page() {
  return <Suspense><View /></Suspense>;
}
