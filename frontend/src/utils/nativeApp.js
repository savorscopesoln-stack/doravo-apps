/* =========================================================
   nativeApp — talking to the Doravo Core apps (update 31, apps 1.4.0)

   The Android app puts window.DoravoNative on Doravo pages, the Windows app
   window.DoravoDesktop. In a normal browser both are missing and every
   function here does nothing. Older apps miss the newer functions: each call
   checks first.

     signedIn()            the app empties its Back list: this page is page one
     signedOut()           the app forgets its notification token, clears the
                           phone notifications and the counter, empties Back
     badge(n)              the unread counter on the app icon / taskbar
     apiBase(url)          where the school server is (the app wakes it while
                           it opens, so the first page answers sooner)
     notifications(token, api, path)
                           the device token for notifications on this phone /
                           computer (backend utils/appDevices.js) and the page
                           a tap on a notification opens
========================================================= */
import API from "../api";
import { getUser } from "./auth";

const w = () => (typeof window !== "undefined" ? window : {});
const android = () => w().DoravoNative || null;
const desktop = () => w().DoravoDesktop || null;
const call = (name, ...args) => {
  for (const n of [android(), desktop()]) {
    if (n && typeof n[name] === "function") { try { n[name](...args); } catch { /* old app */ } }
  }
};
export const inApp = () => !!(android() || desktop());
export const appPlatform = () => (android() ? "android" : desktop() ? "windows" : null);
const supports = (name) => [android(), desktop()].some((n) => n && typeof n[name] === "function");

export const nativeSignedIn = () => call("signedIn");
export const nativeSignedOut = () => call("signedOut");
export const nativeBadge = (n) => call("badge", Math.max(0, Math.min(9999, Number(n) || 0)));

export function apiBaseUrl() {
  try { return new URL(API.defaults.baseURL || "/api", w().location.href).href.replace(/\/+$/, ""); } catch { return ""; }
}
export const tellApiBase = () => { const u = apiBaseUrl(); if (/^https:\/\//.test(u)) call("apiBase", u); };

/* The page a tap on a notification opens. */
export function notificationsPath(user = getUser()) {
  const role = String(user?.role || "").toLowerCase();
  if (role === "student") return "/student/notifications";
  if (role === "teacher") return "/teacher/notifications";
  return "/notifications";
}

const STAMP = "dv:app-notify";
const REREGISTER_MS = 30 * 24 * 3600 * 1000;
let busy = null;
/* Signed in inside an app: ask the server for a device token once per sign-in (again after 30 days). */
export function registerAppNotifications({ storage = typeof localStorage !== "undefined" ? localStorage : null, now = Date.now(), post = (p, b) => API.post(p, b) } = {}) {
  if (busy) return busy;
  const user = getUser();
  const platform = appPlatform();
  if (!platform || !supports("notifications") || !user || user.examOnly) return Promise.resolve({ ok: false, reason: "not-needed" });
  const api = apiBaseUrl();
  if (!/^https:\/\//.test(api)) return Promise.resolve({ ok: false, reason: "no-https" });
  const who = `${user.tenant || ""}|${user.role || ""}|${user.id ?? user.username ?? ""}`;
  try {
    const s = JSON.parse(storage?.getItem(STAMP) || "null");
    if (s && s.who === who && now - Number(s.at || 0) < REREGISTER_MS) return Promise.resolve({ ok: true, reason: "already" });
  } catch { /* register again */ }
  busy = (async () => {
    try {
      const label = String(w().navigator?.userAgent || "").match(/\(([^)]{1,60})\)/)?.[1] || platform;
      const { data } = await post("/app-devices", { platform, label });
      if (!data?.token) return { ok: false, reason: "no-token" };
      call("notifications", data.token, api, notificationsPath(user));
      try { storage?.setItem(STAMP, JSON.stringify({ who, at: now })); } catch { /* ignore */ }
      return { ok: true };
    } catch { return { ok: false, reason: "error" }; }
  })().finally(() => { busy = null; });
  return busy;
}
