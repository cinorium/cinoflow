"use client";
import { Card } from "./ui";
import { when } from "@/lib/domain";
import { calendarLink, CHANNELS, messageFor, sendLink, SLOTS, subjectFor } from "@/lib/followups";
import { useStore } from "@/lib/store";
import type { Row } from "@/lib/types";

const local = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

function Slot({ lead, channel, name, seq, row }: { lead: Row; channel: string; name: string; seq: number; row?: Row }) {
  const { add, edit, toast } = useStore();
  return (
    <details className="rounded-lg border border-line p-2">
      <summary className="cursor-pointer text-sm">
        {name} follow-up {seq}: <span className="text-muted">{row?.sent_at ? `opened to send ${when(row.sent_at)}` : row?.due_at ? when(row.due_at) : "not scheduled"}</span>
      </summary>
      <form
        key={row?.updated_at ?? "new"}
        className="mt-2 grid gap-2 text-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          const send = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "send";
          const f = new FormData(e.currentTarget);
          const at = String(f.get("due_at") ?? "");
          const message = String(f.get("message") ?? "").trim();
          const subject = String(f.get("subject") ?? "").trim();
          const values: Row = {
            due_at: at ? new Date(at).toISOString() : null,
            message: message === messageFor(lead, seq) ? null : message || null,
          };
          if (channel === "email") values.subject = subject === subjectFor(lead) ? null : subject || null;
          if (send) {
            const link = sendLink(channel, lead, messageFor(lead, seq, message), subjectFor(lead, subject));
            if (!link) return toast(channel === "email" ? "Add the lead's email first" : "Add the lead's WhatsApp or phone number first");
            window.open(link, "_blank", "noopener,noreferrer"); // must run before any await
            values.sent_at = new Date().toISOString();
          }
          if (row) await edit("follow_ups", { id: row.id, ...values });
          else await add("follow_ups", { ...values, business_id: lead.id, channel, seq });
          if (send) await add("activities", { business_id: lead.id, type: channel, occurred_at: values.sent_at, description: `${name} follow-up ${seq} opened to send` });
          else toast("Follow-up saved");
        }}
      >
        <label>
          <span className="text-muted">Date and time</span>
          <input type="datetime-local" name="due_at" defaultValue={local(row?.due_at)} className="input" />
        </label>
        {channel === "email" && (
          <label>
            <span className="text-muted">Subject</span>
            <input name="subject" defaultValue={subjectFor(lead, row?.subject)} className="input" />
          </label>
        )}
        <label>
          <span className="text-muted">Message</span>
          <textarea name="message" rows={6} defaultValue={messageFor(lead, seq, row?.message)} className="input" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button className="btn" value="save">Save</button>
          <button className="btn btn-primary" value="send">Send follow-up</button>
          {row?.due_at && (
            <a className="btn" target="_blank" rel="noreferrer" href={calendarLink(`${name} follow-up: ${lead.name}`, row.due_at, messageFor(lead, seq, row.message))}>Add to Google Calendar</a>
          )}
          {row?.sent_at && <button type="button" className="btn" onClick={() => edit("follow_ups", { id: row.id, sent_at: null })}>Mark as not sent</button>}
        </div>
      </form>
    </details>
  );
}

export function FollowUps({ lead }: { lead: Row }) {
  const rows = useStore().data.follow_ups.filter((f) => f.business_id === lead.id);
  return (
    <Card title="Follow-ups">
      <div className="grid gap-2">
        {CHANNELS.flatMap(([channel, name]) =>
          SLOTS.map((seq) => (
            <Slot key={channel + seq} lead={lead} channel={channel} name={name} seq={seq} row={rows.find((r) => r.channel === channel && r.seq === seq)} />
          )),
        )}
      </div>
    </Card>
  );
}
