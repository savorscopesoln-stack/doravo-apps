/* Fees ▸ Locks & notices — which student features pause when fees are overdue, the rule, the
   message students see, and payment / reminder notifications. */
import React, { useEffect, useMemo, useState } from "react";
import { Lock, Bell, Save, Send, AlertTriangle, Info } from "lucide-react";
import API from "../../api";
import { Panel, Button, Switch, Skeleton } from "../../components/dashboard/DashboardKit";
import { FEES_BASE, kes, errMsg } from "../../utils/studentFees";

const CSS = `
.fl-grid { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 20px; align-items: start; }
@media (max-width: 1080px) { .fl-grid { grid-template-columns: minmax(0, 1fr); } }
.fl-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 14px 0; border-top: 1px solid var(--border); }
.fl-row:first-child { border-top: 0; padding-top: 0; }
.fl-row-title { font-size: 13.5px; font-weight: 600; color: var(--text); }
.fl-row-sub { font-size: 12.5px; color: var(--text-muted); margin-top: 3px; line-height: 1.45; }
.fl-feats { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 8px; }
.fl-feat { display: flex; gap: 10px; align-items: flex-start; padding: 11px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
.fl-feat:hover { border-color: var(--border-strong); }
.fl-feat[data-on='true'] { border-color: var(--primary); background: var(--primary-tint); }
.fl-feat[aria-disabled='true'] { opacity: .55; cursor: not-allowed; }
.fl-feat input { accent-color: var(--primary); width: 15px; height: 15px; margin: 2px 0 0; flex: none; }
.fl-feat-name { font-size: 13.5px; font-weight: 500; color: var(--text); }
.fl-feat-hint { font-size: 12px; color: var(--text-muted); margin-top: 2px; line-height: 1.4; }
.fl-sec { font-size: 12.5px; font-weight: 600; color: var(--text-secondary); margin: 18px 0 8px; }
.fl-rule { padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--hover); font-size: 13.5px; color: var(--text); line-height: 1.5; display: flex; gap: 10px; }
.fl-rule svg { flex: none; margin-top: 2px; color: var(--text-muted); }
.fl-preview { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 14px; display: flex; gap: 12px; }
.fl-preview-icon { width: 34px; height: 34px; border-radius: 8px; display: grid; place-items: center; background: var(--warning-tint); color: var(--warning); flex: none; }
.fl-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-top: 18px; }
`;

