import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

/* =========================================================
   LANDING FX
   Presentation-only helpers for the landing page: icons, the
   animated hero visual and the scroll-reveal hook.
   Everything here is SSR-safe: no window/document access at
   render time, all motion is started in effects and honours
   prefers-reduced-motion.
========================================================= */

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;
const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------------- icons (lucide-style, inline, no dependency) ---------------- */
const PATHS = {
  monitor: <><rect width="20" height="14" x="2" y="3" rx="2" /><path d="M8 21h8M12 17v4" /><path d="m9 10 2 2 4-4" /></>,
  wifiOff: <><path d="M12 20h.01" /><path d="M8.5 16.43a5 5 0 0 1 7 0" /><path d="M5 12.86a10 10 0 0 1 5.17-2.69" /><path d="M19 12.86a10 10 0 0 0-2-1.43" /><path d="M2 8.82a15 15 0 0 1 4.18-2.65" /><path d="M22 8.82a15 15 0 0 0-11.29-3.76" /><path d="m2 2 20 20" /></>,
  book: <><path d="M12 7v14" /><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" /></>,
  calendar: <><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /><path d="m9 16 2 2 4-4" /></>,
  vote: <><path d="m9 12 2 2 4-4" /><path d="M5 7c0-1.1.9-2 2-2h10a2 2 0 0 1 2 2v12H5V7Z" /><path d="M22 19H2" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  cap: <><path d="M21.42 10.92a1 1 0 0 0-.02-1.84L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.83l8.57 3.91a2 2 0 0 0 1.66 0z" /><path d="M22 10v6" /><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" /></>,
  clipboard: <><rect width="8" height="4" x="8" y="2" rx="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="M12 11h4M12 16h4M8 11h.01M8 16h.01" /></>,
  home: <><path d="M3 10l9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></>,
  wallet: <><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" /><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" /></>,
  shield: <><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></>,
  finger: <><path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" /><path d="M14 13.12c0 2.38 0 6.38-1 8.88" /><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" /><path d="M2 12a10 10 0 0 1 18-6" /><path d="M2 16h.01" /><path d="M21.8 16c.2-2 .13-5.35 0-6" /><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" /><path d="M8.65 22c.21-.66.45-1.32.57-2" /><path d="M9 6.8a6 6 0 0 1 9 5.2v2" /></>,
  phoneLock: <><rect width="14" height="20" x="5" y="2" rx="2" /><rect width="6" height="5" x="9" y="10" rx="1" /><path d="M10 10V8.5a2 2 0 0 1 4 0V10" /></>,
  lock: <><rect width="18" height="11" x="3" y="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>,
  building: <><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" /><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" /><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" /><path d="M10 6h4M10 10h4M10 14h4M10 18h4" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  board: <><path d="M2 3h20" /><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3" /><path d="m7 21 5-5 5 5" /></>,
  fileCheck: <><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" /><path d="M14 2v4a2 2 0 0 0 2 2h4" /><path d="m9 15 2 2 4-4" /></>,
  money: <><rect width="20" height="12" x="2" y="6" rx="2" /><circle cx="12" cy="12" r="2" /><path d="M6 12h.01M18 12h.01" /></>,
  user: <><circle cx="12" cy="8" r="5" /><path d="M20 21a8 8 0 0 0-16 0" /></>,
  chat: <><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" /><path d="M8 12h.01M12 12h.01M16 12h.01" /></>,
  play: <><rect width="20" height="14" x="2" y="3" rx="2" /><path d="M8 21h8M12 17v4" /><path d="m10 7 5 3-5 3z" /></>,
  rocket: <><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" /><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" /><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" /><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" /></>,
  check: <path d="M20 6 9 17l-5-5" />,
  download: <><path d="M12 15V3" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /></>,
  clock: <><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>,
  award: <><circle cx="12" cy="8" r="6" /><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11" /></>,
  mail: <><rect width="20" height="16" x="2" y="4" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></>,
  camera: <><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" /><circle cx="12" cy="13" r="3" /></>,
  pen: <><path d="M12 20h9" /><path d="M16.38 3.62a1 1 0 0 1 3 3L7.37 18.64a2 2 0 0 1-.85.5l-2.87.84a.5.5 0 0 1-.62-.62l.84-2.87a2 2 0 0 1 .5-.85z" /></>,
  chart: <><path d="M3 3v16a2 2 0 0 0 2 2h16" /><path d="M7 16v-3M11 16V9M15 16v-5M19 16V6" /></>,
  arrow: <><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></>,
  save: <><path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" /><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7" /><path d="M7 3v4a1 1 0 0 0 1 1h7" /></>,
  sparkle: <path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0L14.06 8.5A2 2 0 0 0 15.5 9.94l6.14 1.58a.5.5 0 0 1 0 .96L15.5 14.06a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z" />,
};

