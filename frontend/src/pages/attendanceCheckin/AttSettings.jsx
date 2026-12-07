/* Check-in ▸ Settings — the optional location check (off by default: students type the 4-digit
   passcode shown under the QR instead), how fast the code changes, how long face photos are kept,
   and the default late time. Office only. */
import React, { useEffect, useState } from "react";
import { Settings2, MapPin, Crosshair, QrCode, Camera, Save, AlertTriangle, ExternalLink, Trash2, KeyRound } from "lucide-react";
import API from "../../api";
import { Panel, Button, Skeleton, Switch } from "../../components/dashboard/DashboardKit";
import { ATT_BASE, errMsg, getPosition, metres, fmtDateTime, attGet } from "../../utils/attendanceCheckin";

const CSS = `
.at-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); gap: 20px; align-items: start; }
.at-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 0; }
.at-row + .at-row { border-top: 1px solid var(--border); }
.at-row-text { min-width: 0; }
.at-row-title { font-size: 14px; font-weight: 500; color: var(--text); }
.at-row-hint { font-size: 12.5px; color: var(--text-muted); margin-top: 2px; }
.at-num { width: 110px; text-align: right; font-variant-numeric: tabular-nums; }
.at-unit { display: flex; align-items: center; gap: 8px; flex: none; font-size: 13px; color: var(--text-muted); }
.at-loc { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; align-items: center; }
.at-foot { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-top: 20px; }
`;

const toForm = (s) => ({
  school_name: s.school_name || "",
  school_lat: s.school_lat == null ? "" : String(s.school_lat),
  school_lng: s.school_lng == null ? "" : String(s.school_lng),
  radius_m: String(s.radius_m),
  max_accuracy_m: String(s.max_accuracy_m),
  location_check: !!s.location_check,
  qr_rotate_seconds: String(s.qr_rotate_seconds),
  photo_retention_days: String(s.photo_retention_days),
  default_late_minutes: String(s.default_late_minutes),
});

function NumRow({ title, hint, unit, value, onChange }) {
  return (
    <div className="at-row">
      <div className="at-row-text"><div className="at-row-title">{title}</div>{hint && <div className="at-row-hint">{hint}</div>}</div>
      <label className="at-unit">
        <input className="dc-input at-num" inputMode="numeric" aria-label={title} value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, "").slice(0, 5))} />
        {unit}
      </label>
    </div>
  );
}

