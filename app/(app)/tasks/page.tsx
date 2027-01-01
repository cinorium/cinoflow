"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Badge, Card, Empty, Form, options, Title } from "@/components/ui";
import { due, PRIORITIES, when } from "@/lib/domain";
import { useStore } from "@/lib/store";
import type { Row } from "@/lib/types";

function Tasks() {
  const preset = useSearchParams().get("business");
  const { data, add, edit, toast } = useStore();
  const [editing, setEditing] = useState<Row | null>(null);
  const live = data.businesses.filter((b) => !b.archived_at);
  const fields = [
    { name: "title", required: true, wide: true },
    { name: "due_at", label: "Due", type: "datetime-local" as const },
    { name: "priority", type: "select" as const, options: PRIORITIES, required: true },
    { name: "business_id", label: "Lead / client", type: "select" as const, options: options(live) },
    { name: "campaign_id", label: "Campaign", type: "select" as const, options: options(data.campaigns) },
    { name: "description", type: "textarea" as const },
    { name: "notes", type: "textarea" as const },
  ];
  const save = async (v: Row) => {
    if (v.business_id && v.campaign_id) throw new Error("Choose a lead/client or a campaign, not both");
    if (editing) await edit("tasks", { id: editing.id, ...v });
    else await add("tasks", { ...v, status: "open" });
    setEditing(null);
    toast("Task saved");
  };

  // follow-ups stored on a lead are listed next to tasks
  const items = [
    ...data.tasks.filter((t) => t.status !== "cancelled").map((t) => ({ kind: "task" as const, row: t, at: t.due_at, done: t.status === "done" })),
    ...live.filter((b) => b.next_follow_up_at).map((b) => ({ kind: "follow" as const, row: b, at: b.next_follow_up_at, done: false })),
    ...data.follow_ups.filter((f) => f.due_at && live.some((b) => b.id === f.business_id)).map((f) => ({ kind: "message" as const, row: f, at: f.due_at, done: Boolean(f.sent_at) })),
  ].sort((a, b) => (a.at ?? "9").localeCompare(b.at ?? "9"));

  const reschedule = (i: (typeof items)[number], value: string) => {
    if (!value) return;
    const at = new Date(value).toISOString();
    if (i.kind === "task") edit("tasks", { id: i.row.id, due_at: at });
    else if (i.kind === "message") edit("follow_ups", { id: i.row.id, due_at: at, sent_at: null });
    else edit("businesses", { id: i.row.id, next_follow_up_at: at });
  };

  const group = (title: string, list: typeof items) => (
    <Card title={`${title} (${list.length})`}>
      {!list.length && <Empty>Nothing here.</Empty>}
      <ul className="grid gap-3">
        {list.map((i) => {
          const target = i.kind === "follow" ? i.row : live.find((b) => b.id === i.row.business_id);
          const message = i.kind === "message" ? `${i.row.channel === "email" ? "Email" : "WhatsApp"} follow-up ${i.row.seq}: ${target?.name}` : "";
          const campaign = data.campaigns.find((c) => c.id === i.row.campaign_id);
          return (
            <li key={i.kind + i.row.id} className="border-b border-line pb-3 last:border-0 text-sm">
              <p className="font-medium break-words">{i.kind === "follow" ? `Follow up: ${i.row.name}` : i.kind === "message" ? message : i.row.title}</p>
              <p className="text-muted">{when(i.at)} {i.kind === "task" && <Badge value={i.row.priority} />}</p>
              {target && <Link className="underline" href={`/leads/view?id=${target.id}`}>{target.name}</Link>}
              {campaign && <Link className="underline" href={`/campaigns?id=${campaign.id}`}>{campaign.name}</Link>}
              <div className="flex flex-wrap gap-2 mt-1">
                <button className="btn" onClick={() => {
                  if (i.kind === "follow") edit("businesses", { id: i.row.id, next_follow_up_at: null });
                  else if (i.kind === "message") edit("follow_ups", { id: i.row.id, sent_at: i.done ? null : new Date().toISOString() });
                  else edit("tasks", { id: i.row.id, status: i.done ? "open" : "done", completed_at: i.done ? null : new Date().toISOString() });
                }}>{i.done ? "Reopen" : "Mark done"}</button>
                {!i.done && <input type="datetime-local" aria-label="Reschedule" className="input !mt-0 !w-auto" onBlur={(e) => reschedule(i, e.target.value)} />}
                {i.kind === "task" && <button className="btn" onClick={() => { setEditing(i.row); scrollTo(0, 0); }}>Edit</button>}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
  const open = items.filter((i) => !i.done);
  return (
    <>
      <Title>Follow-ups & Tasks</Title>
      <Card title={editing ? "Edit task" : "New task"} className="mb-4">
        <Form key={editing?.id ?? "new"} fields={fields} initial={editing ?? { priority: "medium", business_id: preset }} submit="Save task"
          onSubmit={save} onCancel={editing ? () => setEditing(null) : undefined} />
      </Card>
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        {group("Overdue", open.filter((i) => due(i.at) === "overdue"))}
        {group("Today", open.filter((i) => due(i.at) === "today"))}
        {group("Upcoming and undated", open.filter((i) => !i.at || due(i.at) === "upcoming"))}
        {group("Completed", items.filter((i) => i.done).reverse().slice(0, 50))}
      </div>
    </>
  );
}
export default function Page() {
  return <Suspense><Tasks /></Suspense>;
}
