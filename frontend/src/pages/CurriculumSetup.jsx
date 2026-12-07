import React, { useEffect, useMemo, useState } from "react";
import { SlidersHorizontal, AlertTriangle, CheckCircle2, Save, RotateCcw } from "lucide-react";
import API from "../api";
import { Screen, PageHeader, Panel, Button, Skeleton } from "../components/dashboard/DashboardKit";
import useSchoolSettings from "../hooks/useSchoolSettings";
import { gradingPresetList, PROFILE_DATA } from "../utils/institutionProfile";

/* =========================================================================
   CURRICULUM SETUP  (/curriculum-setup, page "School Settings")
   The decisions each school makes for itself inside the institution type
   Finance chose (backend utils/curriculumOptions.js validates them):
     - Cambridge: the lowest IGCSE grade counted as a pass (C or G)
     - Cambridge, Edexcel, IB: this school's grade boundaries
     - TVET: the default theory : practical share of a unit
     - CBE: who may rate core competencies and values; how PCIs appear
     - Every school: timetabling mode (generated class timetables, course
       registration from a bulletin, or both)
   Only the questions that apply to the type are shown. Saving can also
   replace the grading scale with a preset cut at these boundaries.
========================================================================= */

const CSS = `
.cs-opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
.cs-opt { display: flex; gap: 10px; align-items: flex-start; text-align: left; border: 1px solid var(--border); background: var(--card); border-radius: 10px; padding: 12px 14px; font: inherit; color: var(--text); cursor: pointer; transition: border-color .15s ease, background-color .15s ease; }
.cs-opt:hover { border-color: var(--border-strong); }
.cs-opt[aria-checked="true"] { border-color: var(--primary); background: var(--primary-tint); }
.cs-dot { flex: none; width: 16px; height: 16px; border-radius: 50%; border: 1px solid var(--border-strong); margin-top: 2px; display: grid; place-items: center; }
.cs-opt[aria-checked="true"] .cs-dot { border-color: var(--primary); }
.cs-opt[aria-checked="true"] .cs-dot::after { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--primary); }
.cs-opt b { display: block; font-size: 13.5px; font-weight: 600; }
.cs-opt span.cs-hint { display: block; font-size: 12.5px; color: var(--text-muted); margin-top: 2px; line-height: 1.45; }
.cs-q { font-size: 13px; font-weight: 600; color: var(--text); margin: 0 0 10px; }
.cs-block + .cs-block { margin-top: 20px; }
.cs-bounds { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 10px; }
.cs-bound { display: flex; flex-direction: column; gap: 4px; }
.cs-bound .dc-field-label { font-size: 12px; }
.cs-bar { display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
.cs-apply { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; font-size: 13px; color: var(--text-secondary); }
.cs-ok { display: inline-flex; gap: 8px; align-items: center; padding: 8px 12px; border-radius: 10px; background: var(--success-tint); color: var(--success); font-size: 13px; }
.cs-type { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-secondary); }
.cs-type b { color: var(--text); }
.cs-list { margin: 8px 0 0; padding-left: 18px; font-size: 12.5px; color: var(--text-muted); line-height: 1.6; }
`;

function Choice({ name, value, options, onChange }) {
  return (
    <div className="cs-opts" role="radiogroup" aria-label={name}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} className="cs-opt" onClick={() => onChange(o.value)}>
          <span className="cs-dot" aria-hidden="true" />
          <span><b>{o.label}</b>{o.hint && <span className="cs-hint">{o.hint}</span>}</span>
        </button>
      ))}
    </div>
  );
}

const RATERS = [
  { value: "class_teacher", label: "Class teacher", hint: "The class teacher of each class and the office. The usual KICD practice." },
  { value: "class_and_subject_teachers", label: "Class and subject teachers", hint: "Also every teacher assigned to teach the class." },
  { value: "office_only", label: "Office only", hint: "Only the admin and staff with the Reports page." },
];
const PCI_MODES = [
  { value: "off", label: "Not on the report card", hint: "PCIs are taught across learning areas but not reported." },
  { value: "note", label: "A short note", hint: "One line on the report card, written by the class teacher." },
  { value: "rated", label: "Rated EE / ME / AE / BE", hint: "Each PCI rated like a competency; only rated PCIs print." },
];
const TT_MODES = [
  { value: "fixed", label: "Generated class timetables", hint: "Fixed subjects per class. The office sets lessons per week and doubles, and the system builds the timetable." },
  { value: "registration", label: "Course registration", hint: "Courses in an academic bulletin with set meeting times. Students register and build their own timetable. Paper exam timetable from the registrations." },
  { value: "both", label: "Both", hint: "Some programmes run fixed class timetables, others register for courses." },
];

