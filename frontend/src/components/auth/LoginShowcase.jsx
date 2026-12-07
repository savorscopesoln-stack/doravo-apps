import React, { useEffect, useRef, useState } from "react";
import {
  LayoutDashboard, GraduationCap, ClipboardCheck, Users, Wallet, CheckCircle2, BookOpen, Clock3,
  FileCheck2, BellRing,
} from "lucide-react";

/* =========================================================================
   LOGIN SHOWCASE — the animated left half of the sign-in page
   ─────────────────────────────────────────────────────────────────────
   Shows what each role gets after signing in, as small live "screens"
   that rotate every few seconds:

     Admin     attendance today (count-up + weekly bars) and fee collections
     Students  released results (score bars) and the next class
     Staff     marking progress (ring) and attendance submitted

   Behind them a quiet animated network (schools, classes and people
   connected by one sign-in). Solid colours only — no gradients — and no
   coloured side stripes (UI_RULES §1).

   Accessibility
     • The whole panel is decorative for screen readers except the role
       chips (real buttons) and the scene headline (aria-live polite).
     • prefers-reduced-motion: no autoplay, no background motion, numbers
       shown at their final value.
     • Autoplay pauses on hover / focus and while the tab is hidden.

   The figures are illustrative sample data, not live school data.
========================================================================= */

const SCENE_MS = 5600;

