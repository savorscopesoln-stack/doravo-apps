/* global module */
/* Doravo app shell cache (L10.2, D-129; since Dec 2026 registered for every visitor of a production build, see main.jsx).
   Caches ONLY public app files, so pages open faster and the portal can open with no connection:
     asset  hashed build code (/assets/*.js|css) and /fonts/: cache first (a new release has new file names)
     static public images (/assets/ images, /payment-brands/, favicon, icons.svg): the cached copy at once, refreshed in the background
     shell  index.html: network first, so a new release is picked up whenever the device is online
   NEVER cached: anything under /api/, /uploads/ (school logos, student photos), /socket.io, /lms-feed, /offline-exams/
   (it has its own worker), /templates/, any non-GET, any cross-origin request, Range requests, redirects and error answers.
   So no learner, teacher or tenant data is ever stored by this file. Offline lesson packs and queued work are NOT handled
   here (see lmsOfflineQueue.js); last-seen lists and settings are in utils/apiCache.js and are wiped at sign-out.
   The installed app's "saved on this phone" copy (students / teachers) lives in utils/offlinePack.js, not here.
   v4 (update 9): every screen must open offline, not only the ones visited online. At install the worker saves
   index.html and the files it loads; when a student or teacher is signed in the page sends {type:"precache-all"}
   and the worker saves every app file listed in /sw-precache.json (written by scripts/write-sw-precache.mjs at
   build time; public code only, never data). Files of older releases are removed at the same time. */
