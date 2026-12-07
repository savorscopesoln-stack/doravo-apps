/* Offline exams: keeps index.html available when Safe Exam Browser reloads the page
   with no internet. Network first (so updates arrive), the saved copy when offline.
   Only this folder is covered (scope /offline-exams/). */
const CACHE = "offline-exams-v5";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["index.html"])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("offline-exams-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !/\/offline-exams\/(index\.html)?$/.test(url.pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4000);
      const res = await fetch(req, { signal: ctrl.signal, cache: "no-store" });
      clearTimeout(t);
      if (res.ok) cache.put("index.html", res.clone());
      return res;
    } catch {
      const hit = await cache.match("index.html");
      return hit || new Response("Offline exams page not saved on this laptop yet. Connect to the internet once.", { status: 503, headers: { "Content-Type": "text/plain" } });
    }
  })());
});