const CSS = `
.lsc { position: relative; flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 22px; min-height: 0; }
.lsc-net { position: absolute; inset: -40px -44px; width: calc(100% + 88px); height: calc(100% + 80px); pointer-events: none; opacity: .55; }
.lsc-net line { stroke: #F5EDEE; stroke-opacity: .10; stroke-width: 1; }
.lsc-net .lsc-flow { stroke: #F2B544; stroke-opacity: .55; stroke-width: 1.4; stroke-dasharray: 3 14; animation: lscFlow 2.8s linear infinite; }
.lsc-net circle { fill: #F5EDEE; fill-opacity: .22; }
.lsc-net .lsc-hub { fill: #F2B544; fill-opacity: .8; transform-box: fill-box; transform-origin: center; animation: lscPulse 3.2s ease-in-out infinite; }
.lsc-net .lsc-ring { fill: none; stroke: #F2B544; stroke-opacity: .35; transform-box: fill-box; transform-origin: center; animation: lscRing 3.2s ease-out infinite; }
@keyframes lscFlow { to { stroke-dashoffset: -34; } }
@keyframes lscPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.35); } }
@keyframes lscRing { 0% { transform: scale(.6); opacity: .9; } 100% { transform: scale(2.6); opacity: 0; } }

.lsc-head { position: relative; display: grid; gap: 10px; }
.lsc-kicker { font-size: 12px; font-weight: 600; letter-spacing: .12em; text-transform: uppercase; color: #F2B544; }
.lsc-title { margin: 0; font-size: 26px; line-height: 1.25; font-weight: 600; letter-spacing: -0.02em; color: #F5EDEE; max-width: 24ch; min-height: 2.5em; }
.lsc-title span { display: inline-block; animation: lscRise .55s cubic-bezier(.2,.7,.2,1) both; }

.lsc-chips { position: relative; display: flex; gap: 6px; flex-wrap: wrap; }
.lsc-chip { position: relative; overflow: hidden; display: inline-flex; align-items: center; gap: 7px; height: 32px; padding: 0 12px; border-radius: 999px; border: 1px solid rgba(245,237,238,.16); background: transparent; color: rgba(245,237,238,.72); font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; transition: color .2s, border-color .2s, background-color .2s; }
.lsc-chip:hover { color: #F5EDEE; border-color: rgba(245,237,238,.32); }
.lsc-chip:focus-visible { outline: 2px solid #F2B544; outline-offset: 2px; }
.lsc-chip.is-on { color: #2A0B11; background: #F5EDEE; border-color: #F5EDEE; }
.lsc-chip-bar { position: absolute; left: 0; bottom: 0; height: 2px; width: 100%; background: #8B1E2D; transform-origin: left; transform: scaleX(0); }
.lsc-chip.is-on .lsc-chip-bar { animation: lscProgress var(--lsc-ms) linear forwards; }
.lsc.is-paused .lsc-chip.is-on .lsc-chip-bar { animation-play-state: paused; }
@keyframes lscProgress { to { transform: scaleX(1); } }

.lsc-stage { position: relative; height: 300px; }
.lsc-card { position: absolute; background: #3A1219; border: 1px solid rgba(245,237,238,.10); border-radius: 14px; color: #F5EDEE; box-shadow: 0 18px 40px rgba(0,0,0,.28); animation: lscRise .6s cubic-bezier(.2,.7,.2,1) both; }
.lsc-card-main { left: 0; top: 0; width: min(100%, 380px); padding: 18px 18px 16px; }
.lsc-card-side { right: 0; bottom: 6px; width: min(70%, 250px); padding: 14px; animation-delay: .25s; }
.lsc-toast { position: absolute; left: 24px; bottom: 0; display: inline-flex; align-items: center; gap: 9px; padding: 9px 12px; border-radius: 10px; background: #F5EDEE; color: #2A0B11; font-size: 12.5px; font-weight: 500; box-shadow: 0 12px 28px rgba(0,0,0,.3); animation: lscPop .5s cubic-bezier(.2,.9,.3,1.3) both; animation-delay: 1.5s; }
.lsc-toast b { font-weight: 600; }
.lsc-float { animation: lscFloat 6s ease-in-out infinite; }
@keyframes lscRise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@keyframes lscPop { from { opacity: 0; transform: translateY(10px) scale(.92); } to { opacity: 1; transform: none; } }
@keyframes lscFloat { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }

.lsc-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.lsc-label { font-size: 11px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: rgba(245,237,238,.6); display: inline-flex; align-items: center; gap: 6px; }
.lsc-big { font-size: 30px; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; line-height: 1.1; margin-top: 8px; }
.lsc-sub { font-size: 12px; color: rgba(245,237,238,.62); margin-top: 2px; }
.lsc-pill { font-size: 11.5px; font-weight: 600; padding: 3px 8px; border-radius: 999px; background: rgba(123,211,160,.14); color: #7BD3A0; font-variant-numeric: tabular-nums; }
.lsc-pill.is-amber { background: rgba(242,181,68,.14); color: #F2B544; }

.lsc-bars { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; align-items: end; height: 84px; margin-top: 14px; }
.lsc-bar { display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 5px; height: 100%; }
.lsc-bar i { display: block; width: 100%; border-radius: 4px 4px 2px 2px; background: rgba(245,237,238,.22); transform-origin: bottom; animation: lscGrow .8s cubic-bezier(.2,.7,.2,1) both; }
.lsc-bar.is-today i { background: #F2B544; }
.lsc-bar span { font-size: 10px; color: rgba(245,237,238,.5); }
@keyframes lscGrow { from { transform: scaleY(0); } to { transform: scaleY(1); } }

.lsc-scores { display: grid; gap: 10px; margin-top: 14px; }
.lsc-score { display: grid; grid-template-columns: 92px 1fr 34px; gap: 10px; align-items: center; font-size: 12.5px; }
.lsc-score span:first-child { color: rgba(245,237,238,.8); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lsc-track { height: 7px; border-radius: 999px; background: rgba(245,237,238,.10); overflow: hidden; }
.lsc-track i { display: block; height: 100%; border-radius: 999px; background: #F5EDEE; transform-origin: left; animation: lscFill 1s cubic-bezier(.2,.7,.2,1) both; }
.lsc-score b { text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; }
@keyframes lscFill { from { transform: scaleX(0); } to { transform: scaleX(1); } }

.lsc-ringwrap { display: flex; align-items: center; gap: 16px; margin-top: 12px; }
.lsc-ringsvg circle { fill: none; stroke-width: 9; }
.lsc-ringsvg .bg { stroke: rgba(245,237,238,.10); }
.lsc-ringsvg .fg { stroke: #F2B544; stroke-linecap: round; transform: rotate(-90deg); transform-origin: 50% 50%; transition: stroke-dashoffset .1s linear; }
.lsc-list { display: grid; gap: 7px; margin-top: 12px; }
.lsc-item { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: rgba(245,237,238,.82); animation: lscRise .45s ease both; }
.lsc-item svg { color: #7BD3A0; flex-shrink: 0; }

.lsc-mini { display: flex; gap: 10px; align-items: center; }
.lsc-mini-icon { width: 34px; height: 34px; border-radius: 9px; display: grid; place-items: center; background: rgba(245,237,238,.08); color: #F2B544; flex-shrink: 0; }
.lsc-mini-title { font-size: 13px; font-weight: 600; }
.lsc-mini-sub { font-size: 11.5px; color: rgba(245,237,238,.6); margin-top: 1px; }

.lsc.is-reduced *, .lsc.is-reduced *::before, .lsc.is-reduced *::after { animation: none !important; transition: none !important; }

@media (max-height: 760px) { .lsc-stage { height: 250px; } .lsc-card-side { display: none; } }
@media (max-width: 900px) { .lsc { display: none; } }
`;

