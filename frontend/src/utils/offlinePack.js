/* =========================================================
   offlinePack — "saved on this phone" for the installed app (update 8)

   WHAT: students and teachers can open their own information with no
   internet: timetable, notifications, attendance history, leave status,
   released marks and the report card, fee balance and statement (read-only),
   profile, meal card. Each answer is kept here the moment it arrives from
   the server, and shown ONLY when the server cannot be reached.

   RULES
     • Network first, always. Online, every screen shows the server's answer
       and this copy is just refreshed. Offline (or the server does not
       answer within OFFLINE_WAIT_MS) the saved copy is shown with its time.
     • Students and teachers only. Admin and finance sessions never save.
     • Allowlist per role (PACK_RULES). Exams are never saved: anything under
       /e-assessments, /offline-exams, marks entry, LMS, auth or money
       movement is refused by NEVER_PACK even if a rule would match.
     • Read-only: writes always need the server.
     • One owner (school + role + account id). Another sign-in on this phone
       finds the pack wiped; sign-out wipes it (api.js clearApiCache and the
       401 handler; the teacher portal's localStorage.clear() too).
     • Secrets are stripped before saving (password / token fields).
   No imports, so node can test it (scripts/test-offline-pack.mjs).
========================================================= */

export const PACK_PREFIX = "doravo_pack:";
export const PACK_INDEX = "doravo_pack_index";
export const PACK_MAX_AGE_MS = 30 * 24 * 3600 * 1000; // same as the sign-in
export const OFFLINE_WAIT_MS = 8000; // "online" but the server is not answering: show the saved copy

const COMMON = [
  /^\/notifications$/,
  /^\/notifications\/unread-count$/,
  /^\/school-settings$/,
  /^\/portal-pages\/(student|teacher)$/,
  /^\/tenant\/(pages|modules)$/,
  /^\/subjects$/,
  /^\/e-assessments\/grading-system$/, // grading bands for the report card (reference data, not an exam)
];

export const PACK_RULES = {
  student: [
    ...COMMON,
    /^\/timetable\/student\/(me|bulletin)$/,
    /^\/attendance-checkin\/me\/history$/,
    /^\/leave-outs\/student$/,
    /^\/student\/marks$/,
    /^\/report-card-source$/,
    /^\/student\/(positions|competencies|cbet-units|profile)$/,
    /^\/student\/main-exams\/dashboard$/,
    /^\/student\/main-exams\/\d+\/timetable$/,
    /^\/student-fees\/me$/,
    /^\/meals\/my\/\d+$/,
    /^\/students$/, // a student only ever receives their own record
  ],
  teacher: [
    ...COMMON,
    /^\/timetable\/teacher\/me$/,
    /^\/teacher\/profile$/,
    /^\/attendance-checkin\/staff\/me$/,
    /^\/students$/,
    /^\/assessments$/,
  ],
};

/* Never saved, whatever the rules say. */
export const NEVER_PACK = /^\/(auth|e-assessments(?!\/grading-system$)|offline-exams|local-sync|sync|marks|paper-marks|lms|finance|wallet|upload|student-fees\/me\/(pay|intents)|attendance-checkin\/me\/(today|verify|checkin))(\/|$)/;

export const LONG_ROLES = new Set(["student", "teacher"]);

export function packPath(url) {
  let u = String(url || "").split("#")[0].split("?")[0].trim();
  if (/^https?:\/\//i.test(u)) return null;
  if (!u.startsWith("/")) u = "/" + u;
  u = u.replace(/^\/api(?=\/|$)/i, "") || "/";
  if (u.length > 1) u = u.replace(/\/+$/, "");
  return u;
}

export function packable(url, role) {
  const r = String(role || "").toLowerCase();
  if (!LONG_ROLES.has(r)) return false;
  const p = packPath(url);
  if (!p) return false;
  const lower = p.toLowerCase();
  if (NEVER_PACK.test(lower)) return false;
  return PACK_RULES[r].some((re) => re.test(lower));
}

function stable(o) {
  if (o === undefined || o === null) return "";
  if (typeof o !== "object") return String(o);
  if (Array.isArray(o)) return "[" + o.map(stable).join(",") + "]";
  return "{" + Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => k + ":" + stable(o[k])).join(",") + "}";
}

/* Path (case kept) + inline query merged with axios params, order independent. */
export function packKey(url, params) {
  const raw = String(url || "");
  const qAt = raw.indexOf("?");
  const query = {};
  if (qAt >= 0) for (const [k, v] of new URLSearchParams(raw.slice(qAt + 1).split("#")[0])) query[k] = v;
  const merged = { ...query, ...(params && typeof params === "object" ? params : {}) };
  return `${packPath(raw)}|${stable(Object.keys(merged).length ? merged : null)}`;
}

