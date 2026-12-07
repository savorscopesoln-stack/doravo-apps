/* =========================================================
   signOut — the ONE way to sign out (update 31)

   Every sign-out button, the idle sign-out, an expired session and the
   "Unauthorized Access" page come here, so they all clear the same things:
     • the saved lists and the installed app's offline copy (clearApiCache)
     • a learner's offline packs (wipeOfflineDeviceData)
     • everything the person left in this browser's storage, except what
       belongs to the DEVICE (utils/deviceKeep.js): exam-mode schedule,
       offline-computer key, theme, and work still waiting to be sent
     • this tab's session storage
     • the app's notification token, phone notifications and counter
   Then a new session starts (utils/sessionHistory.js), and the page is
   REPLACED by the sign-in page with a full load: nothing of the previous
   person stays in memory, and Back never shows their pages (it shows the
   landing page instead).
========================================================= */
import { clearApiCache } from "../api";
import { getUser } from "./auth";
import { clearSignedInData } from "./deviceKeep";
import { wipeOfflineDeviceData } from "./lmsOfflineWipe";
import { startNewEpoch } from "./sessionHistory";
import { nativeSignedOut } from "./nativeApp";

const SESSION_KEEP = ["exam_theme"];

export function clearSessionStorage(storage = typeof sessionStorage !== "undefined" ? sessionStorage : null) {
  if (!storage) return;
  const keep = {};
  for (const k of SESSION_KEEP) { try { const v = storage.getItem(k); if (v != null) keep[k] = v; } catch { /* ignore */ } }
  try { storage.clear(); } catch { /* ignore */ }
  for (const [k, v] of Object.entries(keep)) { try { storage.setItem(k, v); } catch { /* ignore */ } }
}

/* reason: "idle" | "session" | … → /login?expired=<reason> (the sign-in page explains it). */
export function signOut({ reason = "", to = "/login" } = {}) {
  const user = (() => { try { return getUser(); } catch { return null; } })();
  try { wipeOfflineDeviceData(user); } catch { /* ignore */ }   // writes its "to do" mark first; deviceKeep keeps it
  try { clearApiCache(); } catch { /* ignore */ }
  try { nativeSignedOut(); } catch { /* ignore */ }
  try { clearSignedInData(); } catch { /* ignore */ }
  try { clearSessionStorage(); } catch { /* ignore */ }
  try { startNewEpoch(localStorage); } catch { /* ignore */ }
  const url = reason ? `${to}?expired=${encodeURIComponent(reason)}` : to;
  try { window.location.replace(url); } catch { /* ignore */ }
}
