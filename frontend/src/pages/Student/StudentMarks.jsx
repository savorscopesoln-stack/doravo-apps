import React, { useEffect, useMemo, useState } from "react";
import API from "../../api";
import { sortSubjectsByCode } from "../../utils/subjectOrder";
import {
  BarChart3, Percent, TrendingUp, TrendingDown, BookOpen, Inbox, Target, Lightbulb,
} from "lucide-react";
import { round2, fmt2 } from "../../utils/format";
import { Screen, PageHeader, Panel, MetricStrip, Badge, Button, EmptyState } from "../../components/dashboard/DashboardKit";

const MARKS_CSS = `
.sm-label { font-size: 12px; font-weight: 500; color: var(--text-muted); margin: 0 0 8px; }
.sm-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.sm-group + .sm-group { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--border); }
.sm-predict { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.sm-predict-grade { font-size: 22px; font-weight: 600; letter-spacing: -0.01em; }
.sm-advice { margin: 0 0 16px; font-size: 13.5px; line-height: 1.5; }
`;

/* Tone for a grade label (case-insensitive: grades arrive as "DISTINCTION"). */
const gradeTone = (grade) => {
  if (!grade || grade === "—") return undefined;
  const g = String(grade).toUpperCase();
  if (g.includes("DISTINCTION")) return "success";
  if (g.includes("CREDIT")) return "info";
  if (g.includes("PASS")) return "warning";
  return "danger"; // FAIL / REFER / CRNM
};
const titleCase = (g) => (g && g.length > 4 && g === g.toUpperCase() ? g.charAt(0) + g.slice(1).toLowerCase() : g);


/* ================= GRADE PREDICTION (unchanged) ================= */
const predictGrade = (avg) => {
  if (avg >= 75) return "DISTINCTION";
  if (avg >= 60) return "CREDIT";
  if (avg >= 40) return "PASS";
  return "REFER";
};

/* ================= INSIGHTS ENGINE (unchanged logic) =================
   FIX: this was fully built but never called anywhere — the UI had
   its own hardcoded 2-tier message instead. Now actually wired up
   below so its 3-tier advice text is what's shown. */
const generateInsights = (marks, avg) => {
  const crnmSubjects = marks
    .filter((m) => !m.optional && (m.score === null || m.percentage === null))
    .map((m) => m.subjectName)
    .filter(Boolean);

  const weakSubjects = marks
    .filter(
      (m) =>
        m.percentage !== null &&
        m.percentage !== undefined &&
        Number(m.percentage) < 50
    )
    .map((m) => m.subjectName)
    .filter(Boolean);

  const strongSubjects = marks
    .filter(
      (m) =>
        m.percentage !== null &&
        m.percentage !== undefined &&
        Number(m.percentage) >= 70
    )
    .map((m) => m.subjectName)
    .filter(Boolean);

  return {
    weakSubjects,
    strongSubjects,
    crnmSubjects,
    advice:
      avg >= 70
        ? "Excellent performance. Keep consistency."
        : avg >= 50
        ? "Average performance. Improve weak subjects."
        : "Critical performance. Immediate intervention required.",
  };
};

/* color for the advice line, tied to the same 70/50 tiers the
   advice text itself uses (previously this used a separate <50
   "isBelowAverage" check that didn't line up with the 3-tier text) */
