// Sends push reminders 60 and 30 minutes before a follow-up. Called every minute by pg_cron.
// Actions: "key" (public VAPID key), "test" (notify the caller's devices), default: send due reminders.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const url = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

async function keys() {
  const read = async () => (await admin.from("push_config").select().eq("id", 1).maybeSingle()).data;
  let row = await read();
  if (!row) {
    const k = webpush.generateVAPIDKeys();
    await admin.from("push_config").insert({ id: 1, public_key: k.publicKey, private_key: k.privateKey });
    row = await read();
  }
  webpush.setVapidDetails("mailto:contact@cinorium.com", row.public_key, row.private_key);
  return row;
}

type Device = { endpoint: string; p256dh: string; auth: string };
async function notify(devices: Device[], payload: object) {
  let sent = 0;
  for (const d of devices) {
    try {
      await webpush.sendNotification(
        { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
        JSON.stringify(payload),
        { TTL: 3600, urgency: "high" },
      );
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await admin.from("push_subscriptions").delete().eq("endpoint", d.endpoint);
      else console.error("push failed", status, (e as Error).message);
    }
  }
  return sent;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const { action } = await req.json().catch(() => ({}));
  const config = await keys();
  if (action === "key") return reply({ publicKey: config.public_key });

  if (action === "test") {
    // read through the caller's own token, so RLS limits this to their devices
    const mine = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data } = await mine.from("push_subscriptions").select();
    return reply({ sent: await notify(data ?? [], { title: "CinoFlow", body: "Reminders are on.", url: "/tasks" }) });
  }

  const now = Date.now();
  const { data: due, error } = await admin
    .from("follow_ups")
    .select("*, businesses!inner(name, archived_at)")
    .is("sent_at", null)
    .is("businesses.archived_at", null)
    .gt("due_at", new Date(now - 15 * 60_000).toISOString())
    .lte("due_at", new Date(now + 60 * 60_000).toISOString());
  if (error) return reply({ error: error.message }, 500);

  let sent = 0;
  for (const f of due ?? []) {
    const minutes = Math.round((Date.parse(f.due_at) - now) / 60_000);
    const mark: Record<string, string> = {};
    const stamp = new Date().toISOString();
    if (minutes <= 30 && !f.reminded_30_at) {
      mark.reminded_30_at = stamp;
      mark.reminded_60_at = f.reminded_60_at ?? stamp;
    } else if (minutes > 30 && !f.reminded_60_at) mark.reminded_60_at = stamp;
    else continue;

    const { data: devices } = await admin.from("push_subscriptions").select().eq("workspace_id", f.workspace_id);
    if (!devices?.length) continue;
    const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(f.due_at));
    const count = await notify(devices, {
      title: `Follow-up: ${f.businesses.name}`,
      body: `${f.channel === "email" ? "Email" : "WhatsApp"} follow-up ${f.seq} at ${time}${minutes > 0 ? ` (in ${minutes} min)` : ""}`,
      url: `/leads/view?id=${f.business_id}`,
      tag: f.id,
    });
    if (count) await admin.from("follow_ups").update(mark).eq("id", f.id);
    sent += count;
  }
  return reply({ sent });
});