export const Icon = ({ name, size = 22, stroke = 1.9, className }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {PATHS[name] || null}
  </svg>
);

/* ---------------- scroll reveal + header state ----------------
   Elements with [data-reveal] fade/slide in when they enter the viewport.
   Hiding only starts after JS runs (root gets .fx-on), so the prerendered
   HTML and no-JS visitors always see the full content. Anything already on
   screen at mount is marked visible before the first paint (no flash). */
export function useLandingFx(rootRef, key) {
  useIsoLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || prefersReducedMotion() || !("IntersectionObserver" in window)) return undefined;
    const els = Array.from(root.querySelectorAll("[data-reveal]"));
    const vh = window.innerHeight;
    els.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < vh * 0.92 && r.bottom > 0) el.classList.add("is-in");
    });
    root.classList.add("fx-on");
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -10% 0px", threshold: 0 });
    els.forEach((el) => { if (!el.classList.contains("is-in")) io.observe(el); });
    return () => { io.disconnect(); root.classList.remove("fx-on"); };
  }, [key]);
}

export function useScrolled(offset = 12) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > offset);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [offset]);
  return scrolled;
}

/* ---------------- gold particles (client-only) ---------------- */
export function Particles({ count = 24, className = "particles" }) {
  const ref = useRef(null);
  useEffect(() => {
    const box = ref.current;
    if (!box || prefersReducedMotion()) return undefined;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
      const s = document.createElement("span");
      s.style.cssText =
        `left:${(Math.random() * 100).toFixed(1)}%;--s:${(4 + Math.random() * 8).toFixed(1)}px;` +
        `--t:${(9 + Math.random() * 10).toFixed(1)}s;--delay:${(-Math.random() * 18).toFixed(1)}s;` +
        `--x:${(Math.random() * 120 - 60).toFixed(0)}px;`;
      frag.appendChild(s);
    }
    box.appendChild(frag);
    return () => { box.innerHTML = ""; };
  }, [count]);
  return <div ref={ref} className={className} aria-hidden="true" />;
}

/* ---------------- small animated bits used by the hero cards ---------------- */
function Countdown({ from = 45 * 60 }) {
  const [t, setT] = useState(from);
  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const id = setInterval(() => setT((v) => (v <= 1 ? from : v - 1)), 1000);
    return () => clearInterval(id);
  }, [from]);
  const mm = String(Math.floor(t / 60)).padStart(2, "0");
  const ss = String(t % 60).padStart(2, "0");
  return <b className="mono">{mm}:{ss}</b>;
}

