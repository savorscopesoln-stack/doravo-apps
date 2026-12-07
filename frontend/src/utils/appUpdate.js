/* The Doravo Core apps for Android and Windows (update 30).
   From version 1.2.0 the apps update themselves (apps/README-APPS.md, "In-app updates").
   Apps older than that cannot, so the website, which they show, asks their users to install the new
   version once. Pure functions: tested in scripts/test-offline-pack.mjs. */
import { APP_DOWNLOADS, APP_SELF_UPDATING, APP_VERSION } from "../config/landingContent.js";

/** "DoravoApp/1.1.0 (Android)" at the end of the user agent -> { version, platform } or null. */
export function appFromUserAgent(ua) {
  const m = /\bDoravoApp\/(\d+(?:\.\d+){0,3})\s*\((Android|Windows)\)/.exec(String(ua || ""));
  return m ? { version: m[1], platform: m[2] } : null;
}

export function versionBelow(a, b) {
  const x = String(a).split(".").map((n) => parseInt(n, 10) || 0);
  const y = String(b).split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  }
  return false;
}

/** For an app that cannot update itself: what to show. Otherwise null. */
export function appReinstallNotice(ua) {
  const app = appFromUserAgent(ua);
  if (!app || !versionBelow(app.version, APP_SELF_UPDATING)) return null;
  const byId = Object.fromEntries(APP_DOWNLOADS.map((d) => [d.id, d]));
  return app.platform === "Android"
    ? { ...app, latest: APP_VERSION, links: [{ label: "Download the update", href: byId.android.href }] }
    : { ...app, latest: APP_VERSION, links: [{ label: "Download the installer", href: byId.windows.href }, { label: "Portable version", href: byId.portable.href }] };
}

/* ---- 1.3.0: the landing page shows the app versions that are on GitHub right now ---------------- */

/** The newest published release of the apps (GitHub's public API; it allows calls from any website). */
export const APP_RELEASE_API = "https://api.github.com/repos/savorscopesoln-stack/doravo-apps/releases/latest";
const RELEASE_CACHE_KEY = "doravo:app-release";
const RELEASE_CACHE_MS = 60 * 60 * 1000;   // GitHub allows 60 calls an hour per visitor: ask at most once an hour

const VERSION_RE = "(\\d+\\.\\d+\\.\\d+)";
const ASSET_RES = {
  android: new RegExp(`^Doravo-Core-${VERSION_RE}\\.apk$`),
  windows: new RegExp(`^Doravo-Core-Setup-${VERSION_RE}\\.exe$`),
  portable: new RegExp(`^Doravo-Core-${VERSION_RE}-portable\\.exe$`),
};
const PLAIN_ASSET = { android: "Doravo-Core.apk", windows: "Doravo-Core-Setup.exe", portable: "Doravo-Core-Portable.exe" };

/** "12.3 MB" / "0.2 MB" from bytes. */
export function formatSize(bytes) {
  const mb = Number(bytes) / (1024 * 1024);
  if (!Number.isFinite(mb) || mb <= 0) return "";
  return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1)} MB`;
}

/**
 * A GitHub release (API JSON) -> { tag, published, url, apps: { android|windows|portable: { version, size } } } or null.
 * Each app's version comes from its versioned file name (Doravo-Core-1.3.0.apk), else from the release
 * notes' last line ("App versions: Android 1.3.0, Windows 1.3.0."), else from the tag.
 */
export function appsFromRelease(rel) {
  if (!rel || typeof rel !== "object" || rel.draft || rel.prerelease || !Array.isArray(rel.assets)) return null;
  const tag = /^v?(\d+\.\d+\.\d+)$/.exec(String(rel.tag_name || ""));
  const body = String(rel.body || "");
  const fromNotes = {
    android: (/App versions:[^\n]*Android\s+v?(\d+\.\d+\.\d+)/i.exec(body) || [])[1],
    windows: (/App versions:[^\n]*Windows\s+v?(\d+\.\d+\.\d+)/i.exec(body) || [])[1],
  };
  fromNotes.portable = fromNotes.windows;
  const apps = {};
  for (const id of Object.keys(ASSET_RES)) {
    let version = null, size = 0;
    for (const a of rel.assets) {
      const m = ASSET_RES[id].exec(String(a && a.name));
      if (m) { version = m[1]; size = a.size; }
      if (a && a.name === PLAIN_ASSET[id] && !size) size = a.size;
    }
    version = version || fromNotes[id] || (tag && tag[1]) || null;
    if (version) apps[id] = { version, size: formatSize(size) };
  }
  if (!Object.keys(apps).length) return null;
  return { tag: tag ? tag[1] : null, published: rel.published_at || null, url: rel.html_url || null, apps };
}

/** The release info, at most one GitHub call an hour per browser; null when GitHub cannot be reached. */
export async function fetchAppRelease({ fetchImpl = globalThis.fetch, storage = globalThis.localStorage, now = Date.now() } = {}) {
  try {
    const saved = storage && JSON.parse(storage.getItem(RELEASE_CACHE_KEY) || "null");
    if (saved && saved.at && now - saved.at < RELEASE_CACHE_MS && saved.info) return saved.info;
  } catch { /* no storage */ }
  if (typeof fetchImpl !== "function") return null;
  try {
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 8000) : null;
    const r = await fetchImpl(APP_RELEASE_API, { headers: { Accept: "application/vnd.github+json" }, signal: ctl ? ctl.signal : undefined });
    if (timer) clearTimeout(timer);
    if (!r || !r.ok) return null;
    const info = appsFromRelease(await r.json());
    if (info) { try { storage && storage.setItem(RELEASE_CACHE_KEY, JSON.stringify({ at: now, info })); } catch { /* full */ } }
    return info;
  } catch { return null; }
}
