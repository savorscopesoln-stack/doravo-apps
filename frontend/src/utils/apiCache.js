/* =========================================================
   apiCache — client-side GET cache (framework-free, no imports)

   WHY: every page used to fetch its data the moment it mounted, so each click
   meant "wait for the server". This layer sits under API.get (see api.js) and
   gives every existing call site, with zero edits, three things:

     1. DEDUPE   identical GETs in flight at the same time share one request.
     2. CACHE    a short TTL cache for read-mostly data (settings, subjects,
                 stats, student lists…). Repeat visits are instant.
     3. PREFETCH requests fired BEFORE a click (hover / touch / idle / right
                 after login) land here. When the page then makes the very same
                 request it is answered from memory. Prefetched data that has
                 no TTL tier is "held" briefly and handed out exactly ONCE, so
                 a page's own Refresh button always hits the server.

     4. LAST SEEN (stale-while-revalidate across visits) — optional `persist` store.
                 Reference data and a short allowlist of people lists (persistableRequest)
                 are also kept on this computer. When the page asks again and the server
                 has not answered within STALE_GRACE_MS, the last-seen copy is shown at
                 once and the server's answer replaces it in the background (subscribers
                 of onFreshData are told when it differs). A network error with no answer
                 at all also falls back to the last-seen copy; an error answer (401/403/500)
                 never does.

   SAFETY RULES (this is the part that keeps data correct):
     • Memory, plus the opt-in last-seen store above. The last-seen store NEVER holds
       fees, money, marks, results, exams, attendance or any NEVER_PREFIXES data
       (persistableRequest is an allowlist, with a second keyword check on top), and
       it is wiped at sign-out and whenever a different login uses the computer.
     • Keys include a fingerprint of the login token, and the whole cache is
       dropped when the token changes (login / logout / switching school).
     • Any successful write (POST/PUT/PATCH/DELETE) invalidates (see
       invalidateAfterWrite) — and a read that was already in flight when the
       write happened is never stored (epoch check).
     • Live / money / exam / auth endpoints are never touched (NEVER_PREFIXES).
     • Callers always get their own deep copy, so a page that sorts or edits
       `res.data` in place can't corrupt what the next page reads.
========================================================= */

/* ---- policy ------------------------------------------------------------ */

/* Not cached and not even de-duplicated: live, per-moment or sensitive data. */
export const NEVER_PREFIXES = [
  "/auth", "/e-assessments", "/finance", "/wallet", "/notifications", "/sync",
  "/lms", "/main-exams", "/ai-marking", "/tenant/license", "/gate", "/kitchen",
  "/marks", "/attendance", "/student-council", "/report", "/upload",
  "/student-fees", // balances, payments, M-Pesa status polling: always live
  "/offline-exams", // exam packs, tickets, room status: always live
  "/graduation", "/ranks", "/report-notes", // ceremonies (fees, clearance, gowns) and rank holders change by the minute
];

/* …except these read-only reference endpoints under a NEVER prefix. */
const NEVER_EXCEPTIONS = [
  "/e-assessments/grading-system",
  "/e-assessments/marking-option",
];

/* Reference data: changes rarely. Fresh for 10 minutes; cleared by a write to the
   same resource (first path segment) or by any socket push. */
export const REFERENCE_PREFIXES = [
  "/school-settings", "/tenant/pages", "/tenant/modules", "/portal-pages/",
  "/e-assessments/grading-system", "/e-assessments/marking-option",
  "/subjects", "/meta",
];

/* Lists / summaries: fresh for 45 seconds; cleared by ANY write. */
export const LIST_PREFIXES = [
  "/students", "/records", "/stats", "/graduations", "/assessments", "/users",
  "/teachers",
];

/* Last-seen store (disk): allowlist on top of the tiers above. "/records" is a generic table
   browser (it can show marks and fee tables), so only its people lists are allowed. */
export const PERSIST_PREFIXES = [
  "/school-settings", "/tenant/pages", "/tenant/modules", "/portal-pages/", "/subjects", "/meta",
  "/students", "/teachers", "/users", "/stats", "/graduations", "/assessments",
];
const PERSIST_RECORD_TYPES = new Set(["students", "teachers"]);
const SENSITIVE_RE = /(fee|money|mark|result|payment|pay|wallet|exam|invoice|receipt|balance|mpesa|grade|score|attend|finance|token|password|secret)/i;
export const PERSIST_MAX_AGE_MS = { reference: 7 * 24 * 3600 * 1000, list: 12 * 3600 * 1000 };
export const STALE_GRACE_MS = 350;