export function CountUp({ to, delay = 0, duration = 1600 }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (prefersReducedMotion()) { el.textContent = String(to); return undefined; }
    let raf = 0;
    const timer = setTimeout(() => {
      const t0 = performance.now();
      const tick = (now) => {
        const k = Math.min(1, (now - t0) / duration);
        el.textContent = String(Math.round(to * (1 - Math.pow(1 - k, 4))));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, delay);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [to, delay, duration]);
  return <span ref={ref}>{to}</span>;
}

/* ---------------- hero background (wave + gold swooshes) ---------------- */
export function HeroBackdrop() {
  const videoRef = useRef(null);

  // Respect reduced motion: show the first frame only, no autoplay.
  useEffect(() => {
    if (prefersReducedMotion()) videoRef.current?.pause();
  }, []);

  return (
    <div className="hero-bg" aria-hidden="true">
      <div className="glow glow-a" />
      <div className="glow glow-b" />
      <div className="grid-lines" />
      <svg className="waves waves-desk" viewBox="0 0 1440 800" preserveAspectRatio="none">
        <defs>
          <linearGradient id="dvlMaroon" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#9B2148" /><stop offset=".55" stopColor="#7A1B36" /><stop offset="1" stopColor="#4A0E22" />
          </linearGradient>
          <linearGradient id="dvlGold" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#F7D77A" stopOpacity="0" /><stop offset=".35" stopColor="#F7D77A" />
            <stop offset=".6" stopColor="#C8901C" /><stop offset="1" stopColor="#FFE9A8" />
          </linearGradient>
        </defs>
        <path className="wave-fill" fill="url(#dvlMaroon)" d="M860 0 H1440 V800 H520 C700 760 760 640 800 520 C850 360 760 200 860 0 Z" />
        <path className="wave-gold g1" pathLength="1" fill="none" stroke="url(#dvlGold)" strokeWidth="5" d="M820 0 C720 200 820 360 770 520 C730 650 660 760 480 800" />
        <path className="wave-gold g2" pathLength="1" fill="none" stroke="url(#dvlGold)" strokeWidth="2.5" d="M900 0 C800 210 900 380 850 540 C810 670 740 770 600 800" />
        <path className="wave-gold g3" pathLength="1" fill="none" stroke="url(#dvlGold)" strokeWidth="3" d="M0 720 C300 640 700 780 1000 700 C1200 650 1320 690 1440 660" />
      </svg>
      <svg className="waves waves-mob" viewBox="0 0 400 600" preserveAspectRatio="none">
        {/* own gradients: Chrome won't paint gradients that live in a display:none SVG */}
        <defs>
          <linearGradient id="dvlMaroonM" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#9B2148" /><stop offset=".55" stopColor="#7A1B36" /><stop offset="1" stopColor="#4A0E22" />
          </linearGradient>
          <linearGradient id="dvlGoldM" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#F7D77A" stopOpacity="0" /><stop offset=".35" stopColor="#F7D77A" />
            <stop offset=".6" stopColor="#C8901C" /><stop offset="1" stopColor="#FFE9A8" />
          </linearGradient>
        </defs>
        <path className="wave-fill" fill="url(#dvlMaroonM)" d="M0 210 C90 170 170 250 260 215 C330 188 370 200 400 190 V600 H0 Z" />
        <path className="wave-gold g1" pathLength="1" fill="none" stroke="url(#dvlGoldM)" strokeWidth="3" d="M0 195 C90 155 170 235 260 200 C330 173 370 185 400 175" />
      </svg>
      <video ref={videoRef} className="hero-bgvideo" src="/assets/hero-life-at-school.mp4" muted loop autoPlay playsInline preload="metadata" tabIndex={-1} disablePictureInPicture />
      <i className="hero-veil" />
      <Particles className="particles" count={26} />
    </div>
  );
}

/* ---------------- hero visual: student cut-out + floating product cards ----------------
   The cards illustrate real Doravo Core behaviour (device-locked exam tokens,
   auto-saved answers, tracked marking, results to report cards). No invented
   statistics. */
export function HeroVisual({ proof = [] }) {
  const ref = useRef(null);

  // Mouse parallax: the hero exposes --mx/--my (-1…1); layers move by depth.
  useEffect(() => {
    const hero = ref.current?.closest(".hero");
    if (!hero || prefersReducedMotion() || !window.matchMedia("(pointer: fine)").matches) return undefined;
    let raf = 0, tx = 0, ty = 0;
    const move = (e) => {
      const r = hero.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (!raf) raf = requestAnimationFrame(() => {
        hero.style.setProperty("--mx", tx.toFixed(3));
        hero.style.setProperty("--my", ty.toFixed(3));
        raf = 0;
      });
    };
    const leave = () => { hero.style.setProperty("--mx", "0"); hero.style.setProperty("--my", "0"); };
    hero.addEventListener("pointermove", move);
    hero.addEventListener("pointerleave", leave);
    return () => { hero.removeEventListener("pointermove", move); hero.removeEventListener("pointerleave", leave); cancelAnimationFrame(raf); };
  }, []);

  return (
    <div className="hero-visual" ref={ref}>
      <div className="orb depth" style={{ "--depth": 0.15 }} aria-hidden="true">
        <i className="ring r1" /><i className="ring r2" /><i className="core" />
      </div>

      <div className="student depth" style={{ "--depth": 0.35 }}>
        <img
          src="/assets/hero-student-cutout.webp" width="855" height="1059" fetchPriority="high" decoding="async"
          alt="A smiling student in a maroon Doravo school uniform sitting an online exam on a laptop"
        />
      </div>

      <div className="fcard depth c-timer" style={{ "--depth": 0.8, "--d": "1.1s", "--bob": "6.5s" }} aria-hidden="true">
        <span className="fic maroon"><Icon name="clock" size={20} /></span>
        <span><Countdown /><small>Biology CAT · time left</small></span>
      </div>

      <div className="fcard depth c-lock" style={{ "--depth": 1.1, "--d": "1.3s", "--bob": "7.5s" }} aria-hidden="true">
        <span className="fic gold"><Icon name="phoneLock" size={20} /></span>
        <span><b>Token locked</b><small>One device per exam</small></span>
      </div>

      <div className="fcard depth c-ring" style={{ "--depth": 0.6, "--d": "1.5s", "--bob": "5.8s" }} aria-hidden="true">
        <svg className="pring" viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" className="trk" /><circle cx="22" cy="22" r="18" className="bar" /></svg>
        <span><b><CountUp to={76} delay={1800} />%</b><small>Marking progress</small></span>
      </div>

      <div className="fcard depth c-chart" style={{ "--depth": 1.3, "--d": "1.7s", "--bob": "8s" }} aria-hidden="true">
        <span className="chart-head"><Icon name="chart" size={14} /> Results → report cards</span>
        <span className="chart">
          {[45, 62, 78, 95, 70, 58].map((h, i) => (<i key={i} className={i === 3 || i === 5 ? "g" : ""} style={{ "--h": `${h}%`, "--i": i }} />))}
        </span>
      </div>

      <div className="toast depth c-toast" style={{ "--depth": 0.9, "--d": "2.1s", "--bob": "6.8s" }} aria-hidden="true">
        <span className="tick"><Icon name="check" size={14} stroke={3} /></span>
        <span><b>Answer saved</b><small>Auto-saved as you work</small></span>
      </div>

      {proof.length > 0 && (
        <div className="ribbon depth" style={{ "--depth": 0.5, "--d": "1.9s", "--bob": "7s" }} aria-hidden="true">
          <small>Tried successfully at</small>
          <b>{proof.map((p) => p.replace(/\s*TTC$/, "")).join(" · ")} TTC</b>
        </div>
      )}
    </div>
  );
}

/* ---------------- decorative gold swoosh for dark sections ---------------- */
export const Swoosh = ({ className = "swoosh" }) => (
  <svg className={className} viewBox="0 0 1440 400" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="dvlGold2" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#F7D77A" stopOpacity="0" /><stop offset=".4" stopColor="#F7D77A" />
        <stop offset=".7" stopColor="#C8901C" /><stop offset="1" stopColor="#F7D77A" stopOpacity="0" />
      </linearGradient>
    </defs>
    <path pathLength="1" fill="none" stroke="url(#dvlGold2)" strokeWidth="2.5" d="M0 320 C320 220 640 380 960 260 C1180 180 1320 220 1440 160" />
    <path pathLength="1" fill="none" stroke="url(#dvlGold2)" strokeWidth="1.5" d="M0 360 C340 270 660 400 980 300 C1200 230 1330 260 1440 210" />
  </svg>
);
