import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { WaIcon } from "./ChatAssistant";
import { SITE } from "../config/site";
import { WA_URL } from "./landingPage";
import { Icon, Particles, Swoosh, useScrolled } from "./LandingFx";
import { SITE_URL, FEATURE_INDEX, LAST_UPDATED_LABEL, USER_MANUAL } from "../config/landingContent";

/* =========================================================
   LANDING CHROME
   Shared by the public pages (home, /features/<slug>, /plans):
   header with the full-screen mobile menu, footer, closing CTA,
   and usePublicPage() which injects the CSS, the page's SEO tags
   and JSON-LD, the scroll reveals and #hash scrolling.
   Everything renders on the server too (scripts/prerender-landing.mjs).
========================================================= */

const APP_LOGIN_URL = `${SITE_URL}/login`;
const onAppDomain = () => {
  if (typeof window === "undefined") return true;
  return ["doravocore.co.ke", "www.doravocore.co.ke", "localhost", "127.0.0.1"].includes(window.location.hostname.toLowerCase());
};
export const SignIn = ({ className, children }) =>
  onAppDomain() ? <Link className={className} to="/login">{children}</Link> : <a className={className} href={APP_LOGIN_URL}>{children}</a>;

/* ---------------- navigation ---------------- */
const NAV = [
  ["Features", "/#modules"],
  ["Online exams", "/features/online-exams"],
  ["School fees", "/features/school-fees"],
  ["Plans", "/plans"],
  ["Apps", "/#download"],
  ["FAQ", "/#faq"],
];

const MENU = [
  ["Platform", [["Overview", "/#overview"], ["All features", "/#modules"], ["Plans", "/plans"], ["Security", "/#security"], ["FAQ", "/#faq"]]],
  ["Features", FEATURE_INDEX.map((f) => [f.name, `/features/${f.slug}`])],
  ["Get started", [["How it works", "/#how-it-works"], ["Download the apps", "/#download"], ["User manual (PDF)", USER_MANUAL.href], ["Live classes for learners", "/learn"], ["Teachers: sell your papers", "/contribute"], ["Teachers: sell live classes", "/contribute#live"], ["Contact", "/#contact"]]],
];

export function SiteHeader() {
  const scrolled = useScrolled();
  const [menuOpen, setMenuOpen] = useState(false);
  const burgerRef = useRef(null);
  const closeRef = useRef(null);
  const menuRef = useRef(null);
  const { pathname } = useLocation();
  const closeMenu = () => { setMenuOpen(false); burgerRef.current?.focus(); };

  // Menu: lock page scroll, focus the Close button, trap Tab, Escape closes,
  // and it shuts itself if the window grows past the mobile breakpoint.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => closeRef.current?.focus(), 50);
    const onKey = (e) => {
      if (e.key === "Escape") { setMenuOpen(false); burgerRef.current?.focus(); return; }
      if (e.key !== "Tab" || !menuRef.current) return;
      const f = menuRef.current.querySelectorAll("a[href], button:not([disabled])");
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const mq = window.matchMedia("(min-width: 981px)");
    const onMq = () => mq.matches && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    mq.addEventListener("change", onMq);
    return () => { clearTimeout(t); document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); mq.removeEventListener("change", onMq); };
  }, [menuOpen]);

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className={`top ${scrolled ? "is-scrolled" : ""}`}>
        <div className="wrap nav">
          <Link className="brand" to="/" aria-label="Doravo Core home">
            <img src="/assets/favicon-192.png" alt="" width="38" height="38" />
            <span>Doravo <em>Core</em></span>
          </Link>
          <nav className="navlinks" aria-label="Primary">
            {NAV.map(([label, to]) => (
              <Link key={to} to={to} aria-current={pathname === to ? "page" : undefined}>{label}</Link>
            ))}
          </nav>
          <div className="nav-right">
            <SignIn className="btn btn-line btn-sm">Sign in</SignIn>
            <a className="btn btn-wa btn-sm" href={WA_URL} target="_blank" rel="noopener noreferrer"><WaIcon /> Request a demo</a>
            <button ref={burgerRef} type="button" className="burger" aria-label="Open menu" aria-expanded={menuOpen} aria-controls="site-menu" onClick={() => setMenuOpen(true)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            </button>
          </div>
        </div>
      </header>

      {/* Full-screen opaque menu with a Close button (UI_RULES: no popups, no scrims). */}
      <div id="site-menu" ref={menuRef} className={`mnav ${menuOpen ? "open" : ""}`} role="dialog" aria-modal="true" aria-label="Site menu" aria-hidden={!menuOpen} inert={!menuOpen}>
        <div className="mnav-head">
          <Link className="brand" to="/" onClick={() => setMenuOpen(false)}><img src="/assets/favicon-192.png" alt="" width="34" height="34" /><span>Doravo <em>Core</em></span></Link>
          <button ref={closeRef} type="button" className="mnav-close" onClick={closeMenu}>
            <Icon name="x" size={20} stroke={2} />
            Close
          </button>
        </div>
        <nav className="mnav-body" aria-label="Site menu">
          {MENU.map(([title, links]) => (
            <div key={title}>
              <h2>{title}</h2>
              {links.map(([label, to]) => (/\.pdf$/i.test(to) ? <a key={to} href={to} download onClick={() => setMenuOpen(false)}>{label}</a> : <Link key={to} to={to} onClick={() => setMenuOpen(false)}>{label}</Link>))}
            </div>
          ))}
        </nav>
        <div className="mnav-foot">
          <SignIn className="btn btn-maroon">Sign in to your school</SignIn>
          <a className="btn btn-wa" href={WA_URL} target="_blank" rel="noopener noreferrer"><WaIcon /> Request a demo on WhatsApp</a>
          <small>{SITE.email}</small>
        </div>
      </div>
    </>
  );
}

