import { lazy } from "react";

/* =========================================================
   lazyPage — React.lazy with a preload handle.

   Before: App.jsx imported all ~100 pages statically, so a visitor downloaded the code for
   every page (plus xlsx, jspdf, recharts, chart.js, tiptap…) before seeing anything.
   Now each page is its own chunk, fetched on demand — and `.preload()` lets us fetch it
   BEFORE the click (hover / touch / idle), so by the time the user clicks it is already here.

   Stale-chunk recovery: after a new deploy the old hashed chunk files are gone, so a tab
   that was open during the deploy gets a "failed to fetch dynamically imported module".
   We reload once (guarded, so it can never loop) to pick up the new build.
========================================================= */
const RELOAD_FLAG = "doravo.chunkReloadAt";
const isChunkError = (e) =>
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError/i.test(
    String((e && (e.message || e)) || "")
  );

function recoverFromStaleChunk(err) {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_FLAG) || 0);
    // With no internet the file is missing because the network is, not because of a deploy:
    // reloading then would swap the working app for the browser's "no internet" page.
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    if (isChunkError(err) && Date.now() - last > 30000) {
      sessionStorage.setItem(RELOAD_FLAG, String(Date.now()));
      window.location.reload();
    }
  } catch {
    /* ignore */
  }
}

export function lazyPage(loader) {
  let promise = null;
  const load = () => {
    if (!promise) {
      promise = loader().catch((err) => {
        promise = null; // allow a retry
        recoverFromStaleChunk(err);
        throw err;
      });
    }
    return promise;
  };
  const Component = lazy(load);
  // A background preload never reloads the page; only opening the page itself can.
  Component.preload = () => {
    if (promise) return;
    const p = loader().catch((err) => { if (promise === p) promise = null; throw err; });
    promise = p;
    p.catch(() => {}); // a failed preload is retried when the page is opened
  };
  return Component;
}
