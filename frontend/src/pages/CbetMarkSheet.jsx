import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ClipboardList, AlertTriangle, CheckCircle2, Save, Users, RotateCcw } from "lucide-react";
import API from "../api";
import { Screen, PageHeader, Panel, Button, EmptyState, Skeleton } from "../components/dashboard/DashboardKit";
import useInstitutionProfile from "../hooks/useInstitutionProfile";
import useGradingSystem from "../hooks/useGradingSystem";
import { getGradeForScore } from "../utils/grading";
import { CBET_CONFIG, periodOptions } from "../utils/institutionProfile";
import { computeUnit, floorMark } from "../utils/cbetMarks";

/* =========================================================================
   CBET UNIT MARK SHEET (TVET CDACC)
   One class, one unit of competency, one term. For every trainee the
   trainer enters formative and summative marks for theory and practice
   (0 to 100). The sheet shows, live, the theory and practical marks
   (formative 60%, summative 40%), the overall mark (theory share chosen for
   the unit, e.g. 30 : 70 at Level 6) and the decision: Competent only when
   theory >= 40, practical >= 50 and overall >= 50. The server recomputes on
   save (routes/cbetMarks.js) and the report card prints the result.
   Admin: /cbet-marks (page "Reports"); teacher: /teacher/cbet-marks.
========================================================================= */

const CSS = `
.cb-pick { display: flex; gap: 14px; flex-wrap: wrap; align-items: flex-end; }
.cb-pick .dc-field { flex: 1 1 200px; }
.cb-pick .dc-field.cb-narrow { flex: 0 1 140px; }
.cb-rules { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.cb-rule { font-size: 12.5px; padding: 5px 10px; border-radius: 999px; border: 1px solid var(--border); color: var(--text-secondary); background: var(--card); }
.cb-wrap { overflow-x: auto; }
.cb-grid th.cb-grp { text-align: center; }
.cb-grid thead tr:first-child th[rowspan] { vertical-align: bottom; }
.dc-table.cb-grid td, .dc-table.cb-grid th { padding-left: 10px; padding-right: 10px; }
.cb-grid td.cb-in { padding: 6px 8px; }
.cb-grid .dc-cell-input { min-width: 54px; width: 60px; border-color: var(--border); text-align: right; }
.cb-grid .dc-cell-input:focus { border-color: var(--primary); }
.cb-grid .dc-cell-input[aria-invalid="true"] { border-color: var(--destructive); }
.cb-num { text-align: right; font-variant-numeric: tabular-nums; }
.cb-bad, .dc-table td.cb-bad { color: var(--destructive); font-weight: 600; }
.cb-st { display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 12px; font-weight: 600; }
.cb-st[data-s="C"] { background: var(--success-tint); color: var(--success); }
.cb-st[data-s="NYC"] { background: var(--destructive-tint); color: var(--destructive); }
.cb-st[data-s="INCOMPLETE"] { background: var(--card-elevated); color: var(--text-muted); border: 1px solid var(--border); }
.dc-table td.cb-why { white-space: normal; min-width: 160px; font-size: 12.5px; color: var(--text-muted); }
.cb-bar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; justify-content: space-between; margin-top: 16px; }
.cb-bar-left { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; font-size: 13px; color: var(--text-secondary); }
.cb-ok { display: flex; gap: 8px; align-items: center; padding: 10px 14px; border-radius: 10px; background: var(--success-tint); color: var(--success); font-size: 13px; }
.cb-summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 14px; }
.cb-sum { border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; background: var(--card); }
.cb-sum p { margin: 0; }
.cb-sum .l { font-size: 12px; color: var(--text-muted); }
.cb-sum .v { font-size: 18px; font-weight: 700; color: var(--text); margin-top: 2px; }
`;

const FIELDS = [
  ["formativeTheory", "Formative theory"],
  ["formativePractical", "Formative practical"],
  ["summativeTheory", "Summative theory"],
  ["summativePractical", "Summative practical"],
];
const thisYear = new Date().getFullYear();
const badMark = (v) => v !== "" && v != null && (!Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > 100);
const asInput = (v) => (v == null ? "" : String(v));