export function persistableRequest(url, params) {
  if (isNever(url)) return false;
  const u = normalizeUrl(url);
  const tier = policyFor(url).tier;
  if (tier === "none") return false;
  const q = String(url || "").includes("?") ? String(url).slice(String(url).indexOf("?")) : "";
  if (SENSITIVE_RE.test(u) || SENSITIVE_RE.test(q)) return false;
  if (u === "/records") {
    const merged = { ...Object.fromEntries(new URLSearchParams(q.slice(1))), ...(params && typeof params === "object" ? params : {}) };
    return PERSIST_RECORD_TYPES.has(String(merged.type || "").toLowerCase());
  }
  return startsWithAny(u, PERSIST_PREFIXES);
}

export const TTL_REFERENCE_MS = 10 * 60 * 1000;
export const TTL_LIST_MS = 45 * 1000;
export const TTL_PREFETCH_HOLD_MS = 20 * 1000;

/* Normalise "/api/x?y" / "x" → "/x" (path only, lower-cased). */
export function normalizeUrl(url) {
  let u = String(url || "").split("#")[0].split("?")[0].trim();
  if (!u.startsWith("/")) u = "/" + u;
  u = u.replace(/^\/api(?=\/|$)/i, "") || "/";
  if (u.length > 1) u = u.replace(/\/+$/, ""); // "/students/" and "/students" are the same resource
  return u.toLowerCase();
}

const startsWithAny = (path, list) =>
  list.some((p) => (p.endsWith("/") ? path.startsWith(p) : path === p || path.startsWith(p + "/")));

export function isNever(url) {
  const u = normalizeUrl(url);
  if (NEVER_EXCEPTIONS.some((p) => u === p || u.startsWith(p + "/"))) return false;
  return startsWithAny(u, NEVER_PREFIXES);
}

/* → { tier: "reference" | "list" | "none", ttl } */
export function policyFor(url) {
  const u = normalizeUrl(url);
  if (startsWithAny(u, REFERENCE_PREFIXES)) return { tier: "reference", ttl: TTL_REFERENCE_MS };
  if (startsWithAny(u, LIST_PREFIXES)) return { tier: "list", ttl: TTL_LIST_MS };
  return { tier: "none", ttl: 0 };
}

export const firstSegment = (url) => normalizeUrl(url).split("/")[1] || "";

/* ---- helpers ----------------------------------------------------------- */

export function cloneData(v) {
  if (v === undefined || v === null || typeof v !== "object") return v;
  try { return typeof structuredClone === "function" ? structuredClone(v) : JSON.parse(JSON.stringify(v)); }
  catch { try { return JSON.parse(JSON.stringify(v)); } catch { return v; } }
}

/* Order-independent serialisation of axios `params`. */
export function stableStringify(o) {
  if (o === undefined || o === null) return "";
  if (typeof o !== "object") return String(o);
  if (Array.isArray(o)) return "[" + o.map(stableStringify).join(",") + "]";
  return "{" + Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => k + ":" + stableStringify(o[k])).join(",") + "}";
}

/* Same clean-up as normalizeUrl, but for the cache KEY: the path keeps its case
   (ids/codes can be case-sensitive) and an inline query string is kept, merged
   with axios `params`, so "/students?page=2" never shares an entry with page 1. */
function keyPath(url) {
  const [beforeHash] = String(url || "").split("#");
  const qAt = beforeHash.indexOf("?");
  let u = (qAt >= 0 ? beforeHash.slice(0, qAt) : beforeHash).trim();
  if (!u.startsWith("/")) u = "/" + u;
  u = u.replace(/^\/api(?=\/|$)/i, "") || "/";
  if (u.length > 1) u = u.replace(/\/+$/, "");
  const query = {};
  if (qAt >= 0) {
    for (const [k, v] of new URLSearchParams(beforeHash.slice(qAt + 1))) {
      query[k] = k in query ? [].concat(query[k], v) : v;
    }
  }
  return { path: u, query };
}

export function makeKey(scope, url, params) {
  const { path, query } = keyPath(url);
  const merged = Object.keys(query).length
    ? { ...query, ...(params && typeof params === "object" ? params : {}) }
    : params;
  // String(2) and "2" serialise the same, so `?page=2` and `{ page: 2 }` agree.
  return `${scope}|${path}|${stableStringify(merged)}`;
}

/* Only plain successful JSON bodies are cached. */
const cacheableResponse = (res) => !!res && res.status === 200 && res.data !== undefined;