function useCss() {
  useEffect(() => {
    if (document.getElementById("login-showcase-css")) return;
    const el = document.createElement("style");
    el.id = "login-showcase-css";
    el.textContent = CSS;
    document.head.appendChild(el);
  }, []);
}

function usePrefersReducedMotion() {
  const get = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const [reduced, setReduced] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return undefined;
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

function useCountUp(target, { duration = 1300, delay = 0, enabled = true } = {}) {
  const [value, setValue] = useState(enabled ? 0 : target);
  useEffect(() => {
    if (!enabled) { setValue(target); return undefined; }
    let raf;
    let start;
    const timer = setTimeout(() => {
      const tick = (t) => {
        if (start === undefined) start = t;
        const p = Math.min(1, (t - start) / duration);
        setValue(target * (1 - Math.pow(1 - p, 3)));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, delay);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [target, duration, delay, enabled]);
  return value;
}

const fmt = (n, d = 0) => Number(n).toLocaleString("en-KE", { minimumFractionDigits: d, maximumFractionDigits: d });

/* ── background network ── */
const NODES = [
  [70, 90], [210, 60], [360, 120], [520, 70], [600, 210], [460, 240], [300, 260], [140, 220],
  [60, 380], [220, 420], [400, 400], [560, 380], [120, 560], [300, 600], [480, 560], [600, 640],
  [80, 720], [260, 760], [440, 740],
];
const HUBS = [6, 10, 13];
const LINKS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [2, 6], [6, 9], [7, 8], [8, 9], [9, 10],
  [10, 5], [10, 11], [11, 4], [9, 12], [12, 13], [13, 10], [13, 14], [14, 11], [14, 15], [12, 16], [16, 17],
  [17, 13], [17, 18], [18, 14], [18, 15],
];
const FLOWS = new Set([4, 9, 12, 17, 19, 23, 26]);

function Network() {
  return (
    <svg className="lsc-net" viewBox="0 0 660 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {LINKS.map(([a, b], i) => (
        <line key={i} x1={NODES[a][0]} y1={NODES[a][1]} x2={NODES[b][0]} y2={NODES[b][1]}
          className={FLOWS.has(i) ? "lsc-flow" : undefined} style={FLOWS.has(i) ? { animationDelay: `${(i % 5) * -0.6}s` } : undefined} />
      ))}
      {NODES.map(([x, y], i) => (HUBS.includes(i) ? (
        <g key={i}>
          <circle className="lsc-ring" cx={x} cy={y} r="7" style={{ animationDelay: `${HUBS.indexOf(i) * 1.1}s` }} />
          <circle className="lsc-hub" cx={x} cy={y} r="4.5" style={{ animationDelay: `${HUBS.indexOf(i) * 1.1}s` }} />
        </g>
      ) : (
        <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 3 : 2.2} />
      )))}
    </svg>
  );
}

