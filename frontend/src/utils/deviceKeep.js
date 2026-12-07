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

export function clearSignedInData(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  if (!storage) return;
  const keep = {};
  for (const k of DEVICE_KEYS) {
    try { const v = storage.getItem(k); if (v != null) keep[k] = v; } catch { /* ignore */ }
  }
  try { storage.clear(); } catch { /* ignore */ }
  for (const [k, v] of Object.entries(keep)) {
    try { storage.setItem(k, v); } catch { /* ignore */ }
  }
}
