import axios from "axios";
import { apiCache, makeKey, isNever, persistableRequest } from "./utils/apiCache";
import { createOfflinePack, packable, packKey, ownerOf, OFFLINE_WAIT_MS, unreachableError, looksLikePage } from "./utils/offlinePack";
export { unreachableError, looksLikePage };
import { requestReauth, REAUTH_CODE } from "./utils/reauth";
import { createOfflineSchool, onlineOnly as offlineOnlineOnly, serverDown, OFFLINE_WAIT_MS as SCHOOL_WAIT_MS } from "./utils/offlineSchool";
import { idbBackend } from "./utils/lmsOfflinePacks";
import { trackRequests } from "./utils/navProgress";
import { signOut } from "./utils/signOut";

// ================================
// BASE URL
// In dev, "/api" is proxied to localhost:5000 by vite.config.js.
// In production there is no such proxy, so we need the real backend
// URL — set VITE_API_URL in your frontend .env / Vercel env vars,
// e.g. VITE_API_URL=https://your-backend.onrender.com/api
// ================================
const BASE_URL = import.meta.env.VITE_API_URL || "/api";
export { BASE_URL };

// ================================
// FILE BASE URL
// Uploaded photos are served from the backend origin at /uploads/...,
// not under /api — strip the trailing /api (if any) from BASE_URL so
// a stored photoUrl like "/uploads/photos/xyz.jpg" resolves correctly
// both in dev (proxied) and production (VITE_API_URL set explicitly).
// ================================
export const FILE_BASE_URL = BASE_URL.replace(/\/api\/?$/, "");

export const resolvePhotoUrl = (photoUrl) => {
  if (!photoUrl) return null;
  if (/^https?:\/\//i.test(photoUrl)) return photoUrl;
  return `${FILE_BASE_URL}${photoUrl}`;
};

// Same resolution logic as resolvePhotoUrl above, just named for what it's
// actually used for elsewhere (cover page PDFs, question diagram images) —
// kept as a separate export so call sites read clearly, not because the
// logic differs.
export const resolveFileUrl = resolvePhotoUrl;

// ================================
// AXIOS INSTANCE
// ================================
// 403 codes the LMS uses for ordinary refusals (see backend/utils/lmsPermissions.js,
// lmsEnrolment.js, lmsApproval.js). None of these mean "your session is invalid".
export const LMS_REFUSAL_CODES = new Set([
  "LMS_FORBIDDEN", "COURSE_ACCESS_DENIED", "ENROLMENT_CLOSED",
  "REENROL_BLOCKED", "STUDENT_INACTIVE", "SELF_APPROVAL",
]);

const API = axios.create({
  baseURL: BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: false,
});

// ================================
// REQUEST INTERCEPTOR (TOKEN)
// ================================
// Describes this device to the server for the exam "Desktop only" switch
// (backend/utils/deviceRestriction.js). The User-Agent alone can't tell an
// iPad from a MacBook (iPadOS sends a Mac UA), so we also report touch
// support, which real Macs don't have.
// A stable id for THIS browser (same key the exam page uses to bind a token to
// a device). Sent so that when a phone is rejected, an admin can allow that
// one device from the Device Locks tab.
const examDeviceId = () => {
  try {
    let id = localStorage.getItem("exam_device_id");
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : `dev-${Date.now()}-${Math.random().toString(36).slice(2)}`);
      localStorage.setItem("exam_device_id", id);
    }
    return id;
  } catch {
    return "";
  }
};

const clientDeviceHeader = () => {
  try {
    return JSON.stringify({
      deviceId: examDeviceId(),
      platform: navigator.platform || "",
      uaPlatform: navigator.userAgentData?.platform || "",
      mobile: navigator.userAgentData?.mobile === true,
      maxTouchPoints: navigator.maxTouchPoints || 0,
    });
  } catch {
    return "";
  }
};

/* Pages that run on their own throw-away REPORT-ONLY session (kept in sessionStorage, never the
   normal login): /r/… report link, /t/… transcript link, /report-download public download page. */
