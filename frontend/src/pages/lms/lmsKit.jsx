import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, WifiOff } from "lucide-react";
import {
  Screen, PageHeader, Skeleton as KitSkeleton, Tabs as KitTabs, ConfirmProvider, useConfirm, useDashboardStyles,
} from "../../components/dashboard/DashboardKit";

/* =========================================================================
   LMS KIT — shared look for the teacher LMS screens
   ─────────────────────────────────────────────────────────────────────
   Puts the course screens on the dashboard design system (DashboardKit)
   so they match every other page. Drop-in for the visual parts of
   lmsUi / lmsUtil; the logic helpers (errText, isModuleNotLicensed,
   useDebounced) still come from lmsUtil.

     C            colour tokens (CSS variables, follow light/dark theme)
     LmsPage      Screen + breadcrumb + PageHeader
     Notice       inline result message  { ok, text }
     Skeleton     loading rows           rows={n}
     Tabs         [[key, label], ...]    value / onChange
     Pager        page / pageSize / total / onPage
     useAsk       in-page confirm (kit ConfirmProvider) — returns a Promise<boolean>
     withConfirm  wraps a component in <ConfirmProvider> so useAsk works
     StatusBadge  draft / pending / published / archived / active chip
     SavedCopy    "offline, showing the copy saved on this device" line

   No popups, no coloured side stripes, no gradients (UI_RULES §1–2).
========================================================================= */

export const C = {
  text: "var(--text)",
  muted: "var(--text-muted)",
  border: "var(--border)",
  card: "var(--card)",
  accent: "var(--primary)",
  bad: "var(--destructive)",
  danger: "var(--destructive)",
  warn: "var(--warning)",
  good: "var(--success)",
  ok: "var(--success)",
  tint: "var(--primary-tint)",
  elevated: "var(--card)",
};

