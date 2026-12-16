/* TATİLPLANLA service worker: app shell and visited pages offline, push notifications. API and database calls are never cached here. */
const V = "v1", STATIC = "tc-static-v3", PAGES = `tc-private-pages-${V}`, MEDIA = `tc-media-${V}`, DOCS = "tc-private-docs";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(STATIC).then((c) => c.addAll(["/offline.html", "/icons/icon.svg", "/icons/icon-192.png"])).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("tc-") && ![STATIC, PAGES, MEDIA, DOCS].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
async function trim(name, max) { const c = await caches.open(name), k = await c.keys(); for (let i = 0; i < k.length - max; i++) await c.delete(k[i]); }
async function cacheFirst(req, name, max) {
  const hit = await caches.match(req); if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") { const c = await caches.open(name); await c.put(req, res.clone()); if (max) trim(name, max); }
  return res;
}
self.addEventListener("fetch", (e) => {
  const { request: r } = e, u = new URL(r.url);
  if (r.method !== "GET") return;
  if (u.origin === location.origin) {
    if (u.pathname.startsWith("/api/") || u.pathname.startsWith("/auth/") || u.pathname === "/sw.js") return;
    if (u.pathname.startsWith("/_next/static/") || u.pathname.startsWith("/icons/")) { e.respondWith(cacheFirst(r, STATIC, 400)); return; }
    if (u.pathname.startsWith("/app")) { // documents and RSC payloads: network first, last good copy when offline
      const key = new Request(u.origin + u.pathname + (r.headers.get("RSC") ? "?__rsc" + u.search : u.search));
      e.respondWith(fetch(r).then(async (res) => { if (res.ok && !res.redirected) { const copy = res.clone(); e.waitUntil(caches.open(PAGES).then((c) => c.put(key, copy)).then(() => trim(PAGES, 120))); } return res; })
        .catch(async () => (await caches.match(key, { ignoreVary: true })) || (r.headers.get("RSC") ? Response.error() : (await caches.match(new Request(u.origin + u.pathname), { ignoreSearch: true, ignoreVary: true })) || (await caches.match("/offline.html")))));
      return;
    }
    if (r.mode === "navigate") e.respondWith(fetch(r).catch(() => caches.match("/offline.html")));
    return;
  }
  if (/(upload|commons)\.wikimedia\.org$|tiles\.openfreemap\.org$/.test(u.hostname) || /\/storage\/v1\/object\/public\//.test(u.pathname)) e.respondWith(cacheFirst(r, MEDIA, 500));
});
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data.json(); } catch { /* empty push */ }
  e.waitUntil(self.registration.showNotification(d.title || "TatilPlanla", { body: d.body, icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", data: { url: d.url } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/app", location.origin);
  if (url.origin !== location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((l) => { const w = l.find((c) => "focus" in c); return w ? w.navigate(url.href).then((c) => c && c.focus()) : self.clients.openWindow(url.href); }));
});