export const isReportLinkPath = (pathname) => /^\/(r|t|report-download)(\/|$)/.test(String(pathname || ""));

API.interceptors.request.use(
  (req) => {
    // On a student link page (/r/… report form, /t/… transcript) use ONLY that page's own report-only session, kept in
    // sessionStorage — never the normal login in localStorage (see pages/ReportLink.jsx).
    const onReportLink = typeof window !== "undefined" && isReportLinkPath(window.location.pathname);
    const token = onReportLink ? sessionStorage.getItem("report_link_token") : localStorage.getItem("token");

    if (token) {
      req.headers.Authorization = `Bearer ${token}`;
    }

    // Only exam traffic needs it — keeps every other request unchanged.
    if (String(req.url || "").startsWith("/e-assessments")) {
      const dev = clientDeviceHeader();
      if (dev) req.headers["X-Client-Device"] = dev;
    }

    // Update 10, offline school: a change made on an approved computer carries an id, so if it has to wait and is
    // sent again later the server never saves it twice. With no network at all it goes straight to the outbox.
    if (!onReportLink && isWrite(req) && !req._offlineReplay && typeof req.url === "string" && !/^https?:/i.test(req.url)) {
      const who = readStoredUser();
      if (offlineSchool.activeFor(who) && !offlineOnlineOnly(req.url)) {
        req._offlineOp = true;
        req.headers["X-Offline-Op"] = newOfflineOpId();
        req.headers["X-Offline-Computer"] = offlineSchool.header();
        if (offlineNow()) req.adapter = (cfg) => queueOfflineChange(cfg, who);
      }
    }

    return req;
  },
  (error) => Promise.reject(error)
);

// ================================
// RESPONSE INTERCEPTOR (AUTH FIXED)
// ================================
const isWrite = (cfg) => !["get", "head", "options"].includes(String(cfg?.method || "get").toLowerCase());

/* The installed app's sliding sign-in (utils/appSession.js) counts 30 days from the last time the
   server answered; throttled so it is one small write per minute at most. */
let lastOnlineWrite = 0;
const markOnline = () => {
  const t = Date.now();
  if (t - lastOnlineWrite < 60000) return;
  lastOnlineWrite = t;
  try { if (localStorage.getItem("token")) localStorage.setItem("lastOnlineAt", String(t)); } catch { /* ignore */ }
};

