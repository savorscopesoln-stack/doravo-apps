/* Fees ▸ Payments — everything received from M-Pesa, banks, cards, statements and the office.
   "To match" = money that arrived without a recognisable admission number; pick the student to
   credit it. Reversals keep the row (with the reason) so the audit trail stays complete. */
import React, { useCallback, useEffect, useState } from "react";
import { Receipt, Search, Download, Undo2, Link2, Plus, AlertTriangle, RefreshCw, X } from "lucide-react";
import API from "../../api";
import { Panel, Button, Badge, EmptyState, Skeleton } from "../../components/dashboard/DashboardKit";
import StudentPicker from "../../components/fees/StudentPicker";
import ManualPaymentForm from "./ManualPaymentForm";
import BrandLogo from "../../components/fees/BrandLogo";
import { FEES_BASE, kes, fmtDateTime, errMsg, downloadReceipt, PAYMENT_STATUS, displayPhone } from "../../utils/studentFees";

const STATUS = [
  { key: "", label: "All payments" },
  { key: "unmatched", label: "To match" },
  { key: "confirmed", label: "Confirmed" },
  { key: "reversed", label: "Reversed" },
];

const CSS = `
.fp-bar { display: grid; grid-template-columns: minmax(0, 1fr) 170px 150px 150px; gap: 10px; margin-bottom: 14px; }
@media (max-width: 900px) { .fp-bar { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .fp-bar > :first-child { grid-column: 1 / -1; } }
.fp-amt { text-align: right; font-variant-numeric: tabular-nums; }
.fp-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; }
.fp-sub { font-size: 12px; color: var(--text-muted); margin-top: 2px; width: 260px; white-space: normal; }
.fp-inline-row td { background: var(--hover); white-space: normal; }
.fp-inline { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px; align-items: start; }
@media (max-width: 720px) { .fp-inline { grid-template-columns: minmax(0, 1fr); } }
.fp-total { margin-top: 12px; font-size: 12.5px; color: var(--text-muted); }
.fp-total b { color: var(--text); font-variant-numeric: tabular-nums; }
`;

