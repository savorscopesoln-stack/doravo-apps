/* =========================================================
   sessionHistory — every sign-in starts at page one (update 31)

   A browser keeps the pages of the person who used it before. After an admin
   signed out and a student signed in, Back walked into the admin's pages and
   the student saw "Unauthorized Access" (or, from the browser's quick-back
   memory, a picture of the admin's page).

   Now every history entry is stamped with the SESSION it belongs to
   (history.state.dvE). A new session starts whenever the person signed in
   changes: signing out, signing in, another account. Going Back or Forward
   into an entry of another session never shows it:
     • signed out  → the landing page (/)
     • signed in   → this person's own home page (page one)
   The same check runs when the browser restores a page from its quick-back
   memory (pageshow) and when a page is opened again from history after a full
   reload. Another tab signing out or in moves this tab too.

   The apps (Android, Windows) also empty their own Back list at sign-in and
   sign-out (utils/nativeApp.js), so there Back really ends at page one.

   Framework-free (tests: scripts/test-session.mjs). main.jsx installs it
   before the router starts, so it sees Back before the router does.
========================================================= */
export const EPOCH_KEY = "dv:epoch";
export const WHO_KEY = "dv:epoch-who";

/* Pages anyone may open without signing in. */
const PUBLIC = [/^\/$/, /^\/login\/?$/, /^\/contribute\/?$/, /^\/features(\/|$)/, /^\/plans\/?$/, /^\/report-download\/?$/, /^\/r\//, /^\/t\//, /^\/g\//, /^\/verify\//, /^\/f\//, /^\/take-assessment(\/|$)/, /^\/unauthorized\/?$/];
export const isPublicPath = (p) => PUBLIC.some((re) => re.test(String(p || "/")));

const rnd = () => `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
const get = (s, k) => { try { return s ? s.getItem(k) : null; } catch { return null; } };
const set = (s, k, v) => { try { if (s) s.setItem(k, v); } catch { /* storage blocked */ } };

export function readUser(storage) {
  try { const u = JSON.parse(get(storage, "user") || "null"); return u && typeof u === "object" && !Array.isArray(u) ? u : null; } catch { return null; }
}

/* Who is signed in, as one string ("out" when nobody). A refreshed token for the same person is the same session. */
export function whoOf(storage) {
  if (!get(storage, "token")) return "out";
  const u = readUser(storage);
  if (!u) return "in";
  return [u.tenant || "", String(u.role || "").toLowerCase(), u.id ?? u.username ?? "", u.examOnly ? `exam:${u.examAssessmentId || ""}` : ""].join("|");
}

/* The session id now; a new one starts when the person signed in changed. */
export function currentEpoch(storage) {
  const who = whoOf(storage);
  let e = get(storage, EPOCH_KEY);
  if (!e || get(storage, WHO_KEY) !== who) { e = rnd(); set(storage, EPOCH_KEY, e); set(storage, WHO_KEY, who); }
  return e;
}

/* Sign-out: always a new session, even if the same person signs in again later. */
export function startNewEpoch(storage) {
  const e = rnd(); set(storage, EPOCH_KEY, e); set(storage, WHO_KEY, whoOf(storage)); return e;
}

/* Does this history entry belong to another session? An entry without a stamp (made before this update, or a
   page opened fresh) only counts as foreign when nobody is signed in and it is a signed-in page. */
export function isStale(state, path, epoch, signedIn) {
  const e = state && typeof state === "object" ? state.dvE : null;
  if (e) return e !== epoch;
  return !signedIn && !isPublicPath(path);
}

export const stampState = (state, epoch) => (state && typeof state === "object" ? (state.dvE === epoch ? state : { ...state, dvE: epoch }) : { dvE: epoch });

/* homeFor(user) → this person's page one. onSignedIn() runs once after a new sign-in has drawn its first page. */
export function installSessionHistory({ win = typeof window !== "undefined" ? window : null, homeFor = () => "/", onSignedIn = null } = {}) {
  if (!win || !win.history || win.history.__dvSession) return null;
  const h = win.history;
  const storage = (() => { try { return win.localStorage; } catch { return null; } })();
  let lastWho = whoOf(storage);
  const signedIn = () => whoOf(storage) !== "out";
  const target = () => (signedIn() ? homeFor(readUser(storage)) || "/" : "/");

  const noteWho = () => {
    const who = whoOf(storage);
    if (who !== lastWho) {
      const was = lastWho; lastWho = who;
      if (who !== "out" && onSignedIn) win.setTimeout(() => { try { onSignedIn({ was, who }); } catch { /* app bridge missing */ } }, 350);
    }
  };
  const stamp = (state) => { const e = currentEpoch(storage); noteWho(); return stampState(state, e); };

  const push = h.pushState, replace = h.replaceState;
  h.pushState = function pushState(state, title, url) { return push.call(h, stamp(state), title, url); };
  h.replaceState = function replaceState(state, title, url) { return replace.call(h, stamp(state), title, url); };
  Object.defineProperty(h, "__dvSession", { value: true });

  const leave = () => { try { win.location.replace(target()); } catch { /* ignore */ } };
  const check = () => {
    const e = currentEpoch(storage);
    const path = win.location.pathname;
    if (!isStale(h.state, path, e, signedIn())) return false;
    if (path === target()) { replace.call(h, stampState(h.state, e), ""); return false; }
    try { win.document.documentElement.style.visibility = "hidden"; } catch { /* never show the old page */ }
    leave();
    return true;
  };

  // Opened from history after a full page load: an entry of another session goes to page one; a fresh visit is stamped.
  const bootState = h.state;
  let leaving = false;
  if (bootState && typeof bootState === "object" && bootState.dvE && bootState.dvE !== currentEpoch(storage)) leaving = check();
  else replace.call(h, stampState(bootState, currentEpoch(storage)), "");

  // Back / Forward inside the page: stop the router from even drawing a foreign entry.
  win.addEventListener("popstate", (ev) => { if (check()) { try { ev.stopImmediatePropagation(); } catch { /* ignore */ } } }, true);
  // The browser's quick-back memory (bfcache) keeps whole pages, data included.
  win.addEventListener("pageshow", (ev) => { if (ev && ev.persisted) check(); });
  // #section links make entries without a stamp: stamp them.
  win.addEventListener("hashchange", () => { replace.call(h, stampState(h.state, currentEpoch(storage)), ""); });
  // Another tab signed out, or signed in as someone else.
  win.addEventListener("storage", (ev) => {
    if (ev && ev.key && ev.key !== "token" && ev.key !== "user") return;
    const who = whoOf(storage);
    if (who === lastWho) return;
    lastWho = who;
    const path = win.location.pathname;
    if (!isPublicPath(path) || path === "/login") { try { win.location.replace(who === "out" ? "/login" : target()); } catch { /* ignore */ } }
  });
  return { check, leaving };
}