API.interceptors.response.use(
  (res) => {
    // A successful write may have changed data other screens cached — drop what could be stale.
    if (isWrite(res.config)) apiCache.invalidateAfterWrite(res.config?.url || "");
    if (res.offlineQueued) return res; // waiting in this computer's outbox: the server has not answered
    markOnline();
    offlineSchool.markServerSeen();
    return res;
  },
  (error) => {
    // Update 10, offline school: the server can't be reached, so a change made on an approved computer waits
    // in its outbox (sent when the internet is back) instead of failing.
    if (error.config?._offlineOp && !error.config._offlineReplay && isWrite(error.config) && serverDown(error)) {
      return queueOfflineChange(error.config, readStoredUser());
    }
    // A failed write may still have partly applied (timeouts, dropped connections) — be safe.
    if (isWrite(error.config)) apiCache.invalidateAfterWrite(error.config?.url || "");
    // A background prefetch that is refused (403 for a page this user can't open, 401, …) must
    // stay silent: no logout, no redirect. Only a real user action may trigger those.
    if (error.config?.prefetch) return Promise.reject(error);

    const status = error.response?.status;
    if (status && status < 500) markOnline(); // a 502/503/504 page from the host is not the school server answering

    // ============================
    // CONFIRM IT'S YOU (update 8)
    // Not a dead session: the student / teacher must type their password (or use fingerprint / face)
    // again before this action (utils/reauth.js, components/ReauthPanel.jsx). Wait for that, then send
    // the same request once more. Cancelled -> the page gets the error and shows its message.
    // ============================
    if (status === 401 && error.response?.data?.code === REAUTH_CODE) {
      const cfg = error.config || {};
      if (cfg._reauthRetried) return Promise.reject(error);
      return requestReauth(error.response.data).then(
        () => API.request({ ...cfg, _reauthRetried: true }),
        () => {
          error.reauthCancelled = true;
          error.response.data = { ...error.response.data, message: "Not confirmed, so nothing was changed." };
          return Promise.reject(error);
        }
      );
    }

    // A report link has its own throw-away session: never wipe the normal login
    // (localStorage) or redirect to /login because of it — the page shows its own message.
    if (typeof window !== "undefined" && isReportLinkPath(window.location.pathname)) {
      return Promise.reject(error);
    }

    // ============================
    // MANDATORY PASSWORD CHANGE
    // Stay logged in (the token is still valid) but bounce to the
    // forced change-password screen instead of wiping the session.
    // ============================
    if (status === 403 && error.response?.data?.code === "PASSWORD_CHANGE_REQUIRED") {
      if (window.location.pathname !== "/force-password-change") {
        window.location.href = "/force-password-change";
      }
      return Promise.reject(error);
    }

    // ============================
    // MANDATORY PROFILE COMPLETION (students)
    // Same idea as above — stay logged in, bounce to the forced
    // "complete your profile" screen instead of wiping the session.
    // ============================
    if (status === 403 && error.response?.data?.code === "PROFILE_INCOMPLETE") {
      if (window.location.pathname !== "/complete-profile") {
        window.location.href = "/complete-profile";
      }
      return Promise.reject(error);
    }

    // ============================
    // DEVICE NOT ALLOWED (exam "Desktop only" switch)
    // A 403, but NOT an auth failure — the session is fine, this phone/
    // tablet just isn't permitted. Must not wipe the token or bounce to
    // ?expired=1 (the block below does both for any other 403): the exam
    // page shows its own "use a laptop" screen, and if the admin switches
    // the restriction off the student can carry straight on.
    // ============================
    if (status === 403 && error.response?.data?.code === "DEVICE_NOT_ALLOWED") {
      return Promise.reject(error);
    }

    // ============================
    // MODULE NOT LICENSED (LMS etc.)
    // A 403 that is NOT an auth failure: the session is fine, the school just
    // has not bought this module/feature. Must not log the user out. Pages show
    // an upgrade prompt from error.response.data.{module,flag}.
    // ============================
    // Update 13: FEATURE_OFF = one feature of a licensed module (e.g. Gate in Boarding) switched off by
    // Doravo Finance (backend middleware/featureGate.js). Same handling: stay signed in, the page decides.
    if (status === 403 && ["MODULE_NOT_LICENSED", "FEATURE_OFF"].includes(error.response?.data?.code)) {
      return Promise.reject(error);
    }

    // ============================
    // LMS PERMISSION REFUSALS
    // The LMS answers "you may not do this" / "not your course" / "enrolment
    // closed" with 403 + a code. The session is fine; the user must stay signed
    // in and the page shows the message. Scoped to /lms URLs AND an explicit
    // code list, so genuine session failures (which also use 403 in the auth
    // middleware) still log the user out.
    // ============================
    if (
      status === 403 &&
      LMS_REFUSAL_CODES.has(error.response?.data?.code) &&
      String(error.config?.url || "").replace(/^\/api/, "").startsWith("/lms")
    ) {
      return Promise.reject(error);
    }

    // ============================
    // AUTH ISSUES (401 + 403 FIX)
    // A failed /auth/login POST itself is never a "session expired,
    // force logout" event — it's just wrong credentials, and every
    // login form (the main portal Login page, the student exam
    // Picker's own inline login) already catches this and shows its
    // own inline error. Letting this block run for that request was
    // hijacking the response before the form's own catch could ever
    // render anything, bouncing the user to /login mid-attempt.
    // ============================
    const isLoginAttempt = error.config?.url === "/auth/login";

    // Round 8: a 403 means "signed in, but not allowed to do this" (a page permission, a suspended meal card,
    // a protected account, a lock…). The backend reports every dead session as 401 (expired / invalid token),
    // so outside the exam flow only a 401 ends the session; a 403 just reaches the page, which shows the message.
    // The exam flow keeps its old rule: its exam-session refusals are 403s and must send the student back to the gate.
    const onExamFlow = typeof window !== "undefined" && (window.location.pathname === "/take-assessment" || window.location.pathname.startsWith("/take-assessment/"));
    const endsSession = status === 401 || (status === 403 && onExamFlow);

    if (!isLoginAttempt && endsSession) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      apiCache.clear(); // the session is over: drop the last-seen copies on this computer too
      offlinePack.wipe(); // and everything the installed app saved for offline viewing

      // A student on the standalone exam flow never went through the
      // normal /login screen — if their exam-scoped session expires or
      // gets rejected mid-exam (or while browsing the assessment list
      // on the picker itself, before an id is chosen), send them back
      // to that same page (which re-shows its own login/expired gate)
      // instead of dumping them on the full portal login they may not
      // have credentials for. Matches both /take-assessment (the
      // picker, no id yet) and /take-assessment/:id (a specific exam).
      const onExamPage =
        window.location.pathname === "/take-assessment" ||
        window.location.pathname.startsWith("/take-assessment/");

      if (onExamPage) {
        if (!window.location.search.includes("expired=1")) {
          window.location.href = `${window.location.pathname}?expired=1`;
        }
      } else if (window.location.pathname !== "/login") {
        // avoid redirect loop. Update 31: the same full sign-out as the button (Back cannot show the pages).
        signOut();
      }
    }

    return Promise.reject(error);
  }
);

