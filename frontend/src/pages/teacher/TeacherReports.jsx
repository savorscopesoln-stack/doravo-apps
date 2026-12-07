import React, { useEffect, useMemo, useState } from "react";
import { examHeading } from "../../utils/examHeading";
import { sortSubjectsByCode } from "../../utils/subjectOrder";
import { round2, fmt2 } from "../../utils/format";
import API from "../../api";
import { confirmOfficialDownload } from "../../utils/officialDownload";
import { renderDocumentStrict as renderDocument } from "../../utils/serverPdf";
import useSchoolSettings from "../../hooks/useSchoolSettings";
import useGradingSystem from "../../hooks/useGradingSystem";
import useInstitutionProfile from "../../hooks/useInstitutionProfile";
import { getGradeForScore, getPassMark } from "../../utils/grading";
import { ResponsiveContainer, BarChart, XAxis, YAxis, Tooltip, Bar, CartesianGrid } from "recharts";
import { FileBarChart2, Download, Gauge, Percent, TrendingUp, TrendingDown, Lightbulb, BarChart3, Trophy, AlertTriangle, CheckCircle2, Info, FileText, ClipboardList } from "lucide-react";
import { Screen, PageHeader, Panel, MetricStrip, Button, EmptyState } from "../../components/dashboard/DashboardKit";

const chartTick = { fontSize: 11, fill: "var(--text-muted)" };
const tooltipStyle = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--text)" };
const TONE_ICON = { danger: AlertTriangle, warning: AlertTriangle, success: CheckCircle2, info: Info };
const TONE_VAR = { danger: "var(--destructive)", warning: "var(--warning)", success: "var(--success)", info: "var(--info)" };

const TR_CSS = `
.trp-list { list-style: none; margin: 0; padding: 0; }
.trp-list li { display: flex; align-items: center; gap: 12px; padding: 10px 0; font-size: 13.5px; border-top: 1px solid var(--border); }
.trp-list li:first-child { border-top: 0; padding-top: 0; }
.trp-rank { width: 22px; height: 22px; border-radius: 50%; display: inline-grid; place-items: center; font-size: 11.5px; font-weight: 600; background: var(--hover); color: var(--text-secondary); flex: none; }
.trp-list b { margin-left: auto; font-weight: 600; font-variant-numeric: tabular-nums; }
.trp-insights { display: grid; gap: 10px; }
.trp-insights .dc-inline { margin-top: 0; }
.trp-sheet-wrap { overflow-x: auto; background: var(--hover); border-radius: var(--radius-sm); padding: 20px; }
.trp-sheet { width: 794px; min-height: 1123px; margin: 0 auto; background: #fff; color: #111; padding: 48px; position: relative; overflow: hidden; font-family: "Times New Roman", Times, serif; box-shadow: var(--shadow-sm); box-sizing: border-box; }
.trp-sheet h1, .trp-sheet h2, .trp-sheet h3, .trp-sheet h4, .trp-sheet p { color: #111; }
.trp-wm { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-30deg); font-size: 84px; font-weight: 700; color: #000; opacity: .05; pointer-events: none; white-space: nowrap; }
.trp-body { position: relative; }
.trp-head { text-align: center; padding-bottom: 14px; margin-bottom: 18px; border-bottom: 1px solid #111; }
.trp-crest { width: 56px; height: 56px; border-radius: 50%; border: 1px solid #111; display: inline-grid; place-items: center; font-size: 18px; font-weight: 700; margin-bottom: 8px; }
.trp-head h1 { margin: 0; font-size: 20px; text-transform: uppercase; letter-spacing: .02em; }
.trp-head p { margin: 4px 0 0; font-size: 11.5px; color: #444; }
.trp-head h3 { margin: 12px 0 0; font-size: 14px; letter-spacing: .08em; text-transform: uppercase; }
.trp-meta { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; font-size: 12.5px; margin-bottom: 18px; }
.trp-meta b { font-weight: 700; }
.trp-sum { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
.trp-sum div { border: 1px solid #bbb; padding: 10px; text-align: center; }
.trp-sum h4 { margin: 0; font-size: 11px; font-weight: 400; text-transform: uppercase; letter-spacing: .06em; color: #444; }
.trp-sum h2 { margin: 6px 0 0; font-size: 20px; }
.trp-tbl { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.trp-tbl th, .trp-tbl td { border: 1px solid #bbb; padding: 6px 8px; text-align: left; }
.trp-tbl th { background: #f2f2f2; font-weight: 700; }
.trp-tbl td.n, .trp-tbl th.n { text-align: right; }
.trp-key { margin-top: 16px; padding-top: 10px; border-top: 1px solid #bbb; font-size: 11.5px; }
.trp-key h4 { margin: 0 0 4px; font-size: 12px; }
.trp-key p { margin: 0; }
.trp-signs { display: flex; justify-content: space-between; gap: 24px; margin-top: 56px; }
.trp-signs div { flex: 1; text-align: center; font-size: 12px; }
.trp-signs span { display: block; border-top: 1px solid #111; margin-bottom: 6px; }
.trp-qr { display: flex; justify-content: center; margin-top: 28px; }
`;

