"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import "./install"; // listens for the install event from the first screen
import { useStore } from "@/lib/store";

export const NAV = [
  ["/", "Dashboard"], ["/leads", "Leads"], ["/gbp", "Google Business Profiles"], ["/campaigns", "Markets & Campaigns"],
  ["/clients", "Clients"], ["/services", "Services"], ["/tasks", "Follow-ups & Tasks"], ["/activities", "Activities"],
  ["/reports", "Reports & Analytics"], ["/settings", "Settings"],
] as const;

const STATUS = {
  offline: ["bg-amber-500", "Offline"],
  syncing: ["bg-blue-500", "Syncing…"],
  failed: ["bg-red-500", "Sync failed"],
  pending: ["bg-amber-500", "Pending sync"],
  synced: ["bg-emerald-500", "Synced"],
};

function SyncBadge() {
  const { state, outbox } = useStore();
  const [dot, text] = STATUS[state];
  return (
    <Link href="/settings" className="flex items-center gap-2 text-sm text-muted" role="status">
      <span className={`size-2 rounded-full ${dot}`} />
      {state === "offline" ? "Offline" : `Online · ${text}`}
      {outbox.length > 0 && ` (${outbox.length})`}
    </Link>
  );
}

function Links({ onClick }: { onClick?: () => void }) {
  const path = usePathname();
  return NAV.map(([href, name]) => (
    <Link key={href} href={href} onClick={onClick} aria-current={path === href ? "page" : undefined}
      className={`block rounded-lg px-3 py-2 text-sm ${path === href || (href !== "/" && path.startsWith(href + "/")) ? "bg-accent text-white" : "hover:bg-line/60"}`}>
      {name}
    </Link>
  ));
}

export function Shell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js");
  }, []);
  return (
    <div className="md:flex min-h-dvh">
      <aside className="hidden md:flex w-60 shrink-0 flex-col gap-1 border-r border-line bg-panel p-3 sticky top-0 h-dvh overflow-y-auto">
        <div className="px-3 py-2">
          <p className="font-semibold text-lg">CinoFlow</p>
          <p className="text-xs text-muted">Your Business Growth Workspace</p>
        </div>
        <Suspense><Links /></Suspense>
      </aside>
      <div className="flex-1 min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-panel px-4 py-3">
          <button className="md:hidden btn" aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button>
          <form action="/leads" className="hidden sm:block flex-1 max-w-sm">
            <input name="q" type="search" placeholder="Search businesses…" aria-label="Global search" className="input !mt-0" />
          </form>
          <SyncBadge />
        </header>
        {open && <nav className="md:hidden border-b border-line bg-panel p-3"><Suspense><Links onClick={() => setOpen(false)} /></Suspense></nav>}
        <main className="p-4 md:p-6 pb-24 max-w-6xl mx-auto">{children}</main>
        <Link href="/leads/new" className="md:hidden fixed bottom-4 right-4 z-40 btn btn-primary shadow-lg !rounded-full !px-5">+ Lead</Link>
      </div>
    </div>
  );
}
