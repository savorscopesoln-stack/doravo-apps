/* =========================================================================
   EXAM MODE on this device (update 10). Server: backend/routes/examMode.js.

   Every time the app opens online (signed in or not) it saves the school's
   exam-mode switch and schedule under doravo_exam_mode. That key belongs to
   the device and survives sign-out (utils/deviceKeep.js), so:
     • a scheduled period locks the device on time, even with no internet;
     • "Switch on now" reaches a device the next time it talks to the server.
   While exam mode is on, students and signed-out visitors get only the Take
   exam page (/take-assessment). Staff who sign in with their password get the
   normal app. Pure functions here; components/ExamModeGate.jsx applies them.
========================================================================= */
export const EXAM_MODE_KEY = "doravo_exam_mode";
export const EXAM_MODE_REFRESH_MS = 5 * 60 * 1000;
const STAFF = new Set(["admin", "module_admin", "sub_admin", "sub_admin_2", "finance", "teacher"]);

const ms = (v) => (v == null ? NaN : new Date(v).getTime());

/* Device clock vs server clock when it was saved, so a wrong device clock does not move the lock. */
export function serverNow(saved, now = Date.now()) {
  if (!saved || !saved.serverTime || !saved.savedAt) return now;
  const skew = ms(saved.serverTime) - Number(saved.savedAt);
  return Number.isFinite(skew) && Math.abs(skew) < 7 * 864e5 ? now + skew : now;
}

/* Same rule as backend utils/examMode.js isActive, on the saved status. */
export function examModeActive(saved, now = Date.now()) {
  if (!saved || typeof saved !== "object") return false;
  if (saved.manual?.on) return true;
  const t = serverNow(saved, now);
  const offAt = ms(saved.manual?.offAt);
  return (saved.windows || []).some((w) => {
    const a = ms(w.start), b = ms(w.end);
    if (!(a <= t && t < b)) return false;
    return !(Number.isFinite(offAt) && offAt >= a);
  });
}

/* When does the running period end (for the notice)? null = until switched off. */
export function examModeUntil(saved, now = Date.now()) {
  if (!saved || saved.manual?.on) return null;
  const t = serverNow(saved, now);
  const w = (saved.windows || []).find((x) => ms(x.start) <= t && t < ms(x.end));
  return w ? new Date(ms(w.end) - (serverNow(saved, now) - now)).toISOString() : null;
}

export function readExamMode(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  try { const v = JSON.parse(storage?.getItem(EXAM_MODE_KEY) || "null"); return v && typeof v === "object" ? v : null; } catch { return null; }
}

/* Save what the server said. Signed out, only the same school's answer replaces a saved one. */
export function saveExamMode(status, { signedIn = false, storage = typeof localStorage !== "undefined" ? localStorage : null, now = Date.now() } = {}) {
  if (!status || typeof status !== "object" || !Array.isArray(status.windows)) return readExamMode(storage);
  const prev = readExamMode(storage);
  if (!signedIn && prev && prev.tenant && status.tenant && prev.tenant !== status.tenant) return prev;
  const v = { tenant: status.tenant || prev?.tenant || "default", serverTime: status.serverTime, manual: status.manual || { on: false, offAt: null }, windows: status.windows, savedAt: now };
  try { storage?.setItem(EXAM_MODE_KEY, JSON.stringify(v)); } catch { /* ignore */ }
  return v;
}

/* Who is locked: students, exam-only sign-ins and signed-out visitors. Staff are not. */
export function lockedUser(user) {
  if (!user) return true;
  if (user.examOnly) return true;
  return !STAFF.has(String(user.role || "").toLowerCase());
}

/* Paths a locked device may still open: the exam pages, and the sign-in page so staff can sign in. */
const OPEN_PATHS = /^\/(take-assessment(\/|$)|login\/?$|force-password-change\/?$)/;

/* Where to send this visit, or null to let it through. */
export function examModeRedirect({ saved, user, path = "/", now = Date.now() }) {
  if (!examModeActive(saved, now)) return null;
  if (!lockedUser(user)) return null;
  if (OPEN_PATHS.test(path)) return null;
  return "/take-assessment";
}