export default function CbetMarkSheet() {
  const profile = useInstitutionProfile();
  const { gradingSystem } = useGradingSystem();
  const T = profile.terms;
  const terms = periodOptions(profile);

  const [classes, setClasses] = useState(null);
  const [units, setUnits] = useState([]);
  const [className, setClassName] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [year, setYear] = useState(String(thisYear));
  const [term, setTerm] = useState(terms[0]);
  const [theoryWeight, setTheoryWeight] = useState(CBET_CONFIG.defaultTheoryWeight);

  const [data, setData] = useState(null);
  const [rows, setRows] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  useEffect(() => {
    let off = false;
    Promise.all([API.get("/student-classes"), API.get("/subjects")])
      .then(([c, s]) => {
        if (off) return;
        const cls = (c.data || []).map((x) => x.studentClass).filter(Boolean);
        setClasses(cls); if (cls.length) setClassName(cls[0]);
        const subs = (Array.isArray(s.data) ? s.data : s.data?.subjects || []).filter((x) => x && x.id);
        setUnits(subs); if (subs.length) setSubjectId(String(subs[0].id));
      })
      .catch((e) => { if (!off) { setClasses([]); setError(e.response?.data?.message || "Could not load classes and units."); } });
    return () => { off = true; };
  }, []);

  const toRows = (d) => {
    const out = {};
    (d.students || []).forEach((s) => {
      const m = d.marks?.[String(s.id)] || {};
      out[String(s.id)] = Object.fromEntries(FIELDS.map(([k]) => [k, asInput(m[k])]));
    });
    return out;
  };

  const load = useCallback(async () => {
    if (!className || !subjectId || !year || !term) return;
    setLoading(true); setError(""); setSaved("");
    try {
      const r = await API.get("/cbet-marks", { params: { className, subjectId, year, term } });
      setData(r.data);
      setRows(toRows(r.data));
      setTheoryWeight(r.data.theoryWeight ?? CBET_CONFIG.defaultTheoryWeight);
    } catch (e) {
      setData(null);
      setError(e.response?.data?.message || "Could not load the mark sheet.");
    } finally { setLoading(false); }
  }, [className, subjectId, year, term]);
  useEffect(() => { load(); }, [load]);

  const students = useMemo(() => data?.students || [], [data]);
  const original = useMemo(() => (data ? toRows(data) : {}), [data]);
  const dirtyIds = students.map((s) => String(s.id)).filter((sid) => FIELDS.some(([k]) => (rows[sid]?.[k] ?? "") !== (original[sid]?.[k] ?? "")));
  const weightChanged = data && Number(theoryWeight) !== Number(data.theoryWeight ?? CBET_CONFIG.defaultTheoryWeight);
  const invalid = students.some((s) => FIELDS.some(([k]) => badMark(rows[String(s.id)]?.[k])));

  const results = useMemo(() => {
    const out = {};
    students.forEach((s) => { const sid = String(s.id); out[sid] = computeUnit({ ...(rows[sid] || {}), theoryWeight }); });
    return out;
  }, [students, rows, theoryWeight]);
  const counts = useMemo(() => {
    const list = Object.values(results);
    return { c: list.filter((r) => r.status === "C").length, nyc: list.filter((r) => r.status === "NYC").length, inc: list.filter((r) => r.status === "INCOMPLETE").length };
  }, [results]);

  const setMark = (sid, k, v) => { setSaved(""); setRows((p) => ({ ...p, [sid]: { ...(p[sid] || {}), [k]: v } })); };

  const save = async () => {
    const ids = weightChanged ? students.map((s) => String(s.id)).filter((sid) => FIELDS.some(([k]) => rows[sid]?.[k] !== "") || dirtyIds.includes(sid)) : dirtyIds;
    if (!ids.length || invalid) return;
    setSaving(true); setError(""); setSaved("");
    try {
      const marks = ids.map((sid) => ({ studentId: Number(sid), ...Object.fromEntries(FIELDS.map(([k]) => [k, rows[sid]?.[k] === "" ? null : Number(rows[sid]?.[k])])) }));
      await API.put("/cbet-marks", { className, subjectId: Number(subjectId), year: Number(year), term, theoryWeight: Number(theoryWeight), marks });
      await load();
      setSaved(`Saved ${marks.length} ${marks.length === 1 ? T.learner.toLowerCase() : T.learners.toLowerCase()}.`);
    } catch (e) {
      setError(e.response?.data?.message || "Could not save the mark sheet.");
    } finally { setSaving(false); }
  };

  const ratingOf = (r) => {
    if (r.status !== "C") return r.status === "NYC" ? "Not Yet Competent" : "Incomplete";
    return getGradeForScore(r.overall, gradingSystem)?.label || "Competent";
  };
  const unitName = units.find((u) => String(u.id) === String(subjectId))?.name || "";

  return (
    <Screen>
      <style>{CSS}</style>
      <PageHeader
        title="CBET mark sheet"
        desc={`Theory and practical marks for each ${T.subject.toLowerCase()}, formative ${CBET_CONFIG.formativeWeight}% and summative ${CBET_CONFIG.summativeWeight}%. A ${T.learner.toLowerCase()} is competent only when theory, practical and overall all reach their marks.`}
        Icon={ClipboardList}
      />
      {!profile.cbetComponents && (
        <div className="dc-alert" role="note"><AlertTriangle size={16} /><span>This institution is not set up as a TVET (CBET) institution, so these marks will not print on its report cards. Finance sets the institution type.</span></div>
      )}
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}

      <Panel>
        {classes === null ? <Skeleton h={40} /> : (
          <>
            <div className="cb-pick">
              <label className="dc-field" htmlFor="cb-class">
                <span className="dc-field-label">{T.className}</span>
                <select id="cb-class" className="dc-select" value={className} onChange={(e) => setClassName(e.target.value)}>
                  {classes.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="dc-field" htmlFor="cb-unit">
                <span className="dc-field-label">{T.subject}</span>
                <select id="cb-unit" className="dc-select" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.code ? `${u.code} ` : ""}{u.name}</option>)}
                </select>
              </label>
              <label className="dc-field cb-narrow" htmlFor="cb-year">
                <span className="dc-field-label">Year</span>
                <input id="cb-year" className="dc-input" type="number" min="2000" max="2100" value={year} onChange={(e) => setYear(e.target.value)} />
              </label>
              <label className="dc-field cb-narrow" htmlFor="cb-term">
                <span className="dc-field-label">{T.period || "Term"}</span>
                <select id="cb-term" className="dc-select" value={term} onChange={(e) => setTerm(e.target.value)}>
                  {terms.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label className="dc-field" htmlFor="cb-weight">
                <span className="dc-field-label">Theory : practical</span>
                <select id="cb-weight" className="dc-select" value={theoryWeight} onChange={(e) => { setTheoryWeight(Number(e.target.value)); setSaved(""); }}>
                  {CBET_CONFIG.theoryWeights.map(([w, label]) => <option key={w} value={w}>{label}</option>)}
                  {!CBET_CONFIG.theoryWeights.some(([w]) => Number(w) === Number(theoryWeight)) && <option value={theoryWeight}>{theoryWeight} : {100 - theoryWeight}</option>}
                </select>
              </label>
            </div>
            <div className="cb-rules" aria-label="Competence rules">
              <span className="cb-rule">Theory and practical = formative {CBET_CONFIG.formativeWeight}% + summative {CBET_CONFIG.summativeWeight}%</span>
              <span className="cb-rule">Theory at least {CBET_CONFIG.theoryPass}</span>
              <span className="cb-rule">Practical at least {CBET_CONFIG.practicalPass}</span>
              <span className="cb-rule">Overall at least {CBET_CONFIG.overallPass}</span>
            </div>
          </>
        )}
      </Panel>

      {classes && (
        <Panel>
          {loading ? <div aria-hidden="true">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={34} style={{ marginBottom: 8 }} />)}</div>
            : !students.length ? <EmptyState Icon={Users} title={`No ${T.learners.toLowerCase()} in this ${T.className.toLowerCase()}`} hint="Trainees appear here once they are registered in the class." />
            : (
              <>
                <div className="cb-summary">
                  {[["Competent", counts.c], ["Not yet competent", counts.nyc], ["Incomplete", counts.inc], [T.learners, students.length]].map(([l, v]) => (
                    <div key={l} className="cb-sum"><p className="l">{l}</p><p className="v">{v}</p></div>
                  ))}
                </div>
                <div className="cb-wrap">
                  <table className="dc-table cb-grid" aria-label={`CBET marks, ${unitName}, ${className}, ${term} ${year}`}>
                    <thead>
                      <tr>
                        <th rowSpan={2}>{T.learner}</th>
                        <th rowSpan={2}>Adm. no</th>
                        <th colSpan={2} className="cb-grp">Formative {CBET_CONFIG.formativeWeight}%</th>
                        <th colSpan={2} className="cb-grp">Summative {CBET_CONFIG.summativeWeight}%</th>
                        <th colSpan={3} className="cb-grp">Result</th>
                        <th rowSpan={2}>Decision</th>
                        <th rowSpan={2}>Rating</th>
                        <th rowSpan={2}>Reason</th>
                      </tr>
                      <tr>
                        <th className="cb-grp">Theory</th><th className="cb-grp">Practical</th>
                        <th className="cb-grp">Theory</th><th className="cb-grp">Practical</th>
                        <th className="cb-num">Theory</th><th className="cb-num">Practical</th><th className="cb-num">Overall</th>
                      </tr>
                    </thead>
                    <tbody>
                      {students.map((s) => {
                        const sid = String(s.id);
                        const r = results[sid];
                        return (
                          <tr key={sid}>
                            <td>{s.name}</td>
                            <td>{s.admissionNo || "—"}</td>
                            {FIELDS.map(([k, l]) => (
                              <td key={k} className="cb-in">
                                <input className="dc-cell-input" inputMode="decimal" aria-label={`${l} for ${s.name}`} aria-invalid={badMark(rows[sid]?.[k]) || undefined}
                                  value={rows[sid]?.[k] ?? ""} onChange={(e) => setMark(sid, k, e.target.value.replace(/[^0-9.]/g, "").slice(0, 6))} />
                              </td>
                            ))}
                            <td className={`cb-num${r.theory != null && r.theory < CBET_CONFIG.theoryPass && theoryWeight > 0 ? " cb-bad" : ""}`}>{theoryWeight > 0 ? floorMark(r.theory) : "n/a"}</td>
                            <td className={`cb-num${r.practical != null && r.practical < CBET_CONFIG.practicalPass && theoryWeight < 100 ? " cb-bad" : ""}`}>{theoryWeight < 100 ? floorMark(r.practical) : "n/a"}</td>
                            <td className={`cb-num${r.overall != null && r.overall < CBET_CONFIG.overallPass ? " cb-bad" : ""}`}>{floorMark(r.overall)}</td>
                            <td><span className="cb-st" data-s={r.status}>{r.status === "INCOMPLETE" ? "Incomplete" : r.status}</span></td>
                            <td>{ratingOf(r)}</td>
                            <td className="cb-why">{r.reasons.length ? r.reasons.join(", ") : r.status === "INCOMPLETE" ? "Marks missing" : "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="cb-bar">
                  <div className="cb-bar-left">
                    {saved ? <span className="cb-ok" role="status"><CheckCircle2 size={15} />{saved}</span>
                      : invalid ? <span className="cb-bad">Marks must be between 0 and 100.</span>
                        : <span>{dirtyIds.length || weightChanged ? `${dirtyIds.length} changed row${dirtyIds.length === 1 ? "" : "s"}${weightChanged ? ", new theory share" : ""}` : "No unsaved changes"}</span>}
                  </div>
                  <div className="cb-bar-left">
                    <Button variant="ghost" Icon={RotateCcw} disabled={(!dirtyIds.length && !weightChanged) || saving} onClick={() => { setRows(toRows(data)); setTheoryWeight(data.theoryWeight ?? CBET_CONFIG.defaultTheoryWeight); }}>Undo changes</Button>
                    <Button variant="primary" Icon={Save} loading={saving} disabled={(!dirtyIds.length && !weightChanged) || invalid || saving} onClick={save}>Save mark sheet</Button>
                  </div>
                </div>
              </>
            )}
        </Panel>
      )}
    </Screen>
  );
}
