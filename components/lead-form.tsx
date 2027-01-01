"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { Form, options, type Field } from "./ui";
import { duplicates, GBP, PRIORITIES, STATUSES, uid } from "@/lib/domain";
import { CHANNELS, SLOTS } from "@/lib/followups";
import { useStore } from "@/lib/store";
import type { Row } from "@/lib/types";

const schema = z.object({
  email: z.email("Enter a valid email address").nullable(),
  phone: z.string().regex(/^[\d\s()+-]{7,}$/, "Enter a valid phone number").nullable(),
  whatsapp: z.string().regex(/^[\d\s()+-]{7,}$/, "Enter a valid WhatsApp number").nullable(),
});

const SOCIAL = ["facebook", "instagram", "linkedin", "youtube", "tiktok"];

export function LeadForm({ lead }: { lead?: Row }) {
  const { data, add, edit, toast } = useStore();
  const router = useRouter();
  const [matches, setMatches] = useState<ReturnType<typeof duplicates>>([]);
  const [accepted, setAccepted] = useState("");

  const fields: Field[] = [
    { name: "name", label: "Business name", required: true },
    { name: "category_id", label: "Category", type: "select", options: options(data.business_categories) },
    { name: "new_category", label: "…or new category" },
    { name: "market_id", label: "Market", type: "select", options: options(data.markets) },
    { name: "new_market", label: "…or new market / area" },
    { name: "contact_person", label: "Contact person / owner" },
    { name: "phone", type: "tel" },
    { name: "whatsapp", label: "WhatsApp", type: "tel" },
    { name: "email", type: "email" },
    { name: "website_url", label: "Website URL" },
    { name: "has_website", label: "Website available?", type: "select", options: [{ value: "true", label: "Yes" }, { value: "false", label: "No" }] },
    { name: "gbp_status", label: "Google Business Profile", type: "select", options: GBP, required: true },
    { name: "gbp_url", label: "Google Maps / profile URL" },
    ...SOCIAL.map((s) => ({ name: s })),
    { name: "address", label: "Address", wide: true },
    { name: "city" },
    { name: "area", label: "Area / street" },
    { name: "postal_code" },
    { name: "business_type" },
    { name: "lead_source" },
    { name: "online_presence", label: "Online presence notes" },
    { name: "priority", type: "select", options: PRIORITIES, required: true },
    { name: "status", type: "select", options: STATUSES, required: true },
    ...(lead?.next_follow_up_at ? [{ name: "next_follow_up_at", label: "Next follow-up", type: "datetime-local" as const }] : []),
    { name: "description", type: "textarea" },
    { name: "notes", type: "textarea" },
    // follow-ups are added here for a new lead, and edited later on the lead's page
    ...(lead ? [] : CHANNELS.flatMap(([ch, title]) => SLOTS.flatMap((n): Field[] => [
      { name: `${ch}_${n}_at`, label: `${title} follow-up ${n}: date and time`, type: "datetime-local", wide: true, heading: n === 1 ? `${title} follow-ups` : undefined },
      { name: `${ch}_${n}_msg`, label: `${title} message ${n}`, type: "textarea", placeholder: "Leave empty to use the ready-made message" },
    ]))),
  ];

  const initial: Row = lead
    ? { ...lead, ...lead.social_links, has_website: lead.has_website == null ? "" : String(lead.has_website) }
    : { status: "new", priority: "medium", gbp_status: "unknown", city: "Karachi" };

  return (
    <Form
      fields={fields}
      initial={initial}
      submit={matches.length ? "Save anyway" : "Save lead"}
      onCancel={() => router.back()}
      onSubmit={async (v) => {
        const checked = schema.safeParse(v);
        if (!checked.success) throw new Error(checked.error.issues[0].message);
        const { new_category, new_market, has_website, ...row } = v;
        const followUps = CHANNELS.flatMap(([channel]) => SLOTS.flatMap((seq) => {
          const due_at = row[`${channel}_${seq}_at`], message = row[`${channel}_${seq}_msg`];
          delete row[`${channel}_${seq}_at`];
          delete row[`${channel}_${seq}_msg`];
          return due_at || message ? [{ channel, seq, due_at, message }] : [];
        }));
        row.social_links = Object.fromEntries(SOCIAL.filter((s) => row[s]).map((s) => [s, row[s]]));
        SOCIAL.forEach((s) => delete row[s]);
        row.has_website = has_website == null ? (row.website_url ? true : null) : has_website === "true";

        const found = duplicates({ ...row, id: lead?.id }, data.businesses);
        const signature = found.map((m) => m.row.id).join();
        if (found.length && signature !== accepted) {
          setMatches(found);
          setAccepted(signature);
          return false;
        }
        if (new_category) {
          const same = data.business_categories.find((c) => c.name.toLowerCase() === new_category.toLowerCase());
          row.category_id = same?.id ?? (await add("business_categories", { id: uid(), name: new_category }));
        }
        if (new_market) {
          const same = data.markets.find((m) => m.name.toLowerCase() === new_market.toLowerCase());
          row.market_id = same?.id ?? (await add("markets", { id: uid(), name: new_market, city: row.city }));
        }
        let id = lead?.id;
        if (lead) {
          // send only what changed, so edits made elsewhere to other fields are not overwritten
          const changed = Object.fromEntries(
            Object.entries(row).filter(([k, val]) => {
              const old = lead[k];
              if (k === "next_follow_up_at") return new Date(old ?? 0).getTime() !== new Date((val as string) ?? 0).getTime();
              return JSON.stringify(old ?? null) !== JSON.stringify(val);
            }),
          );
          if (Object.keys(changed).length) await edit("businesses", { id, ...changed });
        } else {
          id = await add("businesses", row);
          for (const f of followUps) await add("follow_ups", { ...f, business_id: id });
        }
        toast("Lead saved on this device");
        router.push(`/leads/view?id=${id}`);
        return false;
      }}
    >
      {matches.length > 0 && (
        <div role="alert" className="sm:col-span-2 rounded-lg border border-amber-500 p-3 text-sm">
          <p className="font-semibold">Possible duplicate</p>
          <ul>
            {matches.map((m) => (
              <li key={m.row.id}>
                <a className="underline" target="_blank" href={`/leads/view?id=${m.row.id}`}>{m.row.name}</a> (same {m.why.join(", ")}){m.row.archived_at && " — archived"}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Form>
  );
}
