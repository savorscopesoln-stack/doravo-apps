import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ShieldCheck, Globe, MonitorSmartphone, Save, RotateCcw, KeyRound } from "lucide-react";
import API from "../../api";
import { Panel, Button, Switch, Skeleton } from "../dashboard/DashboardKit";

/* E-Assessments > Safe Exam Browser
   School settings for every .seb file the system builds: the offline exams file and
   the automatic file for online papers (an uploaded SEB Config Tool file on a paper is
   used as it is). Backend: GET/PUT /e-assessments/admin/seb-settings
   (utils/sebSettings.js). Students get changes the next time they open an exam file. */

const TOGGLES = [
  { key: "wifi_control", label: "Wi-Fi button on the SEB task bar", hint: "Students can switch Wi-Fi off and back on without leaving Safe Exam Browser." },
  { key: "show_clock", label: "Clock on the SEB task bar", hint: "Shows the time of day next to the Wi-Fi and battery icons." },
  { key: "reload_button", label: "Reload button", hint: "Lets a student reload a page that stopped responding. Answers are kept." },
  { key: "spell_check", label: "Spelling suggestions", hint: "Off by default: exams usually test spelling." },
];

const toForm = (s) => ({
  quit_password: s?.quit_password || "",
  wifi_control: s?.wifi_control !== false,
  show_clock: s?.show_clock !== false,
  reload_button: s?.reload_button !== false,
  spell_check: !!s?.spell_check,
  block_internet: !!s?.block_internet,
  allowed_sites: (s?.allowed_sites_list || []).join("\n"),
});

function SwitchRow({ label, hint, checked, onChange, disabled, id }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, padding: "12px 0", borderTop: "1px solid var(--border)" }}>
      <div style={{ minWidth: 0 }}>
        <div id={id} style={{ fontSize: 13.5, fontWeight: 500, color: "var(--text)" }}>{label}</div>
        {hint && <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 2, lineHeight: 1.5 }}>{hint}</div>}
      </div>
      <Switch checked={checked} onChange={onChange} label={label} disabled={disabled} aria-labelledby={id} />
    </div>
  );
}

