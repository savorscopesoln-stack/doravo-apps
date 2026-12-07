/* =========================================================================
   INTERACTIVE GUIDES — tiny shared state (update 11)

   Which guide is running, which step it is on, and how it plays:
     mode "guide"  Guide me: Doravo points at each thing and waits while the person does it
     mode "auto"   Show me:  Doravo moves the pointer, presses the safe buttons and types the
                   examples by itself (it never presses a final Save / Send / Admit button)
   Kept in sessionStorage so a page reload carries on where it was. This file is in the main
   bundle, so it stays tiny; the guide texts and the player load only when a guide starts
   (components/GuideHost.jsx -> guides/GuideOverlay.jsx).
========================================================================= */
import { useSyncExternalStore } from "react";

const KEY = "doravo.guide.v1";
const listeners = new Set();

const read = () => {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) || "null");
    return v && typeof v.id === "string" ? v : null;
  } catch { return null; }
};

let state = typeof window !== "undefined" ? read() : null;

const write = (next) => {
  state = next;
  try {
    if (next) sessionStorage.setItem(KEY, JSON.stringify(next));
    else sessionStorage.removeItem(KEY);
  } catch { /* private mode: keep it in memory only */ }
  listeners.forEach((l) => l());
};

export const guideState = {
  get: () => state,
  /* start a guide from its first step; `mode` is "auto" (Show me) or "guide" (Guide me); `portal` = the guide's portal */
  start: (id, mode = "guide", portal = null) => write({ id, portal, step: 0, mode: mode === "auto" ? "auto" : "guide", paused: false, done: false, at: Date.now() }),
  update: (patch) => { if (state) write({ ...state, ...patch }); },
  stop: () => write(null),
  subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
};

export function useGuideState() {
  return useSyncExternalStore(guideState.subscribe, guideState.get, () => null);
}

/* the portal a signed-in user belongs to: "admin" | "teacher" | "student" | null (finance and others) */
export function portalForRole(role) {
  const r = String(role || "").toLowerCase();
  if (r === "student") return "student";
  if (r === "teacher") return "teacher";
  if (["admin", "module_admin", "sub_admin", "sub_admin_2"].includes(r)) return "admin";
  return null;
}

/* where the Guides page lives for each portal */
export const GUIDES_ROUTE = { admin: "/guides", teacher: "/teacher/guides", student: "/student/guides" };