const CSS = `
.lms-page .lms-crumb { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; color: var(--text-muted); margin: 0 0 8px; flex-wrap: wrap; }
.lms-page .lms-crumb a { color: var(--text-secondary); text-decoration: none; display: inline-flex; align-items: center; gap: 2px; }
.lms-page .lms-crumb a:hover { color: var(--text); text-decoration: underline; }
.lms-page a { color: var(--primary); }
.lms-page .lms-crumb a, .lms-page a.dc-btn { color: inherit; }
.lms-page a.dc-btn { text-decoration: none; color: var(--text); }
.lms-page a.dc-btn-primary { color: #fff; }
.lms-page { font-size: 14px; }
.lms-page h2 { font-size: 15px; font-weight: 600; letter-spacing: -0.01em; color: var(--text); }
.lms-page h3 { font-size: 14px; font-weight: 600; color: var(--text); }
.lms-page p { line-height: 1.55; }
.lms-page ul, .lms-page ol { line-height: 1.55; }

.lms-box { background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow-sm); padding: 16px 18px; min-width: 0; color: var(--text); }
.lms-box .lms-box { box-shadow: none; background: var(--bg); }
.lms-label { display: block; font-size: 12.5px; font-weight: 500; color: var(--text-secondary); margin: 12px 0 6px; }
.lms-page .dc-input, .lms-page .dc-select { max-width: 100%; }
.lms-page select.dc-select { width: auto; min-width: 140px; }
.lms-page .dc-btn { white-space: nowrap; }
.lms-page .dc-btn + .dc-btn { }
.lms-btn-danger { color: var(--destructive) !important; }
.lms-btn-danger:hover:not(:disabled) { background: var(--destructive-tint) !important; border-color: color-mix(in srgb, var(--destructive) 35%, transparent) !important; }
.lms-page input[type='checkbox'], .lms-page input[type='radio'] { accent-color: var(--primary-solid); width: 15px; height: 15px; }
.lms-page input[type='file'] { font: inherit; font-size: 13px; color: var(--text-secondary); }
.lms-page input[type='file']::file-selector-button { font: inherit; font-size: 13px; font-weight: 500; height: 34px; padding: 0 12px; margin-right: 10px; border-radius: 8px; border: 1px solid var(--border); background: var(--card); color: var(--text); cursor: pointer; }
.lms-page fieldset { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 10px 14px 12px; margin: 12px 0 0; }
.lms-page legend { font-size: 12.5px; font-weight: 500; color: var(--text-secondary); padding: 0 6px; }
.lms-page details > summary { cursor: pointer; font-size: 13.5px; font-weight: 500; color: var(--text); }
.lms-page code { font-size: 12.5px; background: var(--hover); padding: 1px 5px; border-radius: 5px; }
.lms-page hr { border: 0; border-top: 1px solid var(--border); margin: 16px 0; }

.lms-notice { display: flex; align-items: flex-start; gap: 10px; padding: 10px 14px; margin: 0 0 14px; border-radius: var(--radius-sm); font-size: 13.5px; line-height: 1.5; color: var(--text); border: 1px solid; }
.lms-notice > svg { flex-shrink: 0; margin-top: 2px; }
.lms-notice[data-tone='success'] { background: var(--success-tint); border-color: color-mix(in srgb, var(--success) 35%, transparent); }
.lms-notice[data-tone='success'] > svg { color: var(--success); }
.lms-notice[data-tone='danger'] { background: var(--destructive-tint); border-color: color-mix(in srgb, var(--destructive) 35%, transparent); }
.lms-notice[data-tone='danger'] > svg { color: var(--destructive); }

.lms-notice[data-tone='neutral'] { background: var(--card); border-color: var(--border); }
.lms-notice[data-tone='neutral'] > svg { color: var(--text-muted); }
.lms-notice[data-tone='warning'] { background: var(--warning-tint, color-mix(in srgb, var(--warning) 10%, transparent)); border-color: color-mix(in srgb, var(--warning) 35%, transparent); }
.lms-notice[data-tone='warning'] > svg { color: var(--warning); }
.lms-badge { display: inline-flex; align-items: center; height: 22px; padding: 0 9px; border-radius: 999px; font-size: 11.5px; font-weight: 500; white-space: nowrap; border: 1px solid var(--border); color: var(--text-muted); background: var(--card); vertical-align: middle; }
.lms-badge[data-tone='success'] { color: var(--success); background: var(--success-tint); border-color: color-mix(in srgb, var(--success) 30%, transparent); }
.lms-badge[data-tone='warning'] { color: var(--warning); background: var(--warning-tint, color-mix(in srgb, var(--warning) 10%, transparent)); border-color: color-mix(in srgb, var(--warning) 30%, transparent); }
.lms-badge[data-tone='danger'] { color: var(--destructive); background: var(--destructive-tint); border-color: color-mix(in srgb, var(--destructive) 30%, transparent); }
.lms-badge[data-tone='info'] { color: var(--primary); background: var(--primary-tint); border-color: color-mix(in srgb, var(--primary-solid) 25%, transparent); }
.lms-home-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 440px), 1fr)); gap: 14px; align-items: start; }
.lms-home-grid > section { margin-bottom: 0 !important; }
.lms-pager { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 16px; font-size: 13px; color: var(--text-muted); flex-wrap: wrap; font-variant-numeric: tabular-nums; }
.lms-pager-btns { display: flex; gap: 6px; }
.lms-skel { display: grid; gap: 10px; }

.lms-table-wrap { max-height: none; background: var(--card); }
.lms-table-wrap .dc-table td, .lms-table-wrap .dc-table th { white-space: normal; }
.lms-table-wrap .dc-table th[scope='row'] { font-weight: 500; color: var(--text); text-transform: none; letter-spacing: 0; font-size: 13px; background: var(--card); }

/* inputs written without a class still get the dashboard look */
.lms-page :where(input:not([type='checkbox']):not([type='radio']):not([type='file']):not([type='range']):not([type='color']), select, textarea):not(.dc-input):not(.dc-select) {
  font: inherit; font-size: 13.5px; color: var(--text); background: var(--card); border: 1px solid var(--border); border-radius: 8px;
  min-height: 36px; padding: 7px 10px; outline: none; max-width: 100%; transition: border-color .15s, box-shadow .15s;
}
.lms-page :where(textarea):not(.dc-input) { min-height: 80px; line-height: 1.5; resize: vertical; }
.lms-page :where(input, select, textarea):not([type='checkbox']):not([type='radio']):focus-visible { border-color: var(--primary); box-shadow: 0 0 0 3px var(--ring, color-mix(in srgb, var(--primary) 20%, transparent)); }
.lms-page :where(label) { font-size: 13.5px; color: var(--text-secondary); }
.lms-page label:has(> input:not([type='checkbox']):not([type='radio']), > select, > textarea) { display: flex; flex-direction: column; gap: 6px; font-weight: 500; font-size: 12.5px; }
.lms-page label:has(> input[type='checkbox']), .lms-page label:has(> input[type='radio']) { display: inline-flex; align-items: center; gap: 8px; color: var(--text); }
.lms-page button:not([class]) { font: inherit; font-size: 13px; font-weight: 500; height: 34px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--border); background: var(--card); color: var(--text); cursor: pointer; }
.lms-page button:not([class]):hover:not(:disabled) { background: var(--hover); }
.lms-page button:disabled { cursor: not-allowed; }

/* clickable titles and side lists */
.lms-title-btn { display: inline; padding: 0; border: 0; background: none; font: inherit; font-size: 14.5px; font-weight: 600; color: var(--text); cursor: pointer; text-align: left; }
.lms-title-btn:hover { color: var(--primary); text-decoration: underline; text-underline-offset: 3px; }
.lms-title-btn:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; border-radius: 4px; }
.lms-page fieldset.lms-box > legend { padding: 0 6px; margin-left: -6px; font-size: 13px; font-weight: 600; color: var(--text); }
.lms-nav-item { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; width: 100%; text-align: left; padding: 9px 12px; border-radius: 8px; border: 1px solid var(--border); background: var(--card); color: var(--text); font: inherit; cursor: pointer; transition: background-color .12s, border-color .12s; }
.lms-nav-item:hover { background: var(--hover); }
.lms-nav-item[data-active='true'] { background: var(--primary-tint); border-color: color-mix(in srgb, var(--primary) 40%, transparent); }
.lms-nav-title { font-size: 13.5px; font-weight: 500; }
.lms-nav-item[data-active='true'] .lms-nav-title { font-weight: 600; }
.lms-nav-meta { font-size: 12px; color: var(--text-muted); }
.lms-course-title { margin: 0; font-size: 15px; font-weight: 600; letter-spacing: -0.01em; color: var(--text); }
.lms-course-meta { margin-top: 2px; font-size: 12.5px; color: var(--text-secondary); }
.lms-course-links { display: grid; gap: 8px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--border); }
.lms-course-linkrow { display: flex; gap: 12px; align-items: baseline; }
.lms-course-linkgroup { flex: 0 0 64px; font-size: 11.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-secondary); }
.lms-course-chips { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; }
.lms-chip-link { display: inline-flex; align-items: center; height: 28px; padding: 0 10px; border: 1px solid var(--border); border-radius: 7px; font-size: 12.5px; font-weight: 500; color: var(--text) !important; text-decoration: none; background: var(--card); white-space: nowrap; }
.lms-chip-link:hover { background: var(--hover); border-color: var(--primary-solid); color: var(--primary) !important; }
.lms-course-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--border); }
.lms-course-actions:empty { display: none; }
.lms-quiz-bar { position: sticky; top: var(--sticky-top, var(--navbar-h, 0px)); z-index: 2; display: flex; gap: 14px; flex-wrap: wrap; align-items: center; padding: 10px 14px; margin: 0 0 12px; background: var(--card); border: 1px solid var(--border); border-radius: 10px; box-shadow: var(--shadow-sm); font-size: 13.5px; }
.lms-item-link { font-size: 14.5px; font-weight: 600; color: var(--text) !important; text-decoration: none; }
a.lms-item-link:hover { color: var(--primary) !important; text-decoration: underline; }
.lms-title-btn { display: inline; padding: 0; border: 0; background: none; font: inherit; font-size: 14.5px; font-weight: 600; color: var(--text); text-align: left; cursor: pointer; }
.lms-title-btn:hover { color: var(--primary); text-decoration: underline; }
.lms-title-btn:focus-visible { outline: 2px solid var(--primary-solid); outline-offset: 2px; border-radius: 4px; }
@media (max-width: 640px) { .lms-course-linkrow { flex-direction: column; gap: 6px; } .lms-course-linkgroup { flex: none; } }

/* course sub-navigation (student lesson player) */
.lms-subnav { display: flex; gap: 4px; flex-wrap: wrap; margin: 0 0 16px; padding: 4px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); width: fit-content; max-width: 100%; }
.lms-subnav-link { display: inline-flex; align-items: center; height: 30px; padding: 0 12px; border-radius: 7px; font-size: 13px; font-weight: 500; color: var(--text-secondary) !important; text-decoration: none; white-space: nowrap; }
.lms-subnav-link:hover { background: var(--hover); color: var(--text) !important; }
.lms-subnav-link.active { background: var(--primary-tint); color: var(--primary) !important; }
.lms-mini-bar { display: inline-block; width: 64px; height: 6px; border-radius: 999px; background: var(--hover); margin-right: 8px; vertical-align: middle; overflow: hidden; }
.lms-mini-bar > span { display: block; height: 100%; background: var(--primary-solid); border-radius: 999px; }
.lms-nav-item { display: block; width: 100%; text-align: left; padding: 9px 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--card); color: var(--text); font: inherit; font-size: 13px; cursor: pointer; }
.lms-nav-item:hover { background: var(--hover); }
.lms-nav-item[data-active="true"] { border-color: var(--primary-solid); background: var(--primary-tint); }
.lms-nav-item[data-active="true"] .lms-nav-title { font-weight: 600; color: var(--primary); }
.lms-nav-title { display: block; font-weight: 500; line-height: 1.35; }
.lms-nav-meta { display: block; margin-top: 2px; font-size: 12px; color: var(--text-secondary); }

/* gradebook grid */
.lms-gb { max-height: min(70vh, 720px); }
.lms-gb .dc-table th.lms-sticky { position: sticky; left: 0; z-index: 2; background: var(--card); min-width: 200px; border-right: 1px solid var(--border); }
.lms-gb .dc-table thead th.lms-sticky { z-index: 3; background: color-mix(in srgb, var(--card) 96%, var(--text)); }
.lms-gb .dc-table tbody th.lms-sticky { border-bottom: 1px solid var(--border); text-align: left; }
.lms-gb .dc-table tbody tr:last-child th { border-bottom: 0; }
.lms-gb .dc-table tbody tr:hover th.lms-sticky { background: color-mix(in srgb, var(--card) 92%, var(--text)); }
.lms-gb-col { text-align: center !important; vertical-align: top; min-width: 120px; }
.lms-gb-title { font-weight: 600; color: var(--text); font-size: 12.5px; white-space: normal; }
.lms-gb-meta { font-weight: 400; font-size: 11.5px; color: var(--text-muted); margin-top: 2px; white-space: normal; }
.lms-gb-name { display: block; font-weight: 500; color: var(--text); }
.lms-gb-adm { display: block; font-size: 12px; color: var(--text-muted); font-weight: 400; font-variant-numeric: tabular-nums; }
.lms-gb-cell { text-align: center; padding: 6px 8px !important; }
.lms-gb-total { font-weight: 600; font-variant-numeric: tabular-nums; }
.lms-chip-btn { display: inline-flex; align-items: center; gap: 4px; margin-top: 6px; height: 24px; padding: 0 9px; border-radius: 999px; font: inherit; font-size: 11.5px; font-weight: 500; cursor: pointer; border: 1px solid var(--border); background: var(--card); color: var(--text-muted); }
.lms-chip-btn[data-on='true'] { background: var(--success-tint); color: var(--success); border-color: color-mix(in srgb, var(--success) 30%, transparent); }
.lms-chip-btn:hover { filter: brightness(0.97); }
.lms-cell-btn { min-width: 64px; height: 32px; padding: 0 10px; border-radius: 8px; border: 1px solid transparent; background: transparent; color: var(--text); font: inherit; font-size: 13px; font-variant-numeric: tabular-nums; cursor: pointer; }
.lms-cell-btn:hover { background: var(--hover); border-color: var(--border); }
@media (max-width: 640px) { .lms-gb .dc-table th.lms-sticky { min-width: 130px; max-width: 150px; white-space: normal; } .lms-gb-col { min-width: 96px; } }
.lms-cell-btn:focus-visible { outline: 2px solid var(--primary); outline-offset: 1px; }
`;

