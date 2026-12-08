/* =========================================================
   deviceKeep — what this DEVICE keeps when a person signs out (update 10)

   Sign-out clears localStorage, but two things belong to the device, not
   to the person, and must survive:
     doravo_exam_mode        the school's exam-mode switch + schedule, so the
                             device still locks on time with no internet
                             (utils/examMode.js)
     doravo_offline_computer this computer's offline key (utils/offlineSchool.js)
   Every former `localStorage.clear()` calls clearSignedInData() instead.
========================================================= */
export const DEVICE_KEYS = ["doravo_exam_mode", "doravo_offline_computer"];

/* Update 31: sign-out now clears this browser for EVERY role (utils/signOut.js), so a few more things that
   belong to the device, or must never be lost, are kept as well:
     theme, sidebar width          how this device shows Doravo
     doravo:app-release            the app versions read from GitHub (landing page)
     doravo_install_banner_…       "Not now" on the install line
     exam_device_id, att_device_id this device's own ids for exams and check-in
     doravo.lms.wipe.pending.v1    a sign-out's "delete the offline packs" mark (finished on the next load)
     doravo.lms.offline.v1.*       a learner's work still waiting to be sent: never thrown away; only the same
                                   person can send it (the key holds who it belongs to) */
export const DEVICE_PREFS = ["theme", "dc-sidebar-collapsed", "doravo:app-release", "doravo_install_banner_hidden_until", "exam_device_id", "att_device_id", "doravo.lms.wipe.pending.v1"];
/* Update 36: the fingerprint / face sign-in offer (components/BiometricPrompt.jsx) remembers per account on this
   device "Don't show again" (doravo_bio_off_<role>_<id>) and "turned on here" (doravo_bio_done_…). Sign-out used to
   wipe them, so the offer came back at the next sign-in. They hold no personal data, only "1". */
export const DEVICE_PREFIXES = ["doravo.lms.offline.v1.", "doravo_bio_"];

export function clearSignedInData(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  if (!storage) return;
  const keep = {};
  const names = new Set([...DEVICE_KEYS, ...DEVICE_PREFS]);
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && DEVICE_PREFIXES.some((p) => k.startsWith(p))) names.add(k);
    }
  } catch { /* a storage without key(): exact names only */ }
  for (const k of names) {
    try { const v = storage.getItem(k); if (v != null) keep[k] = v; } catch { /* ignore */ }
  }
  try { storage.clear(); } catch { /* ignore */ }
  for (const [k, v] of Object.entries(keep)) {
    try { storage.setItem(k, v); } catch { /* ignore */ }
  }
}