/* ---------------- closing call to action ---------------- */
export function CtaBand({ title = <>See Doravo Core running for <span className="gold">your school.</span></>, text }) {
  return (
    <section id="contact" aria-labelledby="cta-title">
      <div className="wrap">
        <div className="cta" data-reveal="">
          <Swoosh className="swoosh cta-swoosh" />
          <Particles className="particles" count={14} />
          <i className="cta-orb" aria-hidden="true" />
          <div className="cta-copy">
            <h2 id="cta-title">{title}</h2>
            <p>{text || "Book a walkthrough and we will show you exams, report cards, fees and the portals your team will use."} Or email <a href={`mailto:${SITE.email}?subject=Doravo%20Core%20demo%20request`}>{SITE.email}</a>.</p>
          </div>
          <a className="btn btn-gold" href={WA_URL} target="_blank" rel="noopener noreferrer"><span className="btn-ico"><WaIcon /></span> Request a demo on WhatsApp</a>
        </div>
      </div>
    </section>
  );
}

/* ---------------- footer ---------------- */
export function SiteFooter() {
  const half = Math.ceil(FEATURE_INDEX.length / 2);
  return (
    <footer>
      <div className="wrap">
        <div className="foot">
          <div>
            <img src="/assets/doravo-core-lockup.png" alt="Doravo Core" width="120" height="122" loading="lazy" />
            <p>School management system with online exams, report cards, M-Pesa fees and an LMS, built in Kenya so each school keeps its own identity.</p>
          </div>
          <div className="foot-cols">
            <nav aria-label="Features"><h2>Features</h2>{FEATURE_INDEX.slice(0, half).map((f) => <Link key={f.slug} to={`/features/${f.slug}`}>{f.name}</Link>)}</nav>
            <nav aria-label="More features"><h2>More</h2>{FEATURE_INDEX.slice(half).map((f) => <Link key={f.slug} to={`/features/${f.slug}`}>{f.name}</Link>)}<Link to="/plans">Plans</Link></nav>
            <nav aria-label="Company"><h2>Company</h2><Link to="/#overview">About Doravo Core</Link><Link to="/#security">Security</Link><Link to="/#faq">FAQ</Link><a href={USER_MANUAL.href} download>User manual (PDF)</a><a href="https://www.doravo.co.ke" rel="noopener">Doravo</a></nav>
            <div><h2>Contact</h2>
              <a href={WA_URL} target="_blank" rel="noopener noreferrer">WhatsApp {SITE.whatsappDisplay}</a>
              <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
              <SignIn>Sign in</SignIn>
            </div>
          </div>
        </div>
        <div className="legal"><span>&copy; 2026 Doravo. All rights reserved. Page updated {LAST_UPDATED_LABEL}.</span><span>Moving Education Forward</span></div>
      </div>
    </footer>
  );
}

/* ---------------- numbers that count up when they scroll into view ---------------- */
export function StatNumber({ value }) {
  const ref = useRef(null);
  const n = Number(value);
  useEffect(() => {
    const el = ref.current;
    if (!el || !Number.isFinite(n) || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (now) => {
        const k = Math.min(1, (now - t0) / 1400);
        el.textContent = String(Math.round(n * (1 - Math.pow(1 - k, 4))));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      el.textContent = "0";
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.6 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [n]);
  return <span ref={ref}>{value}</span>;
}

/* ---------------- FAQ list (native details: works without JS, readable by crawlers) ---------------- */
export function FaqList({ items, openFirst = true }) {
  return (
    <div className="faq">
      {items.map(([q, a], i) => (
        <details key={q} open={openFirst && i === 0}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  );
}