const SECRET_KEY = /^(password|passwordhash|password_hash|token|refreshtoken|secret|otp|pin|mfa.*)$/i;
export function scrub(v, depth = 0) {
  if (v === null || typeof v !== "object" || depth > 12) return v;
  if (Array.isArray(v)) return v.map((x) => scrub(x, depth + 1));
  const out = {};
  for (const [k, x] of Object.entries(v)) if (!SECRET_KEY.test(k)) out[k] = scrub(x, depth + 1);
  return out;
}

export function ownerOf(user) {
  const role = String(user?.role || "").toLowerCase();
  if (!LONG_ROLES.has(role) || user?.id === undefined || user?.id === null || user?.examOnly) return null;
  return `${user.tenant || "default"}:${role}:${user.id}`;
}

export function createOfflinePack({ storage, now = () => Date.now(), maxChars = 600000, maxTotalChars = 3000000, maxEntries = 120 } = {}) {
  const loadIx = () => {
    try { const v = JSON.parse(storage.getItem(PACK_INDEX) || "null"); return v && typeof v === "object" && v.entries ? v : { owner: null, entries: {} }; }
    catch { return { owner: null, entries: {} }; }
  };
  const saveIx = (ix) => { try { storage.setItem(PACK_INDEX, JSON.stringify(ix)); } catch { /* full / blocked */ } };
  const drop = (ix, key) => { try { storage.removeItem(PACK_PREFIX + key); } catch { /* ignore */ } delete ix.entries[key]; };

  function wipe() {
    if (!storage) return;
    try {
      const doomed = [];
      for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && (k.startsWith(PACK_PREFIX) || k === PACK_INDEX)) doomed.push(k); }
      doomed.forEach((k) => storage.removeItem(k));
    } catch { /* ignore */ }
  }

  /* Make `owner` the only owner: anything saved for someone else is wiped first. */
  function claim(owner) {
    if (!storage || !owner) return null;
    const ix = loadIx();
    if (ix.owner === owner) return ix;
    wipe();
    const fresh = { owner, entries: {} };
    saveIx(fresh);
    return fresh;
  }

  function save(owner, key, data, meta = {}) {
    if (!storage || !owner || !key) return false;
    const ix = claim(owner);
    let v;
    try { v = JSON.stringify({ t: now(), data: scrub(data) }); } catch { return false; }
    if (v.length > maxChars) { drop(ix, key); saveIx(ix); return false; }
    ix.entries[key] = { t: now(), n: v.length, url: meta.url || null, params: meta.params || null };
    let total = Object.values(ix.entries).reduce((s, e) => s + (e.n || 0), 0);
    const oldest = Object.keys(ix.entries).sort((a, b) => ix.entries[a].t - ix.entries[b].t);
    for (const k of oldest) {
      if (Object.keys(ix.entries).length <= maxEntries && total <= maxTotalChars) break;
      if (k === key) continue;
      total -= ix.entries[k].n || 0; drop(ix, k);
    }
    try { storage.setItem(PACK_PREFIX + key, v); }
    catch { delete ix.entries[key]; saveIx(ix); return false; }
    saveIx(ix);
    return true;
  }

  function read(owner, key) {
    if (!storage || !owner || !key) return null;
    const ix = loadIx();
    if (ix.owner !== owner || !ix.entries[key]) return null;
    try {
      const rec = JSON.parse(storage.getItem(PACK_PREFIX + key) || "null");
      if (!rec || now() - Number(rec.t || 0) > PACK_MAX_AGE_MS) return null;
      return { data: rec.data, t: rec.t };
    } catch { return null; }
  }

  /* What is saved (for the background refresh): [{ key, url, params, t }]. */
  function entries(owner) {
    const ix = loadIx();
    if (!owner || ix.owner !== owner) return [];
    return Object.entries(ix.entries).map(([key, e]) => ({ key, url: e.url, params: e.params, t: e.t }));
  }

  function lastUpdated(owner) {
    const list = entries(owner);
    return list.length ? Math.max(...list.map((e) => e.t || 0)) : null;
  }

  return { save, read, entries, lastUpdated, wipe, claim };
}

/* An HTML page (host error page, captive Wi-Fi login page) where the API should have sent JSON. */
export const looksLikePage = (data) => typeof data === "string" && /^\s*<(!doctype|html|head|body)/i.test(data);
/* Update 9: "the server can't be reached" is more than "no network". A sleeping or broken backend answers with
   a 5xx page from the host, a 408/0, an HTML error page instead of JSON, or a timeout. All of these show the
   saved copy. 401/403/404/422 are real answers from the school server and still reach the page as before. */
export const unreachableError = (err) => {
  if (!err) return false;
  if (err.code === "ECONNABORTED" || err.code === "ERR_NETWORK" || err.code === "ETIMEDOUT") return true;
  const r = err.response;
  if (!r) return true;
  const st = Number(r.status) || 0;
  if (st === 0 || st === 408 || st >= 500) return true;
  return looksLikePage(r.data) && st !== 401 && st !== 403;
};
