"use client";
import Link from "next/link";
import { Contact } from "@/components/lead-list";
import { Card, Empty, Form, Title } from "@/components/ui";
import { label, when } from "@/lib/domain";
import { useStore } from "@/lib/store";

export default function Clients() {
  const { data, add, edit, remove, toast } = useStore();
  return (
    <>
      <Title>Clients</Title>
      {!data.clients.length && <Card><Empty>No clients yet. Open a lead and use “Convert to Client”.</Empty></Card>}
      <div className="grid gap-4">
        {data.clients.map((c) => {
          const b = data.businesses.find((x) => x.id === c.business_id);
          if (!b) return null;
          const services = data.business_services.filter((l) => l.business_id === b.id);
          const records = data.client_records.filter((r) => r.business_id === b.id);
          return (
            <Card key={c.id} title={<Link className="underline" href={`/leads/view?id=${b.id}`}>{b.name}</Link>}>
              <p className="text-sm text-muted">{[b.contact_person, b.phone, b.email].filter(Boolean).join(" · ")} · Client since {when(c.converted_at)}</p>
              <div className="flex flex-wrap gap-2 my-2">
                <Contact lead={b} />
                <button className="btn" onClick={() => edit("clients", { id: c.id, is_active: !c.is_active })}>{c.is_active ? "Active — mark inactive" : "Inactive — reactivate"}</button>
              </div>
              <p className="text-sm">Services: {services.map((s) => `${data.services.find((x) => x.id === s.service_id)?.name} (${label(s.state)}${s.renewal_date ? `, renews ${s.renewal_date}` : ""})`).join(", ") || "none yet — add them on the record"}</p>
              <ul className="my-2 grid gap-1 text-sm">
                {records.map((r) => (
                  <li key={r.id} className="flex flex-wrap gap-2 items-center">
                    <span className="flex-1 min-w-0 break-words">{label(r.kind)}: {r.title}{r.amount != null && ` · Rs ${Number(r.amount).toLocaleString()}`}{r.status && ` · ${r.status}`}{r.record_date && ` · ${r.record_date}`}</span>
                    <button className="underline text-muted cursor-pointer" onClick={() => confirm("Delete this record?") && remove("client_records", r)}>Delete</button>
                  </li>
                ))}
              </ul>
              <details className="text-sm">
                <summary className="cursor-pointer">Add project, proposal or payment</summary>
                <div className="mt-2">
                  <Form submit="Add" initial={{ kind: "project" }} fields={[
                    { name: "kind", type: "select", options: ["project", "proposal", "payment"], required: true },
                    { name: "title", required: true },
                    { name: "status" },
                    { name: "amount", type: "number" },
                    { name: "record_date", label: "Date", type: "date" },
                    { name: "notes" },
                  ]} onSubmit={async (v) => { await add("client_records", { ...v, business_id: b.id }); toast("Saved"); }} />
                </div>
              </details>
              <details className="text-sm mt-2">
                <summary className="cursor-pointer">Additional service opportunities</summary>
                <Form submit="Save" initial={c} fields={[{ name: "opportunities", type: "textarea" }]} onSubmit={async (v) => { await edit("clients", { id: c.id, ...v }); toast("Saved"); return false; }} />
              </details>
            </Card>
          );
        })}
      </div>
    </>
  );
}
