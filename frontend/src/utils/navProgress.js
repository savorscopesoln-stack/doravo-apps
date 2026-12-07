/* =========================================================================
   navProgress — when is the app "busy opening a page"? (update 28)

   Drives the thin bar along the top of the screen (components/NavProgress.jsx) so a tap on a menu item
   gets an answer at once, even on a slow line, and the bar finishes the moment the page is ready.

   Busy means any of:
     • a page change just happened (held for a moment so even an instant page gives a short flick)
     • a page's code is still arriving (PageFallback is on screen)
     • an API request that a page started while it was opening (requests sent within NAV_WINDOW_MS
       of the last page activity, and at most SESSION_MS after the page change). Background polling
       and prefetches (config.prefetch) are not counted, so the bar never runs on its own.
   Every item ends by itself after MAX_MS, so a request that never answers cannot leave the bar stuck.
========================================================================= */

export const NAV_WINDOW_MS = 1200;
export const SESSION_MS = 8000;
export const MAX_MS = 15000;

let busy = 0;
let navAt = -Infinity;       // when the page last changed
let activityAt = -Infinity;  // last page change, or last opening item that started or ended
const subs = new Set();
const now = () => Date.now();
const emit = () => { const on = busy > 0; subs.forEach((fn) => { try { fn(on); } catch { /* a listener must not break the others */ } }); };

/** Start one busy item. Returns its end function (safe to call more than once). */
export function begin() {
  busy += 1;
  activityAt = now();
  emit();
  let open = true;
  const timer = setTimeout(() => end(), MAX_MS);
  function end() {
    if (!open) return;
    open = false;
    clearTimeout(timer);
    busy = Math.max(0, busy - 1);
    activityAt = now();
    emit();
  }
  return end;
}

/** Called on every page change. */
export function markNavigation(at = now()) {
  navAt = at;
  activityAt = at;
}

/** Is a request sent now part of opening the current page? */
export function inNavWindow(at = now()) {
  return at - navAt <= SESSION_MS && at - activityAt <= NAV_WINDOW_MS;
}

export function isBusy() { return busy > 0; }

/** Update 31: has the page finished opening, data included? Not busy, and nothing started or ended for QUIET_MS.
    The apps keep their loading screen up until this says yes (window.__doravoSettled, see main.jsx), so the
    dashboard appears complete instead of an empty page that fills in later. */
export const QUIET_MS = 450;
export function settled(at = now()) { return busy === 0 && at - activityAt >= QUIET_MS; }

export function subscribe(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}

/** Count the page-opening requests of an axios instance. */
export function trackRequests(instance) {
  if (!instance || !instance.interceptors) return;
  const finish = (cfg) => {
    if (cfg && typeof cfg._navEnd === "function") { const end = cfg._navEnd; cfg._navEnd = null; end(); }
  };
  instance.interceptors.request.use((cfg) => {
    if (cfg && !cfg.prefetch && !cfg._navEnd && inNavWindow()) cfg._navEnd = begin();
    return cfg;
  });
  instance.interceptors.response.use(
    (res) => { finish(res && res.config); return res; },
    (err) => { finish(err && err.config); return Promise.reject(err); },
  );
}

/** Tests only. */
export function _reset() { busy = 0; navAt = -Infinity; activityAt = -Infinity; subs.clear(); }