const snapshot = (res) => ({ data: cloneData(res.data), status: res.status, statusText: res.statusText, headers: res.headers, config: res.config });
const fromSnapshot = (s) => ({ ...s, data: cloneData(s.data), cached: true });

/* ---- the cache --------------------------------------------------------- */

/* `persist` (optional): { read(key) → { at, tier, seg, data, status } | null, write(key, rec), removeWhere(fn(rec)), clear() }.
   Every call is wrapped: a broken or full store only means "no last-seen copy". */
export function createApiCache({ now = () => Date.now(), maxEntries = 150, persist = null, graceMs = STALE_GRACE_MS, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const store = new Map();    // key -> { at, ttl, once, snap, seg, tier }
  const inflight = new Map(); // key -> { promise, consumed }
  let epoch = 0;
  const stats = { hits: 0, misses: 0, deduped: 0, prefetched: 0, stale: 0 };
  const listeners = new Set();
  const emit = (info) => listeners.forEach((fn) => { try { fn(info); } catch { /* a listener must not break reads */ } });
  const pRead = (key) => { try { return persist ? persist.read(key) : null; } catch { return null; } };
  const pWrite = (key, rec) => { try { if (persist) persist.write(key, rec); } catch { /* full / blocked storage */ } };
  const pRemoveWhere = (fn) => { try { if (persist) persist.removeWhere(fn); } catch { /* ignore */ } };
  const sameData = (a, b) => { try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; } };

  const evict = () => {
    while (store.size > maxEntries) store.delete(store.keys().next().value);
  };

  /* `fetcher()` performs the real request and resolves an axios-like response. */
  async function request({ key, url, fetcher, prefetch = false, persist: keep = false }) {
    const policy = policyFor(url);
    keep = !!(keep && persist && policy.tier !== "none");

    const entry = store.get(key);
    if (entry) {
      if (now() - entry.at < entry.ttl) {
        // Already warm. A prefetch must NOT consume a single-use hold — that copy is
        // waiting for the real page call (two hovers used to eat it).
        if (prefetch) return fromSnapshot(entry.snap);
        if (entry.once) store.delete(key);
        stats.hits += 1;
        return fromSnapshot(entry.snap);
      }
      store.delete(key);
    }

    const flying = inflight.get(key);
    if (flying) {
      if (!prefetch) { flying.consumed = true; stats.deduped += 1; }
      const res = await flying.promise;
      return { ...res, data: cloneData(res.data) };
    }

    const startEpoch = epoch;
    const flight = { consumed: !prefetch, promise: null };
    flight.promise = (async () => {
      try {
        const res = await fetcher();
        if (epoch === startEpoch && cacheableResponse(res)) {
          const holdOnly = policy.tier === "none";
          // A prefetch with no TTL tier is single-use; if a real caller already joined
          // the flight, nothing is left to hand out, so don't store it.
          if (!(holdOnly && flight.consumed)) {
            store.set(key, {
              at: now(),
              ttl: holdOnly ? TTL_PREFETCH_HOLD_MS : policy.ttl,
              once: holdOnly,
              snap: snapshot(res),
              seg: firstSegment(url),
              tier: policy.tier,
            });
            evict();
          }
          if (keep) pWrite(key, { at: now(), tier: policy.tier, seg: firstSegment(url), data: res.data, status: res.status });
        }
        return res;
      } finally {
        // Only free the slot if it is still ours: after a write/clear a newer
        // flight may own this key.
        if (inflight.get(key) === flight) inflight.delete(key);
      }
    })();
    inflight.set(key, flight);
    if (prefetch) stats.prefetched += 1; else stats.misses += 1;

    // Last seen: give the server a moment; if it is slow (or unreachable), show the saved copy now.
    const saved = keep && !prefetch ? pRead(key) : null;
    if (saved && saved.data !== undefined && now() - Number(saved.at || 0) < (PERSIST_MAX_AGE_MS[saved.tier] || 0)) {
      const savedEpoch = epoch;
      const outcome = await Promise.race([
        flight.promise.then((r) => ({ r }), (e) => ({ e })),
        wait(graceMs).then(() => null),
      ]);
      if (outcome && outcome.r) return outcome.r;
      if (outcome && outcome.e && outcome.e.response) throw outcome.e; // the server answered with an error: never hide it
      if (epoch !== savedEpoch) return flight.promise;                  // a write / sign-out happened meanwhile
      stats.stale += 1;
      if (!outcome) {
        flight.promise.then((res) => {
          if (cacheableResponse(res) && !sameData(res.data, saved.data)) emit({ key, url });
        }).catch(() => { /* offline: the saved copy stays on screen */ });
      }
      return { data: cloneData(saved.data), status: saved.status || 200, statusText: "OK", headers: {}, config: {}, cached: true, stale: true };
    }
    return flight.promise;
  }

  /* Called after a write. List/hold entries always go; reference entries only when the
     write touched the same resource (first path segment). */
  function invalidateAfterWrite(url) {
    epoch += 1;
    // A read already in flight started BEFORE the write; a read made after it must
    // not join that request (it would show data without the user's own save).
    inflight.clear();
    const seg = firstSegment(url);
    for (const [k, e] of store) {
      if (e.tier !== "reference" || e.seg === seg) store.delete(k);
    }
    pRemoveWhere((rec) => rec.tier !== "reference" || rec.seg === seg);
  }

  /* Drop everything (login/logout/token change). `persisted: false` keeps the last-seen store. */
  function clear({ persisted = true } = {}) {
    epoch += 1;
    store.clear();
    inflight.clear();
    if (persisted && persist) { try { persist.clear(); } catch { /* ignore */ } }
  }

  /* Told when a last-seen copy was shown and the server's answer turned out different. */
  function onFreshData(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  return { request, invalidateAfterWrite, clear, onFreshData, stats, _store: store, _inflight: inflight };
}

/* ---- last-seen store (localStorage) ------------------------------------ */

/* localStorage, so the sign-outs that already call localStorage.clear() wipe it as well; the
   rest call clearApiCache(). An index (one small key) keeps tier / segment / time per entry so
   invalidation and eviction never parse the stored bodies. Keys start with the login scope, and
   "anon" (signed out) is never stored. */
export const LAST_SEEN_PREFIX = "doravo_swr:";
export const LAST_SEEN_INDEX = "doravo_swr_index";
export function createLastSeenStore(storage, { maxEntries = 80, maxChars = 400000, maxTotalChars = 2500000 } = {}) {
  if (!storage) return null;
  const loadIndex = () => { try { const v = JSON.parse(storage.getItem(LAST_SEEN_INDEX) || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
  const saveIndex = (ix) => { try { storage.setItem(LAST_SEEN_INDEX, JSON.stringify(ix)); } catch { /* ignore */ } };
  const drop = (ix, key) => { try { storage.removeItem(LAST_SEEN_PREFIX + key); } catch { /* ignore */ } delete ix[key]; };
  const oldestFirst = (ix) => Object.keys(ix).sort((a, b) => (ix[a].at || 0) - (ix[b].at || 0));
  const skip = (key) => !key || key.startsWith("anon|");
  return {
    read(key) {
      if (skip(key)) return null;
      try { const v = storage.getItem(LAST_SEEN_PREFIX + key); return v ? JSON.parse(v) : null; } catch { return null; }
    },
    write(key, rec) {
      if (skip(key)) return;
      const ix = loadIndex();
      let v;
      try { v = JSON.stringify(rec); } catch { return; }
      if (v.length > maxChars) { drop(ix, key); saveIndex(ix); return; }
      ix[key] = { at: rec.at, tier: rec.tier, seg: rec.seg, n: v.length };
      let total = Object.values(ix).reduce((t, e) => t + (e.n || 0), 0);
      for (const k of oldestFirst(ix)) {
        if (Object.keys(ix).length <= maxEntries && total <= maxTotalChars) break;
        if (k === key) continue;
        total -= ix[k].n || 0; drop(ix, k);
      }
      try { storage.setItem(LAST_SEEN_PREFIX + key, v); }
      catch {
        // storage full: free the oldest half of our own entries and try once more
        const old = oldestFirst(ix).filter((k) => k !== key);
        old.slice(0, Math.ceil(old.length / 2) + 1).forEach((k) => drop(ix, k));
        try { storage.setItem(LAST_SEEN_PREFIX + key, v); } catch { delete ix[key]; }
      }
      saveIndex(ix);
    },
    removeWhere(fn) {
      const ix = loadIndex();
      let changed = false;
      for (const k of Object.keys(ix)) if (fn(ix[k])) { drop(ix, k); changed = true; }
      if (changed) saveIndex(ix);
    },
    clear() {
      try {
        const doomed = [];
        for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && (k.startsWith(LAST_SEEN_PREFIX) || k === LAST_SEEN_INDEX)) doomed.push(k); }
        doomed.forEach((k) => storage.removeItem(k));
      } catch { /* ignore */ }
    },
  };
}

const browserStorage = () => { try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; } };
export const apiCache = createApiCache({ persist: createLastSeenStore(browserStorage()) });
