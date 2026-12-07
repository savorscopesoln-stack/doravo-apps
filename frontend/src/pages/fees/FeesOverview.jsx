import React, { useCallback, useEffect, useState } from "react";
import {
  Wallet, TrendingUp, Users, AlertTriangle, Receipt, FilePlus2, Upload, Bell, Lock, RefreshCw,
} from "lucide-react";
import API from "../../api";
import { Panel, MetricStrip, Button, Badge, ProgressBar, EmptyState, Skeleton } from "../../components/dashboard/DashboardKit";
import BrandLogo from "../../components/fees/BrandLogo";
import { banner } from "../../utils/paymentBrands";
import { FEES_BASE, kes, kesShort, fmtDateTime, errMsg, PAYMENT_STATUS } from "../../utils/studentFees";

const CSS = `
.fo-grid { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 20px; align-items: start; }
@media (max-width: 1080px) { .fo-grid { grid-template-columns: minmax(0, 1fr); } }
.fo-stack { display: grid; gap: 20px; }
.fo-stack > .dc-metrics { margin-bottom: 0; }
.fo-ch { display: grid; gap: 14px; }
.fo-ch-row { display: grid; gap: 6px; }
.fo-ch-top { display: flex; justify-content: space-between; gap: 12px; font-size: 13.5px; }
.fo-ch-name { color: var(--text); font-weight: 500; }
.fo-ch-val { color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.fo-actions { display: grid; gap: 10px; }
.fo-action { display: flex; align-items: center; gap: 12px; padding: 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--card);
  cursor: pointer; text-align: left; color: var(--text); font: inherit; width: 100%; }
.fo-action:hover { border-color: var(--border-strong); background: var(--hover); }
.fo-action-icon { width: 34px; height: 34px; border-radius: 8px; display: grid; place-items: center; background: var(--primary-tint); color: var(--primary); flex: none; }
.fo-action-title { display: block; font-size: 13.5px; font-weight: 600; }
.fo-action-sub { display: block; font-size: 12.5px; color: var(--text-muted); margin-top: 2px; }
.fo-amt { text-align: right; font-variant-numeric: tabular-nums; }
`;

