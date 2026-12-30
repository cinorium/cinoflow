"use client";
import { Card } from "./ui";
import { useStore } from "@/lib/store";

type InstallEvent = Event & { prompt: () => Promise<void> };
// Chrome fires this once, often before Settings is opened, so keep it here.
let installEvent: InstallEvent | null = null;
if (typeof window !== "undefined")
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvent = e as InstallEvent;
  });

export function InstallCard() {
  const { toast } = useStore();
  return (
    <Card title="Install app">
      <p className="text-sm text-muted mb-2">Android or computer: use the button, or “Install app” in the browser menu. iPhone: open in Safari, tap Share, then “Add to Home Screen”.</p>
      <button className="btn btn-primary" onClick={async () => {
        if (!installEvent) return toast("Use your browser menu to install. It may already be installed.");
        await installEvent.prompt();
        installEvent = null;
      }}>Install CinoFlow</button>
    </Card>
  );
}
