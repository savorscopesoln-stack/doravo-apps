import { useEffect, useState } from "react";
import API from "../../api";
import { isModuleNotLicensed } from "../../components/UpgradePrompt";
import { ensureThemeTokens } from "../../utils/themeTokens";

ensureThemeTokens();

/* Non-component helpers for the LMS screens (L2.6): theme colours, shared styles, error text and hooks.
   Colours come from the system design tokens (--card, --primary, --text-muted ...), so the screens match the rest of the portal in light and dark. */

export const C = {
  card: "var(--card, #fff)", border: "var(--border, #E2E5EA)", text: "var(--text, #0B0F19)",
  muted: "var(--text-muted, #64748B)", accent: "var(--primary, #8B1E2D)",
  ok: "var(--success, #15803D)", bad: "var(--destructive, #DC2626)", warn: "var(--warning, #B45309)",
  tint: "var(--primary-tint, #FBEAEC)", elevated: "var(--card-elevated, #fff)",
};
/* Legacy inline styles. The redesigned screens use lmsKit.jsx + DashboardKit classes instead;
   these are kept (restyled to match the dashboard) for any screen not converted yet. */
export const S = {
  page: { maxWidth: "100%", margin: 0, padding: "4px 0 40px", color: C.text },
  h1: { fontSize: 22, fontWeight: 600, letterSpacing: "-0.02em", margin: "0 0 4px" },
  sub: { margin: "0 0 16px", color: C.muted, fontSize: 14 },
  box: { border: `1px solid ${C.border}`, borderRadius: "var(--radius, 14px)", padding: "16px 18px", background: C.card, boxShadow: "var(--shadow-sm)" },
  input: { padding: "7px 10px", border: `1px solid ${C.border}`, borderRadius: 8, background: C.card, color: C.text, fontSize: 13.5, boxSizing: "border-box", minHeight: 36 },
  btn: { padding: "0 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.card, color: C.text, cursor: "pointer", fontSize: 13, fontWeight: 500, minHeight: 34 },
  btnPrimary: { padding: "0 12px", borderRadius: 8, border: `1px solid ${C.accent}`, background: C.accent, color: "#fff", cursor: "pointer", fontSize: 13, fontWeight: 500, minHeight: 34 },
  label: { display: "block", fontSize: 12.5, fontWeight: 500, color: "var(--text-secondary, #475569)", margin: "12px 0 6px" },
};

/* Plain-language message from an API error. 403/409/400 messages are written for end users by the backend. */
export function errText(e, fallback = "Something went wrong. Please try again.") {
  if (!e?.response) return "Could not reach the server. Check your connection and try again.";
  return e.response.data?.message || fallback;
}
export { isModuleNotLicensed };

/* Tenant terminology (settings.terminology.course, e.g. "Subject"). Falls back to "Course". */
export function useCourseLabel() {
  const [one, setOne] = useState("Course");
  useEffect(() => {
    let alive = true;
    API.get("/lms/settings/public").then((r) => { const t = r.data?.settings?.terminology?.course; if (alive && t) setOne(String(t)); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return { one, many: /s$/i.test(one) ? one : `${one}s` };
}

export function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