export default function FeesOverview({ go, notify, onUnmatched }) {
  const [o, setO] = useState(null);
  const [recent, setRecent] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([
        API.get(`${FEES_BASE}/admin/overview`),
        API.get(`${FEES_BASE}/admin/payments`, { params: { limit: 8 } }),
      ]);
      setO(a.data);
      setRecent(Array.isArray(b.data) ? b.data.slice(0, 8) : []);
      onUnmatched?.(a.data.unmatchedCount || 0);
      setError("");
    } catch (e) {
      setError(errMsg(e, "Couldn't load the fees overview."));
    }
  }, [onUnmatched]);
  useEffect(() => { load(); }, [load]);

  async function remind() {
    setBusy(true);
    try {
      const r = await API.post(`${FEES_BASE}/admin/reminders`, { filter: "overdue" });
      notify(r.data.sent ? `Reminder sent to ${r.data.sent} student${r.data.sent === 1 ? "" : "s"}${r.data.sms ? " (in-app and SMS)" : ""}.` : "No student has an overdue balance.");
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  }

  if (error && !o) {
    return <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span style={{ flex: 1 }}>{error}</span><Button size="sm" onClick={load}>Retry</Button></div>;
  }

  const channelMax = o ? Math.max(1, ...o.byChannel.map((c) => c.amount)) : 1;

  return (
    <div className="fo-stack">
      <style>{CSS}</style>
      <MetricStrip
        loading={!o}
        items={o ? [
          { label: "Collected", value: kesShort(o.collected), Icon: Wallet, foot: `of ${kes(o.charged, { whole: true })} billed` },
          { label: "Outstanding", value: kesShort(o.outstanding), Icon: TrendingUp, foot: `${o.studentsOwing} of ${o.studentsTotal} students owe` },
          { label: "Collection rate", value: o.collectionRate == null ? "—" : `${o.collectionRate}%`, Icon: Receipt, foot: `${kes(o.collected30d, { whole: true })} in the last 30 days` },
          { label: "Features paused", value: o.studentsLocked, Icon: Lock, foot: o.studentsLocked ? "students locked for fees" : "no student locked" },
        ] : [{ label: "a" }, { label: "b" }, { label: "c" }, { label: "d" }]}
      />

      {o && o.unmatchedCount > 0 && (
        <div className="dc-inline" data-tone="warning" style={{ marginTop: 0 }}>
          <AlertTriangle size={15} />
          <span className="dc-inline-text">{o.unmatchedCount} payment{o.unmatchedCount === 1 ? "" : "s"} ({kes(o.unmatchedAmount)}) arrived without a recognisable admission number and need matching to a student.</span>
          <Button size="sm" variant="primary" onClick={() => go("payments", { status: "unmatched" })}>Match payments</Button>
        </div>
      )}

      <div className="fo-grid">
        <div className="fo-stack">
          <Panel title="Collected by channel" Icon={TrendingUp} desc="Confirmed payments, all time." actions={<Button size="sm" variant="ghost" Icon={RefreshCw} onClick={load}>Refresh</Button>}>
            {!o ? (
              <div style={{ display: "grid", gap: 12 }}><Skeleton h={14} /><Skeleton h={14} /><Skeleton h={14} /></div>
            ) : o.byChannel.length === 0 ? (
              <EmptyState Icon={Wallet} title="No payments yet" hint="Payments from M-Pesa, banks and the office appear here." />
            ) : (
              <div className="fo-ch">
                {o.byChannel.slice().sort((a, b) => b.amount - a.amount).map((c) => (
                  <div className="fo-ch-row" key={c.channel}>
                    <div className="fo-ch-top"><span className="fo-ch-name" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><BrandLogo of={c.channel} height={18} />{c.label}</span><span className="fo-ch-val">{kes(c.amount)} · {c.count}</span></div>
                    <ProgressBar value={c.amount} max={channelMax} />
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Latest payments" Icon={Receipt} actions={<Button size="sm" onClick={() => go("payments")}>All payments</Button>} bodyStyle={{ padding: recent.length ? 0 : undefined }}>
            {recent.length === 0 ? (
              <EmptyState Icon={Receipt} title="Nothing received yet" />
            ) : (
              <div className="dc-table-wrap" style={{ border: 0, borderRadius: 0 }}>
                <table className="dc-table" aria-label="Latest fee payments">
                  <thead><tr><th>Received</th><th>Student</th><th>Channel</th><th className="fo-amt">Amount</th><th>Status</th></tr></thead>
                  <tbody>
                    {recent.map((p) => (
                      <tr key={p.id}>
                        <td>{fmtDateTime(p.paid_at)}</td>
                        <td>{p.student_name ? <>{p.student_name} <span className="dc-muted">{p.admission_no}</span></> : <span className="dc-muted">{p.account_ref || p.payer_name || "Unknown payer"}</span>}</td>
                        <td><span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><BrandLogo of={p} height={18} />{p.bankName && p.bankName !== "M-Pesa" ? `${p.bankName}` : p.channelLabel}</span></td>
                        <td className="fo-amt">{kes(p.amount)}</td>
                        <td><Badge tone={(PAYMENT_STATUS[p.status] || {}).tone}>{(PAYMENT_STATUS[p.status] || {}).label || p.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <Panel title="Common tasks" Icon={FilePlus2}>
          <div className="fo-actions">
            <button type="button" className="fo-action" onClick={() => go("billing")}>
              <span className="fo-action-icon"><FilePlus2 size={16} /></span>
              <span><span className="fo-action-title">Bill a class</span><span className="fo-action-sub">Add term fees for whole classes or single students</span></span>
            </button>
            <button type="button" className="fo-action" onClick={() => go("payments", { record: 1 })}>
              <span className="fo-action-icon"><Receipt size={16} /></span>
              <span><span className="fo-action-title">Record a payment</span><span className="fo-action-sub">Cash, cheque, deposit slip or transfer received at the office</span></span>
            </button>
            <button type="button" className="fo-action" onClick={() => go("import")}>
              <span className="fo-action-icon"><Upload size={16} /></span>
              <span><span className="fo-action-title">Import a bank statement</span><span className="fo-action-sub">CSV or Excel from any Kenyan bank or the M-Pesa portal</span></span>
            </button>
            <button type="button" className="fo-action" onClick={remind} disabled={busy}>
              <span className="fo-action-icon"><Bell size={16} /></span>
              <span><span className="fo-action-title">{busy ? "Sending…" : "Remind overdue students"}</span><span className="fo-action-sub">In-app notice now, SMS if switched on under Locks & notices</span></span>
            </button>
            <button type="button" className="fo-action" onClick={() => go("students", { filter: "locked" })}>
              <span className="fo-action-icon"><Users size={16} /></span>
              <span><span className="fo-action-title">See locked students</span><span className="fo-action-sub">Unlock someone for a few days or lock manually</span></span>
            </button>
          </div>
        </Panel>
      </div>

      <Panel title="Ways students can pay" Icon={Wallet} desc="Shown on the student Fees page. Set up banks and M-Pesa under Banks & M-Pesa.">
        <img src={banner("we-accept-channels")} alt="We accept M-Pesa, PesaLink, Pesapal, Visa and Mastercard" style={{ width: "100%", height: "auto", display: "block" }} />
      </Panel>
    </div>
  );
}
