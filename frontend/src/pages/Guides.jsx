/* =========================================================================
   GUIDES (update 11) — routes /guides (admin portal), /teacher/guides, /student/guides
   The user manual as interactive walk-throughs. Pick a task, then:
     Show me   Doravo plays it on the real screens: the pointer moves, safe buttons are pressed,
               examples are typed. It stops at the final Save / Send button.
     Guide me  Doravo points at each thing and waits while you do it.
   Only guides for pages this account can open are listed (same rules as the sidebar). The NavBar's
   Guides button passes ?from=<page> so guides for that page come first; ?play=<id>&mode=auto|guide
   starts one straight away (links from help texts or the manual).
   Player: guides/GuideOverlay.jsx. Texts: guides/guides.js.
========================================================================= */
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Award, Radio, BarChart3, Bell, BookOpen, Building2, CalendarCheck, CalendarClock, CalendarDays, CalendarRange, ChefHat, ChevronDown, ClipboardList, Compass, DoorOpen, FileSpreadsheet, Fingerprint, FileText, FolderDown, Globe, GraduationCap, HelpCircle, IdCard, KeyRound, Landmark, Layers, LayoutGrid, Library, LifeBuoy, LineChart, Link2, ListChecks, Lock, Mail, MapPin, Megaphone, MessageSquare, MonitorCheck, MousePointerClick, NotebookPen, PenLine, PenSquare, Play, Receipt, Route, ScanLine, School, Search, Send, Settings, ShieldCheck, Sparkles, Table2, Target, Trophy, UserCheck, UserPlus, UserRound, Users, Utensils, Vote, Wallet, WifiOff, X,
} from "lucide-react";
import { Screen, PageHeader, EmptyState } from "../components/dashboard/DashboardKit";
import { GUIDES, GUIDE_BY_ID, CATEGORY_ORDER, guideMinutes } from "../guides/guides";
import { guideState, useGuideState, portalForRole } from "../guides/guideState";
import { navPlan, norm, guideCovers, startsOn } from "../guides/guideEngine";
import { HUBS_BY_PORTAL, tabTarget } from "../moduleHubs";
import useHubAccess from "../hooks/useHubAccess";
import useGuidesEnabled from "../guides/useGuidesEnabled";
import useInstitutionProfile from "../hooks/useInstitutionProfile";
import { profileAllowsTab } from "../utils/institutionProfile";

const ICONS = { Radio, Award, BarChart3, Bell, BookOpen, Building2, CalendarCheck, CalendarClock, CalendarDays, CalendarRange, ChefHat, ClipboardList, Compass, DoorOpen, FileSpreadsheet, Fingerprint, FileText, FolderDown, Globe, GraduationCap, HelpCircle, IdCard, KeyRound, Landmark, Layers, LayoutGrid, Library, LineChart, Link2, ListChecks, Lock, Mail, MapPin, Megaphone, MessageSquare, MonitorCheck, NotebookPen, PenLine, PenSquare, Receipt, Route, ScanLine, School, Search, Send, Settings, ShieldCheck, Sparkles, Table2, Target, Trophy, UserCheck, UserPlus, UserRound, Users, Utensils, Vote, Wallet, WifiOff };
const readUser = () => { try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; } };
const lc = (s) => String(s || "").toLowerCase().replace(/\/+$/, "");

function tabFor(portal, route) {
  for (const g of HUBS_BY_PORTAL[portal] || []) for (const h of g.hubs) {
    const t = h.tabs.find((x) => lc(tabTarget(x)) === lc(route));
    if (t) return t;
  }
  return null;
}

const stepLabel = (g, s) => {
  if (!s.go) return s.title;
  const p = navPlan(g.portal, s.go);
  return p ? `Open ${p.tab ? `${p.hub} › ${p.tab}` : p.hub}` : "Open the page";
};

