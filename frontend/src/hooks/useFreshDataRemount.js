import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { onFreshData } from "../api";

/* Stale-while-revalidate for pages that read their data once (await API.get in an effect).
   When the server is slow, apiCache shows the last-seen copy of a list or setting at once
   (utils/apiCache.js, "LAST SEEN"). If the server's answer then turns out different, this hook
   returns a new key and App remounts the routes once, so the page reads the fresh copy (now in
   memory, so the remount is instant).
   It only does that right after a page opened and before the user touched it: a page someone is
   typing in, clicking or scrolling is never reset (it simply shows fresh data on the next visit). */
const WINDOW_MS = 15000;

export default function useFreshDataRemount() {
  const { pathname, search } = useLocation();
  const [key, setKey] = useState(0);
  const st = useRef({ at: 0, touched: false, done: false, timer: null });

  useEffect(() => {
    st.current.at = Date.now();
    st.current.touched = false;
    st.current.done = false;
  }, [pathname, search]);

  useEffect(() => {
    const state = st.current;
    const touch = () => { state.touched = true; };
    const opts = { passive: true, capture: true };
    ["pointerdown", "keydown", "wheel", "touchstart"].forEach((t) => window.addEventListener(t, touch, opts));
    const off = onFreshData(() => {
      const s = state;
      if (s.touched || s.done || Date.now() - s.at > WINDOW_MS) return;
      clearTimeout(s.timer);
      // several lists of one page often refresh together: remount once for all of them
      s.timer = setTimeout(() => {
        if (s.touched || s.done) return;
        s.done = true;
        setKey((k) => k + 1);
      }, 120);
    });
    return () => {
      off();
      clearTimeout(state.timer);
      ["pointerdown", "keydown", "wheel", "touchstart"].forEach((t) => window.removeEventListener(t, touch, opts));
    };
  }, []);

  return key;
}
