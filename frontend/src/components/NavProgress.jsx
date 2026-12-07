import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { begin, isBusy, markNavigation, subscribe } from "../utils/navProgress";

/* =========================================================================
   <NavProgress /> — a thin bar along the top while a page opens (update 28).

   Mounted once in App. Starts the moment the address changes, creeps forward while the page's code
   and data arrive (utils/navProgress.js), then runs to the end and fades. Waits 120 ms before it
   appears, so a page that is already there gives only a short flick. Moves the bar by hand (no React
   state) so it never re-renders the app.
========================================================================= */

const CSS = `
.dc-navbar{position:fixed;top:0;left:0;z-index:2147482000;height:3px;width:0;opacity:0;pointer-events:none;
  background:linear-gradient(90deg,var(--primary,#8B1E2D),color-mix(in srgb,var(--primary,#8B1E2D) 55%,#fff));
  box-shadow:0 0 10px var(--primary,#8B1E2D),0 0 4px var(--primary,#8B1E2D);border-radius:0 3px 3px 0}
.dc-navbar::after{content:"";position:absolute;right:0;top:0;height:100%;width:90px;
  background:linear-gradient(90deg,transparent,rgba(255,255,255,.65));animation:dcNavGlow 1s ease-in-out infinite}
@keyframes dcNavGlow{0%,100%{opacity:.25}50%{opacity:1}}
@media print{.dc-navbar{display:none}}
@media (prefers-reduced-motion: reduce){.dc-navbar::after{animation:none}}
`;

export default function NavProgress() {
  const { pathname } = useLocation();
  const bar = useRef(null);

  useEffect(() => {
    const el = bar.current;
    if (!el) return undefined;
    let showT = null, creepT = null, finishT = null, hideT = null, width = 0, visible = false, finishing = false;
    const move = (pct, ms) => { el.style.transition = `width ${ms}ms ease, opacity 250ms ease`; el.style.width = `${pct}%`; };
    const creep = () => { width += (90 - width) * 0.12; move(width, 450); creepT = setTimeout(creep, 450); };
    const show = () => {
      showT = null;
      visible = true;
      width = 0;
      el.style.transition = "none";
      el.style.width = "0%";
      el.style.opacity = "1";
      void el.offsetWidth; // start from 0 every time
      width = 30;
      move(width, 260);
      creepT = setTimeout(creep, 320);
    };
    const finish = () => {
      finishT = null;
      finishing = true;
      clearTimeout(creepT);
      move(100, 200);
      hideT = setTimeout(() => {
        el.style.opacity = "0";
        visible = false;
        finishing = false;
        if (isBusy()) showT = setTimeout(show, 120); // something new started while it was finishing
      }, 230);
    };
    const onChange = (on) => {
      if (on) {
        clearTimeout(finishT); // a page that loads in steps (one answer, then the next request): keep creeping
        finishT = null;
        if (visible || showT || finishing) return;
        showT = setTimeout(show, 120);
      } else {
        clearTimeout(showT);
        showT = null;
        if (!visible || finishing || finishT) return;
        finishT = setTimeout(finish, 150);
      }
    };
    const off = subscribe(onChange);
    return () => { off(); clearTimeout(showT); clearTimeout(creepT); clearTimeout(finishT); clearTimeout(hideT); };
  }, []);

  // Layout effect: runs before the new page's own effects send their requests, so those are counted.
  useLayoutEffect(() => {
    markNavigation();
    const end = begin();
    const t = setTimeout(end, 180);
    return () => { clearTimeout(t); end(); };
  }, [pathname]);

  return (
    <>
      <style>{CSS}</style>
      <div ref={bar} className="dc-navbar" aria-hidden="true" />
    </>
  );
}