/* numbered = a ranking (only when the institution shows positions); otherwise a plain list. */
const RankList = ({ rows, danger, numbered = true }) => (
  <ol className="trp-list">
    {rows.map((r, i) => (
      <li key={r.student?.id ?? i}>
        {numbered && <span className="trp-rank">{i + 1}</span>}
        <span>{r.student?.name || "Unknown student"}</span>
        <b style={danger ? { color: "var(--destructive)" } : undefined}>{fmt2(r.avg)}</b>
      </li>
    ))}
  </ol>
);

/* ================= MAIN ================= */
export default function TeacherReports() {
  const { settings: school, getOfficial, signatory, signatories } = useSchoolSettings();
  const { gradingSystem } = useGradingSystem();
  const passMark = getPassMark(gradingSystem);
  const profile = useInstitutionProfile();
  const showPositions = profile.showPositions;
  const getGrade = (score) => getGradeForScore(score, gradingSystem).label;
  const principal = getOfficial("principal") || signatory;
  const [assessmentId, setAssessmentId] = useState("");
  const [downloadNote, setDownloadNote] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [marks, setMarks] = useState([]);
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(false);
  // View: one assessment, or a whole Main Examination with every paper combined.
  const [view, setView] = useState("assessment");
  const [exams, setExams] = useState([]);
  const [examId, setExamId] = useState("");
  const [combined, setCombined] = useState(null);


  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const teacherSubject = user.subject;

 /* ================= LOAD ================= */
useEffect(() => {
  (async () => {
    try {
    const [a, sub, s] = await Promise.all([
      API.get("/assessments"),
      API.get("/subjects"),
      API.get("/students"),
    ]);

    setAssessments(a.data || []);
    setSubjects(sortSubjectsByCode(sub.data || []));
    setStudents(s.data || []);
    } catch (err) {
      console.error("Error loading report data:", err);
    }
    try {
      const ex = await API.get("/combined-results/exams");
      setExams(ex.data?.exams || []);
    } catch {
      setExams([]); // Examinations module off, or no main examinations yet
    }
  })();
}, []);

/* ================= MAIN EXAM: EVERY PAPER COMBINED ================= */
useEffect(() => {
  if (view !== "exam" || !examId) return;
  let alive = true;
  (async () => {
    setLoading(true);
    try {
      const res = await API.get(`/combined-results/exams/${examId}`);
      if (alive) setCombined(res.data || null);
    } catch (err) {
      console.error("Error loading combined results:", err);
      if (alive) setCombined(null);
    } finally {
      if (alive) setLoading(false);
    }
  })();
  return () => { alive = false; };
}, [view, examId]);

const activeCombined = view === "exam" && combined && String(combined.exam?.id) === String(examId) ? combined : null;
const ALL_SUBJECTS = "__all__";
const examSubjectNames = useMemo(
  () => [...new Set((activeCombined?.columns || []).map((c) => c.subject))],
  [activeCombined]
);

/* ================= LOAD MARKS ================= */
useEffect(() => {
  if (!assessmentId) return setMarks([]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await API.get(`/marks/${assessmentId}`);
      setMarks(res.data || []);
    } catch (err) {
      console.error("Error loading marks:", err);
      setMarks([]);
    } finally {
      setLoading(false);
    }
  };

  load();
}, [assessmentId]);

