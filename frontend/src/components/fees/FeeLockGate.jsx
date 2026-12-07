/* FeeLockGate — wraps the student portal's page content (StudentLayout → <Outlet/>).
   When the admin has paused a feature for students with overdue fees, the matching pages show
   this notice instead of their content. The backend enforces the same rule (HTTP 402), so this
   is the friendly face of the lock, not the lock itself.
   Features the backend only blocks for new requests (leave, council) keep the page visible
   with a notice above it. */
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock, Wallet, ArrowRight } from "lucide-react";
import { Button } from "../dashboard/DashboardKit";
import API from "../../api";
import { featureForPath, getFeeAccess, kes, FEATURE_LABELS, FEES_LOCKED_EVENT, installFeeLockInterceptor } from "../../utils/studentFees";

// Any 402 FEES_LOCKED from a guarded API call re-checks the gate (no edit to api.js needed).
installFeeLockInterceptor(API);

const CSS = `
.flg { display: grid; padding: 0 0 24px; font-family: 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
.flg-card { width: 100%; border: 1px solid var(--border); border-radius: var(--radius); background: var(--card); padding: 28px; display: grid; gap: 18px; }
.flg-head { display: flex; gap: 14px; align-items: flex-start; }
.flg-icon { width: 42px; height: 42px; border-radius: 10px; display: grid; place-items: center; flex: none; background: var(--warning-tint); color: var(--warning); }
.flg-title { margin: 0; font-size: 18px; font-weight: 600; color: var(--text); letter-spacing: -0.01em; }
.flg-msg { margin: 6px 0 0; font-size: 14px; line-height: 1.55; color: var(--text-secondary); }
.flg-facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; }
.flg-fact { padding: 12px 14px; }
.flg-fact + .flg-fact { box-shadow: inset 1px 0 0 var(--border); }
.flg-fact-label { font-size: 12px; color: var(--text-muted); }
.flg-fact-value { margin-top: 4px; font-size: 16px; font-weight: 600; color: var(--text); font-variant-numeric: tabular-nums; }
.flg-list { margin: 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 6px; }
.flg-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.flg-note { font-size: 12.5px; color: var(--text-muted); }
`;

export default function FeeLockGate({ path, children }) {
  const navigate = useNavigate();
  const rule = featureForPath(path);
  const [access, setAccess] = useState(null);

  useEffect(() => {
    let alive = true;
    if (!rule) { setAccess(null); return undefined; }
    getFeeAccess().then((a) => alive && setAccess(a));
    const onLocked = () => getFeeAccess({ force: true }).then((a) => alive && setAccess(a));
    window.addEventListener(FEES_LOCKED_EVENT, onLocked);
    return () => { alive = false; window.removeEventListener(FEES_LOCKED_EVENT, onLocked); };
  }, [rule?.feature]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!rule || !access || !access.locked || !(access.features || []).includes(rule.feature)) return children;

  const name = FEATURE_LABELS[rule.feature] || "This page";
  const notice = (
    <section className="flg-card" role="alert" aria-live="polite">
      <style>{CSS}</style>
      <div className="flg-head">
        <span className="flg-icon"><Lock size={20} strokeWidth={2} /></span>
        <div style={{ minWidth: 0 }}>
          <h2 className="flg-title">{rule.readOnlyOpen ? `New ${name.toLowerCase()} are paused` : `${name} is paused`}</h2>
          <p className="flg-msg">{access.message}</p>
        </div>
      </div>
      <div className="flg-facts">
        <div className="flg-fact"><div className="flg-fact-label">Fees balance</div><div className="flg-fact-value">{kes(access.balance)}</div></div>
        <div className="flg-fact"><div className="flg-fact-label">Overdue</div><div className="flg-fact-value">{kes(access.overdue)}</div></div>
      </div>
      {(access.features || []).length > 1 && (
        <div>
          <div className="flg-note" style={{ marginBottom: 8 }}>Paused until fees are cleared</div>
          <ul className="flg-list">
            {access.features.map((f) => <li key={f} className="dc-badge" data-tone="warning">{FEATURE_LABELS[f] || f}</li>)}
          </ul>
        </div>
      )}
      <div className="flg-actions">
        <Button variant="primary" Icon={Wallet} onClick={() => navigate("/student/fees")}>Pay fees</Button>
        <span className="flg-note">Access returns as soon as the payment is confirmed, usually within a minute.</span>
      </div>
    </section>
  );

  if (rule.readOnlyOpen) {
    return (
      <>
        <div className="dc-inline" data-tone="warning" style={{ marginTop: 0, marginBottom: 16 }}>
          <Lock size={15} />
          <span className="dc-inline-text">{rule.feature === "registration"
            ? (access.registration && access.registration.toPay > 0
              ? `Course registration opens once ${access.registration.minPercent}% of your fees is paid. You have paid ${access.registration.paidPercent}%; pay ${kes(access.registration.toPay)} more to register.`
              : `Course registration is paused because your fees are overdue (${kes(access.overdue)}).`)
            : `New ${name.toLowerCase()} are paused because your fees are overdue (${kes(access.overdue)}).`}</span>
          <Button size="sm" Icon={ArrowRight} onClick={() => navigate("/student/fees")}>Pay fees</Button>
        </div>
        {children}
      </>
    );
  }
  return <div className="flg">{notice}</div>;
}
