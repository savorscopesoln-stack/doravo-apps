import React from "react";
import { useLocation } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { appReinstallNotice } from "../utils/appUpdate";
import { readExamMode, examModeActive } from "../utils/examMode";

/* =========================================================
   OLD APP LINE (update 30)
   The Doravo Core apps update themselves from version 1.2.0. People still on 1.0.0 or 1.1.0 see
   one line under the NavBar asking them to install the new version once. It has no close button:
   app updates are not optional. Not shown during exams or on report links.
========================================================= */
const CSS = `
.aub { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 10px 16px; background: color-mix(in srgb, var(--primary, #8B1E2D) 8%, var(--card, #fff)); border-bottom: 1px solid var(--border, #e7e2dc); color: var(--text, #1f1a17); font-size: 13.5px; line-height: 1.45; }
.aub-ico { flex: none; width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; background: var(--primary, #8B1E2D); color: #fff; }
.aub-body { flex: 1 1 260px; min-width: 0; }
.aub-title { margin: 0; font-weight: 650; }
.aub-sub { margin: 2px 0 0; color: var(--text-secondary, #5b524c); }
.aub-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-left: auto; }
.aub-btn { display: inline-flex; align-items: center; min-height: 36px; padding: 7px 14px; border-radius: 9px; font-weight: 600; text-decoration: none; border: 1px solid var(--border, #e7e2dc); color: var(--text, #1f1a17); background: var(--card, #fff); }
.aub-btn:first-child { background: var(--primary, #8B1E2D); border-color: transparent; color: #fff; }
@media (max-width: 520px) { .aub-actions { width: 100%; margin-left: 46px; } }
`;
const QUIET = /^\/(take-assessment|offline-exams|invigilator|exam-room|seb|r\/|t\/)/i;

export default function AppUpdateBanner() {
  const { pathname } = useLocation();
  if (typeof navigator === "undefined") return null;
  const notice = appReinstallNotice(navigator.userAgent);
  if (!notice || QUIET.test(pathname) || examModeActive(readExamMode())) return null;
  return (
    <section className="aub" aria-label="Update the Doravo app">
      <style>{CSS}</style>
      <span className="aub-ico" aria-hidden="true"><RefreshCw size={17} /></span>
      <div className="aub-body">
        <p className="aub-title">Install the new Doravo app ({notice.latest}) once</p>
        <p className="aub-sub">
          This app ({notice.version}) cannot update itself. Install the new version over it: you stay signed in and nothing is lost.
          After that, the app keeps itself up to date.
        </p>
      </div>
      <div className="aub-actions">
        {notice.links.map((l) => <a key={l.href} className="aub-btn" href={l.href} rel="noopener">{l.label}</a>)}
      </div>
    </section>
  );
}