function useLmsCss() {
  useDashboardStyles();
  useEffect(() => {
    if (document.getElementById("lms-kit-css")) return;
    const el = document.createElement("style");
    el.id = "lms-kit-css";
    el.textContent = CSS;
    document.head.appendChild(el);
  }, []);
}

/** Inject the kit + LMS styles from any component (sub-panels rendered outside LmsPage). */
export function useLmsStyles() { useLmsCss(); }

/* ── page shell ── */
export function LmsPage({ title, desc, Icon, actions, back = { to: "/teacher/courses", label: "My courses" }, crumb, children, className = "" }) {
  useLmsCss();
  return (
    <Screen className={`lms-page ${className}`}>
      {(back || crumb) && (
        <nav className="lms-crumb" aria-label="Breadcrumb">
          {back && <Link to={back.to}><ChevronLeft size={14} />{back.label}</Link>}
          {crumb && <><ChevronRight size={13} aria-hidden="true" /><span>{crumb}</span></>}
        </nav>
      )}
      {(title || desc || actions) && <PageHeader title={title} desc={desc} Icon={Icon} actions={actions} />}
      {children}
    </Screen>
  );
}

/* ── inline result message ── */
export function Notice({ msg, style }) {
  useLmsCss();
  if (!msg || !msg.text) return null;
  const ok = !!msg.ok;
  return (
    <div className="lms-notice" data-tone={ok ? "success" : "danger"} role={ok ? "status" : "alert"} style={style}>
      {ok ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
      <span>{msg.text}</span>
    </div>
  );
}

/* ── loading rows ── */
export function Skeleton({ rows = 3 }) {
  useLmsCss();
  return (
    <div className="lms-skel" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => <KitSkeleton key={i} h={i === 0 ? 56 : 44} r={10} />)}
    </div>
  );
}

