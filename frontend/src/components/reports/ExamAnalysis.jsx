/* =========================================================================
   EXAM ANALYSIS — Academics → Results → Analysis tab.

   One readable report for the selected assessment or main examination:
     1. Summary figures
     2. Grade distribution and score spread (charts)
     3. Subject performance (chart + table)
     4. Class and gender comparison
     5. Class × subject means
     6. Predictions — next result per student and subject, from earlier results
     7. Notes — written automatically, plus the teacher's own remarks (saved)
   "Download PDF" asks the server for a registered A4 analysis in the house style (update 18).
========================================================================= */
import React, { useEffect, useMemo, useState } from "react";
import { sortByCode } from "../../utils/subjectOrder";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LineChart, Line, Cell, Legend,
} from "recharts";
import { BarChart3, TrendingUp, Users, Layers, NotebookPen, Download, FileSpreadsheet, Sparkles, Info } from "lucide-react";
import { renderDocumentStrict as renderDocument } from "../../utils/serverPdf";
import API from "../../api";
import { loadHistory, HISTORY_LIMIT } from "../../utils/examHistory";
import { Panel, Button, Badge, MetricStrip, EmptyState } from "../dashboard/DashboardKit";
import { downloadCsv } from "../../utils/tableExport";
import {
  gradeDistribution, scoreBands, subjectStats, classStats, genderStats, classSubjectMatrix,
  predictStudents, predictSubjects, buildNotes,
} from "../../utils/examAnalysis";

const tick = { fontSize: 11, fill: "var(--text-muted)" };
const tip = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--text)" };
const tone = (v, pass) => (v == null ? undefined : v >= 70 ? "success" : v >= pass ? "info" : v >= pass - 10 ? "warning" : "danger");
const pctFill = (v, pass) => (v >= 70 ? "var(--success, #15803d)" : v >= pass ? "var(--primary)" : v >= pass - 10 ? "var(--warning, #b45309)" : "var(--danger, #b91c1c)");

