// Focus OS service worker: lets the installed app open offline.
// Network-first for everything it handles, so a new deploy is picked up
// immediately when online; the cached copy is only used when the network
// fails. Supabase (cross-origin) and admin APIs are never touched.
const CACHE = "focus-os-v1";
const SHELL = ["/focus/", "/v3.css", "/src/focus.js", "/focus/manifest.webmanifest", "/focus/icons/icon-192.png"];
const CACHEABLE = /^\/(focus\/(?!sw\.js)|src\/|v3\.css$|assets\/|api\/public-config$|api\/site-content$)/;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !CACHEABLE.test(url.pathname)) return;
  // One cache entry per path (site-content is fetched with a cache-busting query).
  const key = url.origin + url.pathname;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(key, copy)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(key);
        if (cached) return cached;
        if (request.mode === "navigate") return (await caches.match(self.location.origin + "/focus/")) || Response.error();
        return Response.error();
      })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const existing = clients.find((client) => new URL(client.url).pathname.startsWith("/focus"));
      return existing ? existing.focus() : self.clients.openWindow("/focus/");
    })
  );
});
