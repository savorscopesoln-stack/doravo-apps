import { useEffect, useSyncExternalStore } from "react";
import API from "../api";

/* Which modules this school has licensed (GET /api/tenant/modules; backend utils/moduleRegistry.js).
   One request per session, shared by every caller. has("exams", "exams_ai") = module on AND add-on sold.
   While unknown, has() answers `whileLoading` (default false) so a paid-only panel never flashes in.
   A failed request is retried on the next mount and, until then, reports the defaults of a school with no
   licence rows: every module except LMS on (M5). The server enforces the licence on every request anyway. */
const DEFAULT_ON = ["core", "exams", "attendance", "fees", "boarding", "council", "practicum", "website", "timetable", "guides"];
let state = { loaded: false, modules: {} };
let started = false;
const listeners = new Set();

function load() {
  if (started) return;
  started = true;
  API.get("/tenant/modules", { timeout: 8000 })
    .then((r) => { state = { loaded: true, modules: r.data?.modules || {} }; })
    .catch(() => {
      state = { loaded: true, modules: Object.fromEntries(DEFAULT_ON.map((k) => [k, { enabled: true, flags: ["exams_core", "exams_ai", "exams_offline"] }])) };
      started = false;
    })
    .finally(() => listeners.forEach((fn) => fn()));
}
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export default function useModules() {
  const s = useSyncExternalStore(subscribe, () => state);
  useEffect(() => { load(); }, []);
  const has = (key, flag = null, whileLoading = false) => {
    if (!s.loaded) return whileLoading;
    const m = s.modules[key];
    // A default-on module missing from the answer (an older server, before that module existed) is on, as the
    // backend treats a school with no row (M5). The server always lists every module it knows.
    if (!m) return !flag && DEFAULT_ON.includes(key);
    return !!(m.enabled && (!flag || (Array.isArray(m.flags) && m.flags.includes(flag))));
  };
  return { loaded: s.loaded, modules: s.modules, has };
}