// ================================
// CACHED GET + PREFETCH  (see utils/apiCache.js for the rules)
// Every existing API.get(...) call now goes through the cache, unchanged:
//   • identical in-flight GETs are shared,
//   • read-mostly endpoints are answered from memory for a short TTL,
//   • anything prefetched before a click is served instantly when the page asks.
// Opt out for one call with API.get(url, { noCache: true }).
// ================================
const currentToken = () => {
  try {
    const onReportLink = typeof window !== "undefined" && isReportLinkPath(window.location.pathname);
    return (onReportLink ? sessionStorage.getItem("report_link_token") : localStorage.getItem("token")) || "";
  } catch {
    return "";
  }
};

let lastScope = null;
const OWNER_KEY = "doravo_swr_owner";
const cacheScope = () => {
  const t = currentToken();
  const scope = t ? t.slice(-24) : "anon";
  // login / logout / another school's account: never let one session read another's data
  if (lastScope !== null && lastScope !== scope) apiCache.clear();
  // The last-seen store outlives the tab: a different login on this computer (shared lab PCs)
  // finds it wiped, even if the previous person closed the browser instead of signing out.
  if (lastScope !== scope && scope !== "anon") {
    try {
      const owner = localStorage.getItem(OWNER_KEY);
      if (owner !== scope) { apiCache.clear(); localStorage.setItem(OWNER_KEY, scope); }
    } catch { /* storage blocked: memory cache only */ }
  }
  lastScope = scope;
  return scope;
};
const onShareLink = () => { try { return typeof window !== "undefined" && isReportLinkPath(window.location.pathname); } catch { return false; } };

const rawGet = API.get.bind(API);

const cachedGet = (url, config = {}) => {
  if (
    typeof url !== "string" ||
    /^https?:\/\//i.test(url) ||
    isNever(url) ||
    config.noCache ||
    config.signal ||
    config.cancelToken ||
    (config.responseType && config.responseType !== "json")
  ) {
    return rawGet(url, config);
  }
  const scope = cacheScope();
  const key = makeKey(scope, url, config.params);
  const persist = scope !== "anon" && !onShareLink() && persistableRequest(url, config.params);
  return apiCache.request({ key, url, persist, prefetch: !!config.prefetch, fetcher: () => rawGet(url, config) });
};