/* ================= ACTIVE SUBJECT ================= */
const activeSubject = useMemo(() => {
  return selectedSubject || teacherSubject;
}, [selectedSubject, teacherSubject]);

const subjectObj = useMemo(() => {
  return subjects.find((s) => s.name === activeSubject);
}, [subjects, activeSubject]);

/* ================= FILTER MARKS BY SUBJECT ================= */
const subjectMarks = useMemo(() => {
  if (!subjectObj) return [];

  return marks.filter((m) =>
    String(m.subjectId) === String(subjectObj.id)
  );
}, [marks, subjectObj]);

/* ================= REPORTS ================= */
const reports = useMemo(() => {
  if (view === "exam") {
    if (!activeCombined) return [];
    const rows = activeCombined.rows || [];
    const asStudent = (r) => ({ id: r.student_id, name: r.name, admissionNo: r.admission_no, studentClass: r.student_class });
    // All subjects: each student's overall combined average (same as the merit list).
    if (activeSubject === ALL_SUBJECTS) {
      return rows.map((r) => ({ student: asStudent(r), avg: Number(r.average), grade: getGrade(Number(r.average)) }));
    }
    // One subject: its paper(s) in this exam — "Science" also covers "Science Paper 1" / "Paper 2".
    const want = String(activeSubject || "").trim().toLowerCase();
    if (!want) return [];
    const keys = new Set((activeCombined.columns || [])
      .filter((c) => { const n = String(c.subject || "").trim().toLowerCase(); return n === want || n.startsWith(`${want} `); })
      .map((c) => c.key));
    return rows.map((r) => {
      // counted papers only: sat, or absent (0); optional-not-taken, pending and the spare split paper are left out
      const vals = r.cells.filter((c) => keys.has(c.key) && c.counted && c.percentage != null).map((c) => Number(c.percentage));
      if (!vals.length) return null;
      const avg = round2(vals.reduce((a, b) => a + b, 0) / vals.length);
      return { student: asStudent(r), avg, grade: getGrade(avg) };
    }).filter(Boolean);
  }

  const map = {};

  subjectMarks.forEach((m) => {
    if (!map[m.studentId]) map[m.studentId] = [];
    map[m.studentId].push(m);
  });

  return Object.keys(map).map((id) => {
    const scores = map[id];

    const total = scores.reduce((s, m) => s + Number(m.score || 0), 0);
    const avg = round2(total / (scores.length || 1));

    const student =
      students.find((s) => String(s.id) === String(id)) ||
      students.find((s) => String(s._id) === String(id));

    return {
      student,
      avg,
      grade: getGrade(avg),
    };
  });
}, [subjectMarks, students, view, activeCombined, activeSubject]);

/* ================= ANALYTICS ================= */
const analytics = useMemo(() => {
  if (!reports.length) return {};

  const avg =
    reports.reduce((a, b) => a + b.avg, 0) / reports.length;

  return {
    avg: round2(avg),
    highest: Math.max(...reports.map((r) => r.avg)),
    lowest: Math.min(...reports.map((r) => r.avg)),
    total: reports.length,
    passRate: Math.round(
      (reports.filter((r) => r.avg >= passMark).length / reports.length) * 100
    ),
  };
}, [reports, passMark]);