export default function ExamAnalysis({
  rows, view, currentId, title, passMark, gradingSystem, assessments, exams, subjects, notify,
}) {
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [notes, setNotes] = useState("");
  const [notesMeta, setNotesMeta] = useState(null);
  const [notesDirty, setNotesDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [predFilter, setPredFilter] = useState("all");
  const scope = currentId ? `${view === "exam" ? "exam" : "assessment"}:${currentId}` : "";

  const subjectsById = useMemo(() => new Map((subjects || []).map((s) => [String(s.id), s.name])), [subjects]);
  // Update 22: subject tables list subjects by code (smallest first) with a Code column; "Best" still means highest mean.
  const codeOf = useMemo(() => new Map((subjects || []).filter((s) => s.code).map((s) => [String(s.name), String(s.code)])), [subjects]);

  useEffect(() => {
    let live = true;
    if (!currentId) { setHistory([]); return undefined; }
    setHistoryLoading(true);
    loadHistory({ view, currentId, assessments, exams, subjectsById })
      .then((h) => { if (live) setHistory(h); })
      .finally(() => { if (live) setHistoryLoading(false); });
    return () => { live = false; };
  }, [view, currentId, assessments, exams, subjectsById]);

  useEffect(() => {
    let live = true;
    setNotes(""); setNotesMeta(null); setNotesDirty(false);
    if (!scope) return undefined;
    API.get(`/report-notes/${scope}`).then(({ data }) => {
      if (!live) return;
      setNotes(data?.notes || "");
      setNotesMeta(data?.updated_at ? { by: data.updated_by, at: data.updated_at } : null);
    }).catch(() => {});
    return () => { live = false; };
  }, [scope]);

  const a = useMemo(() => {
    const subj = subjectStats(rows, passMark);
    const cls = classStats(rows, passMark);
    const gen = genderStats(rows, passMark);
    const preds = predictStudents(rows, history, passMark, gradingSystem);
    const subjPreds = predictSubjects(subj, history);
    const vals = rows.map((r) => Number(r.avg) || 0).sort((x, y) => x - y);
    const median = vals.length ? Math.floor(vals.length % 2 ? vals[(vals.length - 1) / 2] : (vals[vals.length / 2 - 1] + vals[vals.length / 2]) / 2) : null;
    const meanV = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
    const sd = vals.length > 1 ? Math.sqrt(vals.reduce((s, v) => s + (v - meanV) ** 2, 0) / vals.length) : 0;
    const byCode = sortByCode(subj.map((x) => ({ ...x, code: codeOf.get(String(x.subject)) || "" })), { code: (x) => x.code, name: (x) => x.subject });
    return {
      subj, byCode, hasCodes: byCode.some((x) => x.code), cls, gen, preds, subjPreds,
      grades: gradeDistribution(rows, gradingSystem),
      spread: scoreBands(rows),
      matrix: (() => { const m = classSubjectMatrix(rows); return { ...m, subjects: sortByCode(m.subjects, { code: (n) => codeOf.get(String(n)), name: (n) => n }) }; })(),
      mean: meanV == null ? null : Math.floor(meanV), median, sd: Math.round(sd * 10) / 10,
      passed: rows.filter((r) => Number(r.avg) >= passMark).length,
      autoNotes: buildNotes({ rows, passMark, gradingSystem, subjects: subj, classes: cls, genders: gen, predictions: preds }),
      trendLine: [...history.map((h) => ({ name: h.label, mean: Math.floor([...h.byStudent.values()].reduce((s, v) => s + v, 0) / (h.byStudent.size || 1)) })), { name: title || "This result", mean: meanV == null ? null : Math.floor(meanV) }],
    };
  }, [rows, history, passMark, gradingSystem, title, codeOf]);

  const predRows = useMemo(() => {
    const list = [...a.preds].sort((x, y) => (x.predicted ?? 0) - (y.predicted ?? 0));
    if (predFilter === "risk") return list.filter((p) => p.atRisk);
    if (predFilter === "declining") return list.filter((p) => p.trend === "Declining");
    if (predFilter === "improving") return list.filter((p) => p.trend === "Improving");
    return list;
  }, [a.preds, predFilter]);

  const saveNotes = async () => {
    setSaving(true);
    try {
      const { data } = await API.put(`/report-notes/${scope}`, { notes });
      setNotesMeta({ by: data?.updated_by, at: data?.updated_at });
      setNotesDirty(false);
      notify?.("Notes saved.");
    } catch {
      notify?.("The notes could not be saved.", "error");
    } finally { setSaving(false); }
  };

  const exportCsv = async () => {
    try {
      await downloadCsv({
        title: "Exam analysis",
        subtitle: `${title} · ${rows.length} student(s) · pass mark ${passMark}%`,
        head: [...(a.hasCodes ? ["Code"] : []), "Subject", "Students", "Mean %", "Pass rate %", "Highest", "Lowest", "Top student", "Predicted next mean", "Trend"],
        body: a.byCode.map((s) => {
          const p = a.subjPreds.find((x) => x.subject === s.subject) || {};
          return [...(a.hasCodes ? [s.code] : []), s.subject, s.sat, s.mean, s.passRate, s.highest, s.lowest, s.topStudent || "", p.results > 1 ? p.predicted : "", p.trend || ""];
        }),
        filename: "exam-analysis",
      });
    } catch { notify?.("The CSV could not be generated.", "error"); }
  };

  const exportPredictionsCsv = async () => {
    try {
      await downloadCsv({
        title: "Predicted results",
        subtitle: `${title} · based on up to ${HISTORY_LIMIT + 1} results per student`,
        head: ["Name", "Class", "Results used", "Previous %", "Current %", "Predicted %", "Predicted grade", "Trend", "Below pass mark"],
        body: [...a.preds].sort((x, y) => (x.predicted ?? 0) - (y.predicted ?? 0)).map((p) => [p.name, p.studentClass, p.results, p.previous ?? "", p.current, p.predicted ?? "", p.predictedGrade, p.trend, p.atRisk ? "Yes" : "No"]),
        filename: "predicted-results",
      });
    } catch { notify?.("The CSV could not be generated.", "error"); }
  };

  /* Update 18: the PDF is drawn by the server in the Savannah house style and registered (AN-),
     instead of a screenshot of the hidden sheets. */
  const printPdf = async () => {
    if (!rows.length) return;
    setPrinting(true);
    const hasHistory = history.length > 0;
    try {
      const pct = (v) => (v == null || v === "" ? "—" : `${v}%`);
      const atRisk = hasHistory ? a.preds.filter((p) => p.atRisk).sort((x, y) => x.predicted - y.predicted).slice(0, 60) : [];
      const sections = [
        { heading: "At a glance", stats: [
          { label: "Students", value: String(rows.length) },
          { label: "Mean", value: pct(a.mean), sub: `Median ${pct(a.median)}` },
          { label: "Pass rate", value: `${Math.round((a.passed / rows.length) * 100)}%`, sub: `${a.passed} of ${rows.length}` },
          { label: "Pass mark", value: `${passMark}%` },
          { label: "Subjects", value: String(a.subj.length), sub: a.subj[0] ? `Best: ${a.subj[0].subject}` : undefined },
        ], statsPerRow: 5 },
        { heading: "Grade distribution", aside: "Learners per grade", bars: { items: a.grades.map((g) => ({ label: String(g.grade), value: g.count, sub: `${g.pct}%` })), unit: "" } },
        { heading: "Subject means", aside: `Pass mark ${passMark}%`, bars: { items: a.byCode.map((x) => ({ label: x.code ? `${x.code} ${x.subject}` : x.subject, value: x.mean, sub: `${x.passRate}% pass` })), max: 100, mark: passMark } },
        { heading: "Subject performance", columns: [
          ...(a.hasCodes ? [{ key: "code", header: "Code" }] : []), { key: "subject", header: "Subject" }, { key: "sat", header: "Students", align: "right" }, { key: "mean", header: "Mean %", align: "right" },
          { key: "pass", header: "Pass rate %", align: "right" }, { key: "hi", header: "Highest", align: "right" }, { key: "lo", header: "Lowest", align: "right" },
          { key: "top", header: "Top student" }, ...(hasHistory ? [{ key: "pred", header: "Predicted %", align: "right" }, { key: "trend", header: "Trend" }] : []),
        ], rows: a.byCode.map((x) => {
          const p = a.subjPreds.find((y) => y.subject === x.subject) || {};
          return { code: x.code, subject: x.subject, sat: x.sat, mean: x.mean, pass: x.passRate, hi: Math.floor(x.highest), lo: Math.floor(x.lowest), top: x.topStudent || "", pred: p.results > 1 ? p.predicted : "", trend: p.trend || "" };
        }) },
      ];
      if (a.cls.length) sections.push({ heading: "Classes", columns: [
        { key: "name", header: "Class" }, { key: "count", header: "Students", align: "right" }, { key: "mean", header: "Mean %", align: "right" },
        { key: "pass", header: "Pass rate %", align: "right" }, { key: "hi", header: "Highest", align: "right" },
      ], rows: a.cls.map((c) => ({ name: c.name, count: c.count, mean: c.mean, pass: c.passRate, hi: Math.floor(c.highest) })) });
      if (a.autoNotes.length) sections.push({ heading: "Notes", text: a.autoNotes.map((n, i) => `${i + 1}. ${n}`).join("\n") });
      if (notes.trim()) sections.push({ heading: "Remarks", text: notes.trim() });
      if (hasHistory) sections.push(atRisk.length ? { heading: "Learners predicted below the pass mark", aside: `Up to ${HISTORY_LIMIT + 1} results each`, columns: [
        { key: "name", header: "Learner" }, { key: "cls", header: "Class" }, { key: "prev", header: "Previous %", align: "right" },
        { key: "cur", header: "Current %", align: "right" }, { key: "pred", header: "Predicted %", align: "right" }, { key: "trend", header: "Trend" },
      ], rows: atRisk.map((p) => ({ name: p.name, cls: p.studentClass || "", prev: p.previous ?? "", cur: p.current, pred: p.predicted, trend: p.trend || "" })) }
        : { heading: "Learners predicted below the pass mark", text: "None." });
      if (hasHistory) sections.push({ text: `Predictions use a straight-line trend through up to ${HISTORY_LIMIT + 1} results per learner. They guide support and are not marks. Percentages are rounded down, as on report cards.` });
      sections.push({ signatures: ["Director of studies", "Principal"] });
      await renderDocument({
        type: "analysis", title: "Examination analysis", examinationName: title, landscape: false,
        subtitle: `${rows.length} learner(s) · pass mark ${passMark}%`,
        lines: [["Examination", title], ["Learners", String(rows.length)], ["Mean", pct(a.mean)]],
        sections, filename: `${String(title || "exam").replace(/[^\w-]+/g, "_")}_ANALYSIS`,
      });
    } catch (e) {
      notify?.(e?.message || "The PDF could not be generated.", "error");
    } finally { setPrinting(false); }
  };

  if (!rows.length) return <EmptyState Icon={BarChart3} title="Nothing to analyse yet" hint="Choose an assessment or main examination with marks at the top of the page." />;

  const hasHistory = history.length > 0;
  const metrics = [
    { label: "Students", value: rows.length, Icon: Users, foot: title },
    { label: "Mean", value: a.mean ?? "—", suffix: "%", Icon: BarChart3, foot: `Median ${a.median ?? "—"}% · spread ±${a.sd}` },
    { label: "Pass rate", value: Math.round((a.passed / rows.length) * 100), suffix: "%", Icon: TrendingUp, foot: `${a.passed} of ${rows.length} at ${passMark}% or more` },
    { label: "Subjects", value: a.subj.length, Icon: Layers, foot: a.subj[0] ? `Best: ${a.subj[0].subject}` : "—" },
    { label: "Predicted below pass", value: hasHistory ? a.preds.filter((p) => p.atRisk).length : "—", Icon: Sparkles, foot: hasHistory ? `From ${history.length + 1} results` : "Needs an earlier result" },
  ];

  const subjChart = a.byCode.map((s) => ({ name: s.code || s.subject, mean: s.mean, pass: s.passRate }));

  return (
    <div className="xa">
      <style>{XA_CSS}</style>

      <div className="xa-toolbar">
        <div className="dc-muted" style={{ fontSize: 13 }}>
          <Info size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
          Percentages are rounded down, as on the report cards. Pass mark {passMark}% (Grading System).
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button Icon={FileSpreadsheet} onClick={exportCsv}>Subject table CSV</Button>
          <Button Icon={Download} variant="primary" onClick={printPdf} loading={printing}>Download PDF</Button>
        </div>
      </div>

      <MetricStrip items={metrics} />

      <div className="xa-grid">
        <Panel title="Grade distribution" Icon={BarChart3} desc="How many students reached each grade of the Grading System.">
          <div className="xa-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={a.grades}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="grade" tick={tick} />
                <YAxis tick={tick} allowDecimals={false} width={30} />
                <Tooltip contentStyle={tip} cursor={{ fill: "var(--hover)" }} formatter={(v, _n, p) => [`${v} student(s) · ${p.payload.pct}%`, p.payload.label || "Grade"]} />
                <Bar dataKey="count" fill="var(--primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Score spread" Icon={BarChart3} desc="Students in each 10-point band of their average.">
          <div className="xa-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={a.spread}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="band" tick={tick} interval={0} angle={-25} textAnchor="end" height={46} />
                <YAxis tick={tick} allowDecimals={false} width={30} />
                <Tooltip contentStyle={tip} cursor={{ fill: "var(--hover)" }} formatter={(v) => [`${v} student(s)`, "Students"]} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {a.spread.map((b, i) => <Cell key={b.band} fill={pctFill(i * 10 + 5, passMark)} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel title="Subject performance" Icon={Layers} desc="Mean score and pass rate per subject, best first.">
        <div className="xa-chart xa-chart-wide">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={subjChart}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="name" tick={tick} interval={0} angle={-20} textAnchor="end" height={60} />
              <YAxis tick={tick} domain={[0, 100]} width={32} />
              <Tooltip contentStyle={tip} cursor={{ fill: "var(--hover)" }} formatter={(v, n) => [`${v}%`, n === "mean" ? "Mean" : "Pass rate"]} />
              <Legend formatter={(v) => (v === "mean" ? "Mean %" : "Pass rate %")} wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="mean" fill="var(--primary)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="pass" fill="var(--text-muted)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="xa-table-wrap">
          <table className="dc-table" aria-label="Subject performance">
            <thead><tr>{a.hasCodes && <th>Code</th>}<th>Subject</th><th className="xa-n">Students</th><th className="xa-n">Mean</th><th className="xa-n">Pass rate</th><th className="xa-n">Highest</th><th className="xa-n">Lowest</th><th>Top student</th>{hasHistory && <th className="xa-n">Predicted next</th>}{hasHistory && <th>Trend</th>}</tr></thead>
            <tbody>
              {a.byCode.map((s) => {
                const p = a.subjPreds.find((x) => x.subject === s.subject) || {};
                return (
                  <tr key={s.subject}>
                    {a.hasCodes && <td className="dc-num dc-muted">{s.code || "—"}</td>}
                    <td>{s.subject}</td><td className="xa-n">{s.sat}</td>
                    <td className="xa-n"><Badge tone={tone(s.mean, passMark)}>{s.mean}%</Badge></td>
                    <td className="xa-n">{s.passRate}%</td><td className="xa-n">{Math.floor(s.highest)}</td><td className="xa-n">{Math.floor(s.lowest)}</td>
                    <td>{s.topStudent || "—"}</td>
                    {hasHistory && <td className="xa-n">{p.results > 1 ? `${p.predicted}%` : "—"}</td>}
                    {hasHistory && <td><TrendChip t={p.trend} /></td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="xa-grid">
        <Panel title="Classes" Icon={Users} desc="Mean of student averages in each class.">
          {a.cls.length === 0 ? <p className="dc-muted" style={{ margin: 0 }}>No class information on these students.</p> : (
            <table className="dc-table" aria-label="Class comparison">
              <thead><tr><th>Class</th><th className="xa-n">Students</th><th className="xa-n">Mean</th><th className="xa-n">Pass rate</th><th className="xa-n">Highest</th></tr></thead>
              <tbody>{a.cls.map((c) => (
                <tr key={c.name}><td>{c.name}</td><td className="xa-n">{c.count}</td><td className="xa-n"><Badge tone={tone(c.mean, passMark)}>{c.mean}%</Badge></td><td className="xa-n">{c.passRate}%</td><td className="xa-n">{Math.floor(c.highest)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </Panel>
        <Panel title="Gender" Icon={Users} desc="Mean of student averages by gender.">
          {a.gen.length === 0 ? <p className="dc-muted" style={{ margin: 0 }}>Gender is not recorded on these students.</p> : (
            <table className="dc-table" aria-label="Gender comparison">
              <thead><tr><th>Gender</th><th className="xa-n">Students</th><th className="xa-n">Mean</th><th className="xa-n">Pass rate</th></tr></thead>
              <tbody>{a.gen.map((g) => (
                <tr key={g.name}><td>{g.name}</td><td className="xa-n">{g.count}</td><td className="xa-n"><Badge tone={tone(g.mean, passMark)}>{g.mean}%</Badge></td><td className="xa-n">{g.passRate}%</td></tr>
              ))}</tbody>
            </table>
          )}
        </Panel>
      </div>

      {a.matrix.classes.length > 1 && a.matrix.subjects.length > 0 && (
        <Panel title="Class by subject" Icon={Layers} desc="Mean score of each class in each subject. Colours follow the pass mark.">
          <div className="xa-table-wrap">
            <table className="dc-table xa-matrix" aria-label="Class by subject means">
              <thead><tr><th>Class</th>{a.matrix.subjects.map((s) => <th key={s} className="xa-n" title={s}>{codeOf.get(String(s)) || s}</th>)}</tr></thead>
              <tbody>{a.matrix.classes.map((c) => (
                <tr key={c}><td>{c}</td>{a.matrix.subjects.map((s) => {
                  const v = a.matrix.value(c, s);
                  return <td key={s} className="xa-n">{v == null ? "—" : <span className="xa-cell" data-tone={tone(v, passMark)}>{v}</span>}</td>;
                })}</tr>
              ))}</tbody>
            </table>
          </div>
        </Panel>
      )}

      <Panel
        title="Predictions"
        Icon={Sparkles}
        desc={hasHistory
          ? `Next result for each student, from a straight-line trend through this result and up to ${HISTORY_LIMIT} earlier ${view === "exam" ? "main examinations" : "assessments"} (${history.map((h) => h.label).join(", ")}). A guide for support, not a final mark.`
          : "Predictions need at least one earlier result for the same students."}
        actions={hasHistory ? <Button size="sm" Icon={FileSpreadsheet} onClick={exportPredictionsCsv}>Predictions CSV</Button> : null}
      >
        {historyLoading ? <p className="dc-muted" style={{ margin: 0 }}>Reading earlier results…</p> : !hasHistory ? (
          <div className="dc-inline" data-tone="info">This is the earliest {view === "exam" ? "main examination" : "assessment"} on record, so there is nothing to compare with yet.</div>
        ) : (
          <>
            <div className="xa-chart" style={{ marginBottom: 16 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={a.trendLine}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" tick={tick} />
                  <YAxis tick={tick} domain={[0, 100]} width={32} />
                  <Tooltip contentStyle={tip} formatter={(v) => [`${v}%`, "Mean"]} />
                  <Line type="monotone" dataKey="mean" stroke="var(--primary)" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="xa-filter" role="group" aria-label="Filter predictions">
              {[["all", "All", a.preds.length], ["risk", "Predicted below pass", a.preds.filter((p) => p.atRisk).length], ["declining", "Declining", a.preds.filter((p) => p.trend === "Declining").length], ["improving", "Improving", a.preds.filter((p) => p.trend === "Improving").length]].map(([k, l, n]) => (
                <button key={k} type="button" className={`xa-chip${predFilter === k ? " is-active" : ""}`} aria-pressed={predFilter === k} onClick={() => setPredFilter(k)}>{l} · {n}</button>
              ))}
            </div>
            <div className="xa-table-wrap">
              <table className="dc-table" aria-label="Predicted results">
                <thead><tr><th>Student</th><th>Class</th><th className="xa-n">Results</th><th className="xa-n">Previous</th><th className="xa-n">Current</th><th className="xa-n">Predicted</th><th>Grade</th><th>Trend</th></tr></thead>
                <tbody>
                  {predRows.length === 0 ? <tr><td colSpan={8} className="dc-muted">No students in this group.</td></tr> : predRows.map((p) => (
                    <tr key={p.studentId}>
                      <td>{p.name}</td><td>{p.studentClass || "—"}</td><td className="xa-n">{p.results}</td>
                      <td className="xa-n">{p.previous == null ? "—" : `${p.previous}%`}</td><td className="xa-n">{p.current}%</td>
                      <td className="xa-n"><Badge tone={tone(p.predicted, passMark)}>{p.predicted}%</Badge></td>
                      <td>{p.predictedGrade}</td><td><TrendChip t={p.trend} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>

      <Panel title="Notes" Icon={NotebookPen} desc="Observations written from the figures above, and your own remarks for this report.">
        <ol className="xa-notes">{a.autoNotes.map((n) => <li key={n}>{n}</li>)}</ol>
        <label className="dc-field-label" htmlFor="xa-notes">Remarks (printed on the PDF)</label>
        <textarea
          id="xa-notes" className="dc-input xa-textarea" rows={5} maxLength={8000} value={notes}
          placeholder="For example: Chemistry practicals were missed in week 6; remedial lessons start next term."
          onChange={(e) => { setNotes(e.target.value); setNotesDirty(true); }}
        />
        <div className="xa-notes-foot">
          <span className="dc-muted">{notesMeta ? `Last saved by ${notesMeta.by || "staff"} on ${new Date(notesMeta.at).toLocaleString()}` : "Not saved yet"}</span>
          <Button variant="primary" onClick={saveNotes} loading={saving} disabled={!notesDirty || !scope}>Save remarks</Button>
        </div>
      </Panel>

    </div>
  );
}

function TrendChip({ t }) {
  if (!t) return <span className="dc-muted">—</span>;
  const tn = t === "Improving" ? "success" : t === "Declining" ? "danger" : t === "Steady" ? "info" : undefined;
  return <Badge tone={tn}>{t}</Badge>;
}

const XA_CSS = `
.xa{display:grid;gap:20px;min-width:0}
.xa-toolbar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.xa-grid{display:grid;gap:20px;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr))}
.xa-chart{height:240px;min-width:0}
.xa-chart-wide{height:280px;margin-bottom:16px}
.xa-table-wrap{overflow-x:auto}
.xa-n{text-align:right;font-variant-numeric:tabular-nums}
.xa-matrix td,.xa-matrix th{white-space:nowrap}
.xa-cell{display:inline-block;min-width:34px;padding:2px 6px;border-radius:6px;text-align:center;font-weight:600;border:1px solid var(--border)}
.xa-cell[data-tone=success]{background:color-mix(in srgb,var(--success,#15803d) 12%,transparent)}
.xa-cell[data-tone=info]{background:color-mix(in srgb,var(--primary) 10%,transparent)}
.xa-cell[data-tone=warning]{background:color-mix(in srgb,var(--warning,#b45309) 14%,transparent)}
.xa-cell[data-tone=danger]{background:color-mix(in srgb,var(--danger,#b91c1c) 14%,transparent)}
.xa-filter{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.xa-chip{border:1px solid var(--border);background:var(--card);color:var(--text);border-radius:999px;padding:5px 12px;font:inherit;font-size:13px;cursor:pointer}
.xa-chip:hover{background:var(--hover)}
.xa-chip.is-active{background:color-mix(in srgb,var(--primary) 12%,transparent);border-color:var(--primary);color:var(--primary);font-weight:600}
.xa-notes{margin:0 0 16px;padding-left:20px;display:grid;gap:8px;line-height:1.55;font-size:14px}
.xa-textarea{width:100%;resize:vertical;min-height:110px;font:inherit;margin-top:6px}
.xa-notes-foot{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-top:10px;font-size:13px}
`;