/* ================================
   SAVED ON THIS PHONE (update 8, utils/offlinePack.js)
   Students and teachers: the answers of an allowlist of read-only screens are kept on the device and
   shown only when the server can't be reached (offline, or no answer within OFFLINE_WAIT_MS). Exams,
   money movement and marks entry are never saved. The page gets `fromDevice: true` + `savedAt`, and
   "doravo:device-copy" tells components/OfflineStatus.jsx to show the "last updated" line.
   ================================ */
const browserStorage = () => { try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; } };
export const offlinePack = createOfflinePack({ storage: browserStorage() });
const readStoredUser = () => { try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; } };
export const packOwner = () => (onShareLink() ? null : ownerOf(readStoredUser()));
const offlineNow = () => typeof navigator !== "undefined" && navigator.onLine === false;
const announceDeviceCopy = (savedAt) => {
  try { window.dispatchEvent(new CustomEvent("doravo:device-copy", { detail: { savedAt } })); } catch { /* ignore */ }
};
const savableData = (data) => data !== undefined && data !== null && !looksLikePage(data) && typeof data === "object";
const fromPack = (owner, key, config) => {
  const hit = offlinePack.read(owner, key);
  if (!hit) return null;
  announceDeviceCopy(hit.t);
  return { data: hit.data, status: 200, statusText: "OK", headers: {}, config, fromDevice: true, savedAt: hit.t };
};

API.get = (url, config = {}) => {
  const owner = typeof url === "string" && !config.noPack ? packOwner() : null;
  const role = owner ? owner.split(":")[1] : null;
  const key = owner && packable(url, role) ? packKey(url, config.params) : null;
  if (!key) return cachedGet(url, config);

  if (offlineNow()) {
    const hit = fromPack(owner, key, config);
    if (hit) return Promise.resolve(hit);
  }
  const net = cachedGet(url, config).then((res) => {
    // A captive Wi-Fi page or host error page that came back as "200 OK": not data. Use the saved copy instead.
    if (res && looksLikePage(res.data) && !res.fromDevice) {
      const err = new Error("The server sent a web page instead of data");
      err.response = { status: 0, data: res.data };
      throw err;
    }
    if (res && res.status === 200 && savableData(res.data) && !res.stale && !res.fromDevice) {
      offlinePack.save(owner, key, res.data, { url: url.split("?")[0], params: { ...Object.fromEntries(new URLSearchParams(url.split("?")[1] || "")), ...(config.params || {}) } });
    }
    return res;
  });
  if (config.prefetch) return net; // background refresh: never answer from the device copy
  // "Online" but the server is silent (weak signal): after OFFLINE_WAIT_MS show the saved copy; the
  // request keeps going and refreshes the saved copy when it lands.
  let timer;
  const slow = new Promise((resolve) => {
    timer = setTimeout(() => resolve(fromPack(owner, key, config)), OFFLINE_WAIT_MS);
  });
  return Promise.race([
    net.then((r) => { clearTimeout(timer); return r; }, (err) => {
      clearTimeout(timer);
      if (unreachableError(err)) { const hit = fromPack(owner, key, config); if (hit) return hit; }
      throw err;
    }),
    slow.then((hit) => (hit ? hit : net)),
  ]);
};

/* ================================
   THIS COMPUTER'S OFFLINE COPY (update 10, utils/offlineSchool.js)
   Only on a computer the admin approved with a key, and only for staff. Every screen opened online is
   kept for that person; with no internet, or when the server is too slow, the screen opens from it.
   Writes: see the request interceptor and queueOfflineChange below.
   ================================ */