const adviceColor = (avg) => {
  if (avg >= 70) return "var(--success)";
  if (avg >= 50) return "var(--warning)";
  return "var(--destructive)";
};
export default function StudentMarks() {
  const [marks, setMarks] = useState([]);
  const [subjects, setSubjects] = useState([]);
  // Subjects flagged OPTIONAL (E-Assessments → Report Form Subjects). An optional
  // subject the student didn't take is shown as "—", never CRNM; if they did take
  // it, it counts like any other subject.
  const [optionalNames, setOptionalNames] = useState(() => new Set());
  const [overNames, setOverNames] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const admissionNo = user?.admissionNo || user?.id;

  /* ================= LOAD (unchanged) ================= */
  const loadMarks = async () => {
    try {
      setLoading(true);
      setError("");

      if (!admissionNo) {
        setError("Your admission number was not found. Sign out and back in.");
        setLoading(false);
        return;
      }

      const [marksRes, subjectsRes] = await Promise.all([
        API.get("/student/marks", {
          params: { studentId: admissionNo },
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
        }),
        API.get("/subjects"),
      ]);

      setMarks(marksRes.data || []);
      setSubjects(subjectsRes.data || []);

      try {
        const src = await API.get("/report-card-source");
        setOptionalNames(new Set((src.data?.subjects || []).filter((x) => x.optional).map((x) => x.name)));
        setOverNames(new Set((src.data?.subjects || []).filter((x) => x.over).map((x) => x.name)));
      } catch { /* optional flag is best-effort */ }
    } catch (err) {
      console.log(err);
      setError("Your marks could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMarks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admissionNo]);

  /* ================= FULL SUBJECT MAP (unchanged) ================= */
  const fullSubjectMap = useMemo(() => {
    const map = {};

    marks.forEach((m) => {
      map[m.subjectName] = m;
    });

    return sortSubjectsByCode(subjects).map((s) => { // update 22: by subject code, smallest first
      const m = map[s.name];

      const optional = optionalNames.has(s.name) || /\(\s*optional\s*\)/i.test(String(s.name || ""));
      const taken = m && m.percentage !== null && m.percentage !== undefined;

      return {
        subjectName: s.name,
        code: s.code || "",
        optional,
        score: m?.score ?? null,
        percentage: m?.percentage ?? null,
        // not taken: compulsory → CRNM, optional → "—" (no CRNM)
        grade: m?.grade ?? (optional && !taken ? "—" : "CRNM"),
        // paper finished and no mark: absent -> AB / ABSENT / CRNM
        absent: !taken && !optional && overNames.has(s.name),
      };
    });
  }, [marks, subjects, optionalNames, overNames]);

  /* ================= STRICT CLASSIFICATION (unchanged) ================= */
  const classified = useMemo(() => {
    const crnm = [];
    const weak = [];
    const strong = [];

    fullSubjectMap.forEach((m) => {
      const hasNoMark =
        m.score === null || m.percentage === null || m.percentage === undefined;

      const pct = Number(m.percentage || 0);

      if (hasNoMark) { if (!m.optional) crnm.push(m.subjectName); }
      else if (pct >= 70) strong.push(m.subjectName);
      else if (pct < 50) weak.push(m.subjectName);
    });

    return { crnm, weak, strong };
  }, [fullSubjectMap]);

  /* ================= ANALYTICS (unchanged) ================= */
  const analytics = useMemo(() => {
    const scoredSubjects = fullSubjectMap.filter(
      (m) => m.percentage !== null && m.percentage !== undefined
    );

    const validScores = scoredSubjects
      .map((m) => Number(m.percentage || 0))
      .filter((s) => s > 0);

    const avg =
      validScores.length > 0
        ? validScores.reduce((a, b) => a + b, 0) / validScores.length
        : 0;

    const highestItem = scoredSubjects.reduce(
      (max, curr) =>
        Number(curr.percentage || 0) > Number(max.percentage || 0)
          ? curr
          : max,
      scoredSubjects[0] || {}
    );

    const lowestItem = scoredSubjects.reduce(
      (min, curr) =>
        Number(curr.percentage || 0) < Number(min.percentage || 0)
          ? curr
          : min,
      scoredSubjects[0] || {}
    );

    return {
      avg: round2(avg),
      highest: highestItem,
      lowest: lowestItem,
      total: subjects.length,
      attempted: marks.length,
      predictedGrade: predictGrade(avg),
    };
  }, [fullSubjectMap, subjects, marks]);

  /* FIX: generateInsights was defined but never invoked — now it
     drives the advice line instead of the old hardcoded 2-tier text */
  const insights = useMemo(
    () => generateInsights(fullSubjectMap, analytics.avg),
    [fullSubjectMap, analytics.avg]
  );



  const chips = (items, tone) =>
    items.length ? (
      <div className="sm-chips">{items.map((s) => <Badge key={s} tone={tone}>{s}</Badge>)}</div>
    ) : (
      <span className="dc-muted" style={{ fontSize: 13 }}>None</span>
    );

  return (
    <Screen>
      <style>{MARKS_CSS}</style>
      <PageHeader
        title="Marks and grades"
        desc={<>Admission number <b style={{ color: "var(--text)", fontWeight: 600 }}>{admissionNo || "N/A"}</b></>}
        Icon={BarChart3}
      />

      {error && !loading ? (
        <Panel>
          <div className="dc-inline" data-tone="danger" style={{ marginTop: 0, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <span>{error}</span>
            <Button size="sm" onClick={loadMarks}>Retry</Button>
          </div>
        </Panel>
      ) : (
        <>
          <MetricStrip
            loading={loading}
            items={[
              { label: "Average score", value: fmt2(analytics.avg), suffix: "%", Icon: Percent, foot: `${classified.strong.length} strong · ${classified.weak.length} weak` },
              { label: "Highest", value: analytics.highest?.subjectName ? analytics.highest.percentage : "—", suffix: analytics.highest?.subjectName ? "%" : "", Icon: TrendingUp, foot: analytics.highest?.subjectName || "No marks yet" },
              { label: "Lowest", value: analytics.lowest?.subjectName ? analytics.lowest.percentage : "—", suffix: analytics.lowest?.subjectName ? "%" : "", Icon: TrendingDown, foot: analytics.lowest?.subjectName || "No marks yet" },
              { label: "Subjects", value: analytics.total, Icon: BookOpen, foot: `${analytics.attempted} with marks` },
            ]}
          />
          <div style={{ height: 20 }} />

          <div className="dc-grid dc-grid-main">
            <Panel title="Subject breakdown" Icon={BookOpen} desc="CRNM means a compulsory subject has no mark yet.">
              {loading ? (
                <p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>Loading marks…</p>
              ) : fullSubjectMap.length === 0 ? (
                <EmptyState Icon={Inbox} title="No subjects found" hint="Your subjects appear here once your class is set up." />
              ) : (
                <div className="dc-table-wrap">
                  <table className="dc-table" aria-label="Subject breakdown">
                    <thead>
                      <tr>
                        {fullSubjectMap.some((x) => x.code) && <th>Code</th>}
                        <th>Subject</th>
                        <th style={{ textAlign: "right" }}>Score</th>
                        <th style={{ textAlign: "right" }}>%</th>
                        <th>Grade</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fullSubjectMap.map((m, i) => (
                        <tr key={i}>
                          {fullSubjectMap.some((x) => x.code) && <td className="dc-num dc-muted">{m.code || "—"}</td>}
                          <td style={{ fontWeight: 500 }}>
                            {m.subjectName}
                            {m.optional && <span className="dc-muted" style={{ fontSize: 12, marginLeft: 6 }}>Optional</span>}
                          </td>
                          <td className="dc-num" style={{ textAlign: "right" }}>{m.absent ? "AB" : (m.score ?? (m.optional ? "—" : "CRNM"))}</td>
                          <td className="dc-num" style={{ textAlign: "right" }}>{m.absent ? "Absent" : (m.percentage ?? (m.optional ? "—" : "CRNM"))}</td>
                          <td>{m.grade === "—" ? <span className="dc-muted">—</span> : <Badge tone={gradeTone(m.grade)}>{titleCase(m.grade)}</Badge>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            <div style={{ display: "grid", gap: 20, alignContent: "start", minWidth: 0 }}>
              <Panel title="Predicted grade" Icon={Target} desc="Based on your current average.">
                <div className="sm-predict">
                  <span className="sm-predict-grade">{loading ? "—" : titleCase(analytics.predictedGrade)}</span>
                  {!loading && <Badge tone={gradeTone(analytics.predictedGrade)}>{fmt2(analytics.avg)}% average</Badge>}
                </div>
              </Panel>

              <Panel title="Insights" Icon={Lightbulb}>
                {loading ? (
                  <p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>Loading…</p>
                ) : (
                  <>
                    <p className="sm-advice" style={{ color: adviceColor(analytics.avg) }}>{insights.advice}</p>
                    <div className="sm-group">
                      <p className="sm-label">Strong subjects (70% and above)</p>
                      {chips(classified.strong, "success")}
                    </div>
                    <div className="sm-group">
                      <p className="sm-label">Weak subjects (below 50%)</p>
                      {chips(classified.weak, "danger")}
                    </div>
                    <div className="sm-group">
                      <p className="sm-label">Missing marks (CRNM)</p>
                      {chips(classified.crnm)}
                    </div>
                  </>
                )}
              </Panel>
            </div>
          </div>
        </>
      )}
    </Screen>
  );
}
