import React from "react";
import { Star, BadgeCheck } from "lucide-react";
import { Badge } from "../dashboard/DashboardKit";

/* =========================================================================
   Doravo Contributors Marketplace (update 33) — shared bits for the shop (schools),
   the contributor studio (teachers + independent contributors) and the Finance desk.
   Every screen opens full-page (no popups) and uses the dashboard kit.
========================================================================= */

const STATUS_TONE = {
  draft: "neutral", in_review: "warning", listed: "success", paused: "neutral", rejected: "danger", removed: "danger",
  pending: "warning", verified: "success", suspended: "danger", submitted: "warning", returned: "warning", approved: "success",
  paid: "success", failed: "danger", cancelled: "neutral", refunded: "neutral", held: "warning", available: "success", in_payout: "info", reversed: "neutral",
  open: "warning", actioned: "success", dismissed: "neutral", bought: "success", closed: "neutral",
};
const STATUS_TEXT = {
  draft: "Draft", in_review: "Waiting for review", listed: "On sale", paused: "Paused", rejected: "Not accepted", removed: "Removed by Doravo",
  pending: "Pending", verified: "Verified", suspended: "Suspended", submitted: "Submitted", returned: "Returned for changes", approved: "Approved",
  paid: "Paid", failed: "Failed", cancelled: "Cancelled", refunded: "Refunded", held: "On hold", available: "Available", in_payout: "In a payout", reversed: "Reversed",
  open: "Open", actioned: "Actioned", dismissed: "Dismissed", bought: "Bought", closed: "Closed", superseded: "Replaced",
};
const statusText = (s) => STATUS_TEXT[s] || s;
export const StatusBadge = ({ status, children }) => <Badge tone={STATUS_TONE[status] || "neutral"}>{children || statusText(status)}</Badge>;

export function Stars({ value, count, size = 14 }) {
  if (value == null) return <span className="mk-muted" style={{ fontSize: 12.5 }}>No ratings yet</span>;
  return (
    <span className="mk-stars" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} strokeWidth={2} fill={n <= Math.round(value) ? "currentColor" : "none"} />)}
      <span className="mk-muted" style={{ marginLeft: 4, fontSize: 12.5 }}>{value}{count != null ? ` (${count})` : ""}</span>
    </span>
  );
}
export function StarPicker({ value, onChange }) {
  return (
    <span className="mk-stars mk-stars-pick" role="radiogroup" aria-label="Your rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => onChange(n)}>
          <Star size={22} strokeWidth={2} fill={n <= value ? "currentColor" : "none"} />
        </button>
      ))}
    </span>
  );
}
export const Verified = () => <span className="mk-verified" title="Doravo checked this teacher's TSC number / ID"><BadgeCheck size={14} /> Verified teacher</span>;

export function Field({ label, hint, children, full }) {
  return (
    <label className={`dc-field${full ? " is-full" : ""}`}>
      <span className="dc-field-label">{label}</span>
      {children}
      {hint && <span className="dc-field-hint">{hint}</span>}
    </label>
  );
}

const CSS = `
.mk-muted { color: var(--text-muted); }
.mk-stars { display: inline-flex; align-items: center; gap: 1px; color: #d4a017; }
.mk-stars-pick button { background: none; border: 0; padding: 2px; color: #d4a017; cursor: pointer; }
.mk-verified { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--success, #15803d); font-weight: 600; }
.mk-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; }
.mk-card { display: flex; flex-direction: column; gap: 8px; text-align: left; border: 1px solid var(--border); border-radius: var(--radius, 12px);
  background: var(--surface, var(--card, #fff)); padding: 14px; cursor: pointer; color: var(--text); font: inherit; min-width: 0; }
.mk-card:hover { border-color: var(--border-strong); box-shadow: 0 4px 14px rgba(0,0,0,.06); }
.mk-card-title { font-weight: 700; font-size: 15px; line-height: 1.3; }
.mk-card-meta { font-size: 12.5px; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 6px 10px; }
.mk-card-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: auto; padding-top: 6px; }
.mk-price { font-weight: 800; font-size: 16px; color: var(--primary, #8B1E2D); }
.mk-filters { display: grid; grid-template-columns: 2fr repeat(5, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
@media (max-width: 1000px) { .mk-filters { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.mk-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.mk-spread { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.mk-q { border: 1px solid var(--border); border-radius: var(--radius-sm, 8px); padding: 12px 14px; margin-bottom: 10px; background: var(--surface, transparent); }
.mk-q-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; font-weight: 700; font-size: 13.5px; }
.mk-q-text { white-space: pre-wrap; line-height: 1.55; }
.mk-opts { margin: 8px 0 0; padding-left: 0; list-style: none; display: grid; gap: 4px; }
.mk-opt-ok { font-weight: 700; color: var(--success, #15803d); }
.mk-imgs { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.mk-imgs img { max-height: 140px; max-width: 220px; border: 1px solid var(--border); border-radius: 6px; background: #fff; }
.mk-img-chip { position: relative; }
.mk-img-chip button { position: absolute; top: 4px; right: 4px; }
.mk-note { padding: 10px 12px; border-radius: var(--radius-sm, 8px); background: var(--primary-tint, rgba(139,30,45,.07)); font-size: 13.5px; line-height: 1.5; margin-bottom: 12px; }
.mk-note[data-tone="warn"] { background: var(--warning-tint, #fff7e6); }
.mk-note[data-tone="ok"] { background: var(--success-tint, #ecfdf3); }
.mk-note[data-tone="bad"] { background: var(--destructive-tint, #fef2f2); }
.mk-kv { display: grid; grid-template-columns: max-content 1fr; gap: 6px 16px; font-size: 13.5px; }
.mk-kv dt { color: var(--text-muted); }
.mk-kv dd { margin: 0; }
.mk-two { display: grid; grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr); gap: 16px; align-items: start; }
@media (max-width: 960px) { .mk-two { grid-template-columns: minmax(0, 1fr); } }
.mk-big { font-size: 22px; font-weight: 800; }
.mk-steps { margin: 0; padding-left: 18px; line-height: 1.7; font-size: 13.5px; }
`;
export function MarketStyles() {
  return <style>{CSS}</style>;
}
