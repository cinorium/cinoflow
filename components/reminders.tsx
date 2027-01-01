"use client";
import { useState } from "react";
import { Card } from "./ui";
import { useStore } from "@/lib/store";
import { supabase } from "@/lib/supabase/client";

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export function RemindersCard() {
  const { data, toast } = useStore();
  const [busy, setBusy] = useState(false);

  const enable = async () => {
    if (!("PushManager" in window) || !("Notification" in window))
      return toast("Not supported here. On iPhone, install the app to the Home Screen first.");
    setBusy(true);
    try {
      if ((await Notification.requestPermission()) !== "granted") return toast("Notifications are blocked in your browser settings");
      const db = supabase();
      const key = await db.functions.invoke("reminders", { body: { action: "key" } });
      if (key.error) throw key.error;
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key.data.publicKey) }));
      const { keys, endpoint } = sub.toJSON();
      const saved = await db.from("push_subscriptions").upsert({ endpoint, workspace_id: data.workspaces[0].id, p256dh: keys!.p256dh, auth: keys!.auth });
      if (saved.error) throw saved.error;
      const test = await db.functions.invoke("reminders", { body: { action: "test" } });
      if (test.error) throw test.error;
      toast(test.data.sent ? "Reminders on. A test notification was sent." : "Saved, but the test notification failed");
    } catch (e) {
      toast(`Could not turn on reminders: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Follow-up reminders">
      <p className="text-sm text-muted mb-2">Notifications 1 hour and 30 minutes before each follow-up. Turn on once on every device. Needs internet at reminder time.</p>
      <button className="btn btn-primary" disabled={busy} onClick={enable}>{busy ? "Working…" : "Turn on reminders"}</button>
    </Card>
  );
}
