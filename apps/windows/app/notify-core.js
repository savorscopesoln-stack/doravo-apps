/* Doravo Core for Windows 1.4.0: the rules for school notifications, without Electron (tests: test/notify-core.test.js).
   app/notifier.js does the asking and the showing. */
"use strict";

const SITE = "doravocore.co.ke";

/** A device token is <school>.<48 lowercase hex> (backend utils/appDevices.js). */
const validToken = (t) => typeof t === "string" && /^[a-z0-9_-]{1,40}\.[a-f0-9]{48}$/.test(t);

/** Only the Doravo server over https: doravocore.co.ke and its subdomains, or the school server's host. */
function validApi(api) {
  try {
    const u = new URL(String(api || ""));
    if (u.protocol !== "https:" || u.username || u.password) return false;
    const h = u.hostname.toLowerCase();
    return h === SITE || h.endsWith("." + SITE) || h.endsWith(".onrender.com") || h.endsWith(".azurewebsites.net");
  } catch { return false; }
}

/** The page a click opens: a path on the Doravo site only. */
const safePath = (p) => (typeof p === "string" && p.startsWith("/") && !p.startsWith("//") && !p.includes("\\") && p.length < 200 ? p : "/notifications");

/** The feed address for the next look. */
const feedUrl = (api, after) => `${String(api).replace(/\/+$/, "")}/app-devices/feed${Number.isInteger(after) && after >= 0 ? `?after=${after}` : ""}`;

/**
 * What to do with one answer of GET /api/app-devices/feed.
 * state: { after } (null on the first look). Returns { after, unread, show[] (oldest first, max 5), clear }.
 */
function plan(state, feed) {
  const after = Number.isInteger(state && state.after) ? state.after : null;
  const unread = Math.max(0, Number(feed && feed.unread) || 0);
  const latest = Math.max(0, Number(feed && feed.latestId) || 0);
  const items = Array.isArray(feed && feed.items) ? feed.items : [];
  const show = after == null ? [] : items
    .filter((it) => it && Number.isInteger(Number(it.id)) && Number(it.id) > after)
    .map((it) => ({ id: Number(it.id), title: String(it.title || "Notification").slice(0, 80), message: String(it.message || "").slice(0, 240) }))
    .sort((a, b) => a.id - b.id)
    .slice(-5);
  return { after: Math.max(after == null ? 0 : after, latest), unread, show, clear: unread === 0 };
}

/** The picture on the taskbar button: null (none), "1".."9" or "9plus". */
const badgeName = (n) => { const c = Math.max(0, Math.floor(Number(n) || 0)); return c === 0 ? null : c > 9 ? "9plus" : String(c); };

module.exports = { validToken, validApi, safePath, feedUrl, plan, badgeName, SITE };
