/* Registers the app shell cache (public/lms-sw.js, D-129). Only in a production build on a secure origin. Since Dec 2026 main.jsx registers it
   for every visitor (it caches public app files only, never school data); useOfflineQueue still calls it for licensed learners, which is a no-op
   once started. Fails quietly: no service worker support or a failed registration just means no cache. */
export const SW_URL = "/lms-sw.js";
export function offlineShellSupported(env = {}) {
  const nav = env.navigator ?? (typeof navigator !== "undefined" ? navigator : null);
  const secure = env.isSecureContext ?? (typeof window !== "undefined" ? window.isSecureContext : false);
  const prod = env.prod ?? (typeof import.meta !== "undefined" && import.meta.env ? !!import.meta.env.PROD : false);
  return !!(nav && "serviceWorker" in nav && secure && prod);
}
let started = false;
export async function registerOfflineShell(env = {}) {
  if (started || !offlineShellSupported(env)) return { ok: false, started: false };
  started = true;
  try { const nav = env.navigator ?? navigator; await nav.serviceWorker.register(SW_URL, { scope: "/" }); return { ok: true, started: true }; }
  catch { started = false; return { ok: false, started: false }; }
}
export async function unregisterOfflineShell(env = {}) {
  try {
    const nav = env.navigator ?? navigator; const regs = await nav.serviceWorker.getRegistrations(); let n = 0;
    for (const r of regs) {
      // A worker that is still installing or waiting (no `active` yet) would otherwise survive logout on a shared device.
      const w = r.active || r.waiting || r.installing;
      if (w && typeof w.scriptURL === "string" && new URL(w.scriptURL, "https://x.invalid").pathname === SW_URL) { await r.unregister(); n += 1; }
    }
    if (typeof caches !== "undefined") for (const k of await caches.keys()) if (k.startsWith("doravo-lms-shell-")) await caches.delete(k);
    started = false; return { ok: true, removed: n };
  } catch { return { ok: false, removed: 0 }; }
}

/* Update 9: ask the worker to save EVERY app file of this release (list: /sw-precache.json), so screens that were never
   opened online still open with no internet. Called for signed-in students and teachers only (components/InstallBanner.jsx);
   once per page load unless `force`. Resolves the worker's answer ({ ok, total, added }) or { ok:false }. */
let appFilesJob = null;
export function saveAppFilesForOffline({ force = false, timeoutMs = 120000 } = {}) {
  if (appFilesJob && !force) return appFilesJob;
  appFilesJob = (async () => {
    try {
      if (!offlineShellSupported()) return { ok: false, reason: "unsupported" };
      await registerOfflineShell();
      const reg = await navigator.serviceWorker.ready;
      const worker = reg.active;
      if (!worker) return { ok: false, reason: "no-worker" };
      return await new Promise((resolve) => {
        const ch = new MessageChannel();
        const t = setTimeout(() => resolve({ ok: false, reason: "timeout" }), timeoutMs);
        ch.port1.onmessage = (e) => { clearTimeout(t); resolve(e.data || { ok: false }); };
        worker.postMessage({ type: "precache-all" }, [ch.port2]);
      });
    } catch { return { ok: false, reason: "error" }; }
  })();
  const job = appFilesJob;
  job.then((r) => {
    if (!r || !r.ok) appFilesJob = null; // try again on the next screen
    else { try { localStorage.setItem("doravo_app_files_at", String(Date.now())); } catch { /* ignore */ } }
  });
  return job;
}
