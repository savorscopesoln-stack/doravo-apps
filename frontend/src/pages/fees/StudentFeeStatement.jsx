/* One student's fee account (Fees ▸ Balances ▸ student): totals, lock override, statement,
   reversals and removing charges. Shown in place of the list; Back returns to it. */
import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft, Wallet, Clock, CheckCircle2, FileText, Lock, Unlock, ShieldCheck, Receipt, Download,
  Undo2, Trash2, AlertTriangle, Phone,
} from "lucide-react";
import API from "../../api";
import { Panel, MetricStrip, Button, Badge, EmptyState, Skeleton, Tabs } from "../../components/dashboard/DashboardKit";
import BrandLogo from "../../components/fees/BrandLogo";
import ManualPaymentForm from "./ManualPaymentForm";
import {
  FEES_BASE, kes, fmtDate, fmtDateTime, todayISO, errMsg, downloadReceipt, downloadStatement, PAYMENT_STATUS, FEATURE_LABELS, displayPhone,
} from "../../utils/studentFees";

const CSS = `
.st-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 18px; }
.st-name { margin: 0; font-size: 18px; font-weight: 600; color: var(--text); letter-spacing: -0.01em; }
.st-sub { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 13px; color: var(--text-muted); margin-top: 4px; }
.st-sub span { display: inline-flex; align-items: center; gap: 5px; }
.st-stack { display: grid; gap: 20px; }
.st-stack > .dc-metrics { margin-bottom: 0; }
.st-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: start; }
@media (max-width: 640px) { .fs-metrics .dc-metric-value { font-size: 20px; } .fs-metrics .dc-metric { padding: 14px 14px; } }
@media (max-width: 1080px) { .st-grid { grid-template-columns: minmax(0, 1fr); } }
.st-seg { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
@media (max-width: 560px) { .st-seg { grid-template-columns: minmax(0, 1fr); } }
.st-opt { display: grid; gap: 4px; padding: 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--card); cursor: pointer; text-align: left; color: var(--text); font: inherit; }
.st-opt:hover { border-color: var(--border-strong); }
.st-opt[aria-pressed='true'] { border-color: var(--primary); background: var(--primary-tint); }
.st-opt-title { display: flex; align-items: center; gap: 7px; font-size: 13.5px; font-weight: 600; }
.st-opt-sub { font-size: 12px; color: var(--text-muted); line-height: 1.4; }
.st-amt { text-align: right; font-variant-numeric: tabular-nums; }
.st-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; }
.st-inline-row td { background: var(--hover); white-space: normal; }
.st-inline-form { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.st-inline-form .dc-input { flex: 1; min-width: 220px; }
.st-state { display: flex; align-items: center; gap: 10px; padding: 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); margin-bottom: 14px; font-size: 13.5px; color: var(--text); }
.st-state[data-tone='danger'] { background: var(--destructive-tint); border-color: color-mix(in srgb, var(--destructive) 30%, transparent); }
.st-state[data-tone='success'] { background: var(--success-tint); border-color: color-mix(in srgb, var(--success) 30%, transparent); }
.st-state[data-tone='info'] { background: var(--info-tint); border-color: color-mix(in srgb, var(--info) 30%, transparent); }
`;