/* ── tabs: [[key, label], ...] ── */
export function Tabs({ tabs, value, onChange }) {
  useLmsCss();
  return <KitTabs tabs={tabs.map(([key, label]) => ({ key, label }))} value={value} onChange={onChange} />;
}

/* ── pager ── */
export function Pager({ page, pageSize, total, onPage, busy }) {
  useLmsCss();
  const pages = Math.max(1, Math.ceil((Number(total) || 0) / (Number(pageSize) || 1)));
  if (!total || pages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className="lms-pager" aria-label="Pages">
      <span>Showing {from}–{to} of {total}</span>
      <div className="lms-pager-btns">
        <button type="button" className="dc-btn dc-btn-secondary dc-btn-sm" disabled={busy || page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft size={14} /> Previous
        </button>
        <button type="button" className="dc-btn dc-btn-secondary dc-btn-sm" disabled={busy || page >= pages} onClick={() => onPage(page + 1)}>
          Next <ChevronRight size={14} />
        </button>
      </div>
    </nav>
  );
}

/* ── confirm ── */
const DANGER = /^(delete|remove|discard|revoke|hide|unenrol|withdraw|leave|switch|cancel)\b/i;
const VERB = /^(delete|remove|discard|revoke|hide|publish|issue|award|enrol|send|mark|return|release|reset|move|transfer|unenrol|withdraw|switch|create|close|reopen|archive|restore|approve|reject)\b/i;

/**
 * const ask = useAsk();  if (!(await ask("Delete this?"))) return;
 * Shows the kit's in-page confirm card. Delete / remove style questions get a
 * red button; the button is labelled with the question's first verb.
 */
export function useAsk() {
  const confirm = useConfirm();
  return (text, opts = {}) => {
    const t = String(text || "").trim();
    const verb = (t.match(VERB) || [])[0];
    const isDanger = DANGER.test(t) && !/^switch\b/i.test(t) ? true : /lose them|lose your|cannot be undone|not be able/i.test(t);
    const label = verb ? verb.charAt(0).toUpperCase() + verb.slice(1).toLowerCase() : "Continue";
    return confirm(t, { danger: isDanger, confirmLabel: label === "Switch" ? "Switch anyway" : label, ...opts });
  };
}

/** Wrap a component so useAsk() inside it (or its children) always has a provider. */
export function withConfirm(Component) {
  function Wrapped(props) {
    return <ConfirmProvider><Component {...props} /></ConfirmProvider>;
  }
  Wrapped.displayName = `withConfirm(${Component.displayName || Component.name || "Component"})`;
  return Wrapped;
}

/* ── status chip (draft / pending / published / archived / active) ── */
const BADGE = {
  draft: ["Draft", "neutral"], pending: ["Waiting for approval", "warning"], published: ["Published", "success"],
  archived: ["Archived", "neutral"], active: ["Enrolled", "success"],
};
export function StatusBadge({ status }) {
  useLmsCss();
  const [text, tone] = BADGE[status] || [status, "neutral"];
  return <span className="lms-badge" data-tone={tone}>{text}</span>;
}

/* ── offline copy notice (D-134). `at` = ISO time of the saved copy ── */
export function SavedCopy({ at }) {
  useLmsCss();
  if (!at) return null;
  const d = new Date(at), when = Number.isNaN(d.getTime()) ? "" : ` from ${d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`;
  return (
    <div className="lms-notice" data-tone="neutral" role="status">
      <WifiOff size={16} />
      <span>You are offline. Showing the copy saved on this device{when}. Changes you make are kept here until you are back online.</span>
    </div>
  );
}