export default function FeesPayments({ notify, params, go, onUnmatched }) {
  const status = STATUS.some((s) => s.key === (params.get("status") || "")) ? params.get("status") || "" : "";
  const [showForm, setShowForm] = useState(params.get("record") === "1");
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [action, setAction] = useState(null); // { kind: "match"|"reverse", id }
  const [pick, setPick] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await API.get(`${FEES_BASE}/admin/payments`, { params: { status: status || undefined, search: search.trim() || undefined, from: from || undefined, to: to || undefined, limit: 1000 } });
      const list = Array.isArray(r.data) ? r.data : [];
      setRows(list);
      if (!status) onUnmatched?.(list.filter((p) => p.status === "unmatched").length);
      if (status === "unmatched") onUnmatched?.(list.length);
      setError("");
    } catch (e) {
      setError(errMsg(e, "Couldn't load payments."));
    }
  }, [status, search, from, to, onUnmatched]);
  useEffect(() => { const t = setTimeout(load, search ? 300 : 0); return () => clearTimeout(t); }, [load, search]);

  async function doMatch(p) {
    if (!pick) return;
    setBusy(true);
    try {
      await API.post(`${FEES_BASE}/admin/payments/${p.id}/allocate`, { student_id: pick.id });
      notify(`${kes(p.amount)} credited to ${pick.name}.`);
      setAction(null); setPick(null);
      load();
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  }
  async function doReverse(p) {
    if (reason.trim().length < 3) return;
    setBusy(true);
    try {
      await API.post(`${FEES_BASE}/admin/payments/${p.id}/reverse`, { reason: reason.trim() });
      notify(`Payment ${p.receiptNo} reversed.`);
      setAction(null); setReason("");
      load();
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  }

  const total = (rows || []).filter((p) => p.status !== "reversed").reduce((a, p) => a + p.amount, 0);

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <style>{CSS}</style>
      {showForm && (
        <Panel title="Record a payment" Icon={Plus} desc="Cash, cheque, deposit slip or transfer received at the office." actions={<Button size="sm" variant="ghost" Icon={X} onClick={() => setShowForm(false)}>Close</Button>}>
          <ManualPaymentForm notify={notify} onDone={load} />
        </Panel>
      )}

      <Panel
        title="Payments"
        Icon={Receipt}
        desc={status === "unmatched" ? "Arrived without a recognisable admission number. Pick the student each one belongs to." : "Every payment from every channel. Receipts are numbered FR-000001 onwards."}
        actions={<>
          <Button size="sm" variant="ghost" Icon={RefreshCw} onClick={load}>Refresh</Button>
          {!showForm && <Button size="sm" variant="primary" Icon={Plus} onClick={() => setShowForm(true)}>Record payment</Button>}
        </>}
      >
        <div className="fp-bar">
          <div className="dc-input-wrap">
            <Search size={15} />
            <input className="dc-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search reference, student, payer or account" aria-label="Search payments" />
          </div>
          <select className="dc-select" value={status} onChange={(e) => go("payments", { status: e.target.value })} aria-label="Status">
            {STATUS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          <input className="dc-input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
          <input className="dc-input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
        </div>

        {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span style={{ flex: 1 }}>{error}</span><Button size="sm" onClick={load}>Retry</Button></div>}

        {!rows ? <div style={{ display: "grid", gap: 10 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={36} />)}</div> : rows.length === 0 ? (
          <EmptyState Icon={Receipt} title={status === "unmatched" ? "Nothing waiting to be matched" : "No payments found"} hint={status === "unmatched" ? "Every payment found its student." : "Change the filters or dates."} />
        ) : (
          <>
            <div className="dc-table-wrap" style={{ maxHeight: 600 }}>
              <table className="dc-table" aria-label={status === "unmatched" ? "Payments to match" : "Fee payments"}>
                <thead><tr><th>Received</th><th>Receipt</th><th>Student</th><th>Channel</th><th>Reference</th><th>Payer / account</th><th className="fp-amt">Amount</th><th>Status</th><th aria-label="Actions" /></tr></thead>
                <tbody>
                  {rows.map((p) => {
                    const st = PAYMENT_STATUS[p.status] || { label: p.status };
                    const open = action && action.id === p.id;
                    return (
                      <React.Fragment key={p.id}>
                        <tr>
                          <td>{fmtDateTime(p.paid_at)}</td>
                          <td className="fp-mono">{p.receiptNo}</td>
                          <td>{p.student_name ? <><div style={{ fontWeight: 500 }}>{p.student_name}</div><div className="fp-sub">{p.admission_no}{p.student_class ? ` · ${p.student_class}` : ""}</div></> : <span className="dc-muted">Not matched</span>}</td>
                          <td><span style={{ display: "inline-flex", alignItems: "flex-start", gap: 8 }}><BrandLogo of={p} height={22} />{p.bankName && p.bankName !== "M-Pesa" ? <span><div>{p.bankName}</div><div className="fp-sub">{p.channelLabel}</div></span> : <span>{p.channelLabel}</span>}</span></td>
                          <td className="fp-mono">{p.reference}</td>
                          <td>
                            <div>{p.payer_name || (p.payer_phone ? displayPhone(p.payer_phone) : p.recorded_by || "—")}</div>
                            {(p.account_ref || p.narration) && <div className="fp-sub">{[p.account_ref && `A/C ${p.account_ref}`, p.narration].filter(Boolean).join(" · ")}</div>}
                          </td>
                          <td className="fp-amt">{kes(p.amount)}</td>
                          <td><Badge tone={st.tone}>{st.label}</Badge>{p.reversed_reason && <div className="fp-sub">{p.reversed_reason}</div>}</td>
                          <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                            {p.status === "unmatched" && <Button size="sm" variant="primary" Icon={Link2} onClick={() => { setAction({ kind: "match", id: p.id }); setPick(null); }}>Match</Button>}
                            {p.status === "confirmed" && (
                              <>
                                <Button size="sm" variant="ghost" Icon={Download} onClick={() => downloadReceipt(p.id, { admin: true, receiptNo: p.receiptNo }).catch((e) => notify(errMsg(e), "error"))}>Receipt</Button>
                                <Button size="sm" variant="ghost" Icon={Undo2} onClick={() => { setAction({ kind: "reverse", id: p.id }); setReason(""); }}>Reverse</Button>
                              </>
                            )}
                          </td>
                        </tr>
                        {open && (
                          <tr className="fp-inline-row">
                            <td colSpan={9}>
                              {action.kind === "match" ? (
                                <div className="fp-inline">
                                  <StudentPicker value={pick} onChange={setPick} autoFocus placeholder={`Who paid ${kes(p.amount)}? Search name or admission no.`} />
                                  <Button variant="primary" loading={busy} disabled={!pick || busy} onClick={() => doMatch(p)}>Credit student</Button>
                                  <Button onClick={() => setAction(null)}>Cancel</Button>
                                </div>
                              ) : (
                                <div className="fp-inline">
                                  <input className="dc-input" autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for reversing, e.g. cheque bounced" aria-label="Reason" />
                                  <Button variant="danger" loading={busy} disabled={reason.trim().length < 3 || busy} onClick={() => doReverse(p)}>Reverse {kes(p.amount)}</Button>
                                  <Button onClick={() => setAction(null)}>Cancel</Button>
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="fp-total">{rows.length} payment{rows.length === 1 ? "" : "s"} · total (excluding reversed) <b>{kes(total)}</b></div>
          </>
        )}
      </Panel>
    </div>
  );
}
