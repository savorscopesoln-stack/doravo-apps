/* Fees ▸ Activity — who billed, voided, reversed, matched, unlocked or changed settings. */
import React, { useEffect, useState } from "react";
import { History, RefreshCw, AlertTriangle } from "lucide-react";
import API from "../../api";
import { Panel, Button, EmptyState, Skeleton } from "../../components/dashboard/DashboardKit";
import { FEES_BASE, kes, fmtDateTime, errMsg, FEATURE_LABELS } from "../../utils/studentFees";

const ACTION = {
  charges_added: "Billed",
  charge_voided: "Removed a fee item",
  batch_voided: "Removed a billing batch",
  payment_recorded: "Recorded a payment",
  payment_allocated: "Matched a payment",
  payment_reversed: "Reversed a payment",
  lock_override: "Changed access",
  settings_saved: "Changed lock settings",
  reminders_sent: "Sent reminders",
  channel_saved: "Changed a bank / M-Pesa setting",
  c2b_registered: "Registered M-Pesa URLs",
  statement_imported: "Imported a statement",
};

function describe(a) {
  const d = a.detail || {};
  switch (a.action) {
    case "payment_recorded": return `${kes(d.amount)}${d.ref ? ` · ref ${d.ref}` : ""}${d.status === "unmatched" ? " · waiting to be matched" : d.matchedBy ? ` · matched by ${d.matchedBy}` : ""}`;
    case "c2b_registered": return d.response ? `Safaricom: ${d.response}` : "";
    case "charges_added": return `${(d.items || []).map((i) => i.description).join(", ")} · ${d.students} student${d.students === 1 ? "" : "s"}${d.term ? ` · ${d.term}` : ""}`;
    case "charge_voided": return `${kes(d.amount)} · ${d.reason || ""}`;
    case "batch_voided": return `${d.count} item${d.count === 1 ? "" : "s"} · ${d.reason || ""}`;
    case "payment_allocated": return `${kes(d.amount)} · ref ${d.ref}`;
    case "payment_reversed": return `${kes(d.amount)} · ref ${d.ref} · ${d.reason || ""}`;
    case "lock_override": return `${d.mode === "auto" ? "Back to the rule" : d.mode === "unlock" ? "Kept open" : "Paused"}${d.until_date ? ` until ${d.until_date}` : ""}${d.reason ? ` · ${d.reason}` : ""}`;
    case "settings_saved": return d.lock_enabled ? `Locks on: ${(d.lock_features || []).map((f) => FEATURE_LABELS[f] || f).join(", ")} · ${d.lock_mode === "percent" ? `under ${d.lock_threshold}% paid` : `over ${kes(d.lock_threshold, { whole: true })} overdue`} · ${d.lock_grace_days} days grace` : "Locks off";
    case "reminders_sent": return `${d.count} student${d.count === 1 ? "" : "s"}${d.sms ? " · with SMS" : ""}`;
    case "channel_saved": return `${d.key}${d.enabled ? " · shown" : " · hidden"}${d.ipn_enabled ? " · live notifications" : ""}`;
    case "statement_imported": return `${d.source} · ${d.imported} imported, ${d.unmatched} to match, ${d.duplicates} already recorded`;
    default: return "";
  }
}

export default function FeesAudit() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const load = () => API.get(`${FEES_BASE}/admin/audit`, { params: { limit: 300 } }).then((r) => { setRows(Array.isArray(r.data) ? r.data : []); setError(""); }).catch((e) => setError(errMsg(e, "Couldn't load activity.")));
  useEffect(() => { load(); }, []);

  return (
    <Panel title="Fees activity" Icon={History} desc="The latest 300 changes. Payments arriving from M-Pesa and banks are on the Payments tab." actions={<Button size="sm" variant="ghost" Icon={RefreshCw} onClick={load}>Refresh</Button>} bodyStyle={{ padding: rows && rows.length ? 0 : undefined }}>
      {error && <div className="dc-alert" role="alert" style={{ margin: 16 }}><AlertTriangle size={16} /><span>{error}</span></div>}
      {!rows ? <div style={{ display: "grid", gap: 10 }}><Skeleton h={34} /><Skeleton h={34} /><Skeleton h={34} /></div> : rows.length === 0 ? <EmptyState Icon={History} title="No activity yet" /> : (
        <div className="dc-table-wrap" style={{ border: 0, borderRadius: 0, maxHeight: 640 }}>
          <table className="dc-table" aria-label="Fees activity log">
            <thead><tr><th>When</th><th>Who</th><th>What</th><th>Student</th><th>Details</th></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td>{fmtDateTime(a.created_at)}</td>
                  <td>{a.actor}</td>
                  <td>{ACTION[a.action] || a.action}</td>
                  <td>{a.student_name ? <>{a.student_name} <span className="dc-muted">{a.admission_no}</span></> : "—"}</td>
                  <td style={{ whiteSpace: "normal", minWidth: 260 }}>{describe(a)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
