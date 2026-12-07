/* Admissions ▸ Admission numbers — the default choice on the admission form (auto / type it / assign later) and the
   auto-number pattern: prefix, separator, year, digits and the lowest number to start from. Auto numbers always continue
   after the highest number already in use with the same pattern, so typed-in numbers are never repeated. */
import React, { useState } from "react";
import { Save, Hash } from "lucide-react";
import { Panel, Button } from "../../components/dashboard/DashboardKit";
import { saveSettings, previewPattern, errMsg } from "../../components/admissions/admissionsApi";

export default function AdmissionsSettings({ meta, notify, refreshMeta }) {
  const [s, setS] = useState({ ...meta.settings });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setS((x) => ({ ...x, [k]: e.target.value }));
  const year = new Date().getFullYear();

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await saveSettings({ ...s, digits: Number(s.digits), start_number: Number(s.start_number) });
      setS({ ...r.settings });
      notify(`Saved. Next number: ${r.nextNumber}`);
      refreshMeta();
    } catch (err) { notify(errMsg(err), "error"); } finally { setBusy(false); }
  };

  return (
    <div className="dc-grid dc-grid-main" style={{ alignItems: "start" }}>
      <Panel title="Admission numbers" Icon={Hash} desc="Applies to new admissions and to numbers assigned later." delay={0}>
        <form onSubmit={save} style={{ display: "grid", gap: 16 }}>
          <label className="dc-field">
            <span className="dc-field-label">Default on the admission form</span>
            <select className="dc-select" value={s.default_mode} onChange={set("default_mode")}>
              <option value="auto">Auto-generate</option>
              <option value="manual">Type it in</option>
              <option value="later">Assign later</option>
            </select>
            <span className="dc-field-hint">Staff can still pick another option for each student.</span>
          </label>
          <div className="dc-form-2">
            <label className="dc-field">
              <span className="dc-field-label">Prefix</span>
              <input className="dc-input" value={s.prefix} onChange={(e) => setS((x) => ({ ...x, prefix: e.target.value.replace(/[^A-Za-z0-9-]/g, "").slice(0, 20) }))} placeholder="e.g. ADM (leave empty for plain numbers)" />
            </label>
            <label className="dc-field">
              <span className="dc-field-label">Separator</span>
              <select className="dc-select" value={s.separator} onChange={set("separator")}>
                <option value="/">/ (slash)</option><option value="-">- (dash)</option><option value=".">. (dot)</option><option value="">None</option>
              </select>
            </label>
            <label className="dc-field">
              <span className="dc-field-label">Include the year</span>
              <select className="dc-select" value={s.include_year ? "1" : "0"} onChange={(e) => setS((x) => ({ ...x, include_year: e.target.value === "1" }))}>
                <option value="1">Yes (numbering restarts each year)</option><option value="0">No (one running sequence)</option>
              </select>
            </label>
            <label className="dc-field">
              <span className="dc-field-label">Digits</span>
              <select className="dc-select" value={String(s.digits)} onChange={set("digits")}>
                <option value="0">No padding (1, 2 … 4521)</option>
                {[3, 4, 5, 6].map((d) => <option key={d} value={d}>{d} digits ({"1".padStart(d, "0")})</option>)}
              </select>
            </label>
            <label className="dc-field">
              <span className="dc-field-label">Start from</span>
              <input className="dc-input" type="number" min={1} value={s.start_number} onChange={set("start_number")} />
              <span className="dc-field-hint">Used only when it is higher than the numbers already issued.</span>
            </label>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Button type="submit" variant="primary" Icon={Save} loading={busy} disabled={busy}>Save</Button>
          </div>
        </form>
      </Panel>
      <Panel title="Preview" delay={1}>
        <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "8px 16px", margin: 0, fontSize: 13.5 }}>
          <dt className="dc-muted">Pattern</dt>
          <dd className="dc-num" style={{ margin: 0, fontWeight: 600 }}>{previewPattern({ ...s, start_number: 1 }, year, Math.max(1, Number(s.start_number) || 1))}</dd>
          <dt className="dc-muted">Next to be issued</dt>
          <dd className="dc-num" style={{ margin: 0, fontWeight: 600 }}>{meta.nextNumber}</dd>
        </dl>
        <p className="dc-muted" style={{ fontSize: 12.5, margin: "12px 0 0" }}>"Next to be issued" reflects the saved settings and the numbers already in use.</p>
      </Panel>
    </div>
  );
}
