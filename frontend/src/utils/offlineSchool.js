/* =========================================================================
   OFFLINE SCHOOL — this computer's copy (update 10)

   The admin makes the school offline-ready and gives ONE key to each approved
   computer (pages/OfflineSchool.jsx). Only a computer that entered its key keeps
   a copy, and only for the STAFF who work on it (students and every other device
   stay online as before). Nothing is installed: the copy lives in this browser
   (IndexedDB "doravo-offline-school"; the app files are already kept by
   public/lms-sw.js).

     reads    every screen a staff member opens online is kept for that person;
              "Make the offline copy" fills it ahead for the main screens. When
              the internet is off or the server is too slow, screens open from it.
     changes  made while offline wait here (the "outbox") and are sent when the
              internet is back, oldest first, as the person who made them. A
              change to a record someone else changed online in the meantime is
              a CLASH: it goes to the admin, who chooses the version to keep.
     never    online money (M-Pesa, card), sign-in and password changes, sitting
              an exam, voting (ONLINE_ONLY). SMS and email are ordinary changes:
              they wait and are sent when the internet is back.
     sign-in  a staff member who signed in here online once can sign in again
              with no internet (password checked against a salted PBKDF2 hash
              kept on this computer).
     cut off  if the admin revokes this computer, the copy, the outbox and the key
              are deleted the next time it reaches the server.

   Pure factory (createOfflineSchool) so scripts/test-offline-school.mjs runs it
   in Node with a memory backend; api.js wires the browser instance.
========================================================================= */
import { packKey, packPath } from "./offlinePack.js";

export const COMPUTER_KEY = "doravo_offline_computer"; // kept at sign-out (utils/deviceKeep.js)
export const STAFF_ROLES = new Set(["admin", "module_admin", "sub_admin", "sub_admin_2", "teacher"]); // school staff ("finance" is the Doravo billing desk, not a school account)
export const OFFLINE_WAIT_MS = 6000;
export const SYNC_EVERY_MS = 2 * 60 * 1000;

/* Same list as backend utils/offlineSchool.js ONLINE_ONLY. */
export const ONLINE_ONLY = [
  /^\/auth(\/|$)/,
  /mpesa|stk|daraja|paystack|flutterwave|pesapal|card-payment|\/card(\/|$)|checkout/,
  /^\/offline-school(\/|$)/,
  /^\/offline-exams(\/|$)/,
  /^\/local-sync(\/|$)/,
  /^\/exam-mode(\/|$)/,
  /^\/e-assessments\/(\d+\/)?(start|submit|answers|autosave|heartbeat|violation|exam-login|exam-session|public)/,
  /\/me\/pay\//,
  /\/payments\/verify/,
  /^\/student-council\/.*\/vote/,
  /^\/wallet\/.*(topup|top-up|pay)/,
];
const lowerPath = (url) => String(packPath(url) || "").toLowerCase();
export const onlineOnly = (url) => ONLINE_ONLY.some((re) => re.test(lowerPath(url)));

/* Reads never kept in the copy (live-only or secret). */
export const NEVER_COPY = /^\/(auth|offline-school|exam-mode|offline-exams|local-sync|sync|health|e-assessments\/(\d+\/)?(questions|all-questions|start|exam-session|public|answers))(\/|$)/;
export const copyable = (url) => { const p = lowerPath(url); return !!p && !NEVER_COPY.test(p); };

/* The main screens "Make the offline copy" fills ahead (a 403 just means that person may not open it). */
export function copyList(today = new Date()) {
  const d = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return [
    "/students", "/subjects", "/student-classes", "/meta/classes", "/assessments", "/teachers", "/users", "/stats",
    "/school-settings", "/school-settings/curriculum", "/school-settings/officials/teachers",
    "/notifications", "/broadcast-notifications", "/broadcast-notifications/recipients",
    `/attendance?date=${d}&session=Morning`, `/attendance?date=${d}&session=Afternoon`,
    "/paper-marks/exams", "/main-exams", "/report-card-source", "/progress-reports", "/competencies", "/cbet-marks",
    "/timetable/project", "/timetable/versions", "/timetable/assignments", "/timetable/bulletin", "/timetable/exams", "/timetable/teacher/me",
    "/leave-outs", "/leave-outs/approved", "/meals/all", "/gate/report", "/kitchen/log",
    "/student-fees/admin/students", "/student-fees/admin/payments",
    "/graduations", "/graduation/ceremonies", "/ranks/holders", "/ranks/titles", "/student-council/elections",
    "/teacher/profile", "/e-assessments/admin/exam-sessions", "/e-assessments/admin/marks-table",
  ];
}