export default function AttSettings({ notify }) {
  const [saved, setSaved] = useState(null);
  const [f, setF] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locNote, setLocNote] = useState("");
  const set = (p) => setF((x) => ({ ...x, ...p }));

  useEffect(() => {
    attGet(`${ATT_BASE}/settings`).then((r) => { setSaved(r.data); setF(toForm(r.data)); }).catch((e) => setError(errMsg(e, "Settings could not be loaded.")));
  }, []);

  const here = async () => {
    setLocating(true);
    setLocNote("");
    try {
      const p = await getPosition({ timeout: 20000 });
      set({ school_lat: p.lat.toFixed(6), school_lng: p.lng.toFixed(6) });
      setLocNote(`Location found, accurate to about ${metres(p.accuracy)}. ${p.accuracy > 60 ? "Step outside for a closer fix, or adjust the numbers. " : ""}Save to keep it.`);
    } catch (e) {
      setLocNote(e.message);
    } finally {
      setLocating(false);
    }
  };

  const save = async () => {
    setError("");
    setSaving(true);
    try {
      const body = {
        ...f,
        school_lat: f.school_lat.trim() === "" ? null : Number(f.school_lat),
        school_lng: f.school_lng.trim() === "" ? null : Number(f.school_lng),
      };
      const r = await API.put(`${ATT_BASE}/settings`, body);
      setSaved(r.data);
      setF(toForm(r.data));
      setLocNote("");
      notify("Check-in settings saved");
    } catch (e) {
      setError(errMsg(e, "Settings could not be saved."));
    } finally {
      setSaving(false);
    }
  };

  if (!f) {
    return error
      ? <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>
      : <div className="at-grid"><Skeleton h={280} /><Skeleton h={280} /></div>;
  }
  const hasLoc = f.school_lat.trim() !== "" && f.school_lng.trim() !== "";
  const mapUrl = hasLoc ? `https://www.google.com/maps?q=${encodeURIComponent(`${f.school_lat},${f.school_lng}`)}` : null;

  return (
    <div>
      <style>{CSS}</style>
      <div className="at-grid">
        <Panel title="Location check" Icon={MapPin} desc="Optional. When it is off, students confirm they are in the room with a passcode instead.">
          <div className="at-row" style={{ paddingTop: 0 }}>
            <div className="at-row-text">
              <div className="at-row-title">Check students' location</div>
              <div className="at-row-hint">{f.location_check ? "Phones must be inside the area below to check in." : "Off. The screen shows a 4-digit passcode under the code."}</div>
            </div>
            <Switch checked={f.location_check} onChange={(v) => set({ location_check: v })} label="Check students' location" />
          </div>
          {!f.location_check ? (
            <div className="dc-inline" data-tone="info" style={{ marginTop: 4, marginBottom: 0 }}>
              <KeyRound size={16} />
              <span className="dc-inline-text">After scanning, students type the 4-digit passcode shown under the code. It changes together with the code every {f.qr_rotate_seconds || 20} seconds, so only students in the room can see it. Location is not used.</span>
            </div>
          ) : (
            <>
              <div className="dc-form-2" style={{ marginTop: 8 }}>
                <label className="dc-field"><span className="dc-field-label">Latitude</span><input className="dc-input" inputMode="decimal" value={f.school_lat} placeholder="-0.091702" onChange={(e) => set({ school_lat: e.target.value })} /></label>
                <label className="dc-field"><span className="dc-field-label">Longitude</span><input className="dc-input" inputMode="decimal" value={f.school_lng} placeholder="34.767956" onChange={(e) => set({ school_lng: e.target.value })} /></label>
              </div>
              <div className="at-loc">
                <Button Icon={Crosshair} loading={locating} onClick={here}>Use this device's location</Button>
                {mapUrl && <a className="dc-btn dc-btn-ghost dc-btn-sm" href={mapUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Check on map</a>}
                {hasLoc && <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => set({ school_lat: "", school_lng: "" })}>Clear</Button>}
              </div>
              {locNote && <div className="dc-field-hint" style={{ marginTop: 8 }}>{locNote}</div>}
              <div style={{ marginTop: 12 }}>
                <NumRow title="Distance allowed" hint="From the point above. Cover the whole compound, fields included." unit="metres" value={f.radius_m} onChange={(v) => set({ radius_m: v })} />
                <NumRow title="GPS accuracy needed" hint="Phones with a weaker fix than this are asked to try again." unit="metres" value={f.max_accuracy_m} onChange={(v) => set({ max_accuracy_m: v })} />
              </div>
              <div className="dc-field-hint" style={{ marginTop: 4 }}>Teachers can switch the location check off for one register, e.g. a trip. That register then uses the passcode.</div>
              {!hasLoc && (
                <div className="dc-inline" data-tone="warning" style={{ marginTop: 12, marginBottom: 0 }}>
                  <AlertTriangle size={16} /><span className="dc-inline-text">Set the school location before saving, or turn the location check off.</span>
                </div>
              )}
            </>
          )}
        </Panel>

        <div style={{ display: "grid", gap: 20 }}>
          <Panel title="Class code" Icon={QrCode}>
            <NumRow title="Code changes every" hint="Shorter is safer. A photo of the code stops working after this. 10–120 s." unit="seconds" value={f.qr_rotate_seconds} onChange={(v) => set({ qr_rotate_seconds: v })} />
            <NumRow title="Late after" hint="Default for new registers, counted from opening time." unit="minutes" value={f.default_late_minutes} onChange={(v) => set({ default_late_minutes: v })} />
          </Panel>
          <Panel title="Face photos" Icon={Camera}>
            <NumRow title="Keep photos for" hint="Then they are deleted automatically. Attendance records are never deleted. 1–30 days." unit="days" value={f.photo_retention_days} onChange={(v) => set({ photo_retention_days: v })} />
          </Panel>
          <Panel title="Report heading" Icon={Settings2}>
            <label className="dc-field">
              <span className="dc-field-label">School name on PDF reports</span>
              <input className="dc-input" maxLength={200} value={f.school_name} placeholder="Leave blank to use the name in School settings" onChange={(e) => set({ school_name: e.target.value })} />
            </label>
          </Panel>
        </div>
      </div>
      {error && <div className="dc-alert" role="alert" style={{ marginTop: 20, marginBottom: 0 }}><AlertTriangle size={16} /><span>{error}</span></div>}
      <div className="at-foot">
        <Button variant="primary" Icon={Save} loading={saving} onClick={save}>Save settings</Button>
        {saved && saved.updated_at && <span className="dc-muted" style={{ fontSize: 12.5 }}>Last saved {fmtDateTime(saved.updated_at)}{saved.updated_by ? ` by ${saved.updated_by}` : ""}</span>}
      </div>
    </div>
  );
}