export default function SebSettingsPanel({ showToast }) {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(toForm(null));
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const r = await API.get("/e-assessments/admin/seb-settings", { noCache: true });
      setSaved(r.data.settings);
      setForm(toForm(r.data.settings));
    } catch (e) {
      setLoadError(e?.response?.data?.message || "Could not load the Safe Exam Browser settings.");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const dirty = useMemo(() => saved && JSON.stringify(form) !== JSON.stringify(toForm(saved)), [form, saved]);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      const r = await API.put("/e-assessments/admin/seb-settings", form);
      setSaved(r.data.settings);
      setForm(toForm(r.data.settings));
      showToast?.(r.data.message || "Safe Exam Browser settings saved.");
    } catch (e) {
      showToast?.(e?.response?.data?.message || "Could not save the Safe Exam Browser settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  if (loadError) {
    return (
      <Panel title="Safe Exam Browser" Icon={ShieldCheck}>
        <div className="dc-inline" data-tone="danger" role="alert" style={{ marginTop: 0 }}>
          <span className="dc-inline-text">{loadError}</span>
          <Button size="sm" onClick={load}>Try again</Button>
        </div>
      </Panel>
    );
  }
  if (!saved) {
    return (
      <Panel title="Safe Exam Browser" Icon={ShieldCheck}>
        <div style={{ display: "grid", gap: 10 }}><Skeleton h={18} w="40%" /><Skeleton h={14} /><Skeleton h={14} w="80%" /></div>
      </Panel>
    );
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Panel
        title="Safe Exam Browser"
        Icon={ShieldCheck}
        desc="Applies to every exam file the system makes: the offline exams file and the automatic file for online papers. A paper with its own uploaded .seb file uses that file instead. Students get the new settings the next time they open an exam file."
        actions={
          <>
            <Button Icon={RotateCcw} disabled={!dirty || saving} onClick={() => setForm(toForm(saved))}>Undo changes</Button>
            <Button variant="primary" Icon={Save} loading={saving} disabled={!dirty || saving} onClick={save}>Save settings</Button>
          </>
        }
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))", gap: 24 }}>
          {/* Internet */}
          <section aria-labelledby="seb-net-title">
            <h4 id="seb-net-title" style={{ margin: "0 0 4px", fontSize: 14, fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
              <Globe size={15} color="var(--text-muted)" aria-hidden="true" /> Internet during offline papers
            </h4>
            <p style={{ margin: "0 0 4px", fontSize: 12.5, color: "var(--text-muted)", lineHeight: 1.55 }}>
              For laptops where switching Wi-Fi off is hard. A web page cannot switch Wi-Fi off by itself, but Safe Exam Browser can block every website.
            </p>
            <SwitchRow
              id="seb-block-label"
              label="Block the internet in Safe Exam Browser"
              hint="Students keep Wi-Fi on. Safe Exam Browser opens only this school's Doravo site and server, the invigilator laptops and the sites below. The offline exams page counts the internet as off, and answers are sent straight after Submit."
              checked={form.block_internet}
              onChange={(v) => set("block_internet", v)}
              disabled={saving}
            />
            {form.block_internet && (
              <div className="dc-field" style={{ marginTop: 4 }}>
                <label className="dc-field-label" htmlFor="seb-sites">Extra sites Safe Exam Browser may open (optional)</label>
                <textarea
                  id="seb-sites"
                  className="dc-input dc-textarea"
                  rows={3}
                  placeholder={"One per line, for example\ncalculator.school.ac.ke"}
                  value={form.allowed_sites}
                  onChange={(e) => set("allowed_sites", e.target.value)}
                  disabled={saving}
                />
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Leave empty unless a paper needs another site. Up to 20.</span>
              </div>
            )}
            <div className="dc-inline" data-tone="info" style={{ marginTop: 12 }}>
              <span className="dc-inline-text" style={{ fontWeight: 400 }}>
                Works only inside Safe Exam Browser 3.x. A laptop that opens the offline page in a normal browser must still switch Wi-Fi off. Online papers are not affected. On Macs, blocking makes Safe Exam Browser use its older page view, which is slightly slower.
              </span>
            </div>
          </section>

          {/* Task bar and browser */}
          <section aria-labelledby="seb-bar-title">
            <h4 id="seb-bar-title" style={{ margin: "0 0 4px", fontSize: 14, fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
              <MonitorSmartphone size={15} color="var(--text-muted)" aria-hidden="true" /> Task bar and browser
            </h4>
            <p style={{ margin: "0 0 4px", fontSize: 12.5, color: "var(--text-muted)", lineHeight: 1.55 }}>
              Safe Exam Browser is always full screen, with copy, paste, right-click, printing and screen sharing turned off.
            </p>
            {TOGGLES.map((t) => (
              <SwitchRow key={t.key} id={`seb-${t.key}-label`} label={t.label} hint={t.hint} checked={form[t.key]} onChange={(v) => set(t.key, v)} disabled={saving} />
            ))}
          </section>

          {/* Quit password */}
          <section aria-labelledby="seb-quit-title">
            <h4 id="seb-quit-title" style={{ margin: "0 0 4px", fontSize: 14, fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
              <KeyRound size={15} color="var(--text-muted)" aria-hidden="true" /> Quit password
            </h4>
            <p style={{ margin: "0 0 10px", fontSize: 12.5, color: "var(--text-muted)", lineHeight: 1.55 }}>
              Needed to close Safe Exam Browser before the exam ends. Used by the offline exams file, and by online papers that have no quit password of their own. Give it only to invigilators.
            </p>
            <div className="dc-field">
              <label className="dc-field-label" htmlFor="seb-quit">School quit password</label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  id="seb-quit"
                  className="dc-input"
                  type={showPw ? "text" : "password"}
                  autoComplete="new-password"
                  maxLength={64}
                  placeholder="No quit password"
                  value={form.quit_password}
                  onChange={(e) => set("quit_password", e.target.value)}
                  disabled={saving}
                />
                <Button onClick={() => setShowPw((s) => !s)} aria-pressed={showPw}>{showPw ? "Hide" : "Show"}</Button>
              </div>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {saved.quit_password_from_server && !form.quit_password
                  ? "Empty here: the password set on the server (OFFLINE_EXAMS_SEB_QUIT_PASSWORD) is used for offline papers."
                  : "Leave empty for no quit password. At least 4 characters."}
              </span>
            </div>
          </section>
        </div>
      </Panel>
    </div>
  );
}
