import React, { useEffect, useRef, useState } from "react";
import { Navigate, Link, useLocation } from "react-router-dom";
import { Lock } from "lucide-react";
import API from "../api";
import { readExamMode, saveExamMode, examModeActive, examModeUntil, examModeRedirect, lockedUser, EXAM_MODE_REFRESH_MS } from "../utils/examMode";

/* =========================================================
   EXAM MODE GATE (update 10) — utils/examMode.js
   Wraps the routes. While the school's exam mode is on, students and
   signed-out visitors are sent to the Take exam page; staff pass. It
   refreshes the saved switch + schedule whenever the device is online
   (on load, every 5 minutes, when the internet comes back, after sign-in)
   and re-checks the clock every 20 seconds, so a scheduled period starts
   on time with no internet. On the Take exam page it adds one line in the
   page flow (never a popup) saying exam mode is on, with the staff sign-in.
========================================================= */
const CSS = `
.emg { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 9px 16px; font-size: 13px; line-height: 1.45; color: var(--text-secondary); background: var(--info-tint, color-mix(in srgb, #2563eb 9%, var(--bg, #fff))); border-bottom: 1px solid var(--border, #e7e2dc); }
.emg > svg { flex: none; }
.emg > span { flex: 1 1 220px; min-width: 0; }
.emg strong { color: var(--text); font-weight: 600; }
.emg a { color: var(--primary, #8B1E2D); font-weight: 600; margin-left: auto; text-decoration: none; }
.emg a:hover { text-decoration: underline; }
`;

const readUser = () => { try { return localStorage.getItem("token") ? JSON.parse(localStorage.getItem("user") || "null") : null; } catch { return null; } };
const fmt = (iso) => {
  const d = new Date(iso);
  const same = new Date().toDateString() === d.toDateString();
  const time = d.toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" });
  return same ? time : `${d.toLocaleDateString("en-KE", { weekday: "short", day: "numeric", month: "short" })}, ${time}`;
};

let lastFetch = 0;
let lastToken = null;
async function refresh(force = false) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
  const token = (() => { try { return localStorage.getItem("token") || ""; } catch { return ""; } })();
  if (!force && token === lastToken && Date.now() - lastFetch < 60000) return null;
  lastFetch = Date.now();
  lastToken = token;
  const saved = readExamMode();
  try {
    const headers = !token && saved?.tenant && saved.tenant !== "default" ? { "X-Db-Tenant": saved.tenant } : undefined;
    const r = await API.get("/exam-mode/status", { noCache: true, noPack: true, prefetch: true, headers, timeout: 15000 });
    return saveExamMode(r.data, { signedIn: !!token });
  } catch { return null; }
}

export default function ExamModeGate({ children }) {
  const { pathname } = useLocation();
  const [saved, setSaved] = useState(readExamMode);
  const [, tick] = useState(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const pull = (force) => refresh(force).then((v) => { if (v && mounted.current) setSaved(v); });
    pull(true);
    const every = setInterval(() => pull(true), EXAM_MODE_REFRESH_MS);
    const clock = setInterval(() => tick((n) => n + 1), 20000);
    const onOnline = () => pull(true);
    const onStorage = (e) => { if (e.key === "doravo_exam_mode") setSaved(readExamMode()); };
    window.addEventListener("online", onOnline);
    window.addEventListener("storage", onStorage);
    return () => { mounted.current = false; clearInterval(every); clearInterval(clock); window.removeEventListener("online", onOnline); window.removeEventListener("storage", onStorage); };
  }, []);

  // New page (often right after a sign-in): refresh at most once a minute, or at once when the sign-in changed.
  useEffect(() => { refresh(false).then((v) => { if (v && mounted.current) setSaved(v); }); }, [pathname]);

  const user = readUser();
  const to = examModeRedirect({ saved, user, path: pathname });
  if (to && to !== pathname) return <Navigate to={to} replace />;

  if (pathname === "/take-assessment" && examModeActive(saved) && lockedUser(user)) {
    const until = examModeUntil(saved);
    return (
      <>
        <div className="emg" role="status">
          <style>{CSS}</style>
          <Lock size={15} aria-hidden="true" />
          <span><strong>Exam mode is on.</strong> This device opens only the exam page{until ? ` until ${fmt(until)}` : ""}.</span>
          <Link to="/login">Staff sign-in</Link>
        </div>
        {children}
      </>
    );
  }
  // The staff sign-in page during exam mode: say why, and give students the way back.
  if (pathname === "/login" && examModeActive(saved) && lockedUser(user)) {
    return (
      <>
        <div className="emg" role="status">
          <style>{CSS}</style>
          <Lock size={15} aria-hidden="true" />
          <span><strong>Exam mode is on.</strong> Teachers and office staff sign in below. Students sit their exams on the exam page.</span>
          <Link to="/take-assessment">Exam page</Link>
        </div>
        {children}
      </>
    );
  }
  return children;
}
