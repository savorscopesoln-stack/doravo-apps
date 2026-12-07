import React, { useEffect, useMemo, useState } from "react";
import API from "../../api";
import { confirmOfficialDownload } from "../../utils/officialDownload";
import { renderDocumentStrict as renderDocument } from "../../utils/serverPdf";
import {
  ResponsiveContainer, BarChart, XAxis, YAxis, Tooltip, Bar, Cell, CartesianGrid, ReferenceLine,
} from "recharts";
import {
  Download, Percent, TrendingUp, TrendingDown, CheckCircle2, Users, ClipboardList, BarChart3, Trophy, LifeBuoy,
} from "lucide-react";
import {
  MetricStrip, Panel, Button, Badge, EmptyState, Skeleton, ProgressBar, useDashboardStyles,
} from "../../components/dashboard/DashboardKit";
import TeacherOverview from "../../components/dashboard/TeacherOverview";

const getGrade = (score) => {
  if (score >= 80) return "Distinction";
  if (score >= 60) return "Credit";
  if (score >= 40) return "Pass";
  return "Fail";
};

const GRADES = [
  { key: "Distinction", tone: "success", color: "var(--success)", range: "80–100" },
  { key: "Credit",      tone: "info",    color: "var(--info)",    range: "60–79" },
  { key: "Pass",        tone: "warning", color: "var(--warning)", range: "40–59" },
  { key: "Fail",        tone: "danger",  color: "var(--destructive)", range: "0–39" },
];
const gradeMeta = (g) => GRADES.find((x) => x.key === g) || GRADES[3];

const ChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const v = payload[0].value;
  return (
    <div style={{ background: "var(--card-elevated)", border: "1px solid var(--border)", borderRadius: 10, padding: "8px 12px", fontSize: 12.5, boxShadow: "var(--shadow)", color: "var(--text)" }}>
      <div style={{ fontWeight: 500, marginBottom: 2 }}>{label}</div>
      <div style={{ color: "var(--text-muted)" }}>{v}% · {getGrade(v)}</div>
    </div>
  );
};