export const offlineSchool = createOfflineSchool({
  backend: (() => { try { return typeof indexedDB !== "undefined" ? idbBackend("doravo-offline-school") : null; } catch { return null; } })(),
  storage: browserStorage(),
});
const newOfflineOpId = () => {
  try { if (crypto.randomUUID) return `op-${crypto.randomUUID()}`; } catch { /* ignore */ }
  return `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
};
/* Resolves like a saved request, so the page carries on; `offlineQueued` keeps markOnline() quiet. */
async function queueOfflineChange(cfg, user) {
  await offlineSchool.queue(cfg, user);
  return {
    data: { queued: true, offline: true, success: true, message: "Saved on this computer. It will be sent when the internet is back." },
    status: 200, statusText: "OK", headers: {}, config: cfg, offlineQueued: true,
  };
}
const schoolOwner = () => {
  if (onShareLink()) return null;
  const u = readStoredUser();
  return offlineSchool.activeFor(u) ? `${u.tenant || "default"}:${String(u.role).toLowerCase()}:${u.id}` : null;
};
const fromSchoolCopy = async (owner, url, config) => {
  const hit = await offlineSchool.readCopy(owner, url, config.params);
  if (!hit) return null;
  announceDeviceCopy(hit.savedAt);
  return { data: hit.data, status: 200, statusText: "OK", headers: {}, config, fromDevice: true, savedAt: hit.savedAt };
};
const packedGet = API.get;
API.get = (url, config = {}) => {
  const owner = typeof url === "string" && !/^https?:\/\//i.test(url) && (!config.responseType || config.responseType === "json") ? schoolOwner() : null;
  if (!owner) return packedGet(url, config);
  if (offlineNow()) {
    return fromSchoolCopy(owner, url, config).then((hit) => hit || packedGet(url, config));
  }
  const net = packedGet(url, config).then((res) => {
    if (res && res.status === 200 && !res.fromDevice && !res.stale && savableData(res.data)) offlineSchool.saveCopy(owner, url, config.params, res.data);
    return res;
  });
  if (config.prefetch) return net;
  let timer;
  const slow = new Promise((resolve) => { timer = setTimeout(() => resolve(fromSchoolCopy(owner, url, config)), SCHOOL_WAIT_MS); });
  return Promise.race([
    net.then((r) => { clearTimeout(timer); return r; }, async (err) => {
      clearTimeout(timer);
      if (unreachableError(err)) { const hit = await fromSchoolCopy(owner, url, config); if (hit) return hit; }
      throw err;
    }),
    slow.then((hit) => (hit ? hit : net)),
  ]);
};

/* Send what waits in this computer's outbox (OfflineSchoolBar runs it when the internet is back). */
const rawSchoolHttp = axios.create({ baseURL: BASE_URL, headers: { "Content-Type": "application/json" }, timeout: 30000 });
export const syncOfflineSchool = () => offlineSchool.sync({
  http: (cfg) => rawSchoolHttp.request(cfg),
  currentUser: () => (localStorage.getItem("token") ? readStoredUser() : null),
  sendAsCurrent: (cfg) => API.request(cfg),
  online: () => !offlineNow(),
});

/* Fire a GET ahead of time. Never throws, never shows an error; the result is simply waiting
   in the cache when the page asks for it. */
export const prefetchGet = (url, config = {}) => API.get(url, { ...config, prefetch: true }).catch(() => null);

/* Drop every cached read, in memory and on this computer. Call at sign-out. */
export const clearApiCache = () => {
  apiCache.clear();
  offlinePack.wipe(); // the installed app's offline copy goes too (sign-out, idle sign-out, exam submit)
  try { localStorage.removeItem(OWNER_KEY); } catch { /* ignore */ }
  lastScope = null;
};

/* fn({ key, url }) runs when a last-seen copy was shown and the server's answer was different. */
export const onFreshData = (fn) => apiCache.onFreshData(fn);

/* Wake a sleeping backend (Render free tier / paused Azure SQL) while the visitor is still on the
   login or landing page, so the first real request isn't the one that pays the cold start. */
let warmed = false;
export function warmBackend() {
  if (warmed || typeof fetch !== "function") return;
  warmed = true;
  try {
    fetch(`${BASE_URL}/health?deep=1`, { method: "GET", mode: "cors", cache: "no-store", credentials: "omit" }).catch(() => {});
  } catch {
    /* ignore */
  }
}

// Requests a page sends while it opens keep the top progress bar running (update 28, components/NavProgress.jsx).
trackRequests(API);

export default API;