/* ── scenes ── */
function AdminScene({ animate }) {
  const present = useCountUp(1248, { enabled: animate, delay: 200 });
  const rate = useCountUp(96.4, { enabled: animate, delay: 200 });
  const fees = useCountUp(2.84, { enabled: animate, delay: 450, duration: 1500 });
  const week = [72, 80, 77, 86, 83, 90, 94];
  const days = ["M", "T", "W", "T", "F", "S", "Today"];
  return (
    <>
      <div className="lsc-card lsc-card-main">
        <div className="lsc-row">
          <span className="lsc-label"><Users size={13} /> Attendance today</span>
          <span className="lsc-pill">{fmt(rate, 1)}%</span>
        </div>
        <div className="lsc-big">{fmt(present)}</div>
        <div className="lsc-sub">students present across 38 classes</div>
        <div className="lsc-bars">
          {week.map((h, i) => (
            <div key={i} className={`lsc-bar${i === week.length - 1 ? " is-today" : ""}`}>
              <i style={{ height: Math.round((h / 100) * 64), animationDelay: `${0.25 + i * 0.07}s` }} />
              <span>{days[i] === "Today" ? "Now" : days[i]}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="lsc-card lsc-card-side lsc-float">
        <div className="lsc-mini">
          <span className="lsc-mini-icon"><Wallet size={17} /></span>
          <div>
            <div className="lsc-mini-title">KES {fmt(fees, 2)}M</div>
            <div className="lsc-mini-sub">fees collected this term</div>
          </div>
        </div>
      </div>
      <div className="lsc-toast"><BellRing size={14} /> <span><b>Report forms</b> ready for Year 2</span></div>
    </>
  );
}

function StudentScene({ animate }) {
  const mean = useCountUp(74.6, { enabled: animate, delay: 300 });
  const scores = [["Mathematics", 82], ["Biology", 76], ["English", 71], ["Kiswahili", 68]];
  return (
    <>
      <div className="lsc-card lsc-card-main">
        <div className="lsc-row">
          <span className="lsc-label"><GraduationCap size={13} /> Term 3 results</span>
          <span className="lsc-pill is-amber">Grade B+</span>
        </div>
        <div className="lsc-big">{fmt(mean, 1)}<span style={{ fontSize: 16, color: "rgba(245,237,238,.6)", marginLeft: 4 }}>mean</span></div>
        <div className="lsc-scores">
          {scores.map(([s, v], i) => (
            <div key={s} className="lsc-score">
              <span>{s}</span>
              <span className="lsc-track"><i style={{ width: `${v}%`, animationDelay: `${0.3 + i * 0.12}s` }} /></span>
              <b>{v}</b>
            </div>
          ))}
        </div>
      </div>
      <div className="lsc-card lsc-card-side lsc-float">
        <div className="lsc-mini">
          <span className="lsc-mini-icon"><Clock3 size={17} /></span>
          <div>
            <div className="lsc-mini-title">Biology CAT · 10:40</div>
            <div className="lsc-mini-sub">opens in 25 min · 45 questions</div>
          </div>
        </div>
      </div>
      <div className="lsc-toast"><BookOpen size={14} /> <span><b>New notes</b> posted in Chemistry</span></div>
    </>
  );
}

function StaffScene({ animate }) {
  const marked = useCountUp(32, { enabled: animate, delay: 250, duration: 1600 });
  const total = 40;
  const r = 34;
  const c = 2 * Math.PI * r;
  const items = ["Attendance submitted · Y2 East", "CAT 2 marks saved · 32 scripts", "Results sent to class teacher"];
  return (
    <>
      <div className="lsc-card lsc-card-main">
        <div className="lsc-row">
          <span className="lsc-label"><ClipboardCheck size={13} /> Marking · Biology CAT 2</span>
          <span className="lsc-pill">{Math.round((marked / total) * 100)}%</span>
        </div>
        <div className="lsc-ringwrap">
          <svg className="lsc-ringsvg" width="86" height="86" viewBox="0 0 86 86" aria-hidden="true">
            <circle className="bg" cx="43" cy="43" r={r} />
            <circle className="fg" cx="43" cy="43" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - marked / total)} />
          </svg>
          <div>
            <div className="lsc-big" style={{ marginTop: 0 }}>{Math.round(marked)}<span style={{ fontSize: 16, color: "rgba(245,237,238,.6)" }}> / {total}</span></div>
            <div className="lsc-sub">scripts marked</div>
          </div>
        </div>
        <div className="lsc-list">
          {items.map((t, i) => (
            <div key={t} className="lsc-item" style={{ animationDelay: `${0.5 + i * 0.25}s` }}><CheckCircle2 size={14} /> {t}</div>
          ))}
        </div>
      </div>
      <div className="lsc-card lsc-card-side lsc-float">
        <div className="lsc-mini">
          <span className="lsc-mini-icon"><FileCheck2 size={17} /></span>
          <div>
            <div className="lsc-mini-title">Lesson plan approved</div>
            <div className="lsc-mini-sub">Week 11 · Cell biology</div>
          </div>
        </div>
      </div>
      <div className="lsc-toast"><BellRing size={14} /> <span><b>Staff meeting</b> moved to 2:00 pm</span></div>
    </>
  );
}

const SCENES = [
  { key: "admin", role: "Admin", Icon: LayoutDashboard, title: "Every class, fee and report in one place.", Scene: AdminScene },
  { key: "students", role: "Students", Icon: GraduationCap, title: "Exams, results and notes on any device.", Scene: StudentScene },
  { key: "staff", role: "Staff", Icon: ClipboardCheck, title: "Mark, take attendance and publish results.", Scene: StaffScene },
];

export default function LoginShowcase({ kicker = "One sign-in for everyone" }) {
  useCss();
  const reduced = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(typeof document !== "undefined" && document.hidden);
  const rootRef = useRef(null);

  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);

  const running = !reduced && !paused && !hidden;
  useEffect(() => {
    if (!running) return undefined;
    const t = setTimeout(() => setIndex((i) => (i + 1) % SCENES.length), SCENE_MS);
    return () => clearTimeout(t);
  }, [running, index]);

  const scene = SCENES[index];
  const { Scene } = scene;

  return (
    <div
      ref={rootRef}
      className={`lsc${reduced ? " is-reduced" : ""}${!running ? " is-paused" : ""}`}
      style={{ "--lsc-ms": `${SCENE_MS}ms` }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => { if (!rootRef.current?.contains(e.relatedTarget)) setPaused(false); }}
    >
      <Network />

      <div className="lsc-head">
        <span className="lsc-kicker">{kicker}</span>
        <p className="lsc-title" aria-live="polite"><span key={scene.key}>{scene.title}</span></p>
        <div className="lsc-chips" role="group" aria-label="What each role can do">
          {SCENES.map((s, i) => (
            <button
              key={s.key} type="button" className={`lsc-chip${i === index ? " is-on" : ""}`}
              aria-pressed={i === index} onClick={() => setIndex(i)}
            >
              <s.Icon size={14} /> {s.role}
              <span className="lsc-chip-bar" key={i === index ? `on-${index}` : "off"} />
            </button>
          ))}
        </div>
      </div>

      <div className="lsc-stage" aria-hidden="true">
        <Scene key={scene.key} animate={!reduced} />
      </div>
    </div>
  );
}
