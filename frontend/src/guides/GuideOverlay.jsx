/* =========================================================================
   INTERACTIVE GUIDES — the player (update 11)

   Plays one guide on the real screens:
     - an animated pointer glides to the thing to press / fill and "taps" it
     - an outline ring pulses around it (no dimmed backdrop: the page stays fully visible and usable)
     - a step bar is docked along the bottom of the screen (full width, opaque, never over the
       NavBar): what to do, Back / Next, and a quick action (Take me there, Do it for me,
       Type an example). UI_RULES §2: nothing pops up over the page.
   Two ways to play (guides/guideState.js):
     Show me   plays by itself: opens the pages, presses the safe buttons, types the examples,
               then stops at the final Save / Send button and leaves it to the person
     Guide me  waits for the person: moves on when they press the thing, choose an option, or
               press Next
   If something is not on the screen (no data yet, or the account can't use it) the bar says
   where to look and the guide carries on. Esc or the close button ends the guide.
========================================================================= */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, X, Play, Pause, MousePointerClick, Keyboard, Navigation, Wand2, RotateCcw, LayoutList, CheckCircle2, EyeOff } from "lucide-react";
import { GUIDE_BY_ID } from "./guides";
import { guideState, useGuideState, GUIDES_ROUTE } from "./guideState";
import {
  findTarget, navPlan, resolveNav, onRoute, leadSkip, tap, typeInto, chooseOption, isEmptyField, exampleValue,
} from "./guideEngine";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const MISSING_AFTER = 4500; // ms without finding the target before the bar says so
const readTime = (text) => Math.min(7500, 2400 + String(text || "").length * 38);

const VERB = { click: "Press", type: "Type here", choose: "Choose", look: "Look here", nav: "Press", final: "You press this" };