export default function Guides() {
  const user = readUser();
  const portal = portalForRole(user?.role) || "admin";
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const fromRaw = params.get("from") || "";
  const from = /^\/(?!\/)/.test(fromRaw) ? fromRaw : ""; // an address inside Doravo only
  const running = useGuideState();
  const { canSee } = useHubAccess(portal);
  const switched = useGuidesEnabled(portal); // Finance can switch the guides off per school (update 12)
  const profile = useInstitutionProfile();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [open, setOpen] = useState(null);

  const mine = useMemo(() => GUIDES.filter((g) => {
    if (!switched.on || g.portal !== portal) return false;
    const tab = tabFor(portal, g.route);
    return !!tab && canSee(tab) && profileAllowsTab(tab, profile);
  }), [portal, canSee, profile, switched.on]);

  const start = (g, mode) => guideState.start(g.id, mode, g.portal);
  /* "For this page" (update 29): go straight back to the page the person came from when the guide
     can start there (also a page outside the menu, e.g. one examination or one course's gradebook) */
  const startHere = (g, mode) => { start(g, mode); if (startsOn(g, from)) navigate(from); };

  // ?play=<id>&mode=auto|guide starts a guide straight away (once)
  useEffect(() => {
    const id = params.get("play");
    if (!id || !switched.loaded) return; // wait until we know guides are on (and which ones this account has)
    const g = GUIDE_BY_ID[id];
    if (g && mine.some((m) => m.id === id)) start(g, params.get("mode") === "auto" ? "auto" : "guide");
    const next = new URLSearchParams(params); next.delete("play"); next.delete("mode");
    setParams(next, { replace: true });
  }, [params, mine, switched.loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!switched.on) {
    return (
      <Screen>
        <PageHeader title="Guides" Icon={LifeBuoy} />
        {switched.loaded
          ? <EmptyState Icon={LifeBuoy} title="Guides are switched off for your school" hint="The interactive guides are not switched on for your school. The Doravo Core user manual still explains every task step by step." />
          : <p role="status" style={{ color: "var(--text-muted)", fontSize: 14 }}>Loading…</p>}
      </Screen>
    );
  }

  const cats = ["All", ...(CATEGORY_ORDER[portal] || []).filter((c) => mine.some((g) => g.cat === c))];
  const words = norm(q).split(" ").filter(Boolean);
  const hay = (g) => norm([g.title, g.summary, g.cat, ...g.steps.map((s) => `${s.title || ""} ${s.body || ""}`)].join(" "));
  const shown = mine.filter((g) => (cat === "All" || g.cat === cat) && words.every((w) => hay(g).includes(w)));
  const here = from && !q && cat === "All" ? mine.filter((g) => guideCovers(g, from)) : [];
  const groups = (CATEGORY_ORDER[portal] || []).map((c) => [c, shown.filter((g) => g.cat === c)]).filter(([, l]) => l.length);

  const card = (g, keyPrefix = "") => {
    const Icon = ICONS[g.icon] || LifeBuoy;
    const isOpen = open === keyPrefix + g.id;
    const playing = running?.id === g.id;
    return (
      <article key={keyPrefix + g.id} className="gd-card">
        <div className="gd-card-top">
          <span className="gd-icon"><Icon size={18} strokeWidth={2} /></span>
          <div style={{ minWidth: 0 }}>
            <h3 className="gd-title">{g.title}</h3>
            <p className="gd-summary">{g.summary}</p>
          </div>
        </div>
        <div className="gd-meta">{g.steps.length} steps · about {guideMinutes(g)} min{playing ? " · playing now" : ""}</div>
        <div className="gd-buttons">
          <button type="button" className="gd-btn is-primary" onClick={() => (keyPrefix ? startHere : start)(g, "auto")}><Play size={15} /> Show me</button>
          <button type="button" className="gd-btn" onClick={() => (keyPrefix ? startHere : start)(g, "guide")}><MousePointerClick size={15} /> Guide me</button>
          <button type="button" className="gd-btn is-ghost" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : keyPrefix + g.id)}>
            Steps <ChevronDown size={15} style={{ transform: isOpen ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
          </button>
        </div>
        {isOpen && (
          <ol className="gd-steps">
            {g.steps.map((s, i) => <li key={i}>{stepLabel(g, s)}{s.final ? <span className="gd-you"> · you press it</span> : null}</li>)}
          </ol>
        )}
      </article>
    );
  };

  return (
    <Screen>
      <style>{CSS}</style>
      <PageHeader
        title="Guides"
        Icon={LifeBuoy}
        desc="Pick a task and Doravo shows you how on the real screens. Nothing is saved for you: every guide stops at the final button and leaves it to you."
      />

      <section className="gd-how" aria-label="How guides work">
        <div className="gd-how-demo" aria-hidden="true">
          <div className="gd-demo-bar"><i /><i /><i /></div>
          <div className="gd-demo-body">
            <div className="gd-demo-side"><b /><b className="is-on" /><b /><b /></div>
            <div className="gd-demo-main">
              <span className="gd-demo-line" style={{ width: "60%" }} />
              <span className="gd-demo-field"><span className="gd-demo-type">Jane Achieng</span></span>
              <span className="gd-demo-btn">Save</span>
            </div>
          </div>
          <svg className="gd-demo-pointer" width="18" height="21" viewBox="0 0 26 30"><path d="M3 2.5 L3 24 L8.6 18.8 L12.4 27.4 L16.4 25.6 L12.7 17.2 L20.4 17.2 Z" fill="#1C1917" stroke="#fff" strokeWidth="2" strokeLinejoin="round" /></svg>
          <span className="gd-demo-ring" />
        </div>
        <div className="gd-how-text">
          <div className="gd-mode"><span className="gd-mode-icon"><Play size={15} /></span><div><b>Show me</b><p>Sit back: Doravo opens the page, moves the pointer, presses the safe buttons and types examples.</p></div></div>
          <div className="gd-mode"><span className="gd-mode-icon"><MousePointerClick size={15} /></span><div><b>Guide me</b><p>Do it yourself: Doravo points at each thing and moves on when you have done it.</p></div></div>
          <div className="gd-mode"><span className="gd-mode-icon"><Sparkles size={15} /></span><div><b>Any time</b><p>Press <b>Guides</b> at the top of any page. Esc or the close button stops a guide.</p></div></div>
        </div>
      </section>

      <div className="gd-tools">
        <label className="dc-input-wrap gd-search">
          <Search size={16} />
          <input className="dc-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="What do you want to do? e.g. password, marks, fees" aria-label="Search guides" />
        </label>
        <div className="gd-cats" role="tablist" aria-label="Guide groups">
          {cats.map((c) => (
            <button key={c} type="button" role="tab" aria-selected={cat === c} className={`gd-cat${cat === c ? " is-on" : ""}`} onClick={() => setCat(c)}>{c}</button>
          ))}
        </div>
      </div>

      {here.length > 0 && (
        <section className="gd-group">
          <div className="gd-group-head">
            <h2 className="gd-group-title">For the page you were on</h2>
            <button type="button" className="gd-btn is-ghost" onClick={() => { const n = new URLSearchParams(params); n.delete("from"); setParams(n, { replace: true }); }}><X size={14} /> Hide</button>
          </div>
          <div className="gd-grid">{here.map((g) => card(g, "here-"))}</div>
        </section>
      )}

      {groups.map(([c, l]) => (
        <section key={c} className="gd-group">
          <h2 className="gd-group-title">{c}</h2>
          <div className="gd-grid">{l.map((g) => card(g))}</div>
        </section>
      ))}

      {shown.length === 0 && (
        <EmptyState Icon={Search} title="No guide matches that" hint="Try another word, or choose All. The printed user manual covers everything in detail." />
      )}
    </Screen>
  );
}

const CSS = `
.gd-how { display: grid; grid-template-columns: minmax(220px, 300px) 1fr; gap: 22px; align-items: center; padding: 18px; margin-top: 4px;
  border: 1px solid var(--border); border-radius: var(--radius, 14px); background: var(--card); }
.gd-how-text { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; }
.gd-mode { display: flex; gap: 10px; align-items: flex-start; }
.gd-mode b { font-size: 14px; }
.gd-mode p { margin: 3px 0 0; font-size: 13px; line-height: 1.5; color: var(--text-secondary); }
.gd-mode-icon { flex: none; width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; background: var(--primary-tint); color: var(--primary); }
/* the little moving picture: pointer -> menu -> field (typing) -> Save */
.gd-how-demo { position: relative; height: 150px; border-radius: 12px; border: 1px solid var(--border); background: var(--bg); overflow: hidden; }
.gd-demo-bar { height: 18px; display: flex; gap: 5px; align-items: center; padding: 0 8px; border-bottom: 1px solid var(--border); background: var(--card); }
.gd-demo-bar i { width: 7px; height: 7px; border-radius: 50%; background: var(--track); }
.gd-demo-body { display: flex; height: calc(100% - 19px); }
.gd-demo-side { width: 62px; padding: 10px 8px; display: grid; gap: 8px; align-content: start; border-right: 1px solid var(--border); background: var(--card); }
.gd-demo-side b { height: 8px; border-radius: 4px; background: var(--track); }
.gd-demo-side b.is-on { background: var(--primary-tint); }
.gd-demo-main { flex: 1; padding: 14px; display: grid; gap: 10px; align-content: start; }
.gd-demo-line { height: 9px; border-radius: 5px; background: var(--track); }
.gd-demo-field { height: 24px; border-radius: 6px; border: 1px solid var(--border-strong); background: var(--card); display: flex; align-items: center; padding: 0 8px; overflow: hidden; }
.gd-demo-type { font-size: 11px; color: var(--text); white-space: nowrap; overflow: hidden; width: 0; animation: gd-type 7s steps(12) infinite; }
.gd-demo-btn { justify-self: start; font-size: 11px; font-weight: 600; color: #fff; background: var(--primary); border-radius: 6px; padding: 5px 12px; animation: gd-press 7s infinite; }
.gd-demo-pointer { position: absolute; left: 0; top: 0; filter: drop-shadow(0 1px 2px rgba(0,0,0,.3)); animation: gd-move 7s cubic-bezier(.22,1,.36,1) infinite; }
.gd-demo-ring { position: absolute; left: 0; top: 0; border: 2px solid var(--primary); border-radius: 8px; animation: gd-ring 7s cubic-bezier(.22,1,.36,1) infinite; pointer-events: none; }
@keyframes gd-move {
  0%, 6% { transform: translate(150px, 120px); }
  16%, 28% { transform: translate(30px, 52px); }
  40%, 66% { transform: translate(110px, 72px); }
  76%, 92% { transform: translate(98px, 104px); }
  100% { transform: translate(150px, 120px); } }
@keyframes gd-ring {
  0%, 10% { opacity: 0; transform: translate(4px, 40px); width: 56px; height: 16px; }
  16%, 28% { opacity: 1; transform: translate(4px, 40px); width: 56px; height: 16px; }
  40%, 66% { opacity: 1; transform: translate(73px, 60px); width: calc(100% - 92px); height: 30px; }
  76%, 92% { opacity: 1; transform: translate(73px, 95px); width: 54px; height: 28px; }
  100% { opacity: 0; transform: translate(73px, 95px); width: 54px; height: 28px; } }
@keyframes gd-type { 0%, 44% { width: 0; } 62%, 100% { width: 82px; } }
@keyframes gd-press { 0%, 82% { transform: none; } 85% { transform: scale(.92); } 89%, 100% { transform: none; } }
.gd-tools { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin: 18px 0 4px; }
.gd-search { flex: 1 1 320px; }
.gd-cats { display: flex; gap: 6px; flex-wrap: wrap; }
.gd-cat { height: 32px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--card); color: var(--text-secondary); font: 500 13px/1 inherit; font-family: inherit; cursor: pointer; }
.gd-cat:hover { border-color: var(--border-strong); }
.gd-cat.is-on { background: var(--primary-tint); color: var(--primary); border-color: transparent; }
.gd-group { margin-top: 22px; }
.gd-group-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.gd-group-title { margin: 0 0 10px; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: .4px; color: var(--text-muted); }
.gd-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 12px; }
.gd-card { display: flex; flex-direction: column; gap: 10px; padding: 16px; border: 1px solid var(--border); border-radius: var(--radius, 14px); background: var(--card);
  transition: border-color .15s ease, box-shadow .15s ease, transform .15s ease; }
.gd-card:hover { border-color: var(--border-strong); box-shadow: var(--shadow); transform: translateY(-1px); }
.gd-card-top { display: flex; gap: 12px; align-items: flex-start; }
.gd-icon { flex: none; width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; background: var(--primary-tint); color: var(--primary); }
.gd-title { margin: 0; font-size: 15px; font-weight: 600; color: var(--text); }
.gd-summary { margin: 3px 0 0; font-size: 13px; line-height: 1.5; color: var(--text-secondary); }
.gd-meta { font-size: 12px; color: var(--text-muted); }
.gd-buttons { display: flex; gap: 8px; flex-wrap: wrap; margin-top: auto; }
.gd-btn { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 12px; border-radius: 9px; border: 1px solid var(--border); background: var(--card);
  color: var(--text); font: 500 13px/1 inherit; font-family: inherit; cursor: pointer; transition: background-color .15s ease, border-color .15s ease; }
.gd-btn:hover { background: var(--hover); border-color: var(--border-strong); }
.gd-btn:focus-visible, .gd-cat:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.gd-btn.is-primary { background: var(--primary); border-color: var(--primary); color: #fff; }
.gd-btn.is-primary:hover { background: var(--primary-dark); }
.gd-btn.is-ghost { border-color: transparent; background: transparent; color: var(--text-secondary); }
.gd-btn.is-ghost:hover { background: var(--hover); }
.gd-steps { margin: 2px 0 0; padding-left: 20px; font-size: 13px; line-height: 1.7; color: var(--text-secondary); }
.gd-you { color: var(--text-muted); }
@media (max-width: 760px) { .gd-how { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .gd-demo-pointer, .gd-demo-ring, .gd-demo-type, .gd-demo-btn { animation: none; } .gd-demo-type { width: auto; } }
`;
