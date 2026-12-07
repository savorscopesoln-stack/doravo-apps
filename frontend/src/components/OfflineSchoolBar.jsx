import React, { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { WifiOff, Send, GitCompare, Ban } from "lucide-react";
import { offlineSchool, syncOfflineSchool } from "../api";
import { makeOfflineCopy, copyDue } from "../utils/offlineCopy";
import { SYNC_EVERY_MS } from "../utils/offlineSchool";

/* =========================================================
   OFFLINE COMPUTER LINE (update 10) — utils/offlineSchool.js
   One line under the NavBar, in the page flow (never a popup), only on a
   computer the admin approved and only for staff signed in on it:
     no internet       working from this computer's copy
     changes waiting   N changes will be sent when the internet is back
     clashes           N changes are waiting for the admin to choose
     cut off           the admin revoked this computer; its copy was deleted
   It also sends the waiting changes whenever the internet is back (and every
   2 minutes while online), and refreshes the person's copy twice a day.
========================================================= */
const CSS = `
.osb { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 16px; font-size: 13px; line-height: 1.4; color: var(--text-secondary); background: var(--info-tint, color-mix(in srgb, #2563eb 9%, var(--bg, #fff))); border-bottom: 1px solid var(--border, #e7e2dc); }
.osb[data-tone="warning"] { background: var(--warning-tint, color-mix(in srgb, orange 12%, var(--bg, #fff))); }
.osb strong { color: var(--text); font-weight: 600; }
.osb a { margin-left: auto; color: var(--primary, #8B1E2D); font-weight: 600; text-decoration: none; }
.osb a:hover { text-decoration: underline; }
`;
const readUser = () => { try { return localStorage.getItem("token") ? JSON.parse(localStorage.getItem("user") || "null") : null; } catch { return null; } };
const isOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;

export default function OfflineSchoolBar() {
  const { pathname } = useLocation();
  const [offline, setOffline] = useState(!isOnline());
  const [counts, setCounts] = useState({ waiting: 0, clash: 0 });
  const [revoked, setRevoked] = useState(false);
  const user = readUser();
  const active = offlineSchool.activeFor(user);

  const recount = useCallback(async () => {
    const ops = await offlineSchool.listOps();
    setCounts({ waiting: ops.filter((o) => o.status === "waiting" || o.status === "needs-sign-in").length, clash: ops.filter((o) => o.status === "clash").length });
  }, []);

  const run = useCallback(async () => {
    if (!isOnline() || !offlineSchool.readComputer() || !readUser()) return;
    const r = await syncOfflineSchool();
    if (r?.reason === "revoked") setRevoked(true);
    else if (copyDue() && offlineSchool.activeFor(readUser())) makeOfflineCopy();
    recount();
  }, [recount]);

  useEffect(() => {
    if (!offlineSchool.readComputer()) return undefined;
    Promise.resolve().then(() => { recount(); run(); });
    const goOff = () => setOffline(true);
    const goOn = () => { setOffline(false); run(); };
    const changed = (e) => { if (e.detail?.revoked) setRevoked(true); recount(); };
    const every = setInterval(run, SYNC_EVERY_MS);
    window.addEventListener("offline", goOff);
    window.addEventListener("online", goOn);
    window.addEventListener("doravo:offline-queued", recount);
    window.addEventListener("doravo:offline-school", changed);
    return () => {
      clearInterval(every);
      window.removeEventListener("offline", goOff); window.removeEventListener("online", goOn);
      window.removeEventListener("doravo:offline-queued", recount); window.removeEventListener("doravo:offline-school", changed);
    };
  }, [recount, run]);

  // A new sign-in on this computer may let changes waiting for that person go out.
  const uid = user?.id;
  useEffect(() => { if (uid) Promise.resolve().then(run); }, [uid, run]);

  if (revoked) {
    return (
      <div className="osb" data-tone="warning" role="status"><style>{CSS}</style>
        <Ban size={15} aria-hidden="true" />
        <span><strong>This computer was cut off by the admin.</strong> Its offline copy was deleted. It works online as usual.</span>
      </div>
    );
  }
  if (!active || pathname.startsWith("/take-assessment")) return null;

  if (offline) {
    return (
      <div className="osb" data-tone="warning" role="status" aria-live="polite"><style>{CSS}</style>
        <WifiOff size={15} aria-hidden="true" />
        <span><strong>No internet.</strong> This computer is working from its offline copy. Changes are kept here and sent when the internet is back{counts.waiting ? ` (${counts.waiting} waiting)` : ""}. M-Pesa and card payments need the internet.</span>
        <Link to="/offline-school">Offline mode</Link>
      </div>
    );
  }
  if (counts.waiting || counts.clash) {
    return (
      <div className="osb" role="status" aria-live="polite"><style>{CSS}</style>
        {counts.clash ? <GitCompare size={15} aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
        <span>
          {counts.waiting ? <><strong>{counts.waiting} change{counts.waiting === 1 ? "" : "s"}</strong> made offline {counts.waiting === 1 ? "is" : "are"} waiting to be sent. </> : null}
          {counts.clash ? <><strong>{counts.clash}</strong> {counts.clash === 1 ? "is" : "are"} waiting for the admin to choose a version (clash).</> : null}
        </span>
        <Link to="/offline-school">Offline mode</Link>
      </div>
    );
  }
  return null;
}
