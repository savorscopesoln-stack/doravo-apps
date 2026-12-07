/* Fills this computer's offline copy for the person signed in (update 10). utils/offlineSchool.js copyList() names
   the main screens; each is fetched once (a 403 just means this person may not open it) and api.js keeps the answer.
   Also asks the app-file cache to keep every screen of this release. Used by pages/OfflineSchool.jsx and,
   at most every 12 hours per person, by components/OfflineSchoolBar.jsx. */
import API, { offlineSchool } from "../api";
import { copyList } from "./offlineSchool";
import { saveAppFilesForOffline } from "./lmsOfflineShell";

export const COPY_EVERY_MS = 12 * 3600 * 1000;
const stampKey = (u) => `doravo_offline_copy_at:${u?.tenant || "default"}:${u?.role}:${u?.id}`;
const readUser = () => { try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; } };

let job = null;
export function makeOfflineCopy({ onProgress } = {}) {
  if (job) return job;
  job = (async () => {
    const user = readUser();
    if (!offlineSchool.activeFor(user)) return { ok: false, saved: 0, total: 0 };
    const list = copyList();
    let saved = 0;
    for (let i = 0; i < list.length; i += 1) {
      onProgress?.({ done: i, total: list.length });
      try { const r = await API.get(list[i], { noCache: true, prefetch: true }); if (r?.status === 200) saved += 1; } catch { /* not allowed or not in the plan */ }
    }
    onProgress?.({ done: list.length, total: list.length });
    saveAppFilesForOffline().catch(() => null);
    try { localStorage.setItem(stampKey(user), String(Date.now())); } catch { /* ignore */ }
    return { ok: true, saved, total: list.length };
  })().finally(() => { job = null; });
  return job;
}

export function copyDue(user = readUser(), now = Date.now()) {
  try { return now - Number(localStorage.getItem(stampKey(user)) || 0) > COPY_EVERY_MS; } catch { return true; }
}
