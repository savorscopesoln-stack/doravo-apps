/* =========================================================
   appSession — the installed app's sign-in and offline refresh (update 8)

   SIGN-IN THAT LASTS (students and teachers only)
     The server gives students and teachers a 30-day token. While the app is
     used online it swaps the token for a fresh 30-day one at most every
     REFRESH_EVERY_MS (POST /auth/refresh), so a person who uses Doravo at
     least once a month never has to sign in again. 30 days with no online
     use -> signed out (the token has expired anyway). Admin and finance
     accounts keep the 1-day token and the old timeout rules.

   KEEPING THE SAVED COPY UP TO DATE
     When the app starts online, when the connection comes back, and every
     half hour while open, syncOfflinePack() asks the server again for every
     screen already saved on the phone plus the main screens of the role
     (seedRequests). Answers land in utils/offlinePack.js via api.js.
========================================================= */
import API, { offlinePack, packOwner } from "../api";
import { LONG_ROLES } from "./offlinePack";
import { isNativeApp } from "./pwaInstall";

export const REFRESH_EVERY_MS = 12 * 3600 * 1000;
export const SESSION_DAYS = 30;
export const SESSION_MS = SESSION_DAYS * 24 * 3600 * 1000;
const SYNC_EVERY_MS = 30 * 60 * 1000;

const readUser = () => { try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; } };
export const isLongSessionUser = (u = readUser()) => !!u && LONG_ROLES.has(String(u.role || "").toLowerCase()) && !u.examOnly;

/* Opened from the home-screen icon (Android / desktop "standalone", iOS navigator.standalone),
   or inside the Doravo Core app, which counts as installed. */
export function isStandalone() {
  try {
    if (typeof window === "undefined") return false;
    if (isNativeApp()) return true;
    if (window.navigator && window.navigator.standalone === true) return true;
    return !!(window.matchMedia && (window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: minimal-ui)").matches));
  } catch { return false; }
}

export function decodeJwt(token) {
  try {
    const part = String(token || "").split(".")[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    const json = atob(b64);
    return JSON.parse(decodeURIComponent(Array.from(json).map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join("")));
  } catch { return null; }
}

/* Pure: should this token be swapped for a fresh 30-day one now? */
export function shouldRefresh(token, user, nowMs = Date.now()) {
  if (!token || !isLongSessionUser(user)) return false;
  const p = decodeJwt(token);
  if (!p || !p.iat) return false;
  if (p.exp && p.exp * 1000 <= nowMs) return false; // already expired: only a new sign-in helps
  return nowMs - p.iat * 1000 >= REFRESH_EVERY_MS;
}

/* Pure: 30 days since the server last answered -> the sign-in has lapsed. */
export function sessionLapsed(lastOnlineAt, nowMs = Date.now()) {
  const t = Number(lastOnlineAt);
  return Number.isFinite(t) && t > 0 && nowMs - t > SESSION_MS;
}

const online = () => typeof navigator === "undefined" || navigator.onLine !== false;

let refreshing = null;
export async function refreshSession() {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const token = localStorage.getItem("token");
      if (!online() || !shouldRefresh(token, readUser())) return false;
      const { data } = await API.post("/auth/refresh", {});
      if (data?.token && localStorage.getItem("token") === token) {
        localStorage.setItem("token", data.token);
        localStorage.setItem("lastOnlineAt", String(Date.now()));
        return true;
      }
      return false;
    } catch { return false; } finally { refreshing = null; }
  })();
  return refreshing;
}

/* The main screens of each role, as those pages request them (same url + params, so the saved copy
   is found when the page asks). Pages not listed are saved the first time they are opened online. */
export function seedRequests(user) {
  const role = String(user?.role || "").toLowerCase();
  const id = user?.id;
  const common = [["/notifications"], ["/notifications/unread-count"], ["/school-settings"], [`/portal-pages/${role}`], ["/subjects"]];
  if (role === "student" && id) {
    return [
      ...common,
      ["/timetable/student/me"],
      ["/student/main-exams/dashboard"],
      ["/student/marks", { params: { studentId: id } }],
      ["/leave-outs/student", { params: { studentId: id } }],
      ["/attendance-checkin/me/history", { noCache: true }],
      ["/student-fees/me"],
      ["/student/profile"],
      [`/meals/my/${id}`],
    ];
  }
  if (role === "teacher") {
    return [...common, ["/timetable/teacher/me"], ["/teacher/profile"], ["/attendance-checkin/staff/me", { noCache: true }], ["/assessments"], ["/students"]];
  }
  return [];
}

let syncing = null;
export async function syncOfflinePack({ wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  if (syncing) return syncing;
  syncing = (async () => {
    const user = readUser();
    const owner = packOwner();
    if (!owner || !online() || !localStorage.getItem("token")) return { done: 0 };
    const seen = new Set();
    const jobs = [];
    const add = (url, cfg = {}) => {
      const k = url + "|" + JSON.stringify(cfg.params || {});
      if (seen.has(k)) return;
      seen.add(k); jobs.push([url, cfg]);
    };
    seedRequests(user).forEach(([u, c]) => add(u, c || {}));
    offlinePack.entries(owner).forEach((e) => e.url && add(e.url, e.params && Object.keys(e.params).length ? { params: e.params } : {}));
    let done = 0;
    for (const [url, cfg] of jobs.slice(0, 40)) {
      if (!online() || packOwner() !== owner) break; // went offline, or signed out mid-way
      try { await API.get(url, { ...cfg, prefetch: true }); done += 1; } catch { /* a module that is off, etc. */ }
      await wait(150);
    }
    try { window.dispatchEvent(new CustomEvent("doravo:pack-synced", { detail: { at: Date.now(), done } })); } catch { /* ignore */ }
    return { done };
  })();
  try { return await syncing; } finally { syncing = null; }
}

/* Started once from main.jsx. Cheap when nobody (or an admin) is signed in. */
let started = false;
export function startAppSession() {
  if (started || typeof window === "undefined") return;
  started = true;
  let lastSync = 0;
  const tick = async (force = false) => {
    if (!isLongSessionUser() || !localStorage.getItem("token") || !online()) return;
    if (window.location.pathname.startsWith("/take-assessment")) return; // never during an exam
    await refreshSession();
    if (!force && Date.now() - lastSync < 10 * 60 * 1000) return; // coming back to the app: at most every 10 minutes
    lastSync = Date.now();
    await syncOfflinePack();
  };
  setTimeout(() => tick(true), 4000);
  window.addEventListener("online", () => setTimeout(() => tick(true), 1500)); // internet is back: update at once
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") tick(); });
  setInterval(() => tick(true), SYNC_EVERY_MS);
}
