// Service worker: lets the app open instantly and show a friendly page when offline.
// Change the version number whenever you change the app's files.
const VERSION = "luna-v1";
const FILES = ["/", "/index.html", "/base.css", "/app.css", "/app.js", "/db.js", "/config.js", "/demo.js",
  "/hero.svg", "/icons/icon.svg", "/icons/icon-192.png", "/offline.html"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))));
  self.clients.claim();
});

// Network first, so members always see the latest timetable; the saved copy is only a fallback.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("/offline.html")))
  );
});