export default function FeesLocks({ notify }) {
  const [s, setS] = useState(null);
  const [features, setFeatures] = useState([]);
  const [smsConfigured, setSmsConfigured] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [remindFilter, setRemindFilter] = useState("overdue");
  const [remindSms, setRemindSms] = useState(false);
  const [reminding, setReminding] = useState(false);

  const apply = (data) => {
    setS(data.settings);
    setFeatures(data.features || []);
    setSmsConfigured(!!data.smsConfigured);
    setRemindSms(!!data.settings.notify_sms && !!data.smsConfigured);
    setDirty(false);
  };
  useEffect(() => {
    API.get(`${FEES_BASE}/admin/settings`).then((r) => apply(r.data)).catch((e) => setError(errMsg(e, "Couldn't load lock settings.")));
  }, []);

  const set = (patch) => { setS((x) => ({ ...x, ...patch })); setDirty(true); };
  const toggleFeature = (key) => set({ lock_features: s.lock_features.includes(key) ? s.lock_features.filter((k) => k !== key) : [...s.lock_features, key] });

  const ruleText = useMemo(() => {
    if (!s) return "";
    const grace = Number(s.lock_grace_days) || 0;
    const when = grace ? `${grace} day${grace === 1 ? "" : "s"} after an item's due date` : "as soon as an item passes its due date";
    if (s.lock_mode === "percent") return `A student is paused ${when} if they have paid less than ${Number(s.lock_threshold) || 0}% of what is due by then.`;
    const t = Number(s.lock_threshold) || 0;
    return `A student is paused ${when} if more than ${kes(t, { whole: true })} is overdue${t === 0 ? " (any overdue amount)" : ""}.`;
  }, [s]);

  async function save() {
    setError("");
    if (s.lock_enabled && s.lock_features.length === 0) return setError("Pick at least one feature to pause, or switch locks off.");
    if (s.lock_mode === "percent" && Number(s.lock_threshold) > 100) return setError("The percentage must be 100 or less.");
    if (Number(s.registration_min_percent) > 100) return setError("The course registration percentage must be 100 or less.");
    setSaving(true);
    try {
      const r = await API.put(`${FEES_BASE}/admin/settings`, s);
      apply(r.data);
      notify(r.data.settings.lock_enabled ? "Saved. Locks apply within a minute." : "Saved. No feature is paused for fees.");
    } catch (e) {
      setError(errMsg(e, "Couldn't save."));
    } finally {
      setSaving(false);
    }
    return undefined;
  }

  async function remindNow() {
    setReminding(true);
    try {
      const r = await API.post(`${FEES_BASE}/admin/reminders`, { filter: remindFilter, sms: remindSms });
      notify(r.data.sent ? `Reminder sent to ${r.data.sent} student${r.data.sent === 1 ? "" : "s"}${r.data.sms ? " by in-app notice and SMS" : ""}.` : "Nobody matches; no reminder sent.");
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setReminding(false);
    }
  }

  if (!s) {
    return error ? <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div> : <Panel><div style={{ display: "grid", gap: 12 }}><Skeleton h={18} w="40%" /><Skeleton h={60} /><Skeleton h={60} /></div></Panel>;
  }

  return (
    <div className="fl-grid">
      <style>{CSS}</style>
      <Panel title="Fee locks" Icon={Lock} desc="Pause chosen student features while fees are overdue. A payment reopens them automatically.">
        <div className="fl-row">
          <div><div className="fl-row-title">Pause features for overdue fees</div><div className="fl-row-sub">Off: nothing is paused, whatever the balance. Overrides on a student still apply.</div></div>
          <Switch checked={!!s.lock_enabled} onChange={(v) => set({ lock_enabled: v })} label="Pause features for overdue fees" />
        </div>

        <p className="fl-sec">Features to pause</p>
        <div className="fl-feats">
          {features.map((f) => {
            const on = s.lock_features.includes(f.key);
            return (
              <label key={f.key} className="fl-feat" data-on={String(on)}>
                <input type="checkbox" checked={on} onChange={() => toggleFeature(f.key)} />
                <span><span className="fl-feat-name" style={{ display: "block" }}>{f.label}</span><span className="fl-feat-hint" style={{ display: "block" }}>{f.hint}</span></span>
              </label>
            );
          })}
        </div>

        <p className="fl-sec">Rule</p>
        <div className="dc-form-2">
          <label className="dc-field">
            <span className="dc-field-label">Pause when</span>
            <select className="dc-select" value={s.lock_mode} onChange={(e) => set({ lock_mode: e.target.value, lock_threshold: e.target.value === "percent" ? 50 : 0 })}>
              <option value="amount">The overdue amount is above…</option>
              <option value="percent">Less than this share of what's due is paid…</option>
            </select>
          </label>
          <label className="dc-field">
            <span className="dc-field-label">{s.lock_mode === "percent" ? "Minimum paid (%)" : "Overdue amount above (KES)"}</span>
            <input className="dc-input" inputMode="decimal" value={s.lock_threshold} onChange={(e) => set({ lock_threshold: e.target.value.replace(/[^\d.]/g, "") })} />
          </label>
          <label className="dc-field">
            <span className="dc-field-label">Grace period (days after due date)</span>
            <input className="dc-input" inputMode="numeric" value={s.lock_grace_days} onChange={(e) => set({ lock_grace_days: e.target.value.replace(/[^\d]/g, "").slice(0, 3) })} />
          </label>
          <label className="dc-field">
            <span className="dc-field-label">School name on SMS and receipts</span>
            <input className="dc-input" value={s.school_name || ""} onChange={(e) => set({ school_name: e.target.value })} maxLength={200} />
          </label>
        </div>
        <div className="fl-rule" style={{ marginTop: 12 }}><Info size={15} /><span>{ruleText}</span></div>

        {s.lock_features.includes("registration") && (
          <>
            <p className="fl-sec">Course registration</p>
            <div className="dc-form-2">
              <label className="dc-field">
                <span className="dc-field-label">Opens once this share of all charged fees is paid (%)</span>
                <input className="dc-input" inputMode="decimal" value={s.registration_min_percent ?? 0} onChange={(e) => set({ registration_min_percent: e.target.value.replace(/[^\d.]/g, "").slice(0, 5) })} />
              </label>
            </div>
            <div className="fl-rule" style={{ marginTop: 12 }}><Info size={15} /><span>{Number(s.registration_min_percent) > 0
              ? `A student can register for courses once they have paid at least ${Number(s.registration_min_percent)}% of all fees charged to them, whatever the rule above says. An unlock override on the student still lets them register.`
              : "0: course registration follows the rule above, like the other features."}</span></div>
          </>
        )}

        <p className="fl-sec">Message students see</p>
        <textarea className="dc-input dc-textarea" rows={3} value={s.lock_message || ""} maxLength={500} onChange={(e) => set({ lock_message: e.target.value })} placeholder="Some features are paused because your fees balance is overdue. Pay on the Fees page; access returns as soon as the payment is confirmed." style={{ width: "100%", resize: "vertical" }} />
        <div className="fl-preview" style={{ marginTop: 10 }} aria-label="Preview of the student notice">
          <span className="fl-preview-icon"><Lock size={16} /></span>
          <div>
            <div className="fl-row-title">Results & report cards is paused</div>
            <div className="fl-row-sub">{s.lock_message || "Some features are paused because your fees balance is overdue. Pay on the Fees page; access returns as soon as the payment is confirmed."}</div>
          </div>
        </div>

        {error && <div className="dc-field-hint" data-tone="danger" role="alert" style={{ marginTop: 12 }}>{error}</div>}
        <div className="fl-actions">
          <Button variant="primary" Icon={Save} loading={saving} disabled={saving || !dirty} onClick={save}>Save settings</Button>
          {dirty && <span className="dc-field-hint">Unsaved changes</span>}
        </div>
      </Panel>

      <div style={{ display: "grid", gap: 20 }}>
        <Panel title="Notices to students" Icon={Bell}>
          <div className="fl-row">
            <div><div className="fl-row-title">Payment received</div><div className="fl-row-sub">In-app notice with the new balance each time a payment is confirmed.</div></div>
            <Switch checked={!!s.notify_on_payment} onChange={(v) => set({ notify_on_payment: v })} label="Notify on payment" />
          </div>
          <div className="fl-row">
            <div>
              <div className="fl-row-title">Also send SMS</div>
              <div className="fl-row-sub">{smsConfigured ? "Through Africa's Talking, to the phone on the student record." : "Needs AT_USERNAME and AT_API_KEY on the server (Africa's Talking)."}</div>
            </div>
            <Switch checked={!!s.notify_sms} disabled={!smsConfigured} onChange={(v) => set({ notify_sms: v })} label="Also send SMS" />
          </div>
          <div className="fl-row">
            <div><div className="fl-row-title">Automatic reminders</div><div className="fl-row-sub">Students with an overdue balance get a reminder on a schedule.</div></div>
            <Switch checked={!!s.reminders_enabled} onChange={(v) => set({ reminders_enabled: v })} label="Automatic reminders" />
          </div>
          {s.reminders_enabled && (
            <label className="dc-field" style={{ marginTop: 4 }}>
              <span className="dc-field-label">Every (days)</span>
              <input className="dc-input" inputMode="numeric" value={s.reminder_every_days} onChange={(e) => set({ reminder_every_days: e.target.value.replace(/[^\d]/g, "").slice(0, 2) })} style={{ width: 140 }} />
              <span className="dc-field-hint">{s.last_reminder_at ? `Last sent ${new Date(s.last_reminder_at).toLocaleString("en-GB")}` : "Not sent yet"}</span>
            </label>
          )}
          <div className="fl-actions" style={{ marginTop: 10 }}>
            <Button Icon={Save} loading={saving} disabled={saving || !dirty} onClick={save}>Save</Button>
          </div>
        </Panel>

        <Panel title="Send a reminder now" Icon={Send}>
          <div className="dc-form-2">
            <label className="dc-field">
              <span className="dc-field-label">Send to</span>
              <select className="dc-select" value={remindFilter} onChange={(e) => setRemindFilter(e.target.value)}>
                <option value="overdue">Students with overdue fees</option>
                <option value="owing">Everyone with a balance</option>
                <option value="locked">Students whose features are paused</option>
              </select>
            </label>
            <div className="dc-field">
              <span className="dc-field-label">SMS as well</span>
              <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 38 }}>
                <Switch checked={remindSms} disabled={!smsConfigured} onChange={setRemindSms} label="SMS as well" />
                <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>{smsConfigured ? (remindSms ? "In-app and SMS" : "In-app only") : "SMS not set up"}</span>
              </div>
            </div>
          </div>
          <div className="fl-actions" style={{ marginTop: 14 }}>
            <Button variant="primary" Icon={Send} loading={reminding} disabled={reminding} onClick={remindNow}>Send reminder</Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
