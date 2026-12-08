import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Smartphone, Monitor, Download, ChevronDown } from "lucide-react";
import { installBannerState, INSTALL_STEPS, BANNER_HIDE_KEY, BANNER_HIDE_DAYS } from "../utils/pwaInstall";
import { isLongSessionUser } from "../utils/appSession";
import { saveAppFilesForOffline } from "../utils/lmsOfflineShell";
import { readExamMode, examModeActive } from "../utils/examMode";
import { APP_RELEASES } from "../config/landingContent";

/* =========================================================
   APP BANNER (update 9; update 36: the real apps, no "install this page")
   One line in the page flow, directly under the NavBar (never a popup,
   UI rule §2), on the landing and sign-in pages and on every student /
   teacher page, until "Not now" (hidden for BANNER_HIDE_DAYS):
     Android phone      "Download for Android"  -> Doravo-Core.apk
     Windows computer   "Download for Windows"  -> Doravo-Core-Setup.exe
   both from GitHub Releases (savorscopesoln-stack/doravo-apps), the same files
   as the landing page's Download the apps section. "How to install" opens the
   two steps under the button. iPhone, iPad, Mac and Linux get no line, and
   the Doravo apps themselves never show it.
   The browser's "install this site as an app" offer is no longer used.
   It also asks the app-file cache (public/lms-sw.js) to save every screen
   for offline use whenever a student or teacher is signed in.
========================================================= */
const CSS = `
.ibn { display: flex; align-items: flex-start; gap: 12px; flex-wrap: wrap; padding: 12px 16px; background: var(--card, #fff); border-bottom: 1px solid var(--border, #e7e2dc); color: var(--text, #1f1a17); font-size: 13.5px; line-height: 1.45; }
.ibn-ico { flex: none; width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; background: var(--primary-tint, color-mix(in srgb, #8B1E2D 10%, #fff)); color: var(--primary, #8B1E2D); }
.ibn-body { flex: 1 1 240px; min-width: 0; }
.ibn-title { margin: 0; font-size: 14px; font-weight: 650; }
.ibn-sub { margin: 2px 0 0; color: var(--text-secondary, #5b524c); }
.ibn-steps { margin: 6px 0 0; padding: 0; list-style: none; display: grid; gap: 4px; }
.ibn-steps li { display: flex; align-items: flex-start; gap: 8px; }
.ibn-n { flex: none; width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; font-size: 11px; font-weight: 700; border: 1px solid var(--border, #e7e2dc); color: var(--text-secondary, #5b524c); margin-top: 1px; }
.ibn-k { display: inline-flex; align-items: center; gap: 3px; padding: 0 5px; border: 1px solid var(--border, #e7e2dc); border-radius: 6px; font-weight: 600; white-space: nowrap; vertical-align: -3px; }
.ibn-actions { display: flex; align-items: center; gap: 8px; flex: none; margin-left: auto; }
.ibn-btn { text-decoration: none; display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 7px 14px; border-radius: 9px; font: inherit; font-weight: 600; cursor: pointer; border: 1px solid transparent; }
.ibn-primary { background: var(--primary, #8B1E2D); color: #fff; }
.ibn-ghost { background: transparent; color: var(--text-secondary, #5b524c); border-color: var(--border, #e7e2dc); }
.ibn-close { width: 36px; justify-content: center; padding: 0; }
.ibn-how { flex: 1 1 100%; margin: 0 0 0 48px; padding: 10px 12px; border: 1px solid var(--border, #e7e2dc); border-radius: 10px; background: var(--hover, #faf7f4); }
.ibn-how-title { margin: 0; font-weight: 600; }
.ibn-how .ibn-steps { margin-top: 6px; }
.ibn-ok { color: var(--success, #15803d); }
@media (max-width: 520px) { .ibn { padding: 10px 14px; gap: 10px; } .ibn-actions { width: 100%; margin-left: 0; flex-wrap: wrap; } .ibn-actions .ibn-primary { flex: 1 1 100%; justify-content: center; } .ibn-actions .ibn-ghost { flex: 1 1 0; justify-content: center; } .ibn-how { margin-left: 0; } }
`;

const readHidden = () => { try { return Number(localStorage.getItem(BANNER_HIDE_KEY) || 0); } catch { return 0; } };
const readUser = () => { try { return localStorage.getItem("token") ? JSON.parse(localStorage.getItem("user") || "null") : null; } catch { return null; } };
const online = () => typeof navigator === "undefined" || navigator.onLine !== false;

const APP = {
  android: { Icon: Smartphone, title: "Get the Doravo Core app for Android", file: "Doravo-Core.apk", button: "Download for Android",
    sub: (u) => (u ? "Timetable, notifications, results, fees and leave in one tap, also with no internet. About 0.2 MB." : "Opens straight into your school's Doravo, also with no internet. About 0.2 MB.") },
  windows: { Icon: Monitor, title: "Get Doravo Core for Windows", file: "Doravo-Core-Setup.exe", button: "Download for Windows",
    sub: () => "Its own window in the Start menu and on the desktop, and it updates itself. 64-bit Windows 10 or 11." },
};

