import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { Clock, Lock, LogOut } from "lucide-react";
import API from "../api";
import { clearSignedInData } from "../utils/deviceKeep";

/* Trial-period countdown for the institution's own staff.

   Doravo Finance sets the trial (Finance dashboard -> Trial Period); this only
   reads it (GET /api/tenant/license) and counts down to its end. It sits as a
   small fixed pill at the top centre so it never shifts any page layout, and is
   hidden for students (exam takers should not be distracted), finance accounts
   (they manage trials, they aren't on one) and signed-out visitors.

   When the trial has ENDED the whole screen is greyed out and made inert, with
   a message and a sign-out button, for everyone except Finance and the master
   admin. An exam already in progress (/take-assessment/...) is left alone so a
   student never loses a paper when the trial ends mid-exam. The server enforces
   the same thing for staff (middleware/authMiddleware.js, trialGate), so
   greying out is not the only protection.

   The countdown ticks from the server's own clock: the offset between the
   server's time and this device's clock is measured when the license loads, so
   a wrong device clock cannot make the trial look longer or shorter.

   Redesign (logic, timings, roles and the lock are unchanged):
     • Pill: the dashboard's chip look — clock icon, the theme's info / warning /
       danger tints (with fallbacks, so it also works before the kit CSS
       loads, in light and dark mode), a 1px outline, tabular figures, and
       units in a lighter weight ("12d 04h 31m 09s"). Under 3 days it turns
       amber; it stays below the NavBar (UI_RULES §3) and still does not take
       layout space or block clicks around it.
     • Trial-ended notice: now an opaque full-screen page (UI_RULES §2) instead
       of a dimmed popup over the greyed app — so it no longer needs the ALLOW
       exception. The dashboard's centred status card sits on it: lock icon,
       plain title and message, and a "Sign out" button that gets focus, so a
       keyboard user can leave straight away. #root is still greyed + inert.
   Exports (unchanged): default TrialBanner, named splitRemaining(ms). */

const REFRESH_MS = 5 * 60 * 1000;
const NO_COUNTDOWN_ROLES = new Set(["student", "finance"]); // they don't see the pill
const LOCK_EXEMPT_ROLES = new Set(["finance"]);

const readUser = () => {
  try { return JSON.parse(localStorage.getItem("user") || "{}"); } catch { return {}; }
};

const pad = (n) => String(n).padStart(2, "0");