export default function GuideOverlay() {
  const st = useGuideState();
  const guide = st ? GUIDE_BY_ID[st.id] : null;
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const stepIndex = st?.step ?? 0;
  const step = guide?.steps[stepIndex];
  const total = guide?.steps.length || 0;
  const auto = st?.mode === "auto" && !st?.paused && !st?.done;
  const plan = useMemo(() => (step?.go ? navPlan(guide.portal, step.go) : null), [guide, step]);

  /* ---------------------------------------------------------- step text (nav steps are written here) */
  const text = useMemo(() => {
    if (!step) return { title: "", body: "" };
    if (!step.go) return { title: step.title, body: step.body };
    if (!plan) return { title: "Open the page", body: "Press Take me there to open it." };
    const where = plan.tab ? `${plan.hub} › ${plan.tab}` : plan.hub;
    return {
      title: `Open ${where}`,
      body: plan.tab
        ? `In the menu on the left, press ${plan.hub}, then ${plan.tab}. On a phone, open the menu first with the button at the top.`
        : `In the menu on the left, press ${plan.hub}. On a phone, open the menu first with the button at the top.`,
    };
  }, [step, plan]);

  const act = step?.go ? "nav" : step?.final ? "final" : step?.act || "look";

  /* ---------------------------------------------------------- moving between steps */
  const goTo = useCallback((i) => {
    const s = guideState.get();
    if (!s || !guide) return;
    if (i >= guide.steps.length) guideState.update({ done: true, step: guide.steps.length - 1 });
    else guideState.update({ step: Math.max(0, i), done: false });
  }, [guide]);
  const next = useCallback(() => goTo((guideState.get()?.step ?? 0) + 1), [goTo]);
  const back = useCallback(() => goTo((guideState.get()?.step ?? 0) - 1), [goTo]);
  const close = useCallback(() => guideState.stop(), []);

  /* ---------------------------------------------------------- finding the target */
  const elRef = useRef(null);
  const [target, setTarget] = useState(null); // { el, key, label }
  const [missing, setMissing] = useState(false);
  const keySeq = useRef(0);

  useEffect(() => {
    if (!step || st?.done) { elRef.current = null; return undefined; } // nothing is drawn while done (see showMarks)
    // already on the page this step opens -> nothing to do
    // or (update 29) a page outside the menu that this step only leads to is already open
    if ((step.go && onRoute(pathname, step.go)) || leadSkip(guide.steps, stepIndex, pathname)) { const t = setTimeout(next, 250); return () => clearTimeout(t); }
    const started = Date.now();
    const specs = list(step.to).map((s) => ({ within: step.within, ...s }));
    const look = () => {
      let found = null;
      if (step.go) {
        const r = resolveNav(plan);
        if (r) found = { el: r.el, label: r.label };
      } else {
        for (const s of specs) { const el = findTarget(s); if (el) { found = { el, hint: !!s.hint }; break; } }
      }
      if (found?.el !== elRef.current) {
        elRef.current = found?.el || null;
        keySeq.current += 1;
        setTarget(found ? { ...found, key: keySeq.current } : null);
      }
      setMissing(!found && Date.now() - started > MISSING_AFTER);
    };
    look();
    const t = setInterval(look, 350);
    return () => clearInterval(t);
  }, [step, plan, pathname, st?.done, next, guide, stepIndex]);

  /* ---------------------------------------------------------- follow the target as the page moves */
  const [rect, setRect] = useState(null);
  useEffect(() => {
    let raf = 0, last = "";
    const loop = () => {
      const el = elRef.current;
      if (el && el.isConnected) {
        const r = el.getBoundingClientRect();
        const k = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`;
        if (k !== last) { last = k; setRect({ left: r.left, top: r.top, width: r.width, height: r.height }); }
      } else if (last !== "none") { last = "none"; setRect(null); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  /* bring it into view (above the step bar, below the NavBar) */
  const dockRef = useRef(null);
  useEffect(() => {
    const el = target?.el;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const topLimit = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--navbar-h")) || 0) + 12;
    const bottomLimit = window.innerHeight - (dockRef.current?.offsetHeight || 140) - 12;
    const sideways = r.left < 0 || r.right > window.innerWidth;
    if (r.top < topLimit || r.bottom > bottomLimit || sideways) {
      const block = r.top < topLimit || r.bottom > bottomLimit ? (r.height > bottomLimit - topLimit ? "start" : "center") : "nearest";
      try { el.scrollIntoView({ block, inline: "nearest", behavior: "smooth" }); } catch { el.scrollIntoView(); }
    }
  }, [target]);

  /* ---------------------------------------------------------- Guide me: notice what the person does */
  const stepKey = `${st?.id}:${stepIndex}`;
  const [typedKey, setTypedKey] = useState(null);
  const typed = typedKey === stepKey; // typing counts for the step it happened on only
  useEffect(() => {
    if (!step || step.go || st?.done || auto) return undefined;
    const inside = (e) => elRef.current && (elRef.current === e.target || elRef.current.contains(e.target));
    let t = 0;
    const onClick = (e) => { if ((step.act === "click") && inside(e)) t = setTimeout(next, 450); };
    const onChange = (e) => { if (step.act === "choose" && inside(e)) t = setTimeout(next, 600); };
    const onInput = (e) => { if (inside(e)) setTypedKey(`${guideState.get()?.id}:${guideState.get()?.step}`); };
    document.addEventListener("click", onClick, true);
    document.addEventListener("change", onChange, true);
    document.addEventListener("input", onInput, true);
    return () => { clearTimeout(t); document.removeEventListener("click", onClick, true); document.removeEventListener("change", onChange, true); document.removeEventListener("input", onInput, true); };
  }, [step, st?.done, auto, next]);

  /* ---------------------------------------------------------- the pointer's taps */
  const [taps, setTaps] = useState(0);
  const tapEl = useCallback(async (el) => { setTaps((n) => n + 1); await sleep(280); tap(el); }, []);

  /* quick actions (both modes) */
  const takeMeThere = useCallback(() => { if (step?.go) navigate(plan?.route || step.go); }, [step, plan, navigate]);
  const doItForMe = useCallback(async () => {
    const el = elRef.current;
    if (!el || !step) return;
    if (step.act === "type") await typeInto(el, exampleValue(step.example));
    else if (step.act === "choose") chooseOption(el, step.example);
    // the press itself moves the guide on (the Guide me listener sees it), so no next() here
    else if (step.act === "click" && step.safe) await tapEl(el);
  }, [step, tapEl]);

  /* ---------------------------------------------------------- Show me: play by itself */
  const navTaps = useRef(0);
  useEffect(() => { navTaps.current = 0; }, [stepIndex, st?.id]);
  useEffect(() => {
    if (!auto || !step) return undefined;
    let cancelled = false;
    const gone = () => cancelled || guideState.get()?.step !== stepIndex || guideState.get()?.mode !== "auto" || guideState.get()?.paused;
    (async () => {
      if (step.go) {
        if (!target) { // nothing in the menu to press (yet) -> open the page directly after a moment
          await sleep(2200); if (gone()) return;
          if (!elRef.current) navigate(plan?.route || step.go);
          return;
        }
        await sleep(950); if (gone()) return;
        navTaps.current += 1;
        if (navTaps.current > 4) { navigate(plan?.route || step.go); return; }
        await tapEl(target.el); // the next press (module -> page) is found by the search above
        await sleep(1400); if (gone()) return;
        if (!onRoute(window.location.pathname, step.go) && navTaps.current >= 3) navigate(plan?.route || step.go);
        return;
      }
      if (!target) {
        if (!missing) return; // still looking
        await sleep(2600); if (!gone()) next();
        return;
      }
      await sleep(1000); if (gone()) return; // the pointer glides over
      const el = target.el;
      if (target.hint) {
        await sleep(readTime(step.body));
      } else if (step.act === "click" && step.safe && !step.final) {
        await tapEl(el); await sleep(900);
      } else if (step.act === "type" && step.example != null && isEmptyField(el)) {
        await typeInto(el, exampleValue(step.example), gone); await sleep(900);
      } else if (step.act === "choose" && el.tagName === "SELECT" && isEmptyField(el)) {
        await sleep(400); chooseOption(el, step.example); await sleep(1100);
      } else {
        await sleep(readTime(step.body) + (step.final ? 1200 : 0));
      }
      if (!gone()) next();
    })();
    return () => { cancelled = true; };
  }, [auto, step, stepIndex, target, missing, navigate, plan, tapEl, next]);

  /* ---------------------------------------------------------- Esc ends the guide */
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  /* ---------------------------------------------------------- room for the step bar */
  const [dockH, setDockH] = useState(0);
  useLayoutEffect(() => {
    const el = dockRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setDockH(el.offsetHeight));
    ro.observe(el);
    setDockH(el.offsetHeight);
    return () => ro.disconnect();
  }, [guide]);
  useEffect(() => {
    const body = document.body;
    const before = body.style.paddingBottom;
    body.style.paddingBottom = `${dockH}px`;
    document.documentElement.style.setProperty("--guide-dock-h", `${dockH}px`);
    return () => { body.style.paddingBottom = before; document.documentElement.style.setProperty("--guide-dock-h", "0px"); };
  }, [dockH]);

  if (!guide || !step) return null;

  /* ---------------------------------------------------------- where the pointer and ring go */
  const big = rect && (rect.width > 320 || rect.height > 140);
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const showMarks = rect && !st.done;
  const pt = showMarks
    ? { x: big ? rect.left + 34 : rect.left + rect.width / 2, y: big ? rect.top + 26 : rect.top + rect.height * 0.62 }
    : { x: 36, y: vh - dockH - 40 };
  const pad = 6;
  const ring = showMarks ? {
    left: Math.max(2, rect.left - pad), top: Math.max(2, rect.top - pad),
    width: Math.min(vw - 4, rect.width + pad * 2), height: Math.min(Math.max(0, vh - dockH - Math.max(2, rect.top - pad) - 4), rect.height + pad * 2),
  } : null;
  const chipLeft = pt.x + 26 + 150 > vw;

  const progress = st.done ? 100 : Math.round((stepIndex / total) * 100);
  const canDoForMe = !step.go && target && !target.hint && !st.done && (
    (step.act === "type" && step.example != null && isEmptyField(target.el)) ||
    (step.act === "choose" && step.example != null && target.el.tagName === "SELECT") ||
    (step.act === "click" && step.safe && !step.final)
  );
  const doLabel = step.act === "type" ? "Type an example" : step.act === "choose" ? "Choose for me" : "Do it for me";
  const nextLabel = stepIndex === total - 1 ? "Finish" : st.mode === "auto" ? "Next" : (step.act === "type" && !typed) || step.act === "click" || step.act === "choose" ? "Skip" : "Next";

  return (
    <div className="guide-ui" aria-live="polite">
      <style>{CSS}</style>

      {ring && <div className={`guide-ring${st.paused ? " is-paused" : ""}`} style={{ transform: `translate(${ring.left}px, ${ring.top}px)`, width: ring.width, height: ring.height }} aria-hidden="true" />}

      <div className={`guide-pointer${showMarks ? "" : " is-parked"}`} style={{ transform: `translate(${pt.x}px, ${pt.y}px)` }} aria-hidden="true">
        <span key={taps} className={taps ? "guide-tap" : ""} />
        <svg width="26" height="30" viewBox="0 0 26 30"><path d="M3 2.5 L3 24 L8.6 18.8 L12.4 27.4 L16.4 25.6 L12.7 17.2 L20.4 17.2 Z" fill="#1C1917" stroke="#fff" strokeWidth="2" strokeLinejoin="round" /></svg>
        {showMarks && <span className={`guide-chip${chipLeft ? " is-left" : ""}`}>{VERB[act]}</span>}
      </div>

      <section ref={dockRef} className="guide-dock" role="region" aria-label={`Guide: ${guide.title}`}>
        <div className="guide-progress"><span style={{ width: `${progress}%` }} /></div>
        <div className="guide-row">
          <div className="guide-count" aria-hidden="true">
            {st.done ? <CheckCircle2 size={20} /> : <><b>{stepIndex + 1}</b><span>/{total}</span></>}
          </div>
          <div className="guide-text">
            <div className="guide-kicker">{guide.title}{st.mode === "auto" ? (st.paused ? " · paused" : " · playing") : " · your turn"}</div>
            {st.done ? (
              <>
                <div className="guide-title">That's it</div>
                <p className="guide-body">You have seen every step. {guide.steps.some((s) => s.final) ? "Nothing was saved for you: when you are ready, do it for real and press the final button yourself." : ""}</p>
              </>
            ) : (
              <>
                <div className="guide-title">{text.title}</div>
                <p className="guide-body">{text.body}</p>
                {missing && (
                  <p className="guide-missing"><EyeOff size={14} /> {step.go
                    ? "I can't see this in your menu. Press Take me there to open the page."
                    : "I can't see this on your screen yet. It shows once there is data, or your account may not have it. Press Next to carry on."}</p>
                )}
                {step.final && target && <p className="guide-note">In Show me, Doravo stops here: you press this button yourself when the details are right.</p>}
              </>
            )}
          </div>
          <div className="guide-actions">
            {st.done ? (
              <>
                <button type="button" className="guide-btn" onClick={() => guideState.start(guide.id, st.mode, guide.portal)}><RotateCcw size={15} /> Play again</button>
                {st.mode === "auto"
                  ? <button type="button" className="guide-btn" onClick={() => guideState.start(guide.id, "guide", guide.portal)}><MousePointerClick size={15} /> Guide me instead</button>
                  : <button type="button" className="guide-btn" onClick={() => guideState.start(guide.id, "auto", guide.portal)}><Play size={15} /> Show me instead</button>}
                <button type="button" className="guide-btn" onClick={() => { guideState.stop(); navigate(GUIDES_ROUTE[guide.portal]); }}><LayoutList size={15} /> More guides</button>
                <button type="button" className="guide-btn is-primary" onClick={close}><CheckCircle2 size={15} /> Done</button>
              </>
            ) : (
              <>
                {step.go && <button type="button" className="guide-btn" onClick={takeMeThere}><Navigation size={15} /> Take me there</button>}
                {canDoForMe && !auto && <button type="button" className="guide-btn" onClick={doItForMe}>{step.act === "type" ? <Keyboard size={15} /> : <Wand2 size={15} />} {doLabel}</button>}
                {st.mode === "auto"
                  ? <button type="button" className="guide-btn" onClick={() => guideState.update({ paused: !st.paused })} aria-label={st.paused ? "Play" : "Pause"}>{st.paused ? <><Play size={15} /> Play</> : <><Pause size={15} /> Pause</>}</button>
                  : <button type="button" className="guide-btn" onClick={() => guideState.update({ mode: "auto", paused: false })}><Play size={15} /> Show me</button>}
                <button type="button" className="guide-btn" onClick={back} disabled={stepIndex === 0} aria-label="Previous step"><ArrowLeft size={15} /> Back</button>
                <button type="button" className="guide-btn is-primary" onClick={next}>{nextLabel} <ArrowRight size={15} /></button>
              </>
            )}
            <button type="button" className="guide-btn is-icon" onClick={close} aria-label="Close guide" title="Close guide (Esc)"><X size={16} /></button>
          </div>
        </div>
      </section>
    </div>
  );
}

const CSS = `
.guide-ring { position: fixed; left: 0; top: 0; z-index: 1190; pointer-events: none; box-sizing: border-box;
  border: 2px solid var(--primary, #8B1E2D); border-radius: 12px;
  transition: transform .55s cubic-bezier(.22,1,.36,1), width .55s cubic-bezier(.22,1,.36,1), height .55s cubic-bezier(.22,1,.36,1);
  animation: guide-pulse 1.6s ease-out infinite; }
.guide-ring.is-paused { animation: none; }
@keyframes guide-pulse { 0% { box-shadow: 0 0 0 0 rgba(139,30,45,.38); } 70% { box-shadow: 0 0 0 12px rgba(139,30,45,0); } 100% { box-shadow: 0 0 0 0 rgba(139,30,45,0); } }
.guide-pointer { position: fixed; left: 0; top: 0; z-index: 1200; pointer-events: none; width: 26px; height: 30px;
  transition: transform .9s cubic-bezier(.22,1,.36,1), opacity .3s ease; filter: drop-shadow(0 2px 3px rgba(0,0,0,.25)); }
.guide-pointer.is-parked { opacity: 0; }
.guide-pointer svg { position: relative; display: block; }
.guide-tap { position: absolute; left: -15px; top: -15px; width: 36px; height: 36px; border-radius: 50%;
  border: 2px solid var(--primary, #8B1E2D); animation: guide-tap .6s ease-out forwards; }
@keyframes guide-tap { from { transform: scale(.3); opacity: 1; } to { transform: scale(1.6); opacity: 0; } }
.guide-chip { position: absolute; left: 26px; top: 20px; white-space: nowrap; padding: 4px 9px; border-radius: 999px;
  background: var(--primary, #8B1E2D); color: #fff; font: 600 12px/1.2 Inter, system-ui, sans-serif; letter-spacing: .1px;
  animation: guide-chip-in .35s ease-out; }
.guide-chip.is-left { left: auto; right: 22px; }
@keyframes guide-chip-in { from { transform: translateY(4px); opacity: 0; } to { transform: none; opacity: 1; } }
.guide-dock { position: fixed; left: 0; right: 0; bottom: 0; z-index: 1180; box-sizing: border-box;
  background: var(--card, #fff); color: var(--text, #1C1917); border-top: 1px solid var(--border, #E8E6E2);
  box-shadow: 0 -8px 24px rgba(28,25,23,.08); font-family: Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  padding-bottom: env(safe-area-inset-bottom, 0px); animation: guide-dock-in .35s cubic-bezier(.22,1,.36,1); }
@keyframes guide-dock-in { from { transform: translateY(100%); } to { transform: none; } }
.guide-progress { height: 3px; background: var(--track, #EFEDE9); }
.guide-progress span { display: block; height: 100%; background: var(--primary, #8B1E2D); transition: width .5s ease; }
.guide-row { display: flex; align-items: center; gap: 16px; padding: 12px 18px; }
.guide-count { flex: none; width: 46px; height: 46px; border-radius: 12px; display: grid; place-items: center; grid-auto-flow: column;
  background: var(--primary-tint, #F8EDEE); color: var(--primary, #8B1E2D); font-size: 13px; }
.guide-count b { font-size: 18px; }
.guide-count span { color: var(--text-muted, #78716C); align-self: end; padding-bottom: 12px; }
.guide-text { flex: 1; min-width: 0; }
.guide-kicker { font-size: 11.5px; font-weight: 600; letter-spacing: .3px; text-transform: uppercase; color: var(--text-muted, #78716C); }
.guide-title { font-size: 16px; font-weight: 650; margin-top: 2px; animation: guide-text-in .35s ease-out; }
.guide-body { margin: 3px 0 0; font-size: 14px; line-height: 1.5; color: var(--text-secondary, #57534E); animation: guide-text-in .35s ease-out; }
@keyframes guide-text-in { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: none; } }
.guide-missing, .guide-note { display: flex; align-items: center; gap: 6px; margin: 6px 0 0; font-size: 12.5px; padding: 5px 9px; border-radius: 8px; width: fit-content; max-width: 100%; }
.guide-missing { background: var(--warning-tint, #FCF3E6); color: var(--warning, #B45309); }
.guide-note { background: var(--info-tint, #EDF2FD); color: var(--info, #1D4ED8); }
.guide-actions { flex: none; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.guide-btn { display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 13px; border-radius: 9px; cursor: pointer;
  border: 1px solid var(--border, #E8E6E2); background: var(--card, #fff); color: var(--text, #1C1917);
  font: 500 13.5px/1 Inter, system-ui, sans-serif; transition: background-color .15s ease, border-color .15s ease; }
.guide-btn:hover:not(:disabled) { background: var(--hover, rgba(28,25,23,.045)); border-color: var(--border-strong, #D9D6D0); }
.guide-btn:focus-visible { outline: 2px solid var(--primary, #8B1E2D); outline-offset: 2px; }
.guide-btn:disabled { opacity: .45; cursor: default; }
.guide-btn.is-primary { background: var(--primary, #8B1E2D); border-color: var(--primary, #8B1E2D); color: #fff; }
.guide-btn.is-primary:hover:not(:disabled) { background: var(--primary-dark, #6F1725); }
.guide-btn.is-icon { width: 36px; padding: 0; justify-content: center; }
@media (max-width: 860px) {
  .guide-row { flex-wrap: wrap; gap: 10px 12px; padding: 10px 12px; }
  .guide-count { width: 38px; height: 38px; }
  .guide-actions { width: 100%; justify-content: flex-start; }
  .guide-btn { height: 34px; padding: 0 10px; font-size: 13px; }
  .guide-title { font-size: 15px; }
  .guide-body { font-size: 13.5px; }
}
@media (prefers-reduced-motion: reduce) {
  .guide-ring, .guide-pointer, .guide-dock, .guide-chip, .guide-title, .guide-body { animation: none !important; transition: none !important; }
}
@media print { .guide-ui { display: none !important; } }
`;