export default function TeacherReports() {
  useDashboardStyles();

  const [assessmentId, setAssessmentId] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [marks, setMarks] = useState([]);
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [mainExams, setMainExams] = useState([]); // main examinations (online or paper and pen), value "me:<id>"
  const [loading, setLoading] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [downloadNote, setDownloadNote] = useState("");


  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const teacherSubject = user.subject || "";
  const firstName = String(user.name || "").trim().split(/\s+/)[0] || "there";

  useEffect(() => {
    (async () => {
      try {
        const [a, sub, s] = await Promise.all([
          API.get("/assessments"),
          API.get("/subjects"),
          API.get("/students"),
        ]);
        setAssessments(a.data || []);
        setSubjects(sub.data || []);
        setStudents(s.data || []);
      } catch (err) {
        console.error("Failed to load report options:", err);
      }
      try {
        const me = await API.get("/paper-marks/main-exams");
        setMainExams(me.data?.exams || []);
      } catch { setMainExams([]); }
    })();
  }, []);

  useEffect(() => {
    if (!assessmentId) {
      setMarks([]);
      return;
    }
    const load = async () => {
      try {
        setLoading(true);
        if (String(assessmentId).startsWith("me:")) {
          // a main exam: the released marks of all its papers; scores here are percentages
          const res = await API.get(`/paper-marks/exams/${String(assessmentId).slice(3)}/marks`);
          setMarks((res.data || []).map((m) => ({ ...m, score: m.percentage != null ? Number(m.percentage) : Number(m.score) })));
        } else {
          const res = await API.get(`/marks/${assessmentId}`);
          setMarks(res.data || []);
        }
      } catch (err) {
        console.error("Failed to load marks:", err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [assessmentId]);

  // An empty subject selection falls back to the teacher's own subject.
  const activeSubject = selectedSubject || teacherSubject;

  const subjectObj = useMemo(
    () => subjects.find((s) => s.name === activeSubject),
    [subjects, activeSubject]
  );

  const subjectMarks = useMemo(() => {
    if (!subjectObj) return [];
    return marks.filter((m) => String(m.subjectId) === String(subjectObj.id));
  }, [marks, subjectObj]);

  const reports = useMemo(() => {
    const map = {};
    subjectMarks.forEach((m) => {
      if (!map[m.studentId]) map[m.studentId] = [];
      map[m.studentId].push(m);
    });
    return Object.keys(map).map((id) => {
      const scores = map[id];
      const avg = Math.round(scores.reduce((a, b) => a + Number(b.score), 0) / (scores.length || 1));
      const student = students.find((s) => String(s.id) === String(id)) || {};
      return { student, avg, grade: getGrade(avg) };
    });
  }, [subjectMarks, students]);

  const ranked = useMemo(() => [...reports].sort((x, y) => y.avg - x.avg), [reports]);

  const analytics = useMemo(() => {
    if (!reports.length) return { avg: 0, highest: 0, lowest: 0, total: 0, passRate: 0, passed: 0 };
    const scores = reports.map((r) => r.avg);
    const passed = reports.filter((r) => r.avg >= 40).length;
    return {
      avg: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
      highest: Math.max(...scores),
      lowest: Math.min(...scores),
      total: reports.length,
      passRate: Math.round((passed / reports.length) * 100),
      passed,
    };
  }, [reports]);

  const distribution = useMemo(
    () => GRADES.map((g) => ({ ...g, count: reports.filter((r) => r.grade === g.key).length })),
    [reports]
  );

  const chartData = useMemo(
    () => ranked.map((r) => ({ name: r.student?.name || "Unknown", score: r.avg })),
    [ranked]
  );

  const needsSupport = ranked.filter((r) => r.avg < 40).slice(-5).reverse();
  const selectedAssessment = String(assessmentId).startsWith("me:")
    ? (() => { const e = mainExams.find((x) => `me:${x.id}` === String(assessmentId)); return e ? { id: assessmentId, title: e.name } : undefined; })()
    : (() => { const a = assessments.find((x) => String(x.id) === String(assessmentId)); return a ? { ...a, title: a.name || a.title } : undefined; })();

  const printReport = async () => {
    // Official report: a teacher on the 30-day app sign-in confirms it's them first (update 8).
    setDownloadNote("");
    if (!(await confirmOfficialDownload(setDownloadNote))) return;
    try {
      setIsPrinting(true);
      // Update 18: server-drawn in the house style, with the seal and a registered code (TS-).
      await renderDocument({
        type: "teacher-report", title: "Subject performance report", examinationName: selectedAssessment?.title || "", landscape: false,
        subtitle: `${activeSubject || "Subject"} · ${user.name || "Teacher"}`,
        lines: [["Subject", activeSubject || null], ["Teacher", user.name || null], ["Class mean", `${analytics.avg}%`]],
        filename: `${(activeSubject || "subject").replace(/\s+/g, "_")}_report`,
        sections: [
          { fields: [["Teacher", user.name || "—"], ["Subject", activeSubject || "—"], ["Assessment", selectedAssessment?.title || "—"], ["Students", String(analytics.total)]], fieldColumns: 2 },
          { heading: "At a glance", stats: [
            { label: "Class mean", value: `${analytics.avg}%`, sub: getGrade(analytics.avg) },
            { label: "Pass rate", value: `${analytics.passRate}%`, sub: `${analytics.passed} of ${analytics.total} passed` },
            { label: "Highest", value: `${analytics.highest}%`, sub: ranked[0]?.student?.name || undefined },
            { label: "Lowest", value: `${analytics.lowest}%` },
          ], statsPerRow: 4 },
          ...(ranked.length >= 3 ? [{ heading: "Top performers", podium: ranked.slice(0, 3).map((r) => ({ name: r.student?.name || "—", value: `${r.avg}%`, sub: r.grade })) }] : []),
          { heading: "Grade distribution", bars: { items: distribution.map((g) => ({ label: `${g.key} (${g.range})`, value: g.count })), unit: "" } },
          { heading: "Class list by score", columns: [
            { key: "no", header: "#", align: "right" }, { key: "name", header: "Student" }, { key: "adm", header: "Admission no." },
            { key: "score", header: "Score %", align: "right" }, { key: "grade", header: "Grade" },
          ], rows: ranked.map((r, i) => ({ no: i + 1, name: r.student?.name || "Unknown student", adm: r.student?.admissionNo || "—", score: r.avg, grade: r.grade })) },
          { signatures: ["Subject teacher", "Head of department", "Registrar"] },
        ],
      });
    } catch (err) {
      setDownloadNote(err?.message || "The PDF could not be created. Try again.");
    } finally {
      setIsPrinting(false);
    }
  };

  const metrics = [
    { label: "Class average", value: analytics.avg, suffix: "%", Icon: Percent, foot: getGrade(analytics.avg) },
    { label: "Highest", value: analytics.highest, suffix: "%", Icon: TrendingUp, foot: ranked[0]?.student?.name || "" },
    { label: "Lowest", value: analytics.lowest, suffix: "%", Icon: TrendingDown, foot: ranked.length ? ranked[ranked.length - 1]?.student?.name : "" },
    { label: "Pass rate", value: analytics.passRate, suffix: "%", Icon: CheckCircle2, foot: `${analytics.passed} of ${analytics.total} passed` },
    { label: "Students", value: analytics.total, Icon: Users, foot: "With marks entered" },
  ];

  const canExport = reports.length > 0 && !isPrinting;

  return (
    <div className="dc-page">
      {/* update 34: overview — classes, trend, grade spread, learners, to-do, documents, attendance */}
      <TeacherOverview firstName={firstName} />

      <header className="dc-hero dc-rise" style={{ "--d": 0 }}>
        <div>
          <div className="dc-eyebrow">Assessment report</div>
          <h2 className="dc-h1" style={{ fontSize: "1.45rem" }}>Class performance</h2>
          <p className="dc-lede">
            {activeSubject ? activeSubject : "No subject selected"}
            {selectedAssessment ? ` · ${selectedAssessment.title}` : ""}
          </p>
        </div>

        <div className="td-controls">
          <label className="dc-field" style={{ minWidth: 200 }}>
            <span className="dc-field-label">Assessment</span>
            <select className="dc-select" value={assessmentId} onChange={(e) => setAssessmentId(e.target.value)}>
              <option value="">Choose an assessment</option>
              {mainExams.length > 0 && (
                <optgroup label="Main exams">
                  {mainExams.map((e) => <option key={`me:${e.id}`} value={`me:${e.id}`}>{e.name}{e.delivery_mode === "paper" ? " (paper and pen)" : ""}</option>)}
                </optgroup>
              )}
              {mainExams.length > 0 ? (
                <optgroup label="Assessments">
                  {assessments.map((a) => <option key={a.id} value={a.id}>{a.name || a.title || `Assessment ${a.id}`}</option>)}
                </optgroup>
              ) : assessments.map((a) => <option key={a.id} value={a.id}>{a.name || a.title || `Assessment ${a.id}`}</option>)}
            </select>
          </label>
          <label className="dc-field" style={{ minWidth: 180 }}>
            <span className="dc-field-label">Subject</span>
            <select className="dc-select" value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)}>
              <option value="">{teacherSubject ? `My subject (${teacherSubject})` : "Choose a subject"}</option>
              {subjects.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
            </select>
          </label>
          <Button variant="primary" Icon={Download} onClick={printReport} disabled={!canExport} loading={isPrinting}>
            {isPrinting ? "Preparing PDF…" : "Download PDF"}
          </Button>
        </div>
      </header>

      {/* update 9: the install prompt is the InstallBanner line under the NavBar (App.jsx) */}

      {downloadNote && (
        <div role="alert" className="dc-inline" data-tone="warning" style={{ marginBottom: 16 }}>
          <span className="dc-inline-text">{downloadNote}</span>
        </div>
      )}

      {!assessmentId ? (
        <Panel delay={1}>
          <EmptyState
            Icon={ClipboardList}
            title="Pick an assessment to get started"
            hint="You'll see the class average, pass rate, grade spread and each student's score for the selected subject."
          />
        </Panel>
      ) : (
        <>
          <MetricStrip items={metrics} loading={loading} delay={1} />

          {/* Grade distribution */}
          <Panel title="Grade distribution" desc={`${analytics.total} student${analytics.total === 1 ? "" : "s"}`} delay={2} style={{ marginBottom: 20 }}>
            {loading ? (
              <Skeleton h={12} r={999} />
            ) : reports.length === 0 ? (
              <div className="dc-muted" style={{ fontSize: 13 }}>No marks for {activeSubject || "this subject"} in this assessment yet.</div>
            ) : (
              <>
                <div className="td-dist" role="img" aria-label="Grade distribution">
                  {distribution.filter((d) => d.count > 0).map((d, i) => (
                    <div
                      key={d.key}
                      className="td-dist-seg"
                      style={{ flexGrow: d.count, background: d.color, "--d": i }}
                      title={`${d.key}: ${d.count}`}
                    />
                  ))}
                </div>
                <div className="td-dist-legend">
                  {distribution.map((d) => (
                    <div key={d.key} className="td-dist-item">
                      <span className="td-swatch" style={{ background: d.color }} />
                      <span style={{ fontWeight: 500 }}>{d.key}</span>
                      <span className="dc-muted">{d.range}</span>
                      <span className="dc-num" style={{ marginLeft: "auto", fontWeight: 600 }}>{d.count}</span>
                      <span className="dc-muted dc-num" style={{ width: 38, textAlign: "right" }}>
                        {analytics.total ? Math.round((d.count / analytics.total) * 100) : 0}%
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </Panel>

          <div className="dc-grid dc-grid-main">
            <Panel title="Scores by student" Icon={BarChart3} desc="Highest to lowest. The dashed line is the class average." delay={3}>
              {loading ? (
                <Skeleton h={260} r={10} />
              ) : chartData.length === 0 ? (
                <EmptyState Icon={BarChart3} title="No scores to chart" />
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <div style={{ minWidth: Math.max(chartData.length * 42, 320) }}>
                    <ResponsiveContainer width="100%" height={340}>
                      <BarChart data={chartData} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                        <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
                        <XAxis dataKey="name" tick={{ fill: "var(--text-muted)", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--border)" }} interval={0}
                          tickFormatter={(v) => String(v).split(" ")[0]} />
                        <YAxis domain={[0, 100]} tick={{ fill: "var(--text-muted)", fontSize: 11 }} tickLine={false} axisLine={false} />
                        <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--hover)" }} />
                        <ReferenceLine y={analytics.avg} stroke="var(--text-muted)" strokeDasharray="4 4" />
                        <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={30} animationDuration={900} animationEasing="ease-out">
                          {chartData.map((d, i) => <Cell key={i} fill={gradeMeta(getGrade(d.score)).color} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </Panel>

            <div style={{ display: "grid", gap: 20, alignContent: "start" }}>
              <Panel title="Top performers" Icon={Trophy} delay={4}>
                {loading ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} h={28} />)}
                  </div>
                ) : ranked.length === 0 ? (
                  <EmptyState Icon={Trophy} title="No results yet" />
                ) : (
                  <div className="dc-list">
                    {ranked.slice(0, 5).map((r, i) => (
                      <div key={r.student?.id ?? i} className="dc-list-row">
                        <span className="td-rank" data-top={i === 0 ? "true" : undefined}>{i + 1}</span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="dc-list-title">{r.student?.name || "Unknown student"}</div>
                          <div style={{ marginTop: 6 }}><ProgressBar value={r.avg} tone={gradeMeta(r.grade).tone} delay={i} height={4} /></div>
                        </div>
                        <span className="dc-num" style={{ fontWeight: 600, fontSize: 13.5, width: 44, textAlign: "right" }}>{r.avg}%</span>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>

              {!loading && needsSupport.length > 0 && (
                <Panel title="Needs support" Icon={LifeBuoy} desc="Below the 40% pass mark." delay={5}>
                  <div className="dc-list">
                    {needsSupport.map((r, i) => (
                      <div key={r.student?.id ?? i} className="dc-list-row">
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="dc-list-title">{r.student?.name || "Unknown student"}</div>
                          {r.student?.admissionNo && <div className="dc-list-sub">{r.student.admissionNo}</div>}
                        </div>
                        <Badge tone="danger">{r.avg}%</Badge>
                      </div>
                    ))}
                  </div>
                </Panel>
              )}
            </div>
          </div>
        </>
      )}

      <style>{TEACHER_CSS}</style>
    </div>
  );
}

const TEACHER_CSS = `
.td-controls { display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end; }
.td-dist { display: flex; gap: 3px; height: 12px; border-radius: 999px; overflow: hidden; background: var(--track); }
.td-dist-seg { min-width: 6px; transform-origin: left center; animation: dcGrow .9s var(--ease) both; animation-delay: calc(var(--d, 0) * 90ms + 150ms); transition: flex-grow .6s var(--ease), filter .15s ease; }
.td-dist-seg:hover { filter: brightness(1.1); }
.td-dist-legend { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px 28px; margin-top: 16px; }
.td-dist-item { display: flex; align-items: center; gap: 8px; font-size: 13px; padding: 8px 0; border-bottom: 1px dashed var(--border); }
.td-swatch { width: 9px; height: 9px; border-radius: 3px; flex-shrink: 0; }
.td-rank { width: 24px; height: 24px; border-radius: 7px; display: grid; place-items: center; flex-shrink: 0; font-size: 12px; font-weight: 600; background: var(--track); color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.td-rank[data-top='true'] { background: var(--primary-solid); color: #fff; }
@media (max-width: 640px) { .td-controls, .td-controls .dc-field { width: 100%; } }
`;