export function ownerOfStaff(user) {
  const role = String(user?.role || "").toLowerCase();
  if (!STAFF_ROLES.has(role) || user?.id === undefined || user?.id === null || user?.examOnly) return null;
  return `${user.tenant || "default"}:${role}:${user.id}`;
}

/* Is the server really unreachable (so a change may wait), or did it answer? A JSON 500 is an
   answer (the change failed and the page says so); a host 502/503/504 page, a timeout or no
   answer at all means "not reachable". */
export function serverDown(err) {
  if (!err) return false;
  if (err.code === "ECONNABORTED" || err.code === "ERR_NETWORK" || err.code === "ETIMEDOUT") return true;
  const r = err.response;
  if (!r) return true;
  const st = Number(r.status) || 0;
  if (st === 0 || st === 408 || st === 502 || st === 503 || st === 504) return true;
  return typeof r.data === "string" && /^\s*<(!doctype|html|head|body)/i.test(r.data) && st !== 401 && st !== 403;
}

const newId = () => {
  try { if (globalThis.crypto?.randomUUID) return `op-${globalThis.crypto.randomUUID()}`; } catch { /* ignore */ }
  return `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
};

const b64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 1) s += String.fromCharCode(bytes[i]);
  return btoa(s);
};
async function pbkdf2(password, saltB64, iterations, subtle) {
  const enc = new TextEncoder();
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  const key = await subtle.importKey("raw", enc.encode(String(password)), "PBKDF2", false, ["deriveBits"]);
  const bits = await subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return b64(bits);
}

export function createOfflineSchool({ backend, storage, now = () => Date.now(), subtle = globalThis.crypto?.subtle, events = null } = {}) {
  const emit = (name, detail) => { try { (events || globalThis).dispatchEvent?.(new CustomEvent(name, { detail })); } catch { /* ignore */ } };

  /* ---- this computer's key (localStorage, survives sign-out) ---- */
  const readComputer = () => {
    try { const v = JSON.parse(storage?.getItem(COMPUTER_KEY) || "null"); return v && v.id && v.secret ? v : null; } catch { return null; }
  };
  const writeComputer = (c) => { try { if (c) storage.setItem(COMPUTER_KEY, JSON.stringify(c)); else storage.removeItem(COMPUTER_KEY); } catch { /* ignore */ } };
  const patchComputer = (patch) => { const c = readComputer(); if (c) writeComputer({ ...c, ...patch }); return readComputer(); };
  const header = (c = readComputer()) => (c ? `${c.id}.${c.secret}` : null);

  /* Does this signed-in person use the copy? Approved computer, school still offline-ready, staff. */
  const activeFor = (user) => {
    const c = readComputer();
    return !!(c && c.enabled !== false && ownerOfStaff(user));
  };

  /* ---- the copy ---- */
  const copyId = (owner, key) => `c:${owner}|${key}`;
  async function saveCopy(owner, url, params, data) {
    if (!owner || !copyable(url) || data === undefined || data === null || typeof data !== "object") return;
    try { await backend.set(copyId(owner, packKey(url, params)), { d: data, t: now() }); } catch { /* full or blocked: the page still works online */ }
  }
  async function readCopy(owner, url, params) {
    if (!owner || !copyable(url)) return null;
    try { const v = await backend.get(copyId(owner, packKey(url, params))); return v ? { data: v.d, savedAt: v.t } : null; } catch { return null; }
  }
  async function copyStats(owner) {
    try {
      const keys = await backend.keys(`c:${owner}|`);
      let newest = 0;
      for (const k of keys.slice(0, 400)) { const v = await backend.get(k); if (v && v.t > newest) newest = v.t; }
      return { screens: keys.length, newest: newest || null };
    } catch { return { screens: 0, newest: null }; }
  }

  /* After a change waits in the outbox, show it on the screens that list it (registers and mark sheets). */
  async function reflectChange(owner, op) {
    const p = lowerPath(op.url);
    const b = op.body || {};
    if (p === "/attendance/save" && b.date && b.session && Array.isArray(b.records)) {
      await saveCopy(owner, `/attendance?date=${b.date}&session=${b.session}`, undefined, b.records.map((r) => ({ studentId: r.studentId, status: r.status })));
    } else if (p === "/marks/save" && b.assessmentId && b.subjectId && Array.isArray(b.data)) {
      const url = `/marks/${b.assessmentId}`;
      const prev = (await readCopy(owner, url, { subjectId: b.subjectId }))?.data;
      const list = Array.isArray(prev) ? prev.filter((m) => !b.data.some((x) => String(x.studentId) === String(m.studentId))) : [];
      for (const x of b.data) list.push({ studentId: x.studentId, subjectId: b.subjectId, score: x.rawScore, percentage: null, grade: null });
      await saveCopy(owner, url, { subjectId: b.subjectId }, list);
    }
  }

  /* ---- the outbox ---- */
  async function listOps() {
    try {
      const out = [];
      for (const k of await backend.keys("o:")) { const v = await backend.get(k); if (v) out.push(v); }
      return out.sort((a, b) => a.recordedAt - b.recordedAt || String(a.id).localeCompare(String(b.id)));
    } catch { return []; }
  }
  const putOp = (op) => backend.set(`o:${op.id}`, op);
  const dropOp = (id) => backend.del(`o:${id}`);

  /* Turn an axios config into a waiting change. Returns the stored op. */
  async function queue(cfg, user) {
    const owner = ownerOfStaff(user);
    const method = String(cfg.method || "post").toUpperCase();
    let url = String(cfg.url || "");
    if (cfg.params && typeof cfg.params === "object") {
      const qs = new URLSearchParams(Object.entries(cfg.params).filter(([, v]) => v !== undefined && v !== null)).toString();
      if (qs) url += (url.includes("?") ? "&" : "?") + qs;
    }
    let body = cfg.data;
    let form = null;
    if (typeof FormData !== "undefined" && body instanceof FormData) { form = [...body.entries()]; body = null; }
    else if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = { raw: body }; } }
    else if (body === undefined) body = null;
    const c = readComputer();
    const reflectKey = lowerPath(url) === "/attendance/save" && body?.date ? packKey(`/attendance?date=${body.date}&session=${body.session}`) : lowerPath(url) === "/marks/save" && body?.assessmentId ? packKey(`/marks/${body.assessmentId}`, { subjectId: body.subjectId }) : null;
    let baseAt = c?.lastServerAt || now();
    if (reflectKey && owner) { try { const v = await backend.get(copyId(owner, reflectKey)); if (v?.t) baseAt = Math.min(baseAt, v.t); } catch { /* ignore */ } }
    const op = {
      id: cfg.headers?.["X-Offline-Op"] || newId(),
      method, url, body, form, multipart: !!form,
      baseAt, recordedAt: now(),
      author: { id: user?.id ?? null, name: user?.name || user?.username || "", role: String(user?.role || "").toLowerCase(), tenant: user?.tenant || "default" },
      owner, status: "waiting", message: "", tries: 0,
    };
    await putOp(op);
    if (owner) await reflectChange(owner, op);
    emit("doravo:offline-queued", { id: op.id });
    return op;
  }

  /* ---- offline sign-in ---- */
  const userId = (tenant, username) => `u:${tenant || "default"}:${String(username || "").trim().toLowerCase()}`;
  async function rememberSignIn({ username, password, user, token }) {
    if (!readComputer() || !ownerOfStaff(user) || !subtle || !username || !password) return false;
    const salt = new Uint8Array(16);
    globalThis.crypto.getRandomValues(salt);
    const s = b64(salt.buffer);
    const iter = 150000;
    const hash = await pbkdf2(password, s, iter, subtle);
    await backend.set(userId(user.tenant, username), { salt: s, iter, hash, user, token, t: now() });
    return true;
  }
  async function updateToken(user, token) {
    try {
      for (const k of await backend.keys("u:")) {
        const v = await backend.get(k);
        if (v && v.user && String(v.user.id) === String(user.id) && String(v.user.role).toLowerCase() === String(user.role).toLowerCase()) await backend.set(k, { ...v, token, user, t: now() });
      }
    } catch { /* ignore */ }
  }
  async function checkSignIn(username, password) {
    if (!readComputer() || !subtle) return null;
    const keys = await backend.keys(`u:`);
    const want = String(username || "").trim().toLowerCase();
    for (const k of keys) {
      if (!k.endsWith(`:${want}`)) continue;
      const v = await backend.get(k);
      if (!v) continue;
      const h = await pbkdf2(password, v.salt, v.iter, subtle);
      if (h === v.hash) return { user: v.user, token: v.token, at: v.t };
    }
    return null;
  }
  async function tokenFor(author) {
    try {
      for (const k of await backend.keys("u:")) {
        const v = await backend.get(k);
        if (v && v.user && String(v.user.id) === String(author.id) && String(v.user.role).toLowerCase() === author.role) return v.token;
      }
    } catch { /* ignore */ }
    return null;
  }
  async function knownPeople() {
    const out = [];
    try { for (const k of await backend.keys("u:")) { const v = await backend.get(k); if (v?.user) out.push({ name: v.user.name || v.user.username, role: v.user.role, at: v.t }); } } catch { /* ignore */ }
    return out;
  }

  /* ---- everything off this computer ---- */
  async function wipeAll() {
    try { for (const p of ["c:", "o:", "u:"]) for (const k of await backend.keys(p)) await backend.del(k); } catch { /* ignore */ }
    writeComputer(null);
    emit("doravo:offline-school", { revoked: true });
  }

  /* ---- sync ----
     http(cfg) sends one request and resolves the axios-like response or rejects with an axios-like error.
     sendAsCurrent(op) replays through the main API (so "Confirm it's you" can appear) when the author is signed in now. */
  let running = null;
  function sync({ http, currentUser = () => null, sendAsCurrent = null, online = () => true } = {}) {
    if (running) return running;
    running = (async () => {
      const c = readComputer();
      if (!c || !online()) return { ok: false, reason: "offline" };
      const H = { "X-Offline-Computer": header(c) };
      const ops = await listOps();
      let me;
      try { me = await http({ method: "get", url: `/offline-school/computer/me?pending=${ops.filter((o) => o.status !== "clash").length}`, headers: H }); }
      catch (err) {
        if (err?.response?.status === 410 || err?.response?.status === 401) { await wipeAll(); return { ok: false, reason: "revoked" }; }
        return { ok: false, reason: "unreachable" };
      }
      patchComputer({ enabled: me.data?.enabled !== false, name: me.data?.name || c.name, lastServerAt: now(), lastSyncAt: now() });

      const result = { ok: true, sent: 0, clashes: 0, waiting: 0, refused: 0 };
      const toSend = ops.filter((o) => o.status === "waiting" || o.status === "needs-sign-in");
      if (toSend.length) {
        let checks = [];
        try {
          const r = await http({ method: "post", url: "/offline-school/computer/check", headers: H, data: { ops: toSend.map((o) => ({ id: o.id, method: o.method, url: o.url, body: o.body, multipart: o.multipart, baseAt: new Date(o.baseAt).toISOString() })) } });
          checks = r.data?.results || [];
        } catch { return { ...result, ok: false, reason: "unreachable" }; }
        const byId = new Map(checks.map((x) => [x.id, x]));
        const clashing = [];
        for (const op of toSend) {
          const chk = byId.get(op.id) || { status: "ok" };
          if (chk.status === "clash") { clashing.push({ op, chk }); continue; }
          const me2 = currentUser();
          const isAuthor = me2 && String(me2.id) === String(op.author.id) && String(me2.role || "").toLowerCase() === op.author.role;
          const data = op.form ? rebuildForm(op.form) : op.body;
          const cfg = { method: op.method.toLowerCase(), url: op.url, data, headers: { ...H, "X-Offline-Op": op.id }, _offlineReplay: true };
          try {
            if (isAuthor && sendAsCurrent) await sendAsCurrent(cfg);
            else {
              const token = await tokenFor(op.author);
              if (!token) throw Object.assign(new Error("no token"), { response: { status: 401, data: {} } });
              await http({ ...cfg, headers: { ...cfg.headers, Authorization: `Bearer ${token}` } });
            }
            await dropOp(op.id);
            result.sent += 1;
          } catch (err) {
            const st = err?.response?.status;
            if (serverDown(err)) { result.ok = false; result.reason = "unreachable"; break; }
            if (st === 401) {
              await putOp({ ...op, status: "needs-sign-in", message: `Waiting for ${op.author.name || "the person who made it"} to sign in on this computer while online.` });
              result.waiting += 1;
            } else if (st === 500 && op.tries < 2) {
              await putOp({ ...op, tries: op.tries + 1, message: err?.response?.data?.message || "The server could not save it. It will try again." });
              result.waiting += 1;
            } else {
              await putOp({ ...op, status: "refused", message: err?.response?.data?.message || `The server refused this change (${st || "error"}).` });
              result.refused += 1;
            }
          }
        }
        if (clashing.length) {
          try {
            await http({ method: "post", url: "/offline-school/computer/clashes", headers: H, data: { ops: clashing.map(({ op, chk }) => ({ id: op.id, method: op.method, url: op.url, body: op.body, baseAt: new Date(op.baseAt).toISOString(), recordedAt: new Date(op.recordedAt).toISOString(), authorId: op.author.id, authorName: op.author.name, authorRole: op.author.role, changedAt: chk.changedAt, changedBy: chk.changedBy })) } });
            for (const { op, chk } of clashing) await putOp({ ...op, status: "clash", message: `${chk.changedBy || "Someone"} changed the same record online${chk.changedAt ? ` at ${new Date(chk.changedAt).toLocaleString("en-KE")}` : ""}. Waiting for the admin to choose.` });
            result.clashes += clashing.length;
          } catch { result.ok = false; result.reason = "unreachable"; }
        }
      }
      // Clashes the admin has decided: drop them here.
      if ((await listOps()).some((o) => o.status === "clash")) {
        try {
          const r = await http({ method: "get", url: "/offline-school/computer/clashes", headers: H });
          const decided = new Map((r.data?.clashes || []).filter((k) => k.status === "kept_online" || k.status === "kept_offline").map((k) => [k.op_id, k]));
          for (const op of await listOps()) if (op.status === "clash" && decided.has(op.id)) await dropOp(op.id);
        } catch { /* next time */ }
      }
      emit("doravo:offline-school", { synced: true, ...result });
      return result;
    })().finally(() => { running = null; });
    return running;
  }

  function rebuildForm(entries) {
    const f = new FormData();
    for (const [k, v] of entries || []) f.append(k, v);
    return f;
  }

  async function discard(id) { await dropOp(id); emit("doravo:offline-school", { discarded: id }); }

  return {
    readComputer, writeComputer, patchComputer, header, activeFor,
    saveCopy, readCopy, copyStats, reflectChange,
    listOps, queue, discard,
    rememberSignIn, updateToken, checkSignIn, knownPeople,
    wipeAll, sync,
    markServerSeen: () => { const c = readComputer(); if (c && (!c.lastServerAt || now() - c.lastServerAt > 30000)) patchComputer({ lastServerAt: now() }); },
  };
}
