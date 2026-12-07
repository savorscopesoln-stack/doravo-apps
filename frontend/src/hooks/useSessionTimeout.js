import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { isLoggedIn } from "../utils/auth";
import { clearApiCache } from "../api";
import { isLongSessionUser, isStandalone, sessionLapsed } from "../utils/appSession";
import { signOut } from "../utils/signOut";

/* =========================================================
   SESSION TIMEOUT
   Mounted once at the app root (inside <BrowserRouter>).

   Two independent rules, either one logs the user out:
   1. INACTIVITY  — 30 minutes with no mouse/keyboard/touch/scroll
      activity anywhere in the app.
   2. ABSOLUTE    — 24 hours since the user actually logged in,
      no matter how active they've been. Login.jsx stamps
      "loginAt" in localStorage the moment a login succeeds.

   STUDENTS AND TEACHERS (update 8, utils/appSession.js): their sign-in
   lasts 30 days from the last time the server answered (sliding), so
   rule 2 becomes "30 days without using Doravo online". Rule 1 still
   applies in a normal browser tab (shared computers), but not in the
   installed home-screen app, which is a personal phone.

   The exam-taking flow (/take-assessment...) is a standalone,
   self-timed gate with its own short-lived token — it's
   deliberately left alone here so this doesn't fight with a
   student mid-exam.
========================================================= */

const INACTIVITY_LIMIT_MS = 30 * 60 * 1000; // 30 minutes
const ABSOLUTE_SESSION_LIMIT_MS = 24 * 60 * 60 * 1000; // 24 hours
const CHECK_INTERVAL_MS = 10 * 1000; // how often we check the clocks
const ACTIVITY_WRITE_THROTTLE_MS = 5000; // don't hammer localStorage on every mousemove

const ACTIVITY_EVENTS = [
  "mousedown",
  "mousemove",
  "keydown",
  "wheel",
  "scroll",
  "touchstart",
  "click",
];

export default function useSessionTimeout() {
  const navigate = useNavigate();
  const lastWriteRef = useRef(0);

  useEffect(() => {
    const isExamPage = () =>
      window.location.pathname.startsWith("/take-assessment");

    const clearSessionKeys = () => {
      clearApiCache(); // last-seen copies of lists / settings: shared computers
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      localStorage.removeItem("loginAt");
      localStorage.removeItem("lastActivityAt");
    };

    const forceLogout = (reason) => {
      if (window.location.pathname === "/login") { clearSessionKeys(); return; }
      signOut({ reason }); // update 31: the idle / 24-hour sign-out clears everything too, and Back cannot show the pages
    };

    const markActivity = () => {
      if (isExamPage()) return;
      const now = Date.now();
      if (now - lastWriteRef.current < ACTIVITY_WRITE_THROTTLE_MS) return;
      lastWriteRef.current = now;
      localStorage.setItem("lastActivityAt", String(now));
    };

    const tick = () => {
      if (isExamPage()) return;
      if (!isLoggedIn()) return;

      const now = Date.now();

      if (isLongSessionUser()) {
        const last = localStorage.getItem("lastOnlineAt") || localStorage.getItem("loginAt");
        if (sessionLapsed(last, now)) { forceLogout("session"); return; }
        if (isStandalone()) return; // the installed app: no idle sign-out
        const lastActivity = Number(localStorage.getItem("lastActivityAt") || now);
        if (now - lastActivity > INACTIVITY_LIMIT_MS) forceLogout("idle");
        return;
      }

      const loginAtRaw = localStorage.getItem("loginAt");
      const loginAt = loginAtRaw ? Number(loginAtRaw) : now;
      if (now - loginAt > ABSOLUTE_SESSION_LIMIT_MS) {
        forceLogout("session");
        return;
      }

      const lastActivityRaw = localStorage.getItem("lastActivityAt");
      const lastActivityAt = lastActivityRaw ? Number(lastActivityRaw) : now;
      if (now - lastActivityAt > INACTIVITY_LIMIT_MS) {
        forceLogout("idle");
      }
    };

    // Seed activity immediately so a freshly-loaded tab isn't treated
    // as already idle before the user has done anything.
    markActivity();

    ACTIVITY_EVENTS.forEach((evt) =>
      window.addEventListener(evt, markActivity, { passive: true })
    );
    const interval = setInterval(tick, CHECK_INTERVAL_MS);

    return () => {
      ACTIVITY_EVENTS.forEach((evt) =>
        window.removeEventListener(evt, markActivity)
      );
      clearInterval(interval);
    };
  }, [navigate]);
}