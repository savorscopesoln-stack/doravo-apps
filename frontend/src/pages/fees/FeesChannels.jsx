/* Fees ▸ Banks & M-Pesa — where students can pay, and how payments reach the system.
   • M-Pesa (Daraja): the school's own paybill/till — prompt (STK) and paybill (C2B).
   • Every Kenyan bank: the school's account, reachable by the bank's M-Pesa paybill, PesaLink or
     branch deposit. Payments arrive by the bank's live notification (where the bank offers one)
     or by importing the statement.
   • Pesapal: card / bank checkout.
   API keys live in the server environment, never in this screen. */
import React, { useEffect, useMemo, useState } from "react";
import { Smartphone, Landmark, CreditCard, Copy, Check, Save, Search, Pencil, X, RefreshCw, AlertTriangle, Link2 } from "lucide-react";
import API from "../../api";
import { Panel, Button, Badge, Switch, Skeleton, EmptyState } from "../../components/dashboard/DashboardKit";
import BrandLogo from "../../components/fees/BrandLogo";
import { FEES_BASE, fmtDate, errMsg, fillAccount } from "../../utils/studentFees";

const API_LABEL = {
  jenga: "Equity Jenga notifications",
  kcb: "KCB Buni notifications",
  coop: "Co-op Bank Connect notifications",
  generic: "Bank notification service (field map)",
};

const CSS = `
.fc-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: start; }
@media (max-width: 1080px) { .fc-grid { grid-template-columns: minmax(0, 1fr); } }
.fc-facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 140px), 1fr)); border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; margin-bottom: 14px; }
.fc-fact { padding: 10px 12px; box-shadow: inset -1px 0 0 var(--border), inset 0 -1px 0 var(--border); min-width: 0; }
.fc-fact-k { font-size: 12px; color: var(--text-muted); }
.fc-fact-v { margin-top: 3px; font-size: 13.5px; font-weight: 500; color: var(--text); overflow-wrap: anywhere; }
.fc-url { display: grid; grid-template-columns: 130px minmax(0, 1fr) auto; gap: 8px; align-items: center; padding: 8px 0; border-top: 1px solid var(--border); font-size: 12.5px; }
.fc-url:first-of-type { border-top: 0; }
.fc-url-k { color: var(--text-muted); }
.fc-url-v { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: var(--text); overflow-wrap: anywhere; }
@media (max-width: 640px) { .fc-url { grid-template-columns: minmax(0, 1fr) auto; } .fc-url-k { grid-column: 1 / -1; } }
.fc-copy { width: 28px; height: 28px; border-radius: 7px; border: 1px solid var(--border); background: var(--card); color: var(--text-muted); display: grid; place-items: center; cursor: pointer; }
.fc-copy:hover { color: var(--text); border-color: var(--border-strong); }
.fc-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 12px 0; border-top: 1px solid var(--border); }
.fc-row:first-child { border-top: 0; padding-top: 0; }
.fc-row-title { font-size: 13.5px; font-weight: 600; color: var(--text); }
.fc-row-sub { font-size: 12.5px; color: var(--text-muted); margin-top: 3px; line-height: 1.45; }
.fc-bar { display: grid; grid-template-columns: minmax(0, 1fr) 200px; gap: 10px; margin-bottom: 14px; }
@media (max-width: 640px) { .fc-bar { grid-template-columns: minmax(0, 1fr); } }
.fc-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; }
.fc-example { padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--hover); font-size: 13px; color: var(--text-secondary); }
.fc-example b { color: var(--text); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
`;

function CopyBtn({ text, label }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="fc-copy" aria-label={`Copy ${label}`} title={`Copy ${label}`} onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* blocked */ } }}>
      {done ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
}
const Url = ({ k, v }) => (<div className="fc-url"><span className="fc-url-k">{k}</span><span className="fc-url-v">{v}</span><CopyBtn text={v} label={k} /></div>);

function BankEditor({ bank, onSaved, onClose, notify }) {
  const [f, setF] = useState(() => ({
    enabled: bank.enabled, account_name: bank.account_name, account_number: bank.account_number, branch: bank.branch,
    paybill: bank.paybill, account_format: bank.account_format || "{account}", ipn_enabled: bank.ipn_enabled,
    ipn_field_map: bank.ipn_field_map ? JSON.stringify(bank.ipn_field_map, null, 2) : "", notes: bank.notes,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (p) => setF((x) => ({ ...x, ...p }));

  async function save() {
    setError("");
    if (f.enabled && !String(f.account_number || "").trim()) return setError("Enter the school's account number before showing this bank to students.");
    if (f.paybill && !/^\d{5,7}$/.test(String(f.paybill).trim())) return setError("Paybill numbers are 5 to 7 digits.");
    if (!/\{(account|admNo)\}/.test(f.account_format)) return setError("The M-Pesa account format must contain {account} or {admNo}.");
    if (f.ipn_field_map.trim()) { try { const m = JSON.parse(f.ipn_field_map); if (!m || typeof m !== "object" || Array.isArray(m)) throw new Error(); } catch { return setError("The field map must be a JSON object, e.g. {\"reference\": \"txn.id\"}."); } }
    setBusy(true);
    try {
      const r = await API.put(`${FEES_BASE}/admin/channels/${bank.key}`, { ...f, ipn_field_map: f.ipn_field_map.trim() || null });
      notify(`${bank.name} saved.`);
      onSaved(r.data);
    } catch (e) {
      setError(errMsg(e, "Couldn't save."));
    } finally {
      setBusy(false);
    }
    return undefined;
  }

  const example = fillAccount(f.account_format, { account: (f.account_number || "0123456789").replace(/\s+/g, ""), admNo: "ATT/2024/015" });

  return (
    <Panel title={<span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}><BrandLogo of={bank} height={26} />{bank.name}</span>} Icon={Landmark} desc={`Paybill ${bank.paybill || "not listed"}${bank.verified ? "" : " · number from public lists, confirm it with the bank"}`} actions={<Button size="sm" variant="ghost" Icon={X} onClick={onClose}>Close</Button>}>
      <div className="fc-row">
        <div><div className="fc-row-title">Show to students</div><div className="fc-row-sub">Students see this account and its M-Pesa paybill on their Fees page.</div></div>
        <Switch checked={!!f.enabled} onChange={(v) => set({ enabled: v })} label="Show to students" />
      </div>
      <div className="dc-form-2" style={{ marginTop: 6 }}>
        <label className="dc-field"><span className="dc-field-label">Account name</span><input className="dc-input" value={f.account_name} onChange={(e) => set({ account_name: e.target.value })} placeholder="e.g. Asumbi TTC Fees Collection" maxLength={150} /></label>
        <label className="dc-field"><span className="dc-field-label">Account number</span><input className="dc-input" value={f.account_number} onChange={(e) => set({ account_number: e.target.value })} placeholder="School's account at this bank" maxLength={60} /></label>
        <label className="dc-field"><span className="dc-field-label">Branch</span><input className="dc-input" value={f.branch} onChange={(e) => set({ branch: e.target.value })} placeholder="e.g. Kisumu Oginga Odinga St" maxLength={100} /></label>
        <label className="dc-field"><span className="dc-field-label">Bank's M-Pesa paybill</span><input className="dc-input" inputMode="numeric" value={f.paybill} onChange={(e) => set({ paybill: e.target.value.replace(/[^\d]/g, "").slice(0, 7) })} placeholder="Leave empty if none" /></label>
        <label className="dc-field is-full">
          <span className="dc-field-label">M-Pesa account number format</span>
          <input className="dc-input" value={f.account_format} onChange={(e) => set({ account_format: e.target.value })} placeholder="{account}" maxLength={100} />
          <span className="dc-field-hint">{"{account}"} = the school's account number, {"{admNo}"} = the student's admission number. Many banks accept “{"{account}"}#{"{admNo}"}” so the admission number reaches the statement; ask the bank which separator it uses.</span>
        </label>
      </div>
      {f.paybill && <div className="fc-example" style={{ marginTop: 10 }}>A student pays Paybill <b>{f.paybill}</b>, account <b>{example}</b>.</div>}

      <div className="fc-row" style={{ marginTop: 16 }}>
        <div>
          <div className="fc-row-title">Live payment notifications</div>
          <div className="fc-row-sub">{API_LABEL[bank.api] || API_LABEL.generic}. Give the bank this address when you sign up for its notification service. Without it, import statements instead.</div>
        </div>
        <Switch checked={!!f.ipn_enabled} onChange={(v) => set({ ipn_enabled: v })} label="Live payment notifications" />
      </div>
      <Url k="Notification URL" v={bank.ipnUrl} />
      {bank.api === "generic" && (
        <label className="dc-field" style={{ marginTop: 10 }}>
          <span className="dc-field-label">Field map (only if the bank's format differs)</span>
          <textarea className="dc-input dc-textarea fc-mono" rows={4} value={f.ipn_field_map} onChange={(e) => set({ ipn_field_map: e.target.value })} placeholder={'{\n  "reference": "transaction.id",\n  "amount": "transaction.amount",\n  "accountRef": "transaction.billRef"\n}'} style={{ width: "100%", resize: "vertical" }} />
          <span className="dc-field-hint">Keys: reference, amount, accountRef, narration, payerName, phone, date, type. Values are paths in the bank's JSON.</span>
        </label>
      )}
      <label className="dc-field" style={{ marginTop: 10 }}>
        <span className="dc-field-label">Notes (office only)</span>
        <input className="dc-input" value={f.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={300} placeholder="e.g. relationship manager, signatories" />
      </label>
      {error && <div className="dc-field-hint" data-tone="danger" role="alert" style={{ marginTop: 10 }}>{error}</div>}
      <div style={{ marginTop: 14, display: "flex", gap: 10, flexWrap: "wrap" }}>
        <Button variant="primary" Icon={Save} loading={busy} disabled={busy} onClick={save}>Save {bank.name}</Button>
        <Button onClick={onClose}>Cancel</Button>
      </div>
    </Panel>
  );
}

export default function FeesChannels({ notify }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [show, setShow] = useState("all");
  const [editing, setEditing] = useState(null);
  const [mp, setMp] = useState(null);
  const [mpBusy, setMpBusy] = useState(false);
  const [c2bBusy, setC2bBusy] = useState(false);

  const load = () => API.get(`${FEES_BASE}/admin/channels`).then((r) => { setD(r.data); setMp({ enabled: r.data.mpesa.enabled, paybill: r.data.mpesa.paybill || "", account_format: r.data.mpesa.account_format || "{admNo}" }); setError(""); }).catch((e) => setError(errMsg(e, "Couldn't load channels.")));
  useEffect(() => { load(); }, []);

  const banks = useMemo(() => {
    const list = d?.banks || [];
    const term = q.trim().toLowerCase();
    return list
      .filter((b) => (show === "on" ? b.enabled : show === "live" ? b.ipn_enabled : true))
      .filter((b) => !term || b.name.toLowerCase().includes(term) || String(b.paybill).includes(term))
      .sort((a, b) => Number(b.enabled) - Number(a.enabled));
  }, [d, q, show]);

  async function saveMpesa() {
    setMpBusy(true);
    try {
      const r = await API.put(`${FEES_BASE}/admin/channels/mpesa`, mp);
      setD(r.data);
      notify("M-Pesa settings saved.");
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setMpBusy(false);
    }
  }
  async function registerC2B() {
    setC2bBusy(true);
    try {
      const r = await API.post(`${FEES_BASE}/admin/channels/mpesa/register-c2b`);
      notify(`Safaricom: ${r.data?.ResponseDescription || "URLs registered"}`);
    } catch (e) {
      notify(errMsg(e, "Safaricom refused the registration."), "error");
    } finally {
      setC2bBusy(false);
    }
  }

  if (!d) return error ? <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span style={{ flex: 1 }}>{error}</span><Button size="sm" onClick={load}>Retry</Button></div> : <Panel><div style={{ display: "grid", gap: 12 }}><Skeleton h={18} w="30%" /><Skeleton h={80} /></div></Panel>;

  const m = d.mpesa;
  const editingBank = editing && d.banks.find((b) => b.key === editing);

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <style>{CSS}</style>
      <div className="fc-grid">
        <Panel title={<span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}><BrandLogo of="mpesa" height={24} />M-Pesa (school paybill or till)</span>} Icon={Smartphone} desc="Safaricom Daraja: payment prompts on the student's phone and paybill payments, confirmed instantly." actions={m.configured ? <Badge tone="success">Connected · {m.env}</Badge> : <Badge tone="warning">Not connected</Badge>}>
          <div className="fc-facts">
            <div className="fc-fact"><div className="fc-fact-k">Type</div><div className="fc-fact-v">{m.type === "till" ? "Till (Buy Goods)" : "Paybill"}</div></div>
            <div className="fc-fact"><div className="fc-fact-k">Shortcode</div><div className="fc-fact-v fc-mono">{m.shortcode || "—"}</div></div>
            {m.type === "till" && <div className="fc-fact"><div className="fc-fact-k">Till</div><div className="fc-fact-v fc-mono">{m.till || "—"}</div></div>}
            <div className="fc-fact"><div className="fc-fact-k">Prompt (STK)</div><div className="fc-fact-v">{m.configured ? "On" : "Off"}</div></div>
          </div>
          {!m.configured && (
            <div className="dc-inline" data-tone="info" style={{ marginTop: 0, marginBottom: 14 }}>
              <AlertTriangle size={15} />
              <span className="dc-inline-text">Set MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, MPESA_SHORTCODE and MPESA_PASSKEY on the server (from the Safaricom Daraja portal) to switch on prompts.</span>
            </div>
          )}
          <div className="fc-row">
            <div><div className="fc-row-title">Show the paybill to students</div><div className="fc-row-sub">Adds “Lipa na M-Pesa” instructions to the Fees page.</div></div>
            <Switch checked={!!mp.enabled} onChange={(v) => setMp((x) => ({ ...x, enabled: v }))} label="Show the paybill to students" />
          </div>
          <div className="dc-form-2" style={{ marginTop: 6 }}>
            <label className="dc-field"><span className="dc-field-label">Paybill shown to students</span><input className="dc-input" inputMode="numeric" value={mp.paybill} onChange={(e) => setMp((x) => ({ ...x, paybill: e.target.value.replace(/[^\d]/g, "").slice(0, 7) }))} placeholder={m.shortcode || "e.g. 123456"} /></label>
            <label className="dc-field"><span className="dc-field-label">Account number format</span><input className="dc-input" value={mp.account_format} onChange={(e) => setMp((x) => ({ ...x, account_format: e.target.value }))} placeholder="{admNo}" /></label>
          </div>
          <div style={{ marginTop: 12, display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Button variant="primary" Icon={Save} loading={mpBusy} disabled={mpBusy} onClick={saveMpesa}>Save M-Pesa</Button>
            {m.configured && <Button Icon={Link2} loading={c2bBusy} disabled={c2bBusy} onClick={registerC2B}>Register paybill URLs with Safaricom</Button>}
          </div>
          <div style={{ marginTop: 16 }}>
            <Url k="Prompt callback" v={m.hooks.stk} />
            <Url k="Paybill confirmation" v={m.hooks.c2bConfirm} />
            <Url k="Paybill validation" v={m.hooks.c2bValidate} />
          </div>
        </Panel>

        <Panel title={<span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}><BrandLogo of="pesapal" height={24} />Card and bank checkout</span>} Icon={CreditCard} desc="Pesapal: Visa, Mastercard, bank and mobile wallets on one checkout page." actions={d.card.configured ? <Badge tone="success">Connected · {d.card.env}</Badge> : <Badge tone="warning">Not connected</Badge>}>
          {d.card.configured ? (
            <p className="fc-row-sub" style={{ marginTop: 0 }}>Students see a “Card” option on their Fees page. Payments are confirmed by Pesapal's notification below and double-checked against Pesapal before they count.</p>
          ) : (
            <div className="dc-inline" data-tone="info" style={{ marginTop: 0, marginBottom: 14 }}>
              <AlertTriangle size={15} />
              <span className="dc-inline-text">Optional. Set PESAPAL_CONSUMER_KEY and PESAPAL_CONSUMER_SECRET on the server to offer card payments.</span>
            </div>
          )}
          <Url k="Notification URL" v={d.card.ipn} />
        </Panel>
      </div>

      {editingBank && <BankEditor key={editingBank.key} bank={editingBank} notify={notify} onClose={() => setEditing(null)} onSaved={(data) => { setD(data); setEditing(null); }} />}

      <Panel title="Banks" Icon={Landmark} desc="Every bank licensed in Kenya. Switch on the banks where the school holds a fees account." actions={<Button size="sm" variant="ghost" Icon={RefreshCw} onClick={load}>Refresh</Button>}>
        <div className="fc-bar">
          <div className="dc-input-wrap"><Search size={15} /><input className="dc-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search bank or paybill" aria-label="Search banks" /></div>
          <select className="dc-select" value={show} onChange={(e) => setShow(e.target.value)} aria-label="Show">
            <option value="all">All banks ({d.banks.length})</option>
            <option value="on">Shown to students ({d.banks.filter((b) => b.enabled).length})</option>
            <option value="live">Live notifications on ({d.banks.filter((b) => b.ipn_enabled).length})</option>
          </select>
        </div>
        {banks.length === 0 ? <EmptyState Icon={Landmark} title="No bank matches" /> : (
          <div className="dc-table-wrap" style={{ maxHeight: 560 }}>
            <table className="dc-table" aria-label="Banks and accounts">
              <thead><tr><th>Bank</th><th>M-Pesa paybill</th><th>School account</th><th>Payments arrive by</th><th>Students</th><th>Updated</th><th aria-label="Edit" /></tr></thead>
              <tbody>
                {banks.map((b) => (
                  <tr key={b.key} className="is-clickable" onClick={() => { setEditing(b.key); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                    <td style={{ fontWeight: 500 }}><span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}><BrandLogo of={b} height={24} />{b.name}</span></td>
                    <td className="fc-mono">{b.paybill || "—"}{b.paybill && !b.verified && <span className="dc-muted" title="From public lists; confirm with the bank"> *</span>}</td>
                    <td className="fc-mono">{b.account_number || <span className="dc-muted">Not set</span>}</td>
                    <td>{b.ipn_enabled ? <Badge tone="success">Live notification</Badge> : <Badge>Statement import</Badge>}</td>
                    <td>{b.enabled ? <Badge tone="primary">Shown</Badge> : <span className="dc-muted">Hidden</span>}</td>
                    <td>{b.updated_at ? fmtDate(b.updated_at) : "—"}</td>
                    <td style={{ textAlign: "right" }}><Button size="sm" variant="ghost" Icon={Pencil} aria-label={`Edit ${b.name}`} onClick={(e) => { e.stopPropagation(); setEditing(b.key); window.scrollTo({ top: 0, behavior: "smooth" }); }} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="dc-field-hint" style={{ marginTop: 10 }}>* Paybill taken from public lists. Confirm it with the bank and correct it here if needed.</p>
      </Panel>
    </div>
  );
}
