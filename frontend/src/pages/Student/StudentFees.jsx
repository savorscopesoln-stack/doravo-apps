/* Student ▸ Fees & Finance — balance, paying (M-Pesa prompt, card, paybill/bank), statement and receipts.
   Data: GET /student-fees/me. Paying: POST /student-fees/me/pay/mpesa | /me/pay/card, then poll
   GET /student-fees/me/intents/:id until M-Pesa / Pesapal confirms. */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Wallet, RefreshCw, Smartphone, CreditCard, Landmark, Copy, Check, Download, Lock,
  CheckCircle2, XCircle, Receipt, FileText, Clock,
} from "lucide-react";
import API from "../../api";
import BrandLogo, { brandKeyFor } from "../../components/fees/BrandLogo";
import StudentFeeStructures from "../../components/fees/StudentFeeStructures";
import { banner } from "../../utils/paymentBrands";
import {
  Screen, PageHeader, Panel, MetricStrip, Button, Badge, Tabs, EmptyState, Skeleton, Toast,
} from "../../components/dashboard/DashboardKit";
import {
  FEES_BASE, kes, fmtDate, fmtDateTime, normalizeKePhone, displayPhone, fillAccount, errMsg,
  downloadReceipt, downloadStatement, PAYMENT_STATUS, INTENT_STATUS, FEATURE_LABELS, clearFeeAccessCache,
} from "../../utils/studentFees";

const CSS = `
.sf-grid { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 20px; align-items: start; }
@media (max-width: 640px) { .sf-metrics .dc-metric-value { font-size: 20px; } .sf-metrics .dc-metric { padding: 14px 14px; } }
@media (max-width: 1080px) { .sf-grid { grid-template-columns: minmax(0, 1fr); } }
.sf-stack { display: grid; gap: 20px; min-width: 0; }
.sf-stack > .dc-metrics { margin-bottom: 0; }
.sf-form { display: grid; gap: 14px; }
.sf-quick { display: flex; flex-wrap: wrap; gap: 8px; }
.sf-chip { height: 30px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--card); color: var(--text-secondary);
  font: 500 12.5px/1 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; display: inline-flex; align-items: center; cursor: pointer; }
.sf-chip:hover { border-color: var(--border-strong); color: var(--text); }
.sf-chip[aria-pressed='true'] { border-color: var(--primary); background: var(--primary-tint); color: var(--primary); }
.sf-status { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 16px; display: grid; gap: 10px; }
.sf-status[data-tone='success'] { background: var(--success-tint); border-color: color-mix(in srgb, var(--success) 35%, transparent); }
.sf-status[data-tone='danger'] { background: var(--destructive-tint); border-color: color-mix(in srgb, var(--destructive) 35%, transparent); }
.sf-status-head { display: flex; align-items: center; gap: 10px; font-size: 14.5px; font-weight: 600; color: var(--text); }
.sf-status-msg { font-size: 13.5px; color: var(--text-secondary); line-height: 1.5; }
.sf-spin { animation: sfSpin 1s linear infinite; display: inline-flex; }
@keyframes sfSpin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .sf-spin { animation: none; } }
.sf-way { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 14px; display: grid; gap: 10px; }
.sf-way + .sf-way { margin-top: 12px; }
.sf-way-head { display: flex; align-items: center; gap: 10px; }
.sf-way-icon { width: 32px; height: 32px; border-radius: 8px; display: grid; place-items: center; background: var(--hover); color: var(--text-secondary); flex: none; }
.sf-way-logo { min-width: 32px; height: 32px; display: grid; place-items: center; flex: none; }
.sf-way-name { font-size: 14px; font-weight: 600; color: var(--text); }
.sf-way-sub { font-size: 12.5px; color: var(--text-muted); }
.sf-kv { display: grid; grid-template-columns: minmax(110px, auto) minmax(0, 1fr) auto; gap: 6px 12px; align-items: center; font-size: 13.5px; }
.sf-k { color: var(--text-muted); font-size: 12.5px; }
.sf-v { color: var(--text); font-weight: 500; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.sf-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: .02em; }
.sf-copy { width: 28px; height: 28px; border-radius: 7px; border: 1px solid var(--border); background: var(--card); color: var(--text-muted); display: grid; place-items: center; cursor: pointer; }
.sf-copy:hover { color: var(--text); border-color: var(--border-strong); }
.sf-steps { margin: 0; padding-left: 18px; font-size: 13px; color: var(--text-secondary); line-height: 1.6; }
.sf-amount { text-align: right; font-variant-numeric: tabular-nums; }
.sf-table-wrap { max-height: none; }
@media (max-width: 640px) { .sf-kv { grid-template-columns: minmax(0, 1fr) auto; } .sf-kv .sf-k { grid-column: 1 / -1; margin-top: 4px; } }
`;

