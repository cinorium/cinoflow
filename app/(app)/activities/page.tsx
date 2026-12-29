"use client";
import Link from "next/link";
import { useState } from "react";
import { Card, Empty, Title } from "@/components/ui";
import { ACTIVITY_TYPES, label, when } from "@/lib/domain";
import { useStore } from "@/lib/store";

export default function Activities() {
  const { data } = useStore();
  const [type, setType] = useState("");
  const [limit, setLimit] = useState(50);
  const rows = data.activities.filter((a) => !type || a.type === type).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  return (
    <>
      <Title action={
        <select aria-label="Activity type" className="input !w-auto" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All types</option>
          {[...ACTIVITY_TYPES, "status_change"].map((t) => <option key={t} value={t}>{label(t)}</option>)}
        </select>
      }>Activities</Title>
      <Card>
        {!rows.length && <Empty>No activity yet. Record it from a lead’s page.</Empty>}
        <ul className="grid gap-3 text-sm">
          {rows.slice(0, limit).map((a) => (
            <li key={a.id}>
              <Link className="font-medium hover:underline" href={`/leads/view?id=${a.business_id}`}>{data.businesses.find((b) => b.id === a.business_id)?.name}</Link>
              <p className="text-muted">{when(a.occurred_at)} · {label(a.type)}</p>
              <p className="break-words">{a.type === "status_change" ? a.description.replace(/_/g, " ") : a.description}</p>
            </li>
          ))}
        </ul>
        {rows.length > limit && <button className="btn mt-3" onClick={() => setLimit(limit + 50)}>Show more</button>}
      </Card>
    </>
  );
}