var CACHE = "doravo-lms-shell-v4"; // v4 (update 9): all app files saved for offline; v3: installable app
var PREFIX = "doravo-lms-shell-";
var MAX_ASSETS = 900; // the full precache list is ~300 files; this only bounds files added on demand
var LIST_URL = "/sw-precache.json";
var SHELL_WAIT_MS = 4000;
var SLOW_SHELL_WAIT_MS = 1500; // update 28: on a weak line the saved app opens after 1.5 s (the new index.html still saves in the background)
/* How long to wait for a fresh index.html before opening the saved one. `conn` = navigator.connection (Chromium). */
function shellWaitMs(conn) {
  if (!conn) return SHELL_WAIT_MS;
  var t = String(conn.effectiveType || "");
  if (conn.saveData || t === "slow-2g" || t === "2g" || t === "3g" || (typeof conn.rtt === "number" && conn.rtt >= 600)) return SLOW_SHELL_WAIT_MS;
  return SHELL_WAIT_MS;
}
var CORE = ["/manifest.webmanifest", "/assets/favicon-192.png", "/assets/app-icon-192.png", "/assets/apple-touch-icon.png"];
var SHELL_KEY = "/index.html";
var NEVER = /^\/(api|uploads|socket\.io|lms-feed|offline-exams|templates|downloads)(\/|$)/; // downloads: app files always come from the network
var ASSET = /^\/(assets\/[^?#]+\.(js|css)|fonts\/[^?#]+\.(woff2?|ttf|otf))$/i;
var STATIC = /^\/((assets|payment-brands)\/[^?#]+\.(svg|png|jpe?g|webp|gif|ico)|favicon\.(ico|svg)|icons\.svg|manifest\.webmanifest)$/i;

/* Pure decision: "asset" | "static" | "shell" | null (do not touch). `req` needs method, mode, headers.get. */
function classify(req, origin) {
  if (!req || req.method !== "GET") return null;
  var u; try { u = new URL(req.url); } catch { return null; }
  if (u.origin !== origin) return null;
  if (req.headers && req.headers.get && req.headers.get("range")) return null;
  if (NEVER.test(u.pathname)) return null;
  if (ASSET.test(u.pathname)) return "asset";
  if (STATIC.test(u.pathname)) return "static";
  if (req.mode === "navigate") return "shell";
  return null;
}
function cacheable(res) { return !!res && res.status === 200 && res.type === "basic" && !res.redirected; }

if (typeof self !== "undefined" && typeof self.addEventListener === "function" && typeof caches !== "undefined") {
  self.addEventListener("install", function (e) {
    self.skipWaiting();
    e.waitUntil(saveShell().catch(function () {})); // never fails the install: a bad signal just means less is saved now
  });
  self.addEventListener("message", function (e) {
    var d = e.data || {};
    if (d.type !== "precache-all") return;
    var port = e.ports && e.ports[0];
    var job = precacheAll().then(function (r) { if (port) port.postMessage(r); }, function () { if (port) port.postMessage({ ok: false }); });
    if (e.waitUntil) e.waitUntil(job);
  });
  self.addEventListener("activate", function (e) {
    e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
  });
  self.addEventListener("fetch", function (e) {
    var kind = classify(e.request, self.location.origin);
    if (!kind) return;
    if (kind === "asset") {
      e.respondWith(caches.open(CACHE).then(function (c) {
        return c.match(e.request).then(function (hit) {
          if (hit) return hit;
          return fetch(e.request).then(function (res) {
            if (cacheable(res)) { var copy = res.clone(); c.put(e.request, copy).then(function () { return trim(c); }).catch(function () {}); }
            return res;
          });
        });
      }));
      return;
    }
    if (kind === "static") {
      e.respondWith(caches.open(CACHE).then(function (c) {
        return c.match(e.request).then(function (hit) {
          var net = fetch(e.request).then(function (res) {
            if (cacheable(res)) c.put(e.request, res.clone()).catch(function () {});
            return res;
          });
          if (hit) { e.waitUntil(net.catch(function () {})); return hit; }
          return net;
        });
      }));
      return;
    }
    // Network first so a new release is picked up, but a weak signal that never answers falls back to the
    // saved index.html after SHELL_WAIT_MS (update 9). Every SPA route uses the same index.html.
    var net = fetch(e.request).then(function (res) {
      var ct = res.headers.get("content-type") || "";
      if (cacheable(res) && ct.indexOf("text/html") === 0) { var copy = res.clone(); e.waitUntil(caches.open(CACHE).then(function (c) { return c.put(SHELL_KEY, copy); }).catch(function () {})); }
      return res;
    });
    var saved = function () { return caches.open(CACHE).then(function (c) { return c.match(SHELL_KEY); }); };
    e.respondWith(new Promise(function (resolve) {
      var done = false;
      var finish = function (r) { if (!done && r) { done = true; resolve(r); } };
      var timer = setTimeout(function () { saved().then(finish); }, shellWaitMs(self.navigator && self.navigator.connection));
      net.then(function (res) {
        clearTimeout(timer);
        if (res.status >= 500) return saved().then(function (hit) { finish(hit || res); }); // host error page: the saved app is better
        finish(res);
      }, function () {
        clearTimeout(timer);
        saved().then(function (hit) { finish(hit || Response.error()); });
      });
    }));
  });
}
/* index.html + the code and styles it loads + the app icons. */
function saveShell() {
  return caches.open(CACHE).then(function (c) {
    return fetch(SHELL_KEY, { cache: "no-store" }).then(function (res) {
      if (!cacheable(res)) return null;
      return res.clone().text().then(function (html) {
        var files = CORE.slice(); var re = /(?:src|href)="(\/assets\/[^"?#]+\.(?:js|css))"/g; var m;
        while ((m = re.exec(html))) files.push(m[1]);
        return c.put(SHELL_KEY, res).then(function () { return fill(c, files, 4); });
      });
    });
  });
}
/* Save every file of this release that is not saved yet, 2 at a time (update 31; was 4); drop files of older releases. */
var precaching = null;
function precacheAll() {
  if (precaching) return precaching;
  precaching = fetch(LIST_URL, { cache: "no-store" }).then(function (res) {
    if (!res.ok) return { ok: false, reason: "no-list" };
    return res.json().then(function (list) {
      var files = (list && list.files || []).filter(function (f) { return typeof f === "string" && f.charAt(0) === "/" && !NEVER.test(f) && (ASSET.test(f) || STATIC.test(f)); });
      return caches.open(CACHE).then(function (c) {
        return c.keys().then(function (ks) {
          var want = {}; files.forEach(function (f) { want[f] = 1; });
          var have = {}; var stale = [];
          ks.forEach(function (r) { var p = new URL(r.url).pathname; have[p] = 1; if (/^\/assets\/[^?#]+\.(js|css)$/i.test(p) && !want[p]) stale.push(r); });
          return Promise.all(stale.map(function (r) { return c.delete(r); })).then(function () {
            var missing = files.filter(function (f) { return !have[f]; });
            return fill(c, missing, 2).then(function (n) { return { ok: true, version: list.version || "", total: files.length, added: n, removed: stale.length }; });
          });
        });
      });
    });
  }).catch(function () { return { ok: false, reason: "offline" }; }).then(function (r) { precaching = null; return r; });
  return precaching;
}
function fill(c, files, width) {
  var i = 0; var added = 0;
  function next() {
    if (i >= files.length) return Promise.resolve();
    var f = files[i++];
    return fetch(f).then(function (res) { if (cacheable(res)) { added += 1; return c.put(f, res); } return null; }).catch(function () {}).then(next);
  }
  var lanes = []; for (var k = 0; k < width; k++) lanes.push(next());
  return Promise.all(lanes).then(function () { return added; });
}
function trim(c) {
  return c.keys().then(function (ks) {
    var assets = ks.filter(function (r) { var p = new URL(r.url).pathname; return ASSET.test(p) || STATIC.test(p); });
    var extra = assets.length - MAX_ASSETS;
    return extra > 0 ? Promise.all(assets.slice(0, extra).map(function (r) { return c.delete(r); })) : null;
  });
}
if (typeof module !== "undefined" && module.exports) module.exports = { classify: classify, cacheable: cacheable, shellWaitMs: shellWaitMs, CACHE: CACHE, LIST_URL: LIST_URL };
