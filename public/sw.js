// App-shell cache. Business data lives in IndexedDB, not here.
const CACHE = "cinoflow-v3";
const PAGES = ["/", "/leads", "/leads/new", "/leads/view", "/leads/edit", "/gbp", "/campaigns", "/clients", "/services", "/tasks", "/activities", "/reports", "/settings"];

async function save(cache, url) {
  const res = await fetch(url);
  if (!res.ok || res.redirected) return; // never cache a login redirect as an app page
  const html = await res.clone().text();
  await cache.put(url, res);
  const assets = new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) ?? []);
  await Promise.all([...assets].map(async (a) => (await cache.match(a)) || cache.add(a).catch(() => {})));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => Promise.all(PAGES.map((p) => save(c, p).catch(() => {})))).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return; // Supabase is never cached

  if (request.mode === "navigate") {
    // network first, cached page when offline
    // on a weak connection, stop waiting after 4 seconds if a saved copy exists
    const slow = new AbortController();
    const timer = setTimeout(async () => (await caches.match(url.pathname)) && slow.abort(), 4000);
    event.respondWith(
      fetch(request, { signal: slow.signal })
        .then((res) => {
          clearTimeout(timer);
          if (res.ok && !res.redirected && PAGES.includes(url.pathname)) {
            const copy = res.clone();
            event.waitUntil(caches.open(CACHE).then((c) => c.put(url.pathname, copy)));
          }
          return res;
        })
        .catch(async () => (await caches.match(url.pathname)) || (await caches.match("/")) || Response.error()),
    );
  } else if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              event.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)));
            }
            return res;
          }),
      ),
    );
  }
});

self.addEventListener("push", (event) => {
  const data = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(data.title ?? "CinoFlow", {
      body: data.body,
      tag: data.tag,
      renotify: Boolean(data.tag),
      icon: "/icons/icon-192.png",
      data: { url: data.url ?? "/tasks" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data.url));
});
