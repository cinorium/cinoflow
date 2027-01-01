"use client";
import Link from "next/link";
import { Card, Empty, Title } from "@/components/ui";
import { due, label, when } from "@/lib/domain";
import { useStore } from "@/lib/store";

export default function Dashboard() {
  const { data } = useStore();
  const all = data.businesses.filter((b) => !b.archived_at);
  const count = (f: (b: (typeof all)[number]) => boolean) => all.filter(f).length;
  const stats: [string, number, string][] = [
    ["Total businesses", all.length, "/leads"],
    ["New leads", count((b) => b.status === "new"), "/leads?status=new"],
    ["Without GBP", count((b) => b.gbp_status === "missing"), "/leads?gbp_status=missing"],
    ["With GBP", count((b) => b.gbp_status === "existing"), "/leads?gbp_status=existing"],
    ["GBP needs work", count((b) => b.gbp_status === "needs_improvement"), "/leads?gbp_status=needs_improvement"],
    ["Follow-up required", count((b) => b.status === "follow_up_required" || ["overdue", "today"].includes(due(b.next_follow_up_at) ?? "")), "/tasks"],
    ["Interested", count((b) => b.status === "interested"), "/leads?status=interested"],
    ["Converted", count((b) => b.status === "converted"), "/leads?status=converted"],
    ["Active clients", data.clients.filter((c) => c.is_active && all.some((b) => b.id === c.business_id)).length, "/clients"],
  ];
  const followUps = [
    ...all.filter((b) => b.next_follow_up_at).map((b) => ({ id: b.id, at: b.next_follow_up_at, text: b.name, href: `/leads/view?id=${b.id}` })),
    ...data.tasks.filter((t) => t.status === "open" && t.due_at).map((t) => ({ id: t.id, at: t.due_at, text: t.title, href: "/tasks" })),
    ...data.follow_ups.filter((f) => f.due_at && !f.sent_at && all.some((b) => b.id === f.business_id)).map((f) => ({ id: f.id, at: f.due_at, text: `${label(f.channel)} ${f.seq}: ${all.find((b) => b.id === f.business_id)?.name}`, href: `/leads/view?id=${f.business_id}` })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const recent = [...data.activities].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)).slice(0, 8);
  const list = (items: typeof followUps, empty: string) =>
    items.length ? <ul className="grid gap-2 text-sm">{items.slice(0, 8).map((f) => <li key={f.id}><Link className="hover:underline" href={f.href}>{f.text}</Link><span className="block text-muted">{when(f.at)}</span></li>)}</ul> : <Empty>{empty}</Empty>;

  return (
    <>
      <Title>Dashboard</Title>
      {!all.length && <Card className="mb-4"><Empty>No businesses yet. <Link href="/leads/new" className="underline">Add your first lead</Link></Empty></Card>}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
        {stats.map(([name, n, href]) => (
          <Link key={name} href={href} className="card p-4 hover:border-accent">
            <p className="text-sm text-muted">{name}</p>
            <p className="text-3xl font-semibold">{n}</p>
          </Link>
        ))}
      </div>
      <div className="grid md:grid-cols-3 gap-4 items-start">
        <Card title="Overdue follow-ups">{list(followUps.filter((f) => due(f.at) === "overdue"), "Nothing overdue.")}</Card>
        <Card title="Upcoming follow-ups">{list(followUps.filter((f) => due(f.at) !== "overdue"), "Nothing scheduled.")}</Card>
        <Card title="Recent activities">
          {recent.length ? <ul className="grid gap-2 text-sm">{recent.map((a) => <li key={a.id}><Link className="hover:underline" href={`/leads/view?id=${a.business_id}`}>{data.businesses.find((b) => b.id === a.business_id)?.name}</Link><span className="block text-muted">{label(a.type)} · {when(a.occurred_at)}</span></li>)}</ul> : <Empty>No activity yet.</Empty>}
        </Card>
      </div>
    </>
  );
}