export default function StudentFeeStatement({ studentId, onClose, notify }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("payments");
  const [mode, setMode] = useState("auto");
  const [until, setUntil] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [ovError, setOvError] = useState("");
  const [rowAction, setRowAction] = useState(null); // { kind: "reverse"|"void", id }
  const [rowReason, setRowReason] = useState("");
  const [rowBusy, setRowBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await API.get(`${FEES_BASE}/admin/students/${studentId}`);
      setD(r.data);
      setMode(r.data.override ? r.data.override.mode : "auto");
      setUntil(r.data.override?.until_date ? String(r.data.override.until_date).slice(0, 10) : "");
      setReason("");
      setError("");
    } catch (e) {
      setError(errMsg(e, "Couldn't load this student's account."));
    }
  }, [studentId]);
  useEffect(() => { load(); }, [load]);

  async function saveOverride() {
    setOvError("");
    if (mode !== "auto" && reason.trim().length < 3) return setOvError("Give a reason. It is kept in the activity log.");
    if (until && until < todayISO()) return setOvError("The end date must be today or later.");
    setSaving(true);
    try {
      await API.post(`${FEES_BASE}/admin/students/${studentId}/override`, { mode, until_date: mode === "auto" ? null : until || null, reason: reason.trim() });
      notify(mode === "auto" ? "Access now follows the fee rule." : mode === "unlock" ? "Features reopened for this student." : "Features paused for this student.");
      await load();
    } catch (e) {
      setOvError(errMsg(e));
    } finally {
      setSaving(false);
    }
    return undefined;
  }

  async function confirmRow() {
    if (rowReason.trim().length < 3) return;
    setRowBusy(true);
    try {
      if (rowAction.kind === "reverse") await API.post(`${FEES_BASE}/admin/payments/${rowAction.id}/reverse`, { reason: rowReason.trim() });
      else await API.post(`${FEES_BASE}/admin/charges/${rowAction.id}/void`, { reason: rowReason.trim() });
      notify(rowAction.kind === "reverse" ? "Payment reversed." : "Fee item removed.");
      setRowAction(null); setRowReason("");
      await load();
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setRowBusy(false);
    }
  }

  const back = <Button Icon={ArrowLeft} onClick={onClose}>Back to balances</Button>;

  if (error && !d) {
    return (
      <div>
        <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span style={{ flex: 1 }}>{error}</span><Button size="sm" onClick={load}>Retry</Button></div>
        {back}
      </div>
    );
  }
  if (!d) return <div style={{ display: "grid", gap: 12 }}><Skeleton h={28} w="30%" /><Skeleton h={90} /><Skeleton h={200} /></div>;

  const t = d.totals;
  const acc = d.access || {};
  const inlineRow = (cols) => (
    <tr className="st-inline-row">
      <td colSpan={cols}>
        <div className="st-inline-form">
          <span style={{ fontSize: 13, fontWeight: 500 }}>{rowAction.kind === "reverse" ? "Reverse this payment?" : "Remove this fee item?"}</span>
          <input className="dc-input" autoFocus value={rowReason} onChange={(e) => setRowReason(e.target.value)} placeholder={rowAction.kind === "reverse" ? "Reason, e.g. cheque bounced" : "Reason, e.g. billed twice"} aria-label="Reason" />
          <Button size="sm" variant="danger" loading={rowBusy} disabled={rowBusy || rowReason.trim().length < 3} onClick={confirmRow}>{rowAction.kind === "reverse" ? "Reverse" : "Remove"}</Button>
          <Button size="sm" onClick={() => { setRowAction(null); setRowReason(""); }}>Cancel</Button>
        </div>
      </td>
    </tr>
  );

  return (
    <div className="st-stack">
      <style>{CSS}</style>
      <div className="st-head" style={{ marginBottom: 0 }}>
        <div style={{ minWidth: 0 }}>
          <h2 className="st-name">{d.student.name}</h2>
          <div className="st-sub">
            <span>{d.student.admissionNo}</span>
            {d.student.studentClass && <span>{d.student.studentClass}</span>}
            {d.student.phone && <span><Phone size={13} />{displayPhone(d.student.phone)}</span>}
          </div>
        </div>
        {back}
      </div>

      <div className="fs-metrics"><MetricStrip
        items={[
          { label: t.balance < 0 ? "Credit" : "Balance", value: kes(Math.abs(t.balance)), Icon: Wallet, foot: t.balance <= 0 ? "Fully paid" : "Still to pay" },
          { label: "Overdue", value: kes(t.overdue), Icon: Clock, foot: t.overdue > 0 ? "Past due date + grace" : "Nothing overdue" },
          { label: "Paid", value: kes(t.paid), Icon: CheckCircle2, foot: `${d.payments.filter((p) => p.status === "confirmed").length} confirmed payments` },
          { label: "Billed", value: kes(t.charged), Icon: FileText, foot: `${d.charges.length} fee items` },
        ]}
      /></div>

      <div className="st-grid">
        <Panel title="Feature access" Icon={ShieldCheck} desc="Override the fee rule for this student only.">
          <div className="st-state" data-tone={acc.locked ? "danger" : acc.reason === "unlocked_by_admin" ? "info" : "success"}>
            {acc.locked ? <Lock size={16} /> : <Unlock size={16} />}
            <span>
              {acc.locked
                ? `Paused: ${(acc.features || []).map((f) => FEATURE_LABELS[f] || f).join(", ")}${acc.reason === "manual" ? " (locked by the office)" : ""}.`
                : acc.reason === "unlocked_by_admin"
                  ? `Kept open by the office${d.override?.until_date ? ` until ${fmtDate(d.override.until_date)}` : ""}.`
                  : "All features open."}
            </span>
          </div>
          <div className="st-seg" role="group" aria-label="Access mode">
            <button type="button" className="st-opt" aria-pressed={String(mode === "auto")} onClick={() => setMode("auto")}>
              <span className="st-opt-title"><ShieldCheck size={15} />Follow the rule</span>
              <span className="st-opt-sub">Pauses and reopens with the balance</span>
            </button>
            <button type="button" className="st-opt" aria-pressed={String(mode === "unlock")} onClick={() => setMode("unlock")}>
              <span className="st-opt-title"><Unlock size={15} />Keep open</span>
              <span className="st-opt-sub">E.g. guardian agreed a payment plan</span>
            </button>
            <button type="button" className="st-opt" aria-pressed={String(mode === "lock")} onClick={() => setMode("lock")}>
              <span className="st-opt-title"><Lock size={15} />Pause now</span>
              <span className="st-opt-sub">Pause the chosen features regardless</span>
            </button>
          </div>
          {mode !== "auto" && (
            <div className="dc-form-2" style={{ marginTop: 14 }}>
              <label className="dc-field">
                <span className="dc-field-label">Until (optional)</span>
                <input className="dc-input" type="date" min={todayISO()} value={until} onChange={(e) => setUntil(e.target.value)} />
              </label>
              <label className="dc-field">
                <span className="dc-field-label">Reason</span>
                <input className="dc-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Kept in the activity log" maxLength={300} />
              </label>
            </div>
          )}
          {ovError && <div className="dc-field-hint" data-tone="danger" role="alert" style={{ marginTop: 10 }}>{ovError}</div>}
          <div style={{ marginTop: 14, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <Button variant="primary" loading={saving} disabled={saving} onClick={saveOverride}>Save access</Button>
            {d.override && <span className="dc-field-hint">Current: {d.override.mode === "unlock" ? "kept open" : "paused"} by {d.override.set_by || "office"}{d.override.reason ? `, “${d.override.reason}”` : ""}</span>}
          </div>
        </Panel>

        <Panel title="Record a payment" Icon={Receipt} desc="Cash, cheque, deposit slip or transfer received at the office.">
          <ManualPaymentForm student={d.student} notify={notify} onDone={load} />
        </Panel>
      </div>

      <Panel
        title="Statement"
        Icon={FileText}
        actions={<>
          <Button size="sm" Icon={Download} onClick={() => downloadStatement({ admin: true, studentId, name: d.student?.name }).catch((e) => notify(errMsg(e), "error"))}>PDF</Button>
          <Tabs tabs={[{ key: "payments", label: "Payments", count: d.payments.length }, { key: "charges", label: "Fee items", count: d.charges.length }]} value={tab} onChange={(k) => { setTab(k); setRowAction(null); }} />
        </>}
        bodyStyle={{ padding: 0 }}
      >
        {tab === "payments" ? (
          d.payments.length === 0 ? <div style={{ padding: 20 }}><EmptyState Icon={Receipt} title="No payments yet" /></div> : (
            <div className="dc-table-wrap" style={{ border: 0, borderRadius: 0, maxHeight: 520 }}>
              <table className="dc-table" aria-label={`Fee payments, ${d.student.name}`}>
                <thead><tr><th>Received</th><th>Receipt</th><th>Channel</th><th>Reference</th><th>Payer</th><th className="st-amt">Amount</th><th>Status</th><th aria-label="Actions" /></tr></thead>
                <tbody>
                  {d.payments.map((p) => (
                    <React.Fragment key={p.id}>
                      <tr>
                        <td>{fmtDateTime(p.paid_at)}</td>
                        <td className="st-mono">{p.receiptNo}</td>
                        <td><span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><BrandLogo of={p} height={20} />{p.bankName && p.bankName !== "M-Pesa" ? (p.channel === "bank_ipn" ? p.bankName : `${p.bankName} · ${p.channelLabel}`) : p.channelLabel}</span></td>
                        <td className="st-mono">{p.reference}</td>
                        <td>{p.payer_name || (p.payer_phone ? displayPhone(p.payer_phone) : p.recorded_by || "—")}</td>
                        <td className="st-amt">{kes(p.amount)}</td>
                        <td><Badge tone={(PAYMENT_STATUS[p.status] || {}).tone}>{(PAYMENT_STATUS[p.status] || {}).label || p.status}</Badge>{p.reversed_reason && <div className="dc-muted" style={{ fontSize: 12, marginTop: 3 }}>{p.reversed_reason}</div>}</td>
                        <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                          {p.status === "confirmed" && (
                            <>
                              <Button size="sm" variant="ghost" Icon={Download} onClick={() => downloadReceipt(p.id, { admin: true, receiptNo: p.receiptNo }).catch((e) => notify(errMsg(e), "error"))}>Receipt</Button>
                              <Button size="sm" variant="ghost" Icon={Undo2} onClick={() => { setRowAction({ kind: "reverse", id: p.id }); setRowReason(""); }}>Reverse</Button>
                            </>
                          )}
                        </td>
                      </tr>
                      {rowAction?.kind === "reverse" && rowAction.id === p.id && inlineRow(8)}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : d.charges.length === 0 ? <div style={{ padding: 20 }}><EmptyState Icon={FileText} title="No fee items" /></div> : (
          <div className="dc-table-wrap" style={{ border: 0, borderRadius: 0, maxHeight: 520 }}>
            <table className="dc-table" aria-label={`Fee items, ${d.student.name}`}>
              <thead><tr><th>Billed</th><th>Item</th><th>Term</th><th>Due</th><th>Batch</th><th className="st-amt">Amount</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {d.charges.map((c) => (
                  <React.Fragment key={c.id}>
                    <tr>
                      <td>{fmtDate(c.created_at)}</td>
                      <td>{c.description}{c.category ? <span className="dc-muted"> · {c.category}</span> : null}</td>
                      <td>{[c.term, c.academic_year].filter(Boolean).join(" ") || "—"}</td>
                      <td>{c.due_date ? fmtDate(c.due_date) : "—"}</td>
                      <td className="st-mono">{c.batch_id || "—"}</td>
                      <td className="st-amt">{kes(c.amount)}</td>
                      <td style={{ textAlign: "right" }}><Button size="sm" variant="ghost" Icon={Trash2} onClick={() => { setRowAction({ kind: "void", id: c.id }); setRowReason(""); }}>Remove</Button></td>
                    </tr>
                    {rowAction?.kind === "void" && rowAction.id === c.id && inlineRow(7)}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
