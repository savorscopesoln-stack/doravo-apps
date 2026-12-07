import React, { useCallback, useEffect, useMemo, useState } from "react";
import { LineChart, AlertTriangle, FileText, FileSpreadsheet, Users, User, TrendingUp, TrendingDown, Minus } from "lucide-react";
import API from "../api";
import { Screen, PageHeader, Panel, Button, EmptyState, Skeleton, Tabs } from "../components/dashboard/DashboardKit";
import useInstitutionProfile from "../hooks/useInstitutionProfile";

/* =========================================================================
   PROGRESS REPORTS — every examination a learner has done, compared
   Pick one learner or a whole class (optionally one academic year). The
   screen previews each learner's report: the examinations in date order
   with the average, result, points / GPA, the change from the exam before
   and (only when the institution shows positions) the class position;
   then every subject / learning area / unit across the exams with its
   change against the previous exam it was sat in, the trend, the best and
   the mean, and a plain-language remark.
   "Download PDF" prints one page per learner on the letterhead;
   "Download Excel" gives the workbook. Server: /api/progress-reports
   (controllers/progressReport.controller.js), page "Reports".
========================================================================= */

const CSS = `
.pr-pick { display: flex; gap: 14px; flex-wrap: wrap; align-items: flex-end; }
.pr-pick .dc-field { flex: 1 1 200px; }
.pr-pick .dc-field.pr-narrow { flex: 0 1 150px; }
.pr-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.pr-head { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; align-items: flex-start; margin-bottom: 14px; }
.pr-name { margin: 0; font-size: 17px; font-weight: 700; color: var(--text); }
.pr-meta { margin: 3px 0 0; font-size: 13px; color: var(--text-muted); }
.pr-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; margin-bottom: 16px; }
.pr-stat { border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; background: var(--card); min-width: 0; }
.pr-stat p { margin: 0; }
.pr-stat .l { font-size: 12px; color: var(--text-muted); }
.pr-stat .v { font-size: 19px; font-weight: 700; color: var(--text); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pr-stat .s { font-size: 12px; color: var(--text-secondary); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pr-sec { margin: 18px 0 8px; font-size: 13px; font-weight: 700; color: var(--text); text-transform: uppercase; letter-spacing: .04em; }
.pr-wrap { overflow-x: auto; }
.pr-num { text-align: right; font-variant-numeric: tabular-nums; }
.pr-chg { display: inline-flex; align-items: center; gap: 4px; font-weight: 600; font-variant-numeric: tabular-nums; }
.pr-chg[data-t="up"] { color: var(--success); }
.pr-chg[data-t="down"] { color: var(--destructive); }
.pr-chg[data-t="steady"] { color: var(--text-muted); }
.pr-cell small { color: var(--text-muted); margin-left: 4px; }
.pr-ab { color: var(--text-muted); font-style: italic; }
.pr-remark { border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; font-size: 13.5px; color: var(--text); background: var(--card-elevated); line-height: 1.55; margin-top: 14px; }
.pr-chart { width: 100%; height: auto; display: block; }
.pr-chart-box { border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px 4px; background: var(--card); }
.pr-learners { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
.pr-chip { border: 1px solid var(--border); background: var(--card); color: var(--text-secondary); border-radius: 999px; padding: 5px 11px; font: inherit; font-size: 12.5px; cursor: pointer; transition: background-color .15s ease, border-color .15s ease, color .15s ease; }
.pr-chip:hover { border-color: var(--border-strong); color: var(--text); }
.pr-chip.is-on { border-color: var(--primary); background: var(--primary-tint); color: var(--primary); font-weight: 600; }
`;

const signed = (n) => (n == null ? "—" : n > 0 ? `+${n}` : String(n));
function Change({ value, trend }) {
  if (value == null) return <span className="pr-chg" data-t="steady">—</span>;
  const I = trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus;
  return <span className="pr-chg" data-t={trend}><I size={13} />{signed(value)}</span>;
}

/* Small line chart of the averages across the exams (inline SVG, no library).
   Fixed aspect ratio so the labels never stretch; first / last labels are anchored inside the box. */