/* ================= INSIGHTS ================= */
const insights = useMemo(() => {
  if (!reports.length) return [];

  const topBandMin = gradingSystem?.overallBands?.length
    ? Math.max(...gradingSystem.overallBands.map((b) => Number(b.minScore)))
    : 75;

  const risk = reports.filter((r) => r.avg < passMark).length;
  const top = reports.filter((r) => r.avg >= topBandMin).length;

  return [
    risk > 0
      ? { tone: "danger", text: `${risk} student${risk === 1 ? " is" : "s are"} below the pass mark of ${passMark}.` }
      : { tone: "success", text: "Every student is at or above the pass mark." },
    top > 0
      ? { tone: "success", text: `${top} student${top === 1 ? "" : "s"} scored ${topBandMin} or more.` }
      : { tone: "info", text: `No student has reached ${topBandMin} yet.` },
    analytics.passRate > 70
      ? { tone: "success", text: `Pass rate is ${analytics.passRate}%, a strong class result.` }
      : { tone: "warning", text: `Pass rate is ${analytics.passRate}%. The class may need extra support.` },
  ];
}, [reports, analytics, gradingSystem, passMark]);
  /* ================= CHART: GRADE DISTRIBUTION ================= */
  const gradeStats = useMemo(() => {
    const counts = {};
    const top = {};
    reports.forEach((r) => { counts[r.grade] = (counts[r.grade] || 0) + 1; top[r.grade] = Math.max(top[r.grade] ?? -Infinity, r.avg); });
    const order = (gradingSystem?.gradeBands?.length
      ? [...gradingSystem.gradeBands].sort((a, b) => b.minScore - a.minScore).map((b) => b.label)
      : Object.keys(counts).sort((a, b) => top[b] - top[a]));
    const names = [...new Set([...order, ...Object.keys(counts)])];
    return names.filter((n) => counts[n]).map((name) => ({ name, students: counts[name] }));
  }, [reports, gradingSystem]);

  const ranked = useMemo(() => [...reports].sort((a, b) => b.avg - a.avg), [reports]);
  const byName = (a, b) => String(a.student?.name || "").localeCompare(String(b.student?.name || ""));
  // No positions (CBE, CBET, international): nobody is ranked, lists run alphabetically.
  const atRisk = useMemo(() => (showPositions ? ranked.filter((r) => r.avg < passMark).reverse() : ranked.filter((r) => r.avg < passMark).sort(byName)), [ranked, passMark, showPositions]);
  const sheetRows = useMemo(() => (showPositions ? reports : [...reports].sort(byName)), [reports, showPositions]);
  const assessmentName = view === "exam"
    ? (exams.find((e) => String(e.id) === String(examId))?.name || activeCombined?.exam?.name)
    : assessments.find((a) => String(a.id) === String(assessmentId))?.name;
  const selected = view === "exam" ? !!examId : !!assessmentId;
  const subjectLabel = activeSubject === ALL_SUBJECTS ? "All subjects (overall average)" : activeSubject;

  /* ================= PDF ================= */
  const printReport = async () => {
    // Official report: a teacher on the 30-day app sign-in confirms it's them first (update 8).
    setDownloadNote("");
    if (!(await confirmOfficialDownload(setDownloadNote))) return;
    if (!reports.length) return;
    // Update 18: drawn by the server in the house style, with the seal and a registered code (TS-).
    try {
      const gradeHead = profile.isTtc ? "Grade" : (profile.gradeHeader || (profile.isCbet ? "Rating" : "Level"));
      const examLabel = assessmentName ? `${assessmentName}${view === "exam" ? " (all papers combined)" : ""}` : "";
      const signs = ["Class teacher", "Head of department", ...(signatories.length ? signatories.map((x) => x.title) : [principal?.title || "Principal"])].slice(0, 6);
      const keyText = (gradingSystem?.gradeBands?.length ? [...gradingSystem.gradeBands].sort((x, y) => y.minScore - x.minScore) : []).map((g) => `${g.minScore}+ ${g.label}`).join("  ·  ");
      const sections = [
        { fields: [["Teacher", user.name || "—"], ["Subject", subjectLabel || "—"], [view === "exam" ? "Examination" : "Assessment", examLabel || "—"], [profile.isTtc ? "Students" : profile.terms.learner + "s", String(analytics.total || 0)]], fieldColumns: 2 },
        { heading: "At a glance", stats: [
          { label: "Class average", value: `${fmt2(analytics.avg)}%`, sub: `Grade ${getGrade(analytics.avg)}` },
          { label: "Pass rate", value: `${analytics.passRate || 0}%`, sub: `Pass mark ${passMark}` },
          { label: "Highest", value: fmt2(analytics.highest) },
          { label: "Lowest", value: fmt2(analytics.lowest) },
        ], statsPerRow: 4 },
      ];
      if (showPositions && ranked.length >= 3) sections.push({ heading: "Top performers", podium: ranked.slice(0, 3).map((r) => ({ name: r.student?.name || "—", value: `${fmt2(r.avg)}%`, sub: String(r.grade || "") })) });
      if (gradeStats.length) sections.push({ heading: "Grade distribution", bars: { items: gradeStats.map((g) => ({ label: String(g.name), value: g.students })), unit: "" } });
      sections.push({ heading: "Insights", text: insights.map((it) => `• ${it.text}`).join("\n") });
      sections.push({ heading: showPositions ? "Class list by score" : "Class list", columns: [
        { key: "no", header: showPositions ? "#" : "No.", align: "right" }, { key: "name", header: `${profile.isTtc ? "Student" : profile.terms.learner} name` },
        { key: "score", header: "Score", align: "right" }, { key: "grade", header: gradeHead },
      ], rows: sheetRows.map((r, i) => ({ no: i + 1, name: r.student?.name || "—", score: fmt2(r.avg), grade: r.grade })) });
      if (keyText) sections.push({ heading: "Grading key", text: keyText });
      sections.push({ signatures: signs });
      await renderDocument({
        type: "teacher-report", title: "Subject performance report", examinationName: examLabel, landscape: false,
        subtitle: `${subjectLabel || "Subject"} · ${user.name || "Teacher"}`,
        lines: [["Subject", subjectLabel || null], ["Teacher", user.name || null], ["Class average", `${fmt2(analytics.avg)}%`]],
        sections, filename: `${(activeSubject === ALL_SUBJECTS ? "all-subjects" : activeSubject) || "subject"}-report`,
      });
    } catch (e) {
      setDownloadNote(e?.message || "The PDF could not be created. Try again.");
    }
  };

  const hasData = reports.length > 0;
  const shortName = school?.shortName || school?.schoolName || "School";
  const crest = (school?.shortName || school?.schoolName || "S").split(/\s+/).map((w) => w[0]).join("").slice(0, 3).toUpperCase();

  return (
    <Screen>
      <style>{TR_CSS}</style>
      <PageHeader
        title="Subject report"
        desc={activeSubject ? `${subjectLabel}${assessmentName ? ` · ${assessmentName}${view === "exam" ? " (all papers combined)" : ""}` : ""}` : "Choose an assessment to see how your class performed."}
        Icon={FileBarChart2}
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <select className="dc-select" style={{ width: "auto", minWidth: 200 }} aria-label="View" value={view} onChange={(e) => { setView(e.target.value); if (selectedSubject === ALL_SUBJECTS) setSelectedSubject(""); }}>
              <option value="assessment">Single assessment</option>
              <option value="exam">Main exam (combined)</option>
            </select>
            {view === "exam" ? (
              <select className="dc-select" style={{ width: "auto", minWidth: 220 }} aria-label="Main examination" value={examId} onChange={(e) => setExamId(e.target.value)}>
                <option value="">{exams.length ? "Select main examination" : "No main examinations yet"}</option>
                {exams.map((e) => <option key={e.id} value={e.id}>{examHeading({ examName: e.name, term: e.term, academic_year: e.academic_year }).replace(/ — /g, " · ")}</option>)}
              </select>
            ) : (
              <select className="dc-select" style={{ width: "auto", minWidth: 200 }} aria-label="Assessment" value={assessmentId} onChange={(e) => setAssessmentId(e.target.value)}>
                <option value="">Select assessment</option>
                {assessments.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            )}
            <select className="dc-select" style={{ width: "auto", minWidth: 200 }} aria-label="Subject" value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)}>
              <option value="">{teacherSubject ? `My subject (${teacherSubject})` : "My subject"}</option>
              {view === "exam" && <option value={ALL_SUBJECTS}>All subjects (overall average)</option>}
              {view === "exam" && activeCombined
                ? examSubjectNames.map((n) => <option key={n} value={n}>{n}</option>)
                : subjects.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
            </select>
            <Button variant="primary" Icon={Download} disabled={!hasData} onClick={printReport}>Download PDF</Button>
          </div>
        }
      />
      {downloadNote && (
        <div role="alert" className="dc-inline" data-tone="warning" style={{ marginBottom: 16 }}>
          <span className="dc-inline-text">{downloadNote}</span>
        </div>
      )}

      <MetricStrip
        loading={loading}
        items={[
          { label: "Class average", value: hasData ? fmt2(analytics.avg) : "—", Icon: Gauge, foot: hasData ? `Grade ${getGrade(analytics.avg)}` : "No marks yet" },
          { label: "Pass rate", value: hasData ? `${analytics.passRate || 0}%` : "—", Icon: Percent, foot: `Pass mark ${passMark}` },
          { label: "Highest", value: hasData ? fmt2(analytics.highest) : "—", Icon: TrendingUp, foot: ranked[0]?.student?.name || "—" },
          { label: "Lowest", value: hasData ? fmt2(analytics.lowest) : "—", Icon: TrendingDown, foot: hasData ? `${analytics.total} students marked` : "—" },
        ]}
      />

      {!selected ? (
        <Panel>
          {view === "exam"
            ? <EmptyState Icon={ClipboardList} title="Select a main examination" hint="Pick a main examination above to see every paper combined, for your subject or all subjects." />
            : <EmptyState Icon={ClipboardList} title="Select an assessment" hint="Pick an assessment above to load marks for your subject." />}
        </Panel>
      ) : !loading && !hasData ? (
        <Panel><EmptyState Icon={BarChart3} title="No marks for this subject" hint={view === "exam"
          ? `No released marks for ${subjectLabel || "this subject"} in this examination yet.`
          : `Nothing has been recorded for ${activeSubject || "this subject"} in this assessment.`} /></Panel>
      ) : (
        <>
          <div className="dc-grid dc-grid-main" style={{ marginBottom: 20 }}>
            <Panel title="Grade distribution" desc="Students per grade" Icon={BarChart3}>
              <div style={{ height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={gradeStats} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="name" tick={chartTick} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={chartTick} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--hover)" }} />
                    <Bar dataKey="students" name="Students" fill="var(--primary-solid)" radius={[6, 6, 0, 0]} maxBarSize={56} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="Summary" Icon={Lightbulb} style={{ alignSelf: "start" }}>
              <div className="trp-insights">
                {insights.map((it, idx) => {
                  const I = TONE_ICON[it.tone] || Info;
                  return (
                    <div key={idx} className="dc-inline" data-tone={it.tone}>
                      <I size={15} style={{ color: TONE_VAR[it.tone], flexShrink: 0 }} />
                      <span className="dc-inline-text">{it.text}</span>
                    </div>
                  );
                })}
              </div>
            </Panel>
          </div>

          <div className="dc-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", marginBottom: 20 }}>
            {showPositions && (
              <Panel title="Top performers" Icon={Trophy}>
                <RankList rows={ranked.slice(0, 5)} />
              </Panel>
            )}
            <Panel title={showPositions ? "Below pass mark" : `${profile.terms.learners} needing support`} desc={`Average under ${passMark}`} Icon={AlertTriangle}>
              {atRisk.length ? <RankList rows={atRisk} danger numbered={showPositions} /> : <EmptyState Icon={CheckCircle2} title="No one below the pass mark" />}
            </Panel>
          </div>
        </>
      )}

      <Panel title="Official report" desc="This sheet is what Download PDF saves." Icon={FileText}>
        <div className="trp-sheet-wrap" data-no-export>
          <div className="trp-sheet">
            <div className="trp-wm">{shortName} OFFICIAL</div>
            <div className="trp-body">
              <div className="trp-head">
                {school?.logoUrl ? <img src={school.logoUrl} alt="" style={{ width: 56, height: 56, objectFit: "contain", marginBottom: 8 }} /> : <div className="trp-crest">{crest}</div>}
                <h1>{school?.schoolName || "School name not set"}</h1>
                <p>
                  {[school?.address, school?.phone && `Tel: ${school.phone}`, school?.email].filter(Boolean).join(" | ")}
                </p>
                <h3>Teacher performance report</h3>
              </div>

              <div className="trp-meta">
                <div><b>Teacher:</b> {user.name || "—"}</div>
                <div><b>Subject:</b> {subjectLabel || "—"}</div>
                <div><b>{view === "exam" ? "Examination" : "Assessment"}:</b> {assessmentName ? `${assessmentName}${view === "exam" ? " (all papers combined)" : ""}` : "N/A"}</div>
                <div><b>Students:</b> {analytics.total || 0}</div>
                <div><b>Average score:</b> {hasData ? `${fmt2(analytics.avg)}%` : "—"}</div>
                <div><b>Pass rate:</b> {analytics.passRate || 0}%</div>
                <div><b>Highest:</b> {analytics.highest ?? "—"}</div>
                <div><b>Lowest:</b> {analytics.lowest ?? "—"}</div>
              </div>

              <div className="trp-sum">
                <div><h4>Class average</h4><h2>{hasData ? `${fmt2(analytics.avg)}%` : "—"}</h2></div>
                <div><h4>Students</h4><h2>{analytics.total || 0}</h2></div>
                <div><h4>Pass rate</h4><h2>{analytics.passRate || 0}%</h2></div>
                <div><h4>Grade</h4><h2>{hasData ? getGrade(analytics.avg) : "—"}</h2></div>
              </div>

              <table className="trp-tbl">
                <thead><tr><th className="n" style={{ width: 40 }}>{showPositions ? "#" : "No."}</th><th>{profile.isTtc ? "Student" : profile.terms.learner} name</th><th className="n">Score</th><th>{profile.isTtc ? "Grade" : (profile.gradeHeader || (profile.isCbet ? "Rating" : "Level"))}</th></tr></thead>
                <tbody>
                  {sheetRows.length ? sheetRows.map((r, i) => (
                    <tr key={i}><td className="n">{i + 1}</td><td>{r.student?.name}</td><td className="n">{fmt2(r.avg)}</td><td>{r.grade}</td></tr>
                  )) : <tr><td colSpan={4} style={{ textAlign: "center", color: "#666" }}>No marks recorded</td></tr>}
                </tbody>
              </table>

              <div className="trp-key">
                <h4>Grading key</h4>
                <p>
                  {(gradingSystem?.gradeBands?.length ? [...gradingSystem.gradeBands].sort((a, b) => b.minScore - a.minScore) : [])
                    .map((b) => `${b.minScore}+ ${b.label}`)
                    .join(" | ") || "As set in the school grading system."}
                </p>
              </div>

              <div className="trp-signs">
                <div><span />Class teacher</div>
                <div><span />Head of department</div>
                {signatories.length > 0
                  ? signatories.map((s) => <div key={s.id}><span />{s.title}</div>)
                  : <div><span />{principal?.title || "Principal"}</div>}
              </div>

              <p className="trp-key" style={{ fontSize: 11, color: "#666" }}>Preview. The downloaded PDF carries the school seal, a QR code and a verification code.</p>
            </div>
          </div>
        </div>
      </Panel>
    </Screen>
  );
}
