import React, { useCallback, useEffect, useMemo, useState } from "react";

/* Finance -> "Institution Type" tab: choose what kind of institution this tenant is.
   Teacher Training College (the original behaviour), Junior School (CBE Grades 7-9),
   Senior School (CBE Grades 10-12 / KCSE), TVET (CBET, TVET CDACC) or Technical
   Training Institute (KNEC modular + CBET).
   The type changes report-card wording and layout, whether positions show, the
   grading presets the admin can load and the rubric templates teachers start from.
   Talks to /api/finance/institutions/:tenantKey/institution-type (financeOnly). */

const btn = (kind) => ({
  padding: "9px 16px", borderRadius: 10, border: kind === "ghost" ? "1px solid var(--border)" : "none", fontWeight: 700, cursor: "pointer", fontSize: 14,
  background: kind === "ghost" ? "var(--card-elevated)" : "var(--primary)",
  color: kind === "ghost" ? "var(--text-secondary)" : "#fff",
});
const box = { background: "var(--card-elevated)", border: "1px solid var(--border)", borderRadius: 10, padding: 14 };
const muted = { color: "var(--text-muted)", fontSize: 13 };

export default function InstitutionTypePanel({ api, tenantKey }) {
  const [data, setData] = useState(null); // server answer: { type, explicit, options, gradingName, catalog }
  const [type, setType] = useState("ttc");
  const [showPositions, setShowPositions] = useState(true);
  const [applyGrading, setApplyGrading] = useState(false);
  const [preset, setPreset] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const adopt = (d) => {
    setData(d); setType(d.type); setShowPositions(!!d.options?.showPositions);
    setApplyGrading(false); setPreset(d.catalog?.types?.[d.type]?.defaultGrading || ""); setConfirming(false);
  };

  const load = useCallback(async () => {
    try { const r = await api.get(`/finance/institutions/${tenantKey}/institution-type`); adopt(r.data); }
    catch (err) { setMsg({ tone: "error", text: err.response?.data?.message || "Could not load the institution type" }); }
  }, [api, tenantKey]);
  useEffect(() => { setMsg(null); load(); }, [load]);

  const catalog = data?.catalog;
  const sel = catalog?.types?.[type];
  const pick = (k) => {
    setType(k); setConfirming(false); setMsg(null);
    const t = catalog.types[k];
    setShowPositions(k === data.type ? !!data.options?.showPositions : !!t.positions);
    setPreset(t.defaultGrading);
    setApplyGrading(k !== data.type); // a new type normally wants its own scale; Finance can untick
  };

  const dirty = useMemo(() => data && (type !== data.type || showPositions !== !!data.options?.showPositions || applyGrading), [data, type, showPositions, applyGrading]);

  const save = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await api.put(`/finance/institutions/${tenantKey}/institution-type`, { type, showPositions, applyGrading, gradingPreset: applyGrading ? preset : undefined });
      adopt(r.data);
      setMsg({ tone: "ok", text: `Saved: ${catalog.types[r.data.type].label}.${r.data.gradingApplied ? ` Grading scale replaced with "${r.data.gradingApplied}".` : " The grading scale was not changed."}` });
    } catch (err) {
      setMsg({ tone: "error", text: err.response?.data?.message || "Could not save the institution type" });
    } finally { setBusy(false); }
  };

  if (!data) {
    return (
      <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 14, padding: 20, marginBottom: 16 }}>
        <h3 style={{ marginTop: 0, fontSize: 14 }}>Institution type</h3>
        {msg ? <p style={{ ...muted, color: "var(--destructive)" }}>{msg.text}</p> : <p style={muted}>Loading…</p>}
      </div>
    );
  }

  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 14, padding: 20, marginBottom: 16 }}>
      <h3 style={{ marginTop: 0, fontSize: 14 }}>Institution type</h3>
      <p style={{ ...muted, marginTop: 0 }}>
        Sets the report-card wording and layout, whether positions show, the grading scales the admin can load and the rubric templates teachers start from.
        Marks, exams and existing results are never changed. Only Finance can change this.
      </p>

      {msg && (
        <div role="status" style={{ padding: "10px 14px", borderRadius: 10, marginBottom: 14, fontSize: 13,
          background: msg.tone === "error" ? "var(--destructive-tint)" : "var(--success-tint)",
          color: msg.tone === "error" ? "var(--destructive)" : "var(--success)" }}>{msg.text}</div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 16 }}>
        {[["Current type", catalog.types[data.type].label + (data.explicit ? "" : " (default)")],
          ["Class positions", data.options?.showPositions ? "Shown" : "Hidden"],
          ["Grading scale in use", data.gradingName || "—"]].map(([k, v]) => (
          <div key={k} style={box}>
            <div style={muted}>{k}</div>
            <div style={{ fontWeight: 700, fontSize: 14, marginTop: 2 }}>{v}</div>
          </div>
        ))}
      </div>

      <fieldset style={{ border: "none", margin: 0, padding: 0 }}>
        <legend style={{ fontSize: 13, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 8 }}>Choose the type</legend>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10 }}>
          {catalog.order.map((k) => {
            const t = catalog.types[k];
            const on = k === type;
            return (
              <label key={k} style={{ ...box, cursor: "pointer", display: "block",
                border: on ? "1px solid var(--primary)" : "1px solid var(--border)",
                background: on ? "color-mix(in srgb, var(--primary) 8%, var(--card-elevated))" : "var(--card-elevated)" }}>
                <span style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                  <input type="radio" name={`inst-type-${tenantKey}`} value={k} checked={on} onChange={() => pick(k)} style={{ marginTop: 3 }} />
                  <span>
                    <span style={{ display: "block", fontWeight: 700, fontSize: 14 }}>{t.label}</span>
                    <span style={{ display: "block", ...muted, marginTop: 4 }}>{t.desc}</span>
                    <span style={{ display: "block", fontSize: 12, color: "var(--text-secondary)", marginTop: 6 }}>Assessed by: {t.body}</span>
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {sel && (
        <div style={{ ...box, marginTop: 14 }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>Report and grading options</div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14, marginBottom: 10 }}>
            <input type="checkbox" checked={showPositions} onChange={(e) => setShowPositions(e.target.checked)} />
            Show class and overall positions on report cards
          </label>
          {!sel.positions && showPositions && (
            <p style={{ ...muted, marginTop: -4 }}>Competency-based reports (CBE, CBET) normally do not rank learners. Leave this off unless the institution asks for it.</p>
          )}
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
            <input type="checkbox" checked={applyGrading} onChange={(e) => { setApplyGrading(e.target.checked); setConfirming(false); }} />
            Replace the institution's grading scale with
          </label>
          <select aria-label="Grading scale to load" disabled={!applyGrading} value={preset} onChange={(e) => setPreset(e.target.value)}
            style={{ marginTop: 8, width: "100%", maxWidth: 520, padding: "9px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg)", color: "var(--text)", fontSize: 14 }}>
            {sel.gradingPresets.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
          {applyGrading && <p style={{ ...muted, marginBottom: 0 }}>{sel.gradingPresets.find((p) => p.key === preset)?.desc} The admin can still edit it under E-Assessments, Grading System.</p>}
          {!applyGrading && <p style={{ ...muted, marginBottom: 0 }}>The current scale ({data.gradingName || "not set"}) stays as it is.</p>}
        </div>
      )}

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
        {!confirming && <button style={btn()} disabled={busy || !dirty} onClick={() => (applyGrading ? setConfirming(true) : save())}>Save institution type</button>}
        {confirming && (
          <>
            <span style={{ fontSize: 13, alignSelf: "center" }}>This replaces the grading scale every report uses. Continue?</span>
            <button style={btn()} disabled={busy} onClick={save}>Yes, save and replace the scale</button>
            <button style={btn("ghost")} disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>
          </>
        )}
        {dirty && !confirming && <button style={btn("ghost")} disabled={busy} onClick={() => adopt(data)}>Undo changes</button>}
      </div>
    </div>
  );
}
