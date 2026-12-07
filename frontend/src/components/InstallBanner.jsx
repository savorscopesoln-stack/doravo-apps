import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Smartphone, Download, X, Share, SquarePlus, EllipsisVertical, ExternalLink, Check } from "lucide-react";
import {
  canPromptInstall, promptInstall, onInstallChange, wasInstalled,
  installBannerState, BANNER_HIDE_KEY, BANNER_HIDE_DAYS,
} from "../utils/pwaInstall";
import { isStandalone, isLongSessionUser } from "../utils/appSession";
import { saveAppFilesForOffline } from "../utils/lmsOfflineShell";
import { readExamMode, examModeActive } from "../utils/examMode";

/* =========================================================
   INSTALL BANNER (update 9; one "Install now" button since update 10)
   One line in the page flow, directly under the NavBar (never a popup,
   UI rule §2). Shown on phones on the landing and sign-in pages and on
   every student / teacher page, until the app is installed or "Not now"
   (hidden for BANNER_HIDE_DAYS). Every platform has the same button:
     Android Chrome / Edge / Samsung: "Install now" opens the phone's own
       install box (one tap). Before the browser offers that box, the tap
       shows the two menu steps right under the button.
     iPhone / iPad: Safari lets no website install itself, so the tap shows
       Share -> Add to Home Screen right under the button.
     WhatsApp / Facebook viewer: the tap shows "open in your browser" first.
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
.ibn-btn { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 7px 14px; border-radius: 9px; font: inherit; font-weight: 600; cursor: pointer; border: 1px solid transparent; }
.ibn-primary { background: var(--primary, #8B1E2D); color: #fff; }
.ibn-ghost { background: transparent; color: var(--text-secondary, #5b524c); border-color: var(--border, #e7e2dc); }
.ibn-close { width: 36px; justify-content: center; padding: 0; }
.ibn-how { flex: 1 1 100%; margin: 0 0 0 48px; padding: 10px 12px; border: 1px solid var(--border, #e7e2dc); border-radius: 10px; background: var(--hover, #faf7f4); }
.ibn-how-title { margin: 0; font-weight: 600; }
.ibn-how .ibn-steps { margin-top: 6px; }
.ibn-ok { color: var(--success, #15803d); }
@media (max-width: 520px) { .ibn { padding: 10px 14px; gap: 10px; } .ibn-actions { width: 100%; margin-left: 46px; } .ibn-how { margin-left: 0; } }
`;

const readHidden = () => { try { return Number(localStorage.getItem(BANNER_HIDE_KEY) || 0); } catch { return 0; } };
const readUser = () => { try { return localStorage.getItem("token") ? JSON.parse(localStorage.getItem("user") || "null") : null; } catch { return null; } };
const online = () => typeof navigator === "undefined" || navigator.onLine !== false;

const K = ({ children }) => <span className="ibn-k">{children}</span>;
const STEPS = {
  "ios-safari": [
    <>Tap <K><Share size={13} aria-hidden="true" />Share</K> at the bottom of Safari (on iPad: at the top).</>,
    <>Scroll down, tap <K><SquarePlus size={13} aria-hidden="true" />Add to Home Screen</K>, then <b>Add</b>.</>,
  ],
  "ios-other": [
    <>Tap <K><Share size={13} aria-hidden="true" />Share</K> in the address bar or the browser menu.</>,
    <>Tap <K><SquarePlus size={13} aria-hidden="true" />Add to Home Screen</K>, then <b>Add</b>. Not there? Open this page in Safari and do the same.</>,
  ],
  android: [
    <>Tap the browser menu <K><EllipsisVertical size={13} aria-label="three dots" /></K> at the top right.</>,
    <>Tap <b>Install app</b> or <b>Add to Home screen</b>, then <b>Install</b>.</>,
  ],
  "in-app": [
    <>This page is open inside another app (WhatsApp, Facebook…), which can't install apps.</>,
    <>Tap the menu <K><EllipsisVertical size={13} aria-label="three dots" /></K> and choose <K><ExternalLink size={13} aria-hidden="true" />Open in browser</K>, then install from there.</>,
  ],
  desktop: [],
};

const HOW_TITLE = {
  "ios-safari": "Safari installs it in two taps:",
  "ios-other": "Two taps:",
  android: "Your browser has not offered its install box yet. Two taps:",
  "in-app": "First open this page in your browser:",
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
  const [, force] = useState(0);
  const [hiddenUntil, setHiddenUntil] = useState(readHidden);
  const [done, setDone] = useState("");
  const [open, setOpen] = useState(false); // the steps under "Install now" (platforms whose browser has no install box)

  useEffect(() => onInstallChange(() => force((n) => n + 1)), []);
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
    ua: navigator.userAgent || "", touchPoints: navigator.maxTouchPoints || 0, standalone: isStandalone(),
    path: pathname, user, longSession: !!user && isLongSessionUser(user), canPrompt: canPromptInstall(), hiddenUntil,
  });
  if (!state && !done) return null;
  if (examModeActive(readExamMode())) return null; // exam mode: nothing but the exam (and the staff sign-in)

  const notNow = () => {
    const until = Date.now() + BANNER_HIDE_DAYS * 864e5;
    try { localStorage.setItem(BANNER_HIDE_KEY, String(until)); } catch { /* ignore */ }
    setHiddenUntil(until); setDone("");
  };
  const install = async () => {
    if (canPromptInstall()) {
      const r = await promptInstall();
      if (r === "accepted" || wasInstalled()) { setDone("Installed. From now on, open Doravo from your home screen."); return; }
      if (r === "dismissed") return; // they closed the phone's box: leave the button for later
    }
    setOpen(true); // no install box on this browser (yet): the two steps appear under the button
  };

  if (done) {
    return (
      <div className="ibn" role="status" aria-live="polite">
        <style>{CSS}</style>
        <span className="ibn-ico ibn-ok" aria-hidden="true"><Check size={18} /></span>
        <div className="ibn-body"><p className="ibn-title">{done}</p></div>
        <div className="ibn-actions"><button type="button" className="ibn-btn ibn-ghost ibn-close" aria-label="Close" onClick={notNow}><X size={16} /></button></div>
      </div>
    );
  }

  const steps = STEPS[state.platform] || [];
  const showSteps = open && steps.length > 0;
  return (
    <section className="ibn" aria-label="Install the Doravo app" ref={boxRef}>
      <style>{CSS}</style>
      <span className="ibn-ico" aria-hidden="true"><Smartphone size={18} strokeWidth={2} /></span>
      <div className="ibn-body">
        <p className="ibn-title">Install the Doravo app on this phone</p>
        <p className="ibn-sub">{user ? "Timetable, notifications, results, fees and leave on your home screen, also with no internet. No app store needed." : "Opens from your home screen, also with no internet. No app store needed."}</p>
      </div>
      <div className="ibn-actions">
        <button type="button" className="ibn-btn ibn-primary" onClick={install} aria-expanded={state.mode === "steps" ? showSteps : undefined} aria-controls={state.mode === "steps" ? "ibn-steps" : undefined}>
          <Download size={16} aria-hidden="true" />Install now
        </button>
        <button type="button" className="ibn-btn ibn-ghost" onClick={notNow}>Not now</button>
      </div>
      {showSteps && (
        <div className="ibn-how" id="ibn-steps">
          <p className="ibn-how-title">{HOW_TITLE[state.platform] || "Two taps:"}</p>
          <ol className="ibn-steps" aria-label="How to install">
            {steps.map((s, i) => <li key={i}><span className="ibn-n" aria-hidden="true">{i + 1}</span><span>{s}</span></li>)}
          </ol>
        </div>
      )}
    </section>
  );
}