function AverageChart({ exams }) {
  const pts = exams.filter((e) => e.average != null);
  if (pts.length < 2) return null;
  const W = 960, H = 170, L = 34, R = 16, T = 12, B = 28;
  const x = (i) => L + 8 + (i * (W - L - R - 16)) / Math.max(1, exams.length - 1);
  const y = (v) => T + ((100 - v) * (H - T - B)) / 100;
  const line = exams.map((e, i) => (e.average == null ? null : `${x(i)},${y(e.average)}`)).filter(Boolean).join(" ");
  const anchor = (i) => (i === 0 ? "start" : i === exams.length - 1 ? "end" : "middle");
  const lx = (i) => (i === 0 ? x(i) - 8 : i === exams.length - 1 ? x(i) + 8 : x(i));
  return (
    <div className="pr-chart-box">
      <svg className="pr-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Average mark across the examinations">
        {[0, 25, 50, 75, 100].map((g) => (
          <g key={g}>
            <line x1={L} x2={W - R} y1={y(g)} y2={y(g)} stroke="var(--border)" strokeWidth="1" />
            <text x={L - 6} y={y(g) + 4} fontSize="11" textAnchor="end" fill="var(--text-muted)">{g}</text>
          </g>
        ))}
        <polyline points={line} fill="none" stroke="var(--primary)" strokeWidth="2.2" />
        {exams.map((e, i) => e.average != null && (
          <g key={i}>
            <circle cx={x(i)} cy={y(e.average)} r="4" fill="var(--card)" stroke="var(--primary)" strokeWidth="2" />
            <text x={x(i)} y={y(e.average) - 9} fontSize="11" fontWeight="600" textAnchor="middle" fill="var(--text)">{e.average}</text>
            <text x={lx(i)} y={H - 8} fontSize="11" textAnchor={anchor(i)} fill="var(--text-muted)">{String(e.name).slice(0, 18)}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function LearnerReport({ L, data }) {
  const { progress: P, student, remarks } = L;
  const words = data.words || {};
  const prof = data.profile || {};
  const showPoints = prof.totals === "points" || prof.totals === "gpa";
  const pointsLabel = words.pointsLabel || (prof.totals === "gpa" ? "GPA" : "Points");
  const o = P.overall;
  const subjectWord = prof.terms?.subject || words.subject || "Subject";
  return (
    <>
      <div className="pr-head">
        <div>
          <p className="pr-name">{student.name}</p>
          <p className="pr-meta">{[student.admissionNo && `Adm. ${student.admissionNo}`, student.studentClass, student.yearOfStudy && `Year ${student.yearOfStudy}`].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <div className="pr-stats">
        <div className="pr-stat"><p className="l">Examinations</p><p className="v">{o.examsCount}</p><p className="s">{o.first ? `Since ${o.first.name}` : "—"}</p></div>
        <div className="pr-stat"><p className="l">Latest average</p><p className="v">{o.latest ? `${o.latest.average}%` : "—"}</p><p className="s">{o.latest?.name || "—"}</p></div>
        <div className="pr-stat"><p className="l">Change from previous</p><p className="v"><Change value={o.changeSinceLast} trend={o.trend} /></p><p className="s">marks</p></div>
        <div className="pr-stat"><p className="l">Change since first</p><p className="v">{signed(o.changeSinceFirst)}</p><p className="s">marks</p></div>
        <div className="pr-stat"><p className="l">Best examination</p><p className="v">{o.best ? `${o.best.average}%` : "—"}</p><p className="s">{o.best?.name || "—"}</p></div>
      </div>

      <AverageChart exams={P.exams} />

      <p className="pr-sec">Examinations compared</p>
      <div className="pr-wrap">
        <table className="dc-table" data-no-export aria-label="Examinations compared">
          <thead>
            <tr>
              <th>Examination</th><th>{prof.terms?.period || "Term"}</th><th>Year</th>
              <th className="pr-num">Average %</th><th>Change</th><th>Result</th>
              {showPoints && <th className="pr-num">{pointsLabel}</th>}
              {prof.showPositions && <th className="pr-num">Position</th>}
            </tr>
          </thead>
          <tbody>
            {P.exams.map((e) => (
              <tr key={`${e.id}-${e.index}`}>
                <td>{e.name}</td><td>{e.term || "—"}</td><td>{e.year || "—"}</td>
                <td className="pr-num">{e.average ?? "—"}</td>
                <td><Change value={e.change} trend={e.trend} /></td>
                <td>{e.result}</td>
                {showPoints && <td className="pr-num">{e.points ?? "—"}</td>}
                {prof.showPositions && <td className="pr-num">{e.position ? `${e.position} of ${e.classSize}` : "—"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="pr-sec">{prof.terms?.subjects || "Subjects"} across examinations</p>
      <div className="pr-wrap">
        <table className="dc-table" data-no-export aria-label={`${prof.terms?.subjects || "Subjects"} across examinations`}>
          <thead>
            <tr>
              {P.subjects.some((x) => x.code) && <th>Code</th>}
              <th>{subjectWord}</th>
              {P.exams.map((e) => <th key={`${e.id}-${e.index}`} className="pr-num" title={e.name}>{String(e.name).slice(0, 16)}</th>)}
              <th>Change</th><th className="pr-num">Best</th><th className="pr-num">Mean</th>
            </tr>
          </thead>
          <tbody>
            {P.subjects.map((s) => (
              <tr key={s.name}>
                {P.subjects.some((x) => x.code) && <td className="pr-num" style={{ textAlign: "left" }}>{s.code || "—"}</td>}
                <td>{s.name}</td>
                {s.cells.map((c, i) => (
                  <td key={i} className="pr-num pr-cell">
                    {!c ? <span className="pr-ab">—</span> : c.absent ? <span className="pr-ab">AB</span> : <>{c.pct}{prof.key !== "ttc" && c.grade && <small>{c.grade}</small>}</>}
                  </td>
                ))}
                <td><Change value={s.change} trend={s.trend} /></td>
                <td className="pr-num">{s.best ? s.best.pct : "—"}</td>
                <td className="pr-num">{s.mean ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {remarks && <div className="pr-remark"><strong>Remarks. </strong>{remarks}</div>}
    </>
  );
}

export default function ProgressReports() {
  const profile = useInstitutionProfile();
  const T = profile.terms;
  const [scope, setScope] = useState("student");
  const [classes, setClasses] = useState(null);
  const [className, setClassName] = useState("");
  const [students, setStudents] = useState([]);
  const [studentId, setStudentId] = useState("");
  const [year, setYear] = useState("");
  const [data, setData] = useState(null);
  const [current, setCurrent] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let off = false;
    API.get("/student-classes")
      .then((r) => { if (off) return; const cls = (r.data || []).map((x) => x.studentClass).filter(Boolean); setClasses(cls); if (cls.length) setClassName(cls[0]); })
      .catch(() => { if (!off) { setClasses([]); setError("Could not load the classes."); } });
    return () => { off = true; };
  }, []);

  useEffect(() => {
    if (!className) return undefined;
    let off = false;
    API.get("/students", { params: { classLevel: className } })
      .then((r) => { if (off) return; const list = (r.data || []).filter((s) => s && s.id).sort((a, b) => String(a.name).localeCompare(String(b.name))); setStudents(list); setStudentId(list[0] ? String(list[0].id) : ""); })
      .catch(() => { if (!off) setStudents([]); });
    return () => { off = true; };
  }, [className]);

  const params = useMemo(() => {
    const p = scope === "class" ? { scope, className } : { scope, studentId };
    if (year) p.year = year;
    return p;
  }, [scope, className, studentId, year]);
  const ready = scope === "class" ? !!className : !!studentId;

  const load = useCallback(async () => {
    if (!ready) { setData(null); return; }
    setLoading(true); setError(""); setCurrent(0);
    try {
      const r = await API.get("/progress-reports", { params });
      setData(r.data);
    } catch (e) {
      setData(null);
      setError(e.response?.data?.message || "Could not build the progress report.");
    } finally { setLoading(false); }
  }, [params, ready]);
  useEffect(() => { load(); }, [load]);

  const download = async (format) => {
    setBusy(format); setError("");
    try {
      const res = await API.get(`/progress-reports/${format}`, { params, responseType: "blob" });
      const disposition = res.headers?.["content-disposition"] || "";
      const name = /filename="?([^";]+)"?/i.exec(disposition)?.[1] || `progress-report.${format === "pdf" ? "pdf" : "xlsx"}`;
      const url = window.URL.createObjectURL(new Blob([res.data], { type: res.headers?.["content-type"] || undefined }));
      const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (e) {
      let msg = "Could not prepare the file.";
      try { const t = await e.response?.data?.text?.(); if (t) msg = JSON.parse(t).message || msg; } catch { /* keep */ }
      setError(msg);
    } finally { setBusy(""); }
  };

  const years = useMemo(() => { const y = new Date().getFullYear(); return [y, y - 1, y - 2, y - 3]; }, []);
  const learners = data?.learners || [];
  const L = learners[Math.min(current, learners.length - 1)];

  return (
    <Screen>
      <style>{CSS}</style>
      <PageHeader
        title="Progress reports"
        desc={`Every examination a ${T.learner.toLowerCase()} has done, compared: averages, results and each ${T.subject.toLowerCase()} with the change from the examination before.${profile.showPositions ? " Class positions are included." : ""}`}
        Icon={LineChart}
        actions={
          <div className="pr-actions">
            <Button Icon={FileText} loading={busy === "pdf"} disabled={!learners.length || !!busy} onClick={() => download("pdf")}>Download PDF</Button>
            <Button Icon={FileSpreadsheet} loading={busy === "excel"} disabled={!learners.length || !!busy} onClick={() => download("excel")}>Download Excel</Button>
          </div>
        }
      />
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}

      <Panel>
        <Tabs value={scope} onChange={setScope} tabs={[{ key: "student", label: `One ${T.learner.toLowerCase()}`, Icon: User }, { key: "class", label: `Whole ${T.className.toLowerCase()}`, Icon: Users }]} />
        <div style={{ height: 14 }} />
        {classes === null ? <Skeleton h={40} /> : (
          <div className="pr-pick">
            <label className="dc-field" htmlFor="pr-class">
              <span className="dc-field-label">{T.className}</span>
              <select id="pr-class" className="dc-select" value={className} onChange={(e) => setClassName(e.target.value)}>
                {classes.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            {scope === "student" && (
              <label className="dc-field" htmlFor="pr-student">
                <span className="dc-field-label">{T.learner}</span>
                <select id="pr-student" className="dc-select" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                  {!students.length && <option value="">No {T.learners.toLowerCase()} in this {T.className.toLowerCase()}</option>}
                  {students.map((s) => <option key={s.id} value={s.id}>{s.name}{s.admissionNo ? ` (${s.admissionNo})` : ""}</option>)}
                </select>
              </label>
            )}
            <label className="dc-field pr-narrow" htmlFor="pr-year">
              <span className="dc-field-label">Academic year</span>
              <select id="pr-year" className="dc-select" value={year} onChange={(e) => setYear(e.target.value)}>
                <option value="">All years</option>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
          </div>
        )}
      </Panel>

      <Panel>
        {loading ? (
          <div aria-hidden="true"><Skeleton w="40%" h={18} /><Skeleton h={70} style={{ marginTop: 12 }} /><Skeleton h={150} style={{ marginTop: 12 }} /><Skeleton h={120} style={{ marginTop: 12 }} /></div>
        ) : !L ? (
          <EmptyState Icon={LineChart} title="No progress to show yet" hint="Progress reports appear once released examination results exist for this selection." />
        ) : (
          <>
            {learners.length > 1 && (
              <div className="pr-learners" role="group" aria-label={`${T.learners} in this report`}>
                {learners.map((x, i) => (
                  <button key={x.student.id ?? i} type="button" className={`pr-chip${i === current ? " is-on" : ""}`} aria-pressed={i === current} onClick={() => setCurrent(i)}>{x.student.name}</button>
                ))}
              </div>
            )}
            <LearnerReport L={L} data={data} />
          </>
        )}
      </Panel>
    </Screen>
  );
}