/* Update 31: when may this tab save the app files for offline (see the effect in InstallBanner)? */
const APP_FILES_TRY = "dv:app-files-try";
function appFilesDue(now = Date.now()) {
  try {
    const c = navigator.connection;
    if (c && (c.saveData || /(^|-)2g$/.test(String(c.effectiveType || "")))) return false;
  } catch { /* unknown connection: go on */ }
  try {
    const v = JSON.parse(sessionStorage.getItem(APP_FILES_TRY) || "null");
    if (v && v.ok) return false;
    if (v && now - Number(v.at || 0) < 10 * 60 * 1000) return false;
  } catch { /* ignore */ }
  return true;
}
function markAppFilesTry(ok = false) {
  try { sessionStorage.setItem(APP_FILES_TRY, JSON.stringify({ at: Date.now(), ok })); } catch { /* ignore */ }
}

export default function InstallBanner() {
  const { pathname } = useLocation();
  const [hiddenUntil, setHiddenUntil] = useState(readHidden);
  const [open, setOpen] = useState(false); // the two install steps under the button
  const boxRef = useRef(null);
  // The sign-in box focuses the username field, which scrolls the page past this line on a phone. Bring the
  // banner back into view once (only when the page moved by about the banner's own height, never mid-typing).
  useEffect(() => {
    const t = setTimeout(() => {
      const el = boxRef.current;
      if (!el || typeof window === "undefined") return;
      const y = window.scrollY || 0;
      if (y > 0 && y <= el.offsetHeight + 8) window.scrollTo(0, 0);
    }, 400);
    return () => clearTimeout(t);
  }, [pathname]);

  // Signed-in student / teacher, online: make sure every screen of this release is saved for offline use.
  // Update 31 (lag): never while a page is opening. It waits until the phone is idle, skips data-saver / 2G, and runs
  // once per tab (a failed try waits 10 minutes) instead of on every screen.
  useEffect(() => {
    if (!(readUser() && isLongSessionUser() && online()) || !appFilesDue()) return undefined;
    let id = null;
    const go = () => { markAppFilesTry(); saveAppFilesForOffline().then((r) => { if (r && r.ok) markAppFilesTry(true); }); };
    const t = setTimeout(() => {
      if ("requestIdleCallback" in window) id = window.requestIdleCallback(go, { timeout: 15000 }); else go();
    }, 6000);
    return () => { clearTimeout(t); if (id != null && "cancelIdleCallback" in window) window.cancelIdleCallback(id); };
  }, [pathname]);

  if (typeof navigator === "undefined") return null;
  const user = readUser();
  const state = installBannerState({
    ua: navigator.userAgent || "", touchPoints: navigator.maxTouchPoints || 0,
    path: pathname, user, longSession: !!user && isLongSessionUser(user), hiddenUntil,
  });
  if (!state) return null;
  if (examModeActive(readExamMode())) return null; // exam mode: nothing but the exam (and the staff sign-in)

  const notNow = () => {
    const until = Date.now() + BANNER_HIDE_DAYS * 864e5;
    try { localStorage.setItem(BANNER_HIDE_KEY, String(until)); } catch { /* ignore */ }
    setHiddenUntil(until);
  };
  const app = APP[state.platform];
  const steps = state.inAppViewer ? [...INSTALL_STEPS["in-app"], ...INSTALL_STEPS.android] : INSTALL_STEPS[state.platform];
  return (
    <section className="ibn" aria-label={app.title} ref={boxRef} data-testid="app-banner">
      <style>{CSS}</style>
      <span className="ibn-ico" aria-hidden="true"><app.Icon size={18} strokeWidth={2} /></span>
      <div className="ibn-body">
        <p className="ibn-title">{app.title}</p>
        <p className="ibn-sub">{app.sub(user)}</p>
      </div>
      <div className="ibn-actions">
        <a className="ibn-btn ibn-primary" href={`${APP_RELEASES}/${app.file}`} rel="noopener">
          <Download size={16} aria-hidden="true" />{app.button}
        </a>
        <button type="button" className="ibn-btn ibn-ghost" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="ibn-steps">
          How to install<ChevronDown size={14} aria-hidden="true" style={{ transform: open ? "rotate(180deg)" : "none" }} />
        </button>
        <button type="button" className="ibn-btn ibn-ghost" onClick={notNow}>Not now</button>
      </div>
      {open && (
        <div className="ibn-how" id="ibn-steps">
          <ol className="ibn-steps" aria-label="How to install">
            {steps.map((t, i) => <li key={i}><span className="ibn-n" aria-hidden="true">{i + 1}</span><span>{t}</span></li>)}
          </ol>
        </div>
      )}
    </section>
  );
}