export function splitRemaining(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

/* The trial-ended screen is an OPAQUE full-screen page (UI_RULES §2) — no dimmed backdrop. */
const LOCK_PAGE = {
  position: "fixed", inset: 0, zIndex: 3000, overflowY: "auto",
  display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
  background: "var(--bg, #F7F7F5)",
  fontFamily: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif",
};

const CSS = `
.trb-wrap { position: fixed; top: calc(var(--navbar-h, 0px) + 8px); left: 0; right: 0; z-index: 2000; display: flex; justify-content: center; padding: 0 8px; pointer-events: none; }
.trb-pill { --trb-tint: var(--info-tint, #EFF6FF); pointer-events: auto; display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: center;
  padding: 5px 12px 5px 10px; border-radius: 999px; font: 500 12.5px/1.4 Inter, system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--info, #1D4ED8); background: var(--card, #fff); box-shadow: 0 2px 8px #1018281a; position: relative; isolation: isolate;
  border: 1px solid color-mix(in srgb, var(--info, #1D4ED8) 30%, transparent); }
.trb-pill[data-tone="warning"] { --trb-tint: var(--warning-tint, #FFFBEB); color: var(--warning, #92400E); border-color: color-mix(in srgb, var(--warning, #B45309) 35%, transparent); }
.trb-pill[data-tone="danger"] { --trb-tint: var(--destructive-tint, #FEF2F2); color: var(--destructive, #B91C1C); border-color: color-mix(in srgb, var(--destructive, #B91C1C) 35%, transparent); }
/* opaque tint: the card colour underneath, the (possibly translucent) tone tint on top */
.trb-pill::before { content: ""; position: absolute; top: 0; left: 0; right: 0; bottom: 0; border-radius: inherit; background: var(--trb-tint); z-index: -1; }
.trb-pill svg { flex-shrink: 0; }
.trb-label { color: var(--text-secondary, #475569); }
.trb-time { font-variant-numeric: tabular-nums; font-weight: 700; letter-spacing: .01em; }
.trb-time small { font-size: 11px; font-weight: 500; opacity: .75; margin: 0 3px 0 1px; }
.trb-time small:last-child { margin-right: 0; }

.trb-card { width: min(440px, 100%); box-sizing: border-box; text-align: center; padding: 32px 28px; border-radius: var(--radius, 14px);
  background: var(--card, #fff); color: var(--text, #111827); border: 1px solid var(--border, #E5E7EB); box-shadow: var(--shadow-sm, 0 1px 2px #0000000f); }
.trb-icon { width: 44px; height: 44px; border-radius: 12px; display: inline-flex; align-items: center; justify-content: center; margin-bottom: 14px;
  background: var(--destructive-tint, #FEF2F2); color: var(--destructive, #B91C1C); }
.trb-title { margin: 0 0 6px; font-size: 17px; font-weight: 600; letter-spacing: -0.01em; }
.trb-msg { margin: 0 0 20px; font-size: 14px; line-height: 1.55; color: var(--text-secondary, #4B5563); }
.trb-btn { display: inline-flex; align-items: center; gap: 7px; height: 38px; padding: 0 16px; border-radius: 10px; cursor: pointer;
  border: 1px solid var(--primary, #8B1E2D); background: var(--primary, #8B1E2D); color: #fff; font-family: inherit; font-size: 13.5px; font-weight: 600; line-height: 1; }
.trb-btn:hover { filter: brightness(1.06); }
.trb-btn:focus-visible { outline: 2px solid var(--primary, #8B1E2D); outline-offset: 2px; }
`;

export default function TrialBanner() {
  const [trial, setTrial] = useState(null);
  const [offsetMs, setOffsetMs] = useState(0); // server time - device time
  const [now, setNow] = useState(Date.now());
  const [role, setRole] = useState(() => (localStorage.getItem("token") ? String(readUser().role || "").toLowerCase() : ""));
  const [isMaster, setIsMaster] = useState(() => !!readUser().isMaster);
  const { pathname } = useLocation();

  // sign-in / sign-out happen without a reload, so re-check who is signed in
  useEffect(() => {
    const iv = setInterval(() => {
      setRole(localStorage.getItem("token") ? String(readUser().role || "").toLowerCase() : "");
      setIsMaster(!!readUser().isMaster);
    }, 3000);
    return () => clearInterval(iv);
  }, []);

  const signedIn = !!role && !LOCK_EXEMPT_ROLES.has(role);
  const showPill = signedIn && !NO_COUNTDOWN_ROLES.has(role);

  useEffect(() => {
    if (!signedIn) { setTrial(null); return undefined; }
    let alive = true;
    const load = async () => {
      try {
        const r = await API.get("/tenant/license");
        if (!alive) return;
        const t = r.data?.trial;
        setTrial(t && t.hasTrial ? t : null);
        if (r.data?.serverTime) setOffsetMs(new Date(r.data.serverTime).getTime() - Date.now());
      } catch {
        /* a banner must never get in the way — stay as we were */
      }
    };
    load();
    const iv = setInterval(load, REFRESH_MS);
    return () => { alive = false; clearInterval(iv); };
  }, [signedIn, role]);

  useEffect(() => {
    if (!trial) return undefined;
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, [trial]);

  const msLeft = trial ? new Date(trial.endsAt).getTime() - (now + offsetMs) : 1;
  const expired = !!trial && msLeft <= 0;
  const inExam = pathname.startsWith("/take-assessment");
  const locked = signedIn && expired && !isMaster && !inExam;

  // grey everything out and stop it taking clicks/keys (the page underneath is inert)
  useEffect(() => {
    const root = document.getElementById("root");
    if (!root) return undefined;
    if (locked) { root.setAttribute("inert", ""); root.style.filter = "grayscale(1)"; root.style.opacity = "0.55"; }
    return () => { root.removeAttribute("inert"); root.style.filter = ""; root.style.opacity = ""; };
  }, [locked]);

  if (!signedIn || !trial) return null;

  const { days, hours, minutes, seconds } = splitRemaining(msLeft);
  const urgent = !expired && msLeft < 3 * 86400 * 1000;

  const signOut = () => {
    try { clearSignedInData(); /* keeps the device's exam-mode schedule and offline key (utils/deviceKeep.js) */ } catch { /* ignore */ }
    window.location.href = "/login";
  };

  if (locked) {
    // portalled to <body>, outside #root, so the greying/inert on #root doesn't apply to the message itself
    return createPortal(
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="trial-ended-title"
        aria-describedby="trial-ended-msg"
        style={LOCK_PAGE}
      >
        <style>{CSS}</style>
        <div className="trb-card">
          <span className="trb-icon" aria-hidden="true"><Lock size={20} /></span>
          <h2 id="trial-ended-title" className="trb-title">Your trial period has ended</h2>
          <p id="trial-ended-msg" className="trb-msg">
            This system is paused until the subscription is renewed. Please contact Doravo to continue. Your data is safe and will be there when access is restored.
          </p>
          <button type="button" className="trb-btn" onClick={signOut} autoFocus><LogOut size={15} />Sign out</button>
        </div>
      </div>,
      document.body
    );
  }

  if (!showPill) return null;

  const tone = expired ? "danger" : urgent ? "warning" : "info";

  return (
    <div className="trb-wrap" role="status" aria-live="off">
      <style>{CSS}</style>
      <div className="trb-pill" data-tone={tone} title={trial.note || undefined}>
        <Clock size={14} strokeWidth={2.2} aria-hidden="true" />
        {expired ? (
          <span>Your trial period has ended. Please contact Doravo to continue.</span>
        ) : (
          <>
            <span className="trb-label">Trial ends in</span>
            <span className="trb-time" aria-label={`${days} days ${hours} hours ${minutes} minutes`}>
              {days}<small>d</small>{pad(hours)}<small>h</small>{pad(minutes)}<small>m</small>{pad(seconds)}<small>s</small>
            </span>
          </>
        )}
      </div>
    </div>
  );
}