function CopyBtn({ text, label }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="sf-copy"
      aria-label={`Copy ${label}`}
      title={`Copy ${label}`}
      onClick={async () => {
        try { await navigator.clipboard.writeText(String(text)); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* clipboard blocked */ }
      }}
    >
      {done ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
}

function WayIcon({ of, Icon }) {
  if (brandKeyFor(of)) return <span className="sf-way-logo"><BrandLogo of={of} height={30} style={{ maxWidth: 80 }} /></span>;
  return <span className="sf-way-icon"><Icon size={16} /></span>;
}

function KV({ k, v, copy = true, mono = true }) {
  if (!v) return null;
  return (
    <>
      <span className="sf-k">{k}</span>
      <span className={`sf-v${mono ? " sf-mono" : ""}`}>{v}</span>
      {copy ? <CopyBtn text={v} label={k.toLowerCase()} /> : <span />}
    </>
  );
}

export default function StudentFees() {
  const location = useLocation();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [toast, setToast] = useState(null);
  const [payTab, setPayTab] = useState("mpesa");
  const [listTab, setListTab] = useState("payments");

  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [intent, setIntent] = useState(null); // { id, status, message, amount, phone, channel }
  const pollRef = useRef(null);
  const prefilled = useRef(false);

  const showToast = (msg, type = "success") => setToast({ msg, type, id: Date.now() });
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 3800); return () => clearTimeout(t); }, [toast]);

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    try {
      const r = await API.get(`${FEES_BASE}/me`);
      setData(r.data);
      setLoadError("");
      if (!prefilled.current) {
        prefilled.current = true;
        setPhone(r.data.student?.phone ? displayPhone(r.data.student.phone) : "");
        const bal = Math.ceil(Number(r.data.totals?.balance) || 0);
        if (bal > 0) setAmount(String(bal));
        const hasStk = (r.data.channels || []).some((c) => c.kind === "mpesa" && c.stk);
        const hasCard = (r.data.channels || []).some((c) => c.kind === "card");
        setPayTab(hasStk ? "mpesa" : hasCard ? "card" : "mpesa");
      }
    } catch (e) {
      setLoadError(errMsg(e, "Couldn't load your fees."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => () => clearTimeout(pollRef.current), []);

  const poll = useCallback((id, startedAt = Date.now()) => {
    clearTimeout(pollRef.current);
    pollRef.current = setTimeout(async () => {
      try {
        const r = await API.get(`${FEES_BASE}/me/intents/${id}`);
        setIntent(r.data);
        if (r.data.status === "pending" && Date.now() - startedAt < 3 * 60 * 1000) return poll(id, startedAt);
        if (r.data.status === "completed") {
          clearFeeAccessCache();
          showToast("Payment received. Thank you.");
          load({ quiet: true });
        }
      } catch {
        if (Date.now() - startedAt < 3 * 60 * 1000) poll(id, startedAt);
      }
      return undefined;
    }, 3000);
  }, [load]);

  // Back from the card checkout (?card=done): follow the latest card payment.
  useEffect(() => {
    if (!data || !new URLSearchParams(location.search).has("card")) return;
    const pendingCard = (data.pending || []).find((p) => p.channel === "card");
    if (pendingCard) {
      setPayTab("card");
      setIntent({ ...pendingCard, message: "Checking your card payment…" });
      poll(pendingCard.id);
    }
    navigate(location.pathname, { replace: true });
  }, [data?.student?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const channels = data?.channels || [];
  const mpesa = channels.find((c) => c.kind === "mpesa");
  const card = channels.find((c) => c.kind === "card");
  const banks = channels.filter((c) => c.kind === "bank");
  const admNo = data?.student?.payRef || data?.student?.admissionNo || ""; // payment reference (login ID until an admission number is assigned)
  const realAdmNo = data?.student?.admissionNo || "";
  const totals = data?.totals || { charged: 0, paid: 0, balance: 0, overdue: 0 };
  const balance = Number(totals.balance) || 0;

  const payTabs = useMemo(() => {
    const t = [];
    if (mpesa?.stk) t.push({ key: "mpesa", label: "M-Pesa prompt", Icon: Smartphone });
    if (card) t.push({ key: "card", label: "Card", Icon: CreditCard });
    return t;
  }, [mpesa?.stk, card]);

  const quick = [
    balance > 0 && { label: "Full balance", value: Math.ceil(balance) },
    totals.overdue > 0 && totals.overdue < balance && { label: "Overdue only", value: Math.ceil(totals.overdue) },
  ].filter(Boolean);

  async function startMpesa(e) {
    e.preventDefault();
    setFormError("");
    const msisdn = normalizeKePhone(phone);
    const amt = Number(amount);
    if (!msisdn) return setFormError("Enter a Safaricom number like 0712 345 678.");
    if (!amt || amt < 1 || !Number.isInteger(amt)) return setFormError("Enter a whole amount in shillings, at least KES 1.");
    if (amt > 250000) return setFormError("M-Pesa allows up to KES 250,000 per payment. Split it into smaller payments.");
    setBusy(true);
    try {
      const r = await API.post(`${FEES_BASE}/me/pay/mpesa`, { phone: msisdn, amount: amt });
      setIntent(r.data);
      poll(r.data.id);
    } catch (err) {
      setFormError(errMsg(err, "M-Pesa could not send the prompt. Try again."));
    } finally {
      setBusy(false);
    }
    return undefined;
  }

  async function startCard(e) {
    e.preventDefault();
    setFormError("");
    const amt = Number(amount);
    if (!amt || amt < 10) return setFormError("Enter an amount of at least KES 10.");
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setFormError("Enter a valid email address, or leave it empty.");
    setBusy(true);
    try {
      const r = await API.post(`${FEES_BASE}/me/pay/card`, {
        amount: amt, email: email || undefined, phone: normalizeKePhone(phone) || undefined,
        returnUrl: `${window.location.origin}/student/fees?card=done`,
      });
      window.location.assign(r.data.redirectUrl);
    } catch (err) {
      setFormError(errMsg(err, "Card checkout could not start. Try again."));
      setBusy(false);
    }
    return undefined;
  }

  async function receipt(p) {
    try { await downloadReceipt(p.id, { receiptNo: p.receiptNo }); } catch (e) { showToast(errMsg(e, "Couldn't download the receipt."), "error"); }
  }

  if (loading && !data) {
    return (
      <Screen>
        <style>{CSS}</style>
        <PageHeader title="Fees" Icon={Wallet} desc="Your balance, payments and how to pay." />
        <MetricStrip loading items={[{ label: "a" }, { label: "b" }, { label: "c" }, { label: "d" }]} />
        <Panel><div style={{ display: "grid", gap: 12 }}><Skeleton h={18} w="40%" /><Skeleton h={40} /><Skeleton h={40} /></div></Panel>
      </Screen>
    );
  }

  if (loadError && !data) {
    return (
      <Screen>
        <PageHeader title="Fees" Icon={Wallet} desc="Your balance, payments and how to pay." />
        <div className="dc-alert" role="alert"><XCircle size={16} /><span style={{ flex: 1 }}>{loadError}</span><Button size="sm" onClick={() => load()}>Retry</Button></div>
      </Screen>
    );
  }

  const intentMeta = intent ? INTENT_STATUS[intent.status] || INTENT_STATUS.pending : null;
  const access = data.access || {};

  return (
    <Screen>
      <style>{CSS}</style>
      <Toast toast={toast} />
      <PageHeader
        title="Fees"
        Icon={Wallet}
        desc={`${data.student?.name || ""}${realAdmNo ? ` · ${realAdmNo}` : ""}${data.student?.studentClass ? ` · ${data.student.studentClass}` : ""}`}
        actions={<>
          <Button Icon={Download} onClick={async () => { try { await downloadStatement({ name: data?.student?.name }); } catch (e) { showToast(errMsg(e, "Couldn't download the statement."), "error"); } }}>Statement (PDF)</Button>
          <Button Icon={RefreshCw} onClick={() => load({ quiet: true })}>Refresh</Button>
        </>}
      />

      {access.locked && (
        <div className="dc-inline" data-tone="warning" style={{ marginTop: 0, marginBottom: 20 }} role="status">
          <Lock size={15} />
          <span className="dc-inline-text">
            {access.message}
            {(access.features || []).length > 0 && <> Paused: {access.features.map((f) => FEATURE_LABELS[f] || f).join(", ")}.</>}
          </span>
        </div>
      )}

      <div className="sf-stack">
        <div className="sf-metrics"><MetricStrip
          items={[
            { label: balance < 0 ? "Credit" : "Balance", value: kes(Math.abs(balance), { whole: Math.abs(balance) % 1 === 0 }), Icon: Wallet, foot: balance <= 0 ? "Fully paid" : "Still to pay" },
            { label: "Overdue", value: kes(totals.overdue, { whole: totals.overdue % 1 === 0 }), Icon: Clock, foot: totals.overdue > 0 ? "Past the due date" : "Nothing overdue" },
            { label: "Paid", value: kes(totals.paid, { whole: totals.paid % 1 === 0 }), Icon: CheckCircle2, foot: `${(data.payments || []).filter((p) => p.status === "confirmed").length} payments` },
            { label: "Billed", value: kes(totals.charged, { whole: totals.charged % 1 === 0 }), Icon: FileText, foot: `${(data.charges || []).length} fee items` },
          ]}
        /></div>

        <div className="sf-grid">
          <Panel title="Pay now" Icon={Smartphone} desc={payTabs.length ? "The amount reaches the school straight away and your balance updates by itself." : undefined}>
            {payTabs.length === 0 ? (
              <EmptyState Icon={Landmark} title="Online payment isn't switched on yet" hint="Use one of the paybill or bank options on this page. Your balance updates once the school receives the money." />
            ) : (
              <>
                {payTabs.length > 1 && <Tabs tabs={payTabs} value={payTab} onChange={(k) => { setPayTab(k); setFormError(""); }} />}
                <div style={{ marginTop: payTabs.length > 1 ? 16 : 0 }}>
                  {intent && intent.status !== "pending" && intent.channel === (payTab === "mpesa" ? "mpesa_stk" : "card") ? (
                    <div className="sf-status" data-tone={intent.status === "completed" ? "success" : "danger"} role="status">
                      <div className="sf-status-head">
                        {intent.status === "completed" ? <CheckCircle2 size={18} color="var(--success)" /> : <XCircle size={18} color="var(--destructive)" />}
                        {intent.status === "completed" ? `${kes(intent.amount)} paid` : intent.status === "cancelled" ? "Payment cancelled" : "Payment not completed"}
                      </div>
                      <div className="sf-status-msg">{intent.status === "completed" ? "Your receipt is in the payments list below." : intent.message || "Nothing was charged. You can try again."}</div>
                      <div><Button size="sm" onClick={() => setIntent(null)}>{intent.status === "completed" ? "Make another payment" : "Try again"}</Button></div>
                    </div>
                  ) : intent && intent.status === "pending" ? (
                    <div className="sf-status" role="status" aria-live="polite">
                      <div className="sf-status-head">
                        <span className="sf-spin"><RefreshCw size={16} /></span>
                        {intent.channel === "card" ? "Confirming your card payment" : `Check your phone ${intent.phone ? displayPhone(intent.phone) : ""}`}
                      </div>
                      <div className="sf-status-msg">
                        {intent.channel === "card"
                          ? intent.message || "This takes a few seconds."
                          : `Enter your M-Pesa PIN to pay ${kes(intent.amount)} to ${data.schoolName || "the school"}. This page updates by itself.`}
                      </div>
                      <Badge tone={intentMeta.tone}>{intentMeta.label}</Badge>
                    </div>
                  ) : payTab === "mpesa" && mpesa?.stk ? (
                    <form className="sf-form" onSubmit={startMpesa} noValidate>
                      <div className="dc-form-2">
                        <label className="dc-field">
                          <span className="dc-field-label">M-Pesa phone number</span>
                          <input className="dc-input" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0712 345 678" />
                        </label>
                        <label className="dc-field">
                          <span className="dc-field-label">Amount (KES)</span>
                          <input className="dc-input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))} placeholder="e.g. 5000" />
                        </label>
                      </div>
                      {quick.length > 0 && (
                        <div className="sf-quick" role="group" aria-label="Quick amounts">
                          {quick.map((q) => (
                            <button type="button" key={q.label} className="sf-chip" aria-pressed={String(Number(amount) === q.value)} onClick={() => setAmount(String(q.value))}>
                              {q.label} · {kes(q.value, { whole: true })}
                            </button>
                          ))}
                        </div>
                      )}
                      {formError && <div className="dc-field-hint" data-tone="danger" role="alert">{formError}</div>}
                      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                        <Button type="submit" variant="primary" Icon={Smartphone} loading={busy} disabled={busy}>Send M-Pesa prompt</Button>
                        <span className="dc-field-hint">A PIN request pops up on the phone. Up to KES 250,000 per payment.</span>
                      </div>
                    </form>
                  ) : payTab === "card" && card ? (
                    <form className="sf-form" onSubmit={startCard} noValidate>
                      <div className="dc-form-2">
                        <label className="dc-field">
                          <span className="dc-field-label">Amount (KES)</span>
                          <input className="dc-input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} placeholder="e.g. 5000" />
                        </label>
                        <label className="dc-field">
                          <span className="dc-field-label">Email for the card receipt (optional)</span>
                          <input className="dc-input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
                        </label>
                      </div>
                      {formError && <div className="dc-field-hint" data-tone="danger" role="alert">{formError}</div>}
                      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                        <Button type="submit" variant="primary" Icon={CreditCard} loading={busy} disabled={busy}>Continue to secure checkout</Button>
                        <span className="dc-field-hint">Visa, Mastercard, bank or mobile wallet through Pesapal.</span>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}><BrandLogo of="visa" height={18} /><BrandLogo of="mastercard" height={22} /><BrandLogo of="pesapal" height={18} /></span>
                      </div>
                    </form>
                  ) : null}
                </div>
              </>
            )}
          </Panel>

          <Panel title="Other ways to pay" Icon={Landmark} desc="Always use your admission number so the payment finds you.">
            {!mpesa && banks.length === 0 ? (
              <EmptyState Icon={Landmark} title="Payment details not published yet" hint="Ask the fees office for the school's paybill and bank account." />
            ) : (
              <div>
                {mpesa && (mpesa.paybill || mpesa.till) && (
                  <div className="sf-way">
                    <div className="sf-way-head">
                      <WayIcon of="mpesa" Icon={Smartphone} />
                      <div><div className="sf-way-name">M-Pesa</div><div className="sf-way-sub">{mpesa.till ? "Lipa na M-Pesa · Buy Goods" : "Lipa na M-Pesa · Paybill"}</div></div>
                    </div>
                    <div className="sf-kv">
                      <KV k={mpesa.till ? "Till number" : "Business no."} v={mpesa.till || mpesa.paybill} />
                      {!mpesa.till && <KV k="Account no." v={fillAccount(mpesa.accountFormat || "{admNo}", { admNo, account: admNo })} />}
                    </div>
                  </div>
                )}
                {banks.map((b) => (
                  <div className="sf-way" key={b.key}>
                    <div className="sf-way-head">
                      <WayIcon of={b} Icon={Landmark} />
                      <div><div className="sf-way-name">{b.name}</div><div className="sf-way-sub">{b.accountName || "School fees account"}</div></div>
                    </div>
                    <div className="sf-kv">
                      {b.paybill && <KV k="M-Pesa paybill" v={b.paybill} />}
                      {b.paybill && <KV k="M-Pesa account" v={fillAccount(b.accountFormat, { account: b.accountNumber, admNo })} />}
                      <KV k="Bank account" v={b.accountNumber} />
                      <KV k="Branch" v={b.branch} copy={false} mono={false} />
                      <KV k="Reference" v={admNo} />
                    </div>
                    <ol className="sf-steps">
                      {b.paybill && <li>M-Pesa: Lipa na M-Pesa, Paybill {b.paybill}, account as above.</li>}
                      <li>Bank app, PesaLink or branch deposit: pay into {b.accountNumber} and write {admNo || "your admission number"} as the reference.</li>
                    </ol>
                  </div>
                ))}
                <p className="dc-field-hint" style={{ marginTop: 12 }}>
                  Paybill and bank payments show here once the bank tells the school, usually within minutes. Branch deposits can take until the next working day.
                </p>
                <img src={banner("we-accept-channels")} alt="We accept M-Pesa, PesaLink, Pesapal, Visa and Mastercard" loading="lazy" style={{ width: "100%", height: "auto", display: "block", marginTop: 12 }} />
              </div>
            )}
          </Panel>
        </div>

        {(data.pending || []).length > 0 && !intent && (
          <div className="dc-inline" data-tone="info" style={{ marginTop: 0 }}>
            <Clock size={15} />
            <span className="dc-inline-text">
              {data.pending.length === 1 ? "A payment is still being confirmed" : `${data.pending.length} payments are still being confirmed`}: {data.pending.map((p) => kes(p.amount)).join(", ")}.
            </span>
            <Button size="sm" onClick={() => load({ quiet: true })}>Check again</Button>
          </div>
        )}

        <StudentFeeStructures onError={(m) => showToast(m, "error")} />

        <Panel
          title="Statement"
          Icon={Receipt}
          actions={<Tabs tabs={[{ key: "payments", label: "Payments", count: (data.payments || []).length }, { key: "charges", label: "Fee items", count: (data.charges || []).length }]} value={listTab} onChange={setListTab} />}
          bodyStyle={{ padding: 0 }}
        >
          {listTab === "payments" ? (
            (data.payments || []).length === 0 ? (
              <div style={{ padding: 20 }}><EmptyState Icon={Receipt} title="No payments yet" hint="Payments appear here with a downloadable receipt." /></div>
            ) : (
              <div className="dc-table-wrap sf-table-wrap" style={{ border: 0, borderRadius: 0 }}>
                <table className="dc-table" aria-label="My fee payments">
                  <thead><tr><th>Date</th><th>Receipt</th><th>Paid by</th><th>Reference</th><th className="sf-amount">Amount</th><th>Status</th><th><span className="sr-only" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Receipt</span></th></tr></thead>
                  <tbody>
                    {data.payments.map((p) => {
                      const st = PAYMENT_STATUS[p.status] || { label: p.status };
                      return (
                        <tr key={p.id}>
                          <td>{fmtDateTime(p.paid_at)}</td>
                          <td className="sf-mono">{p.receiptNo}</td>
                          <td><span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><BrandLogo of={p} height={20} />{p.bankName && p.bankName !== "M-Pesa" ? (p.channel === "bank_ipn" ? p.bankName : `${p.bankName} · ${p.channelLabel}`) : p.channelLabel}</span></td>
                          <td className="sf-mono">{p.reference}</td>
                          <td className="sf-amount">{kes(p.amount)}</td>
                          <td><Badge tone={st.tone}>{st.label}</Badge></td>
                          <td style={{ textAlign: "right" }}>
                            {p.status === "confirmed" && <Button size="sm" variant="ghost" Icon={Download} onClick={() => receipt(p)}>Receipt</Button>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : (data.charges || []).length === 0 ? (
            <div style={{ padding: 20 }}><EmptyState Icon={FileText} title="No fee items" hint="Fees billed by the school appear here." /></div>
          ) : (
            <div className="dc-table-wrap sf-table-wrap" style={{ border: 0, borderRadius: 0 }}>
              <table className="dc-table" aria-label="My fee items">
                <thead><tr><th>Billed</th><th>Item</th><th>Term</th><th>Due</th><th className="sf-amount">Amount</th></tr></thead>
                <tbody>
                  {data.charges.map((c) => (
                    <tr key={c.id}>
                      <td>{fmtDate(c.created_at)}</td>
                      <td>{c.description}{c.category ? <span className="dc-muted"> · {c.category}</span> : null}</td>
                      <td>{[c.term, c.academic_year].filter(Boolean).join(" ") || "—"}</td>
                      <td>{c.due_date ? fmtDate(c.due_date) : "—"}</td>
                      <td className="sf-amount">{kes(c.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </Screen>
  );
}