export default function CurriculumSetup() {
  const { refresh } = useSchoolSettings();
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [applyPreset, setApplyPreset] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const load = async () => {
    setError("");
    try {
      const r = await API.get("/school-settings/curriculum");
      setData(r.data);
      setForm(JSON.parse(JSON.stringify(r.data.options)));
    } catch (e) {
      setError(e.response?.data?.message || "Could not load the curriculum setup.");
    }
  };
  useEffect(() => { load(); }, []);

  const type = data ? PROFILE_DATA.types[data.type] : null;
  const show = data?.catalog?.show || {};
  const dirty = useMemo(() => !!(data && form && JSON.stringify(form) !== JSON.stringify(data.options)), [data, form]);
  const set = (k, v) => { setSaved(""); setForm((f) => ({ ...f, [k]: v })); };
  const setBound = (preset, grade, v) => {
    setSaved("");
    setForm((f) => {
      const cur = { ...((f.boundaries || {})[preset] || {}) };
      if (v === "") delete cur[grade]; else cur[grade] = Number(v);
      return { ...f, boundaries: { ...(f.boundaries || {}), [preset]: cur } };
    });
  };

  const save = async () => {
    setSaving(true); setError(""); setSaved("");
    try {
      // A boundary table is sent only when every grade has a number; an untouched one goes back to the published values.
      const boundaries = {};
      for (const p of data.catalog.boundaryPresets || []) {
        const vals = (form.boundaries || {})[p.key];
        const grades = p.grades.slice(0, -1); // the bottom grade always starts at 0
        if (!vals || !Object.keys(vals).length) { boundaries[p.key] = null; continue; }
        const missing = grades.filter((g) => !Number.isInteger(vals[g.grade]));
        if (missing.length) throw new Error(`${p.name}: enter every grade, or clear them all to use the published boundaries.`);
        boundaries[p.key] = Object.fromEntries(grades.map((g) => [g.grade, vals[g.grade]]));
      }
      const r = await API.put("/school-settings/curriculum", { ...form, boundaries, applyGrading: applyPreset || undefined });
      setSaved(r.data?.gradingApplied ? `Saved. The grading scale is now "${r.data.gradingApplied}".` : "Saved.");
      setApplyPreset("");
      await load();
      refresh();
    } catch (e) {
      setError(e.response?.data?.message || e.message || "Could not save the curriculum setup.");
    } finally { setSaving(false); }
  };

  return (
    <Screen>
      <style>{CSS}</style>
      <PageHeader title="Curriculum setup" desc="Choices this school makes for itself within its institution type. They apply to report cards, mark sheets, grading and timetabling." Icon={SlidersHorizontal} />
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}

      {!form ? (
        <Panel><Skeleton h={160} /></Panel>
      ) : (
        <>
          <Panel>
            <div className="cs-bar">
              <span className="cs-type">Institution type: <b>{type?.label || data.type}</b></span>
              <span className="cs-type">{form.setupDone ? "Set up" : "Not set up yet: the defaults below apply until you save."}</span>
            </div>
          </Panel>

          {(show.igcsePassGrade || show.boundaries) && (
            <Panel title="Grading" desc="The pass grade and grade boundaries your school uses. Leave a boundary table empty to use the published values.">
              {show.igcsePassGrade && (
                <div className="cs-block">
                  <p className="cs-q">Lowest IGCSE grade counted as a pass</p>
                  <Choice name="IGCSE pass grade" value={form.igcsePassGrade} onChange={(v) => set("igcsePassGrade", v)} options={[
                    { value: "C", label: "Grade C", hint: "The usual entry requirement for further study. Pass mark 60%." },
                    { value: "G", label: "Grade G", hint: "Cambridge's minimum pass on the A* to G scale. Pass mark 20%." },
                  ]} />
                </div>
              )}
              {show.boundaries && (data.catalog.boundaryPresets || []).map((p) => {
                const vals = (form.boundaries || {})[p.key] || {};
                const edited = Object.keys(vals).length > 0;
                return (
                  <div key={p.key} className="cs-block">
                    <div className="cs-bar">
                      <p className="cs-q" style={{ margin: 0 }}>{p.name}: lowest percentage for each grade</p>
                      <Button variant="ghost" size="sm" Icon={RotateCcw} disabled={!edited} onClick={() => setForm((f) => ({ ...f, boundaries: { ...(f.boundaries || {}), [p.key]: {} } }))}>Use published</Button>
                    </div>
                    <div className="cs-bounds" style={{ marginTop: 10 }}>
                      {p.grades.map((g, i) => {
                        const last = i === p.grades.length - 1;
                        return (
                          <label key={g.grade} className="cs-bound" htmlFor={`cs-${p.key}-${g.grade}`}>
                            <span className="dc-field-label">Grade {g.grade}</span>
                            <input id={`cs-${p.key}-${g.grade}`} className="dc-input" type="number" min="0" max="100" disabled={last}
                              value={last ? 0 : (vals[g.grade] ?? "")} placeholder={String(g.defaultMin)}
                              onChange={(e) => setBound(p.key, g.grade, e.target.value)} />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </Panel>
          )}

          {show.cbetTheoryWeight && (
            <Panel title="CBET assessment" desc="The theory share a new unit starts with on the CBET mark sheet. A trainer can still change it per unit.">
              <label className="dc-field" htmlFor="cs-weight" style={{ maxWidth: 360 }}>
                <span className="dc-field-label">Default theory : practical</span>
                <select id="cs-weight" className="dc-select" value={form.cbetTheoryWeight} onChange={(e) => set("cbetTheoryWeight", Number(e.target.value))}>
                  {(data.catalog.theoryWeights || []).map(([w, label]) => <option key={w} value={w}>{label}</option>)}
                </select>
              </label>
            </Panel>
          )}

          {(show.competencyRaters || show.pciMode) && (
            <Panel title="Competencies, values and PCIs" desc="Who rates the core competencies and values, and how Pertinent and Contemporary Issues appear on the report card.">
              {show.competencyRaters && (
                <div className="cs-block">
                  <p className="cs-q">Who may rate competencies and values</p>
                  <Choice name="Who may rate" value={form.competencyRaters} onChange={(v) => set("competencyRaters", v)} options={RATERS} />
                </div>
              )}
              {show.pciMode && (
                <div className="cs-block">
                  <p className="cs-q">Pertinent and Contemporary Issues (KICD)</p>
                  <Choice name="PCIs" value={form.pciMode} onChange={(v) => set("pciMode", v)} options={PCI_MODES} />
                  {form.pciMode === "rated" && <ul className="cs-list">{(data.catalog.pcis || []).map(([code, label]) => <li key={code}>{label}</li>)}</ul>}
                </div>
              )}
            </Panel>
          )}

          <Panel title="Timetabling" desc="Which timetabling tools this school uses. The Timetabling menu shows only these.">
            <Choice name="Timetabling mode" value={form.timetableMode} onChange={(v) => set("timetableMode", v)} options={TT_MODES} />
          </Panel>

          <Panel>
            <div className="cs-bar">
              <div className="cs-apply">
                <label className="dc-field" htmlFor="cs-apply" style={{ minWidth: 280 }}>
                  <span className="dc-field-label">Also replace the grading scale (optional)</span>
                  <select id="cs-apply" className="dc-select" value={applyPreset} onChange={(e) => { setApplyPreset(e.target.value); setSaved(""); }}>
                    <option value="">Keep the current grading scale</option>
                    {gradingPresetList(data.presets).map((p) => <option key={p.key} value={p.key}>{p.name}{(form.boundaries || {})[p.key] && Object.keys(form.boundaries[p.key]).length ? " (your boundaries)" : ""}</option>)}
                  </select>
                </label>
              </div>
              <div className="cs-apply">
                {saved ? <span className="cs-ok" role="status"><CheckCircle2 size={15} />{saved}</span> : <span>{dirty || applyPreset ? "Unsaved changes" : "No unsaved changes"}</span>}
                <Button variant="ghost" Icon={RotateCcw} disabled={!dirty || saving} onClick={() => setForm(JSON.parse(JSON.stringify(data.options)))}>Undo</Button>
                <Button variant="primary" Icon={Save} loading={saving} disabled={saving || (!dirty && !applyPreset && form.setupDone)} onClick={save}>Save setup</Button>
              </div>
            </div>
          </Panel>
        </>
      )}
    </Screen>
  );
}
