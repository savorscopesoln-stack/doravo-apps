import { round2, fmt2 } from "../utils/format";
import { examHeading } from "../utils/examHeading";
import { sortByCode, sortSubjectsByCode } from "../utils/subjectOrder";
import React, { useEffect, useMemo, useRef, useState } from "react";
import API, { resolveFileUrl } from "../api";
import { downloadServerPdf, renderDocument } from "../utils/serverPdf";
import useSchoolSettings from "../hooks/useSchoolSettings";
import useGradingSystem from "../hooks/useGradingSystem";
import OfficialAuthorisation from "../components/OfficialAuthorisation";
import { SavannahCard, ScaledA4, BeadStrip, Crest, Seal, SavannahFonts } from "../components/savannah/SavannahKit";
import { initialsOf } from "../components/savannah/savannahTokens";
import useA4Scale from "../components/savannah/useA4Scale";
import { getGradeForScore, getOverallResultForScore, getOverallResult, getRemarkForScore, getPassMark, getTotalMarksPossible, scaleHasPoints, maxPointsPerSubject } from "../utils/grading";
import useInstitutionProfile from "../hooks/useInstitutionProfile";
import { reportColumns, reportCells, scaleLegend } from "../utils/institutionProfile";
import { downloadCsv } from "../utils/tableExport";
import ExamAnalysis from "../components/reports/ExamAnalysis";
import ResultsOverview from "../components/reports/ResultsOverview";
import LearnerAnalysis from "../components/reports/LearnerAnalysis";
import PrintCentre from "../components/reports/PrintCentre";
import { loadHistory } from "../utils/examHistory";
import {
  BarChart3, Trophy, FileText, Printer, Download, TrendingUp,
  ClipboardList, FileSpreadsheet, Info, Users, UserRound,
} from "lucide-react";
import {
  Screen, PageHeader, Panel, Tabs, Button, EmptyState, Toast,
} from "../components/dashboard/DashboardKit";


/* Grade, points, result and remark come from Admin → E-Assessments →
   Grading System (hooks/useGradingSystem.js + utils/grading.js). */

/* Update 22 redesign: a comprehensive Overview, a Learners tab with individual analyses, the earlier
   Analysis tab (trends and predictions), the merit list, report cards and a Print centre with
   every official document and ten analysis reports. */
const TABS = [
  { key: "dashboard", label: "Overview", Icon: BarChart3 },
  { key: "learners", label: "Learners", Icon: Users },
  { key: "analysis", label: "Trends & predictions", Icon: TrendingUp },
  { key: "merit", label: "Merit list", Icon: Trophy },
  { key: "reports", label: "Report cards", Icon: FileText },
  { key: "print", label: "Print centre", Icon: Printer },
];


/* ================= PRINTABLE SHEETS (neutral, A4) ================= */
const RP_CSS = `
.rp-toolbar { display: flex; align-items: flex-end; gap: 12px; flex-wrap: wrap; }
.rp-toolbar .dc-field { min-width: 200px; }
.rp-list { display: grid; gap: 4px; }
.rp-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 0; border-bottom: 1px solid var(--border); font-size: 13.5px; }
.rp-row:last-child { border-bottom: 0; }
.rp-row-name { color: var(--text); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rp-row-sub { color: var(--text-muted); font-size: 12px; }
.rp-heat { display: grid; grid-template-columns: minmax(0, 1fr) 90px 52px; align-items: center; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--border); font-size: 13.5px; }
.rp-heat:last-child { border-bottom: 0; }
.rp-insights { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.rp-insight { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 12px 14px; }
.rp-insight-label { font-size: 12px; color: var(--text-muted); }
.rp-insight-value { font-size: 15px; font-weight: 600; color: var(--text); margin-top: 4px; }
.rp-chart { height: 240px; }
.rp-chart-title { font-size: 13px; font-weight: 600; color: var(--text); margin: 0 0 8px; }
.rp-chart-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: 20px; }
.rp-print-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.rp-print-actions .dc-btn { justify-content: flex-start; }
.rp-cards { display: grid; gap: 20px; }
.rp-card-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 8px; flex-wrap: wrap; }
.rp-card-bar-title { font-size: 13.5px; font-weight: 600; color: var(--text); }

.rp-sheet { position: relative; overflow: hidden; background: #fff; color: #1C1917; border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 36px 40px 28px; font-family: "DV Body", "DM Sans", Inter, system-ui, sans-serif; font-size: 13px; line-height: 1.5; }
.rp-beads { margin: -36px -40px 22px; }
.rp-beads-b { margin: 22px -40px -28px; }
.rp-sv { display: flex; justify-content: center; }
.rp-sheet * { box-sizing: border-box; }
.rp-lh { display: flex; align-items: center; gap: 20px; padding-bottom: 14px; border-bottom: 1.6px solid #1F4D3A; margin-bottom: 20px; }
.rp-lh-logo { width: 72px; height: 72px; flex: none; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.rp-lh-logo img { width: 100%; height: 100%; object-fit: contain; }
.rp-lh-main { flex: 1; min-width: 0; text-align: center; }
.rp-lh-name { margin: 0; font-family: "DV Head", "Space Grotesk", system-ui, sans-serif; font-size: 20px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: #1C1917; }
.rp-lh-sub { margin: 4px 0 0; font-size: 12.5px; color: #57534E; }
.rp-lh-doc { margin: 8px 0 0; font-size: 13px; font-weight: 600; color: #B5502B; letter-spacing: .02em; }
.rp-lh-meta { flex: none; font-size: 12px; color: #57534E; text-align: right; line-height: 1.7; }
.rp-lh-meta b { color: #1F4D3A; font-weight: 700; }
.rp-lh-gov { width: 72px; height: 72px; flex: none; display: flex; align-items: center; justify-content: center; }
.rp-lh-gov img { max-width: 100%; max-height: 100%; object-fit: contain; }
.rp-doc-title { margin: 0 0 14px; font-size: 15px; font-weight: 600; color: #111; text-align: center; }
.rp-profile { display: flex; gap: 20px; align-items: flex-start; margin-bottom: 20px; }
.rp-photo { width: 96px; height: 120px; object-fit: cover; flex: none; border: 1px solid #ddd; border-radius: 4px; background: #f2f2f2; }
.rp-facts { flex: 1; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border: 1px solid #ddd; border-radius: 4px; }
.rp-fact { padding: 10px 12px; border-right: 1px solid #ddd; border-bottom: 1px solid #ddd; }
.rp-fact:nth-child(3n) { border-right: 0; }
.rp-fact:nth-last-child(-n+3) { border-bottom: 0; }
.rp-fact-label { font-size: 11px; color: #666; }
.rp-fact-value { font-size: 14px; font-weight: 600; color: #111; margin-top: 2px; }
.rp-summary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 20px; }
.rp-sum { border: 1px solid #ddd; border-radius: 4px; padding: 12px; text-align: center; }
.rp-sum-label { font-size: 11px; color: #666; }
.rp-sum-value { font-size: 20px; font-weight: 600; color: #111; margin-top: 4px; }
.rp-table-title { display: flex; justify-content: space-between; align-items: baseline; margin: 0 0 8px; }
.rp-table-title h3 { margin: 0; font-size: 14px; font-weight: 600; color: #111; }
.rp-table-title span { font-size: 11px; color: #666; }
.rp-doc-table { position: relative; width: 100%; border-collapse: collapse; font-size: 12.5px; color: #1C1917; }
.rp-doc-table th { background: #1F4D3A; color: #fff; font-weight: 700; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; text-align: left; padding: 8px 10px; border: 0; }
.rp-doc-table td { padding: 7px 10px; border: 0; border-bottom: 1px solid #E7DCC6; }
.rp-doc-table tbody tr:nth-child(even) td { background: #FBF6EC; }
.rp-doc-table tr.rp-total td { font-weight: 700; background: #F1E7D3; border-color: #E7DCC6; }
.rp-doc-table .rp-c { text-align: center; }
.rp-optional { margin-left: 8px; font-size: 10px; color: #666; border: 1px solid #ccc; border-radius: 999px; padding: 0 7px; }
.rp-note { margin: 8px 0 0; font-size: 11px; color: #666; }
.rp-auth { margin: 24px 0; }
.rp-security { margin: 0; font-size: 11.5px; color: #666; line-height: 1.6; padding-top: 12px; border-top: 1px solid #ddd; }
.rp-signs { display: flex; justify-content: space-between; gap: 24px; margin-top: 32px; flex-wrap: wrap; }
.rp-sign { min-width: 160px; font-size: 12px; color: #444; }
.rp-sign p { margin: 0 0 22px; color: #111; }
.rp-sign-line { border-bottom: 1px solid #111; margin-bottom: 6px; }
.rp-stamp { margin: 24px auto 0; width: 200px; height: 130px; display: flex; align-items: center; justify-content: center; text-align: center; border: 1px dashed #bbb; border-radius: 6px; font-size: 11px; color: #999; }
.rp-stamp-img { display: block; margin: 24px auto 0; width: 200px; height: 140px; object-fit: contain; }
.rp-merit-key { margin: 0 0 10px; font-size: 11.5px; color: #57534E; line-height: 1.5; }
.rp-merit-wrap { overflow-x: auto; }
.rp-merit-table th, .rp-merit-table td { white-space: nowrap; }
.rp-merit-table td.rp-mg { line-height: 1.15; }
.rp-merit-table td.rp-mg b { display: block; font-weight: 600; }
.rp-merit-table td.rp-mg small { display: block; font-size: 10.5px; font-weight: 700; color: #1F4D3A; }
.rp-quickprint { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 20px; padding: 12px 16px; border: 1px dashed var(--border); border-radius: var(--radius-sm); font-size: 13px; color: var(--text-muted); }
.rp-quickprint span { display: inline-flex; align-items: center; gap: 8px; }

@media (max-width: 900px) {
  .rp-insights, .rp-print-actions { grid-template-columns: 1fr; }
  .rp-lh { flex-wrap: wrap; }
  .rp-lh-meta { text-align: left; }
  .rp-facts { grid-template-columns: 1fr 1fr; }
  .rp-fact:nth-child(3n) { border-right: 1px solid #ddd; }
  .rp-fact:nth-child(2n) { border-right: 0; }
  .rp-summary { grid-template-columns: 1fr 1fr; }
  .rp-sheet { padding: 20px; }
  .rp-beads { margin: -20px -20px 18px; }
  .rp-beads-b { margin: 18px -20px -20px; }
}
`;

/* ================= OFFICIAL LETTERHEAD ================= */
/* Update 21: Savannah letterhead — bead strip on the top edge, crest (or logo), green rule. */
const LetterHead = ({ school, docName, meta = [] }) => (
  <>
  <SavannahFonts />
  <div className="rp-beads"><BeadStrip height={10} id="rp-lh" /></div>
  <div className="rp-lh">
    <div className="rp-lh-logo">
      <Crest size={64} initials={initialsOf(school?.schoolName || school?.shortName || "D")} logoSrc={school?.logoUrl ? resolveFileUrl(school.logoUrl) : null} />
    </div>
    <div className="rp-lh-main">
      <h1 className="rp-lh-name">{school?.schoolName || "School name not set"}</h1>
      {school?.motto && <p className="rp-lh-sub">{school.motto}</p>}
      {[school?.address, school?.phone && `Tel: ${school.phone}`].filter(Boolean).length > 0 && (
        <p className="rp-lh-sub">{[school?.address, school?.phone && `Tel: ${school.phone}`].filter(Boolean).join(" | ")}</p>
      )}
      <p className="rp-lh-doc">{docName}</p>
    </div>
    {meta.length > 0 && (
      <div className="rp-lh-meta">
        {meta.map(([k, v]) => <div key={k}><b>{k}:</b> {v}</div>)}
      </div>
    )}
    {school?.governmentLogoUrl && (
      <div className="rp-lh-gov">
        <img src={resolveFileUrl(school.governmentLogoUrl)} alt="" crossOrigin="anonymous" />
      </div>
    )}
  </div>
  </>
);

export default function Reports() {
  const { settings: school, getOfficial, signatory, signatories, getClassTeachers } = useSchoolSettings();
  const { gradingSystem } = useGradingSystem();
  // Institution type (Finance). TTC = the original card; CBE/CBET change headings, cells and hide positions.
  const profile = useInstitutionProfile();
  const legacy = profile.layout === "knec_legacy";
  const hasPoints = scaleHasPoints(gradingSystem);
  const cols = reportColumns(profile, hasPoints);
  const legend = legacy ? "" : scaleLegend(profile, gradingSystem, hasPoints);
  const cellsFor = (score) => reportCells(profile, hasPoints, getGradeForScore(score, gradingSystem));
  const passMark = getPassMark(gradingSystem);
  const dean = getOfficial("dean");
  const principal = getOfficial("principal");
  const [printClass, setPrintClass] = useState("ALL");
  const [assessmentId, setAssessmentId] = useState("");
  const [marks, setMarks] = useState([]);
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  // E-Assessments → "Report Form Subjects": which subjects the report form shows
  // and which of them are optional (shown, but only counted for students who took them).
  const [reportForm, setReportForm] = useState({ configured: false, subjects: [] });
  const [assessments, setAssessments] = useState([]);
  // View: one assessment (one paper), or a whole Main Examination with every paper combined.
  const [view, setView] = useState("assessment");
  const [exams, setExams] = useState([]);
  const [examId, setExamId] = useState("");
  const [combined, setCombined] = useState(null);

  const [tab, setTab] = useState("dashboard");
  const [booting, setBooting] = useState(true);
  const [loadingMarks, setLoadingMarks] = useState(false);
  const [busy, setBusy] = useState("");
  const [toast, setToast] = useState(null);
  // Update 22: earlier results (oldest → newest) for the change columns, most improved and the Print centre.
  const [historyState, setHistory] = useState({ key: "", list: [] });
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selLearner, setSelLearner] = useState(null);

  const reportRefs = useRef({});
  // on-screen report cards (update 21): Savannah sheets scaled to the panel width, 12 at a time
  const cardsRef = useRef(null);
  const cardScale = useA4Scale(cardsRef, 1);
  const [shownCards, setShownCards] = useState(12);
  const meritRef = useRef();

  const notify = (msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  };

  const classOptions = useMemo(() => {
    const set = new Set();
    students.forEach((s) => {
      if (s.studentClass) set.add(s.studentClass);
    });
    return ["ALL", ...Array.from(set)];
  }, [students]);

  /* ================= LOAD ================= */
  useEffect(() => {
    (async () => {
      try {
        const [a, s, sub] = await Promise.all([
          API.get("/assessments"),
          API.get("/students"),
          API.get("/subjects"),
        ]);
        setAssessments(a.data || []);
        setStudents(s.data || []);
        setSubjects(sortSubjectsByCode(sub.data || []));
      } catch {
        notify("Could not load assessments, students or subjects.", "error");
      }
      try {
        const ex = await API.get("/combined-results/exams");
        setExams(ex.data?.exams || []);
      } catch {
        setExams([]); // Examinations module off, or no main examinations yet
      }
      try {
        const src = await API.get("/report-card-source");
        setReportForm({ configured: !!src.data?.configured, subjects: src.data?.subjects || [] });
      } catch {
        setReportForm({ configured: false, subjects: [] });
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  const load = async () => {
    if (!assessmentId) {
      setMarks([]);
      return;
    }
    setLoadingMarks(true);
    try {
      const res = await API.get(`/marks/${assessmentId}`);
      setMarks(res.data || []);
    } catch {
      setMarks([]);
      notify("Could not load marks for this assessment.", "error");
    } finally {
      setLoadingMarks(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assessmentId]);

  /* Main examination, every paper combined (backend applies the official rules). */
  const loadCombined = async () => {
    if (view !== "exam" || !examId) return;
    setLoadingMarks(true);
    try {
      const res = await API.get(`/combined-results/exams/${examId}`);
      setCombined(res.data || null);
    } catch {
      setCombined(null);
      notify("Could not load the combined results for this examination.", "error");
    } finally {
      setLoadingMarks(false);
    }
  };

  useEffect(() => {
    loadCombined();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, examId]);

  const activeCombined = view === "exam" && combined && String(combined.exam?.id) === String(examId) ? combined : null;

  /* ================= MAP ================= */
  const studentMap = useMemo(() => {
    const m = {};
    students.forEach((s) => (m[s.id] = s));
    return m;
  }, [students]);

  /* ================= REPORTS (UNCHANGED LOGIC) ================= */
  const reports = useMemo(() => {
    if (view === "exam") {
      if (!activeCombined) return [];
      const colBy = new Map((activeCombined.columns || []).map((c) => [c.key, c]));
      return (activeCombined.rows || []).map((row) => {
        const subjectBreakdown = row.cells.filter((c) => c.status !== "n/a").map((c) => {
          const col = colBy.get(c.key) || {};
          const has = c.percentage != null && ["sat", "sat_not_counted", "absent"].includes(c.status);
          const score = has ? Number(c.percentage) : 0;
          const g = has && c.status !== "absent" ? getGradeForScore(score, gradingSystem) : null;
          return {
            subject: col.subject,
            code: col.code || "",
            optional: !!col.optional,
            marked: c.status === "sat" || c.status === "sat_not_counted",
            score,
            counted: !!c.counted,
            status: c.status,
            // AB = registered, did not sit (counts as 0) · Pending = not released (not counted) · — = optional not taken / other paper of a split subject
            display: c.status === "absent" ? "AB" : c.status === "pending" ? "Pending" : (c.status === "optional" || c.status === "spare") ? "—" : `${score}%`,
            grade: g ? g.grade : "",
            points: g ? g.label : "",
            result: g ? getOverallResultForScore(score, gradingSystem) : "",
            remark: c.status === "absent" ? "Absent" : c.status === "pending" ? "Not released" : g ? getRemarkForScore(score, gradingSystem) : "",
          };
        });
        const failedCount = subjectBreakdown.filter((x) => x.counted && x.score < passMark).length;
        const avg = Number(row.average);
        return {
          studentId: String(row.student_id),
          student: studentMap[row.student_id] || { id: row.student_id, name: row.name, admissionNo: row.admission_no, studentClass: row.student_class },
          total: row.total,
          possible: row.possible,
          avg,
          subjects: subjectBreakdown,
          grade: getGradeForScore(avg, gradingSystem),
          failedCount,
          result: getOverallResult(avg, failedCount, gradingSystem),
        };
      }).sort((a, b) => b.avg - a.avg);
    }

    const map = {};

    marks.forEach((m) => {
      if (!map[m.studentId]) map[m.studentId] = {};
      map[m.studentId][m.subjectId] = Number(m.score);
    });

    const list = Object.keys(map).map((studentId) => {
      const studentScores = map[studentId];

      let total = 0;
      let count = 0;
      let failedCount = 0; // counted subjects below the pass mark (Grading System "minimum failed subjects" rule)

      // Configured Report Form Subjects replace the full subject list; an optional
      // one counts toward the total, the count and so the average ONLY if this
      // student did it (has a mark) — otherwise it is left out for them alone.
      const listedSubjects = reportForm.configured
        ? sortSubjectsByCode(reportForm.subjects.map((ss) => {
            const full = subjects.find((x) => x.id === ss.id || x.name === ss.name);
            return { ...(full || { id: ss.id, name: ss.name, code: ss.code }), optional: !!ss.optional };
          })) // update 22: by code, like every report
        : subjects;

      const subjectBreakdown = listedSubjects.map((sub) => {
        const marked = studentScores[sub.id] !== undefined;
        const score = marked ? Number(studentScores[sub.id]) : 0;

        if (!sub.optional || marked) {
          total += score;
          count++;
          if (score < getPassMark(gradingSystem)) failedCount++;
        }

        const grade = getGradeForScore(score, gradingSystem);

        return {
          subject: sub.name,
          code: sub.code || "",
          optional: !!sub.optional,
          marked,
          score,
          grade: grade.grade,                      // GRADE  = grade from the Grading System
          points: grade.label,                     // POINTS = band label
          result: getOverallResultForScore(score, gradingSystem), // RESULT = result label
          remark: getRemarkForScore(score, gradingSystem),
        };
      });

      const avg = round2(total / (count || 1));

      return {
        studentId,
        student: studentMap[studentId],
        total,                 // sum of subject marks
        possible: getTotalMarksPossible(gradingSystem, count), // Grading System "Total Marks That Can Be Achieved" (blank → count × 100)
        avg,
        subjects: subjectBreakdown,
        grade: getGradeForScore(avg, gradingSystem),
        failedCount,
        result: getOverallResult(avg, failedCount, gradingSystem),
      };
    });

    // Sorted by performance: positions everywhere follow this order.
    return list.sort((a, b) => b.avg - a.avg);
  }, [marks, subjects, studentMap, gradingSystem, reportForm, view, activeCombined, passMark]);

  /* ================= MERIT LIST ================= */
  // Highest average first (analytics); the printed list is ranked only when the
  // institution shows positions — otherwise it is an alphabetical results list with no Pos column.
  const byAverage = useMemo(() => [...reports].sort((a, b) => b.avg - a.avg), [reports]);
  const meritList = useMemo(() => {
    if (!profile.showPositions) {
      return [...reports]
        .sort((a, b) => String(a.student?.name || "").localeCompare(String(b.student?.name || "")))
        .map((r) => ({ ...r, position: null }));
    }
    return byAverage.map((r, i) => ({ ...r, position: i + 1 }));
  }, [reports, byAverage, profile.showPositions]);
  const meritTitle = profile.showPositions ? "Merit list" : "Results list";

  /* Update 22: the merit list shows every subject with its MARK and GRADE (screen, PDF and CSV alike).
     Subjects in code order, each headed by its code (its name when it has none). */
  const meritSubjects = useMemo(() => {
    const codeOf = new Map();
    meritList.forEach((r) => r.subjects.forEach((x) => { if (x.code && !codeOf.has(x.subject)) codeOf.set(x.subject, x.code); }));
    const names = sortByCode([...new Set(meritList.flatMap((r) => r.subjects.filter((x) => x.status !== "spare").map((x) => x.subject)))],
      { code: (n) => codeOf.get(n), name: (n) => n });
    return { codeOf, names };
  }, [meritList]);
  const meritHead = (n) => (meritSubjects.codeOf.get(n) ? String(meritSubjects.codeOf.get(n)).slice(0, 9) : String(n).split(/\s+/).map((w) => w.slice(0, 3)).join(" ").slice(0, 9));
  // { mark, grade } for one learner and one subject. A paper not sat shows AB / Pending / — and has no grade.
  const meritCell = (r, n) => {
    const x = r.subjects.find((y) => y.subject === n);
    if (!x) return { mark: "—", grade: "" };
    const sat = view === "exam" ? ["sat", "sat_not_counted"].includes(x.status) : x.marked;
    if (!sat) return { mark: view === "exam" ? (x.display || "—") : (x.optional ? "—" : "AB"), grade: "" };
    return { mark: Math.floor(Number(x.score) + 1e-9), grade: (profile.isCbet ? (x.points || x.grade) : (x.grade || x.points)) || "" };
  };

  /* ================= ANALYTICS ================= */
  const analytics = useMemo(() => {
    if (!meritList.length) return {};

    const avg = meritList.reduce((a, b) => a + b.avg, 0) / meritList.length;
    const pass = meritList.filter((s) => s.avg >= passMark).length;

    return {
      avg: round2(avg),
      highest: Math.max(...meritList.map((r) => r.avg)),
      lowest: Math.min(...meritList.map((r) => r.avg)),
      total: meritList.length,
      passRate: Math.round((pass / meritList.length) * 100),
    };
  }, [meritList, passMark]);

  /* Update 22: the latest earlier results for the selection (shared with the Analysis tab's maths). */
  const currentId = view === "exam" ? examId : assessmentId;
  const subjectsById = useMemo(() => new Map((subjects || []).map((x) => [String(x.id), x.name])), [subjects]);
  useEffect(() => {
    let alive = true;
    if (!currentId) return () => { alive = false; };
    Promise.resolve().then(() => { if (alive) setHistoryLoading(true); });
    loadHistory({ view, currentId, assessments, exams, subjectsById })
      .then((h) => { if (alive) setHistory({ key: `${view}:${currentId}`, list: h }); })
      .catch(() => { if (alive) setHistory({ key: `${view}:${currentId}`, list: [] }); })
      .finally(() => { if (alive) setHistoryLoading(false); });
    return () => { alive = false; };
  }, [view, currentId, assessments, exams, subjectsById]);
  // only the history of THIS selection (a stale list from the previous one is ignored while loading)
  const history = historyState.key === `${view}:${currentId}` ? historyState.list : [];
  const prev = history.length ? history[history.length - 1] : null;

  const filteredReports = useMemo(
    () => (printClass === "ALL" ? reports : reports.filter((r) => r.student?.studentClass === printClass)),
    [reports, printClass]
  );

  const assessmentName = view === "exam"
    ? (exams.find((e) => String(e.id) === String(examId))?.name || activeCombined?.exam?.name || "")
    : (assessments.find((a) => String(a.id) === String(assessmentId))?.name || "");
  const selected = view === "exam" ? !!examId : !!assessmentId;
  const classLabel = (c) => (c === "ALL" ? "All classes" : c);
  const today = new Date().toLocaleDateString();

  /* ================= EXPORTS ================= */
  /* Official documents are drawn by the server in the Savannah house style, each with the seal,
     the security features and its own registered verification code (update 17). */
  const examYear = String(school?.academicYear || school?.currentYear || new Date().getFullYear());
  const rankIn = (list, avg) => 1 + list.filter((x) => x.avg > avg).length;
  const signLines = (className) => [
    { title: `${profile.terms.classTeacher || "Class teacher"}'s remarks`, name: getClassTeachers(className).map((t) => t.teacherName || t.name).filter(Boolean).join(", "), text: "" },
    ...(signatories.length ? signatories.slice(0, 2).map((x) => ({ title: x.title || "Approved by", name: [x.name, x.title].filter(Boolean).join(", "), text: "" })) : [{ title: "Approved by", name: "", text: "" }]),
  ];
  const screenSigners = (signatories.length ? signatories.slice(0, 2) : [signatory].filter(Boolean))
    .map((x) => ({ title: x.title || "Approved by", name: x.name, signatureSrc: resolveFileUrl(x.signatureUrl), stampSrc: resolveFileUrl(x.stampUrl) || resolveFileUrl(school?.stampUrl) }));
  const cardFor = (r, kind) => {
    const sameClass = reports.filter((x) => x.student?.studentClass === r.student?.studentClass);
    return {
      title: kind === "TRANSCRIPTS" ? "Transcript" : "Report Form",
      learner: { name: r.student?.name || "", admissionNo: String(r.student?.admissionNo || r.student?.id || ""), className: r.student?.studentClass || "" },
      exam: { name: assessmentName, year: examYear },
      labels: { subject: legacy ? "Subject" : profile.terms.subject, grade: cols.c3, points: profile.pointsHeader || "Points", remark: cols.c5 },
      maxPoints: hasPoints ? maxPointsPerSubject(gradingSystem) : 0,
      subjects: r.subjects.filter((x) => x.status !== "spare").map((x) => {
        const has = view === "exam" ? ["sat", "sat_not_counted"].includes(x.status) : x.marked;
        const g = has ? getGradeForScore(x.score, gradingSystem) : null;
        return {
          name: x.subject, code: x.code || "", score: has ? Number(x.score) : null,
          note: has ? "" : view === "exam" ? (x.display === "—" ? "—" : x.display) : (x.optional ? "—" : "AB"),
          grade: has ? (legacy ? x.grade : cellsFor(x.score).c3) || "" : "",
          points: has && hasPoints && g && g.points != null && g.points !== "" ? Number(g.points) : null,
          remark: has ? (legacy ? x.remark : cellsFor(x.score).c5) || "" : x.remark || "",
          optional: !!x.optional,
        };
      }),
      summary: { mean: Math.floor(Number(r.avg) + 1e-9), grade: (profile.isCbet ? r.grade?.label : r.grade?.grade || r.grade?.label) || "", result: r.result || "", totalMarks: Number(r.total), maxMarks: r.possible || null },
      positions: { classPosition: rankIn(sameClass, r.avg), classRankedCount: sameClass.length, overallPosition: rankIn(reports, r.avg), overallRankedCount: reports.length },
      showPositions: !!profile.showPositions,
      scale: legend || "",
      remarks: signLines(r.student?.studentClass),
    };
  };

  const printAllReports = async (fileLabel = "REPORTS", layout = "card") => {
    if (!filteredReports.length) {
      notify("There are no report cards to print for this selection.", "error");
      return;
    }
    setBusy(layout === "slip" ? "SLIPS" : fileLabel);
    try {
      const what = layout === "slip" ? "result slips" : fileLabel === "TRANSCRIPTS" ? "transcripts" : "report cards";
      const out = await downloadServerPdf("/documents/report-cards", {
        layout, kind: fileLabel === "TRANSCRIPTS" ? "transcript" : "report",
        filename: `${printClass === "ALL" ? "All classes" : printClass} - ${what}`,
        cards: filteredReports.map((r) => ({ studentId: Number(r.studentId) || null, card: cardFor(r, fileLabel) })),
      }, `${printClass === "ALL" ? "ALL_STUDENT" : printClass}_${fileLabel}.pdf`);
      if (out.ok) notify(`${filteredReports.length} ${what} saved as PDF, each with its own verification code.`);
      else notify(out.message, "error");
    } finally {
      setBusy("");
    }
  };

  const printAllTranscripts = () => printAllReports("TRANSCRIPTS");
  const printResultSlips = () => printAllReports("REPORTS", "slip");

  const printMeritList = async () => {
    if (!meritList.length) {
      notify(`There is no ${meritTitle.toLowerCase()} for this assessment yet.`, "error");
      return;
    }
    setBusy("MERIT");
    try {
      // Update 22: subject columns in code order, each headed by its code; every cell is "mark (grade)", e.g. "72 (B+)".
      const { codeOf } = meritSubjects;
      const subjectNames = meritSubjects.names.slice(0, 16);
      const columns = [
        ...(profile.showPositions ? [{ key: "pos", header: "Pos", align: "center" }] : []),
        { key: "name", header: "Name" }, { key: "cls", header: "Class" },
        ...subjectNames.map((n, i) => ({ key: `s${i}`, header: meritHead(n), align: "center" })),
        { key: "total", header: "Total", align: "center" }, { key: "avg", header: "Mean", align: "center" },
        { key: "grade", header: cols.c3, align: "center" }, { key: "result", header: "Result" },
      ];
      const rows = meritList.map((r) => {
        const o = { pos: r.position, name: r.student?.name || "", cls: r.student?.studentClass || "—", total: Math.floor(Number(r.total) + 1e-9), avg: fmt2(r.avg), grade: (profile.isCbet ? r.grade?.label : r.grade?.grade || r.grade?.label) || "—", result: r.result || "" };
        subjectNames.forEach((n, i) => { const c = meritCell(r, n); o[`s${i}`] = c.grade ? `${c.mark} (${c.grade})` : c.mark; });
        return o;
      });
      const out = await renderDocument({
        type: "list", title: meritTitle, examinationName: assessmentName, academicYear: examYear,
        subtitle: `${meritList.length} ${profile.terms.learners.toLowerCase()}${profile.showPositions ? ", ranked by average (ties share a position)" : ", alphabetical"} · each subject shows the mark and (the grade)`,
        landscape: true,
        ref: `merit:${view}:${view === "exam" ? examId : assessmentId}`,
        lines: [["Candidates", String(meritList.length)], ["Mean", `${fmt2(analytics.avg)}%`], ["Pass rate", `${analytics.passRate}%`]],
        sections: [
          { stats: [{ label: profile.terms.learners, value: String(analytics.total) }, { label: "Mean", value: `${fmt2(analytics.avg)}%` }, { label: "Highest", value: `${fmt2(analytics.highest)}%` }, { label: "Lowest", value: `${fmt2(analytics.lowest)}%` }, { label: "Pass rate", value: `${analytics.passRate}%` }] },
          ...(profile.showPositions ? [{ heading: "Top three", podium: meritList.slice(0, 3).map((r) => ({ name: r.student?.name || "", value: `${fmt2(r.avg)}%`, sub: r.student?.studentClass || "" })) }] : []),
          ...(subjectNames.some((n) => codeOf.get(n)) ? [{ heading: "Subject key", text: subjectNames.filter((n) => codeOf.get(n)).map((n) => `${codeOf.get(n)} = ${n}`).join("   ·   ") }] : []),
          { heading: meritTitle, columns, rows, signatures: ["Prepared by: Assessment Officer", ...(signatories.length ? signatories.slice(0, 2).map((x) => `Approved by: ${x.title || "Official"}`) : ["Approved by"])] },
        ],
        filename: profile.showPositions ? "MERIT" : "RESULTS-LIST",
      });
      if (!out.ok) notify(out.message, "error");
    } finally {
      setBusy("");
    }
  };

  const downloadTranscript = async (r) => {
    setBusy(`T-${r.studentId}`);
    try {
      const out = await downloadServerPdf("/documents/report-cards", { kind: "transcript", filename: `${r.student?.name || "student"} - Transcript`, cards: [{ studentId: Number(r.studentId) || null, card: cardFor(r, "TRANSCRIPTS") }] }, `${r.student?.name || "student"}_TRANSCRIPT.pdf`);
      if (!out.ok) notify(out.message, "error");
    } finally {
      setBusy("");
    }
  };

  // Update 22: one learner's report card (from the Learners tab).
  const downloadCard = async (r) => {
    setBusy(`C-${r.studentId}`);
    try {
      const out = await downloadServerPdf("/documents/report-cards", { kind: "report", filename: `${r.student?.name || "student"} - Report card`, cards: [{ studentId: Number(r.studentId) || null, card: cardFor(r, "REPORTS") }] }, `${r.student?.name || "student"}_REPORT.pdf`);
      if (!out.ok) notify(out.message, "error");
    } finally { setBusy(""); }
  };

  // Update 22: what every Print centre / Learners report needs to describe the selection.
  const printCtx = {
    passMark, gradingSystem, prev, title: assessmentName, year: examYear, terms: profile.terms,
    showPositions: !!profile.showPositions, gradeHeader: cols.c3, refBase: `${view}:${currentId || ""}`,
    signatories: signatories.length ? signatories.slice(0, 2).map((x) => `Approved by: ${x.title || "Official"}`) : ["Approved by: Principal"],
  };

  const exportMeritCsv = async () => {
    try {
      await downloadCsv({
        title: meritTitle,
        subtitle: `${assessmentName} · ${meritList.length} ${profile.terms.learners.toLowerCase()}`,
        head: [...(profile.showPositions ? ["Position"] : []), "Name", "Class",
          ...meritSubjects.names.flatMap((n) => { const h = meritSubjects.codeOf.get(n) ? `${meritSubjects.codeOf.get(n)} ${n}` : n; return [`${h} mark`, `${h} grade`]; }),
          "Average", cols.c3 || "Grade", "Result"],
        body: meritList.map((r) => [...(profile.showPositions ? [r.position] : []), r.student?.name || "", r.student?.studentClass || "",
          ...meritSubjects.names.flatMap((n) => { const c = meritCell(r, n); return [c.mark, c.grade]; }),
          fmt2(r.avg), (profile.isCbet ? r.grade?.label : r.grade?.grade || r.grade?.label) || "", r.result]),
        filename: profile.showPositions ? "merit-list" : "results-list",
      });
    } catch {
      notify("The CSV could not be generated.", "error");
    }
  };

  /* ================= UI ================= */

  const noAssessment = (
    <EmptyState
      Icon={ClipboardList}
      title={view === "exam" ? "Choose a main examination" : "Choose an assessment"}
      hint={view === "exam"
        ? "Pick a main examination at the top of the page to see every paper combined: results, the merit list and report cards."
        : "Pick an assessment at the top of the page to see results, the merit list and report cards."}
    />
  );

  const noMarks = (
    <EmptyState
      Icon={ClipboardList}
      title="No marks yet"
      hint={view === "exam" ? "No marks have been released for any paper of this examination yet." : "No marks have been entered for this assessment."}
    />
  );

  const classSelect = (
    <div className="dc-field">
      <label className="dc-field-label" htmlFor="rp-class">Class</label>
      <select id="rp-class" className="dc-select" value={printClass} onChange={(e) => setPrintClass(e.target.value)}>
        {classOptions.map((cls) => (
          <option key={cls} value={cls}>{classLabel(cls)}</option>
        ))}
      </select>
    </div>
  );

  const hasData = selected && !loadingMarks && reports.length > 0;

  return (
    <Screen>
      <style>{RP_CSS}</style>
      <Toast toast={toast} />

      <PageHeader
        title="Results and reports"
        desc={`${school?.shortName ? `${school.shortName} · ` : ""}Examination results, merit lists and report cards.`}
        Icon={FileSpreadsheet}
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <select className="dc-select" aria-label="View" value={view} onChange={(e) => setView(e.target.value)} style={{ width: 210 }}>
              <option value="assessment">Single assessment</option>
              <option value="exam">Main exam (combined)</option>
            </select>
            {view === "exam" ? (
              <select
                className="dc-select"
                aria-label="Main examination"
                value={examId}
                onChange={(e) => setExamId(e.target.value)}
                disabled={booting}
                style={{ width: 320 }}
              >
                <option value="">{booting ? "Loading examinations…" : exams.length ? "Select main examination" : "No main examinations yet"}</option>
                {exams.map((e) => (
                  <option key={e.id} value={e.id}>
                    {examHeading({ examName: e.name, term: e.term, academic_year: e.academic_year }).replace(/ — /g, " · ")}
                  </option>
                ))}
              </select>
            ) : (
              <select
                className="dc-select"
                aria-label="Assessment"
                value={assessmentId}
                onChange={(e) => setAssessmentId(e.target.value)}
                disabled={booting}
                style={{ width: 260 }}
              >
                <option value="">{booting ? "Loading assessments…" : "Select assessment"}</option>
                {assessments.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            )}
          </div>
        }
      />

      <Tabs
        tabs={TABS.map((t) => ({ ...t, label: t.key === "merit" ? meritTitle : t.label, count: t.key === "reports" && reports.length ? filteredReports.length : undefined }))}
        value={tab}
        onChange={setTab}
      />

      {/* ================= OVERVIEW ================= */}
      {view === "exam" && activeCombined && !loadingMarks && (
        <div className="dc-inline" data-tone="info" style={{ marginTop: 0, marginBottom: 20 }}>
          <Info size={15} style={{ color: "var(--info)", flexShrink: 0 }} />
          <span className="dc-inline-text">
            {activeCombined.released_papers} of {activeCombined.papers} papers released and combined. Each paper counts as its percentage;
            AB means registered but did not sit (counts as 0); papers not released yet are left out.
            {activeCombined.pending_students > 0 ? ` ${activeCombined.pending_students} student(s) have no released marks yet and are not ranked.` : ""}
          </span>
        </div>
      )}

      {tab === "dashboard" && (
        !selected ? <Panel title="Overview" Icon={BarChart3}>{noAssessment}</Panel>
          : loadingMarks ? <Panel title="Overview" Icon={BarChart3}><p className="dc-muted" style={{ margin: 0 }}>Loading marks…</p></Panel>
          : !hasData ? <Panel title="Overview" Icon={BarChart3}>{noMarks}</Panel> : (
            <>
              <ResultsOverview
                rows={reports}
                passMark={passMark}
                gradingSystem={gradingSystem}
                prev={prev}
                history={history}
                historyLoading={historyLoading}
                showPositions={!!profile.showPositions}
                terms={profile.terms}
                title={assessmentName}
                onOpenLearner={(id) => { setSelLearner(id); setTab("learners"); }}
              />
              <div className="rp-quickprint">
                <span><Printer size={15} /> Report cards, result slips, transcripts, the {meritTitle.toLowerCase()} and ten analysis reports are in the Print centre.</span>
                <Button size="sm" variant="primary" Icon={Printer} onClick={() => setTab("print")}>Open Print centre</Button>
              </div>
            </>
          )
      )}

      {/* ================= LEARNERS (update 22) ================= */}
      {tab === "learners" && (
        !selected ? noAssessment : loadingMarks ? <p className="dc-muted">Loading marks…</p> : !reports.length ? noMarks : (
          <LearnerAnalysis
            rows={reports}
            passMark={passMark}
            gradingSystem={gradingSystem}
            prev={prev}
            showPositions={!!profile.showPositions}
            terms={profile.terms}
            ctxBase={printCtx}
            selectedId={selLearner}
            onSelect={setSelLearner}
            notify={notify}
            onReportCard={(id) => { const r = reports.find((x) => String(x.studentId) === String(id)); if (r) downloadCard(r); }}
          />
        )
      )}

      {/* ================= PRINT CENTRE (update 22) ================= */}
      {tab === "print" && (
        !selected ? noAssessment : loadingMarks ? <p className="dc-muted">Loading marks…</p> : !reports.length ? noMarks : (
          <PrintCentre
            rows={reports}
            printClass={printClass}
            setPrintClass={setPrintClass}
            classOptions={classOptions}
            classLabel={classLabel}
            ctxBase={printCtx}
            prev={prev}
            historyLoading={historyLoading}
            busy={busy}
            setBusy={setBusy}
            notify={notify}
            meritTitle={meritTitle}
            onMerit={printMeritList}
            onSlips={printResultSlips}
            onTranscripts={printAllTranscripts}
            onCards={() => printAllReports()}
            onViewCards={() => setTab("reports")}
          />
        )
      )}

      {/* ================= ANALYSIS ================= */}
      {tab === "analysis" && (
        !selected ? noAssessment : loadingMarks ? <p className="dc-muted">Loading marks…</p> : !reports.length ? noMarks : (
          <ExamAnalysis
            rows={reports}
            view={view}
            currentId={view === "exam" ? examId : assessmentId}
            title={assessmentName}
            passMark={passMark}
            gradingSystem={gradingSystem}
            assessments={assessments}
            exams={exams}
            subjects={subjects}
            school={school}
            LetterHead={LetterHead}
            notify={notify}
          />
        )
      )}

      {/* ================= MERIT ================= */}
      {tab === "merit" && (
        <Panel
          title={meritTitle}
          Icon={Trophy}
          desc={profile.showPositions
            ? (assessmentName ? `${assessmentName} · ${meritList.length} student(s), ranked by average.` : "Ranked by average score.")
            : `${assessmentName ? `${assessmentName} · ` : ""}${meritList.length} ${profile.terms.learners.toLowerCase()} in alphabetical order. ${profile.terms.learners} are not ranked.`}
          actions={hasData && (
            <>
              <Button size="sm" Icon={Download} onClick={exportMeritCsv}>CSV</Button>
              <Button size="sm" variant="primary" Icon={FileText} onClick={printMeritList} loading={busy === "MERIT"} disabled={!!busy}>Download PDF</Button>
            </>
          )}
        >
          {!selected ? noAssessment : loadingMarks ? <p className="dc-muted">Loading marks…</p> : !hasData ? noMarks : (
            <div className="rp-sheet" ref={meritRef} data-no-export>
              <LetterHead
                school={school}
                docName={`${meritTitle}${assessmentName ? ` — ${assessmentName}` : ""}`}
                meta={[["Date of issue", today]]}
              />
              {meritSubjects.names.some((n) => meritSubjects.codeOf.get(n)) && (
                <p className="rp-merit-key"><b>Subjects:</b> {meritSubjects.names.filter((n) => meritSubjects.codeOf.get(n)).map((n) => `${meritSubjects.codeOf.get(n)} ${n}`).join(" · ")}. Each subject shows the mark and, below it, the grade.</p>
              )}
              <div className="rp-merit-wrap">
                <table className="rp-doc-table rp-merit-table">
                  <thead>
                    <tr>
                      {profile.showPositions && <th className="rp-c" style={{ width: 44 }}>Pos</th>}
                      <th>Name</th>
                      <th>Class</th>
                      {meritSubjects.names.map((n) => <th key={n} className="rp-c" title={n}>{meritHead(n)}</th>)}
                      <th className="rp-c">Average</th>
                      <th className="rp-c">{cols.c3 || "Grade"}</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {meritList.map((r) => (
                      <tr key={r.studentId}>
                        {profile.showPositions && <td className="rp-c">{r.position}</td>}
                        <td>{r.student?.name}</td>
                        <td>{r.student?.studentClass || "—"}</td>
                        {meritSubjects.names.map((n) => {
                          const c = meritCell(r, n);
                          return <td key={n} className="rp-c rp-mg"><b>{c.mark}</b>{c.grade ? <small>{c.grade}</small> : null}</td>;
                        })}
                        <td className="rp-c">{fmt2(r.avg)}</td>
                        <td className="rp-c">{(profile.isCbet ? r.grade?.label : r.grade?.grade || r.grade?.label) || "—"}</td>
                        <td>{r.result}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rp-signs">
                <div className="rp-sign">
                  <p>Prepared by</p>
                  <div className="rp-sign-line" />
                  <small>Assessment Officer</small>
                </div>
                {/* One "Approved by" line per official flagged as a signatory
                    in School Settings (in their configured order); falls back
                    to a single generic line if none are set. */}
                {signatories.length > 0 ? (
                  signatories.map((s) => (
                    <div className="rp-sign" key={s.id}>
                      <p>Approved by</p>
                      <div className="rp-sign-line" />
                      <small>{s.title}</small>
                    </div>
                  ))
                ) : (
                  <div className="rp-sign">
                    <p>Approved by</p>
                    <div className="rp-sign-line" />
                    <small>{principal?.title || "Chief Principal"}</small>
                  </div>
                )}
              </div>

              {(() => {
                // Stamp uploaded for a signatory in School Settings (dean,
                // principal, then first configured signatory); a plain
                // placeholder is shown until one is uploaded.
                const meritStampSrc = resolveFileUrl(dean?.stampUrl || principal?.stampUrl || signatory?.stampUrl);
                return meritStampSrc ? (
                  <img src={meritStampSrc} alt="Official stamp" className="rp-stamp-img" />
                ) : (
                  <div style={{ display: "flex", justifyContent: "center", marginTop: 20 }}><Seal size={110} name={school?.schoolName || ""} initials={initialsOf(school?.schoolName || "D")} logoSrc={school?.logoUrl ? resolveFileUrl(school.logoUrl) : null} id="rp-merit" /></div>
                );
              })()}

              <p className="rp-security" style={{ marginTop: 24 }}>
                This document is system-generated and valid only when verified by the {school?.shortName || school?.schoolName || "school"} Examination Office.
              </p>
              <div className="rp-beads-b"><BeadStrip height={10} id="rp-merit-b" /></div>
            </div>
          )}
        </Panel>
      )}

      {/* ================= REPORT CARDS ================= */}
      {tab === "reports" && (
        <>
          <Panel
            title="Report cards"
            Icon={FileText}
            desc={assessmentName ? `${assessmentName}. Download one transcript or print every card for a class.` : "One card per student, in merit order."}
            style={{ marginBottom: 20 }}
          >
            <div className="rp-toolbar">
              {classSelect}
              <Button variant="primary" Icon={Printer} onClick={() => printAllReports()} loading={busy === "REPORTS"} disabled={!hasData || !!busy}>
                Print {printClass === "ALL" ? "all classes" : printClass}
              </Button>
              <Button Icon={FileText} onClick={printAllTranscripts} loading={busy === "TRANSCRIPTS"} disabled={!hasData || !!busy}>
                Save as transcripts
              </Button>
              {hasData && <span className="dc-muted" style={{ fontSize: 13, paddingBottom: 9 }}>{filteredReports.length} card(s)</span>}
            </div>
          </Panel>

          {!selected ? <Panel>{noAssessment}</Panel> : loadingMarks ? <Panel><p className="dc-muted" style={{ margin: 0 }}>Loading marks…</p></Panel> : !hasData ? <Panel>{noMarks}</Panel> : filteredReports.length === 0 ? (
            <Panel><EmptyState Icon={UserRound} title="No students in this class" hint="Choose another class or all classes." /></Panel>
          ) : (
            <div className="rp-cards" ref={cardsRef}>
              {filteredReports.slice(0, shownCards).map((r, index) => (
                <div key={r.studentId}>
                  <div className="rp-card-bar">
                    <span className="rp-card-bar-title">
                      {r.student?.name || "Unknown student"}
                      <span className="dc-muted" style={{ fontWeight: 400 }}> · {r.student?.studentClass || "—"}{profile.showPositions ? ` · position ${index + 1}` : ""}</span>
                    </span>
                    <Button size="sm" Icon={Download} onClick={() => downloadTranscript(r)} loading={busy === `T-${r.studentId}`} disabled={!!busy}>
                      Download transcript
                    </Button>
                  </div>

                  {/* Update 21: the Savannah report form — the same card the PDF is drawn from (cardFor). */}
                  <div className="rp-sv" data-no-export ref={(el) => (reportRefs.current[r.studentId] = el)}>
                    <ScaledA4 scale={cardScale}>
                      <SavannahCard
                        id={`rc${r.studentId}`}
                        card={cardFor(r, "REPORTS")}
                        school={school || {}}
                        logoSrc={resolveFileUrl(school?.logoUrl)}
                        photoSrc={resolveFileUrl(r.student?.photoUrl)}
                        signers={screenSigners}
                      />
                    </ScaledA4>
                  </div>
                </div>
              ))}
              {filteredReports.length > shownCards && (
                <div style={{ display: "flex", justifyContent: "center", gap: 10, alignItems: "center" }}>
                  <span className="dc-muted" style={{ fontSize: 13 }}>Showing {shownCards} of {filteredReports.length}</span>
                  <Button onClick={() => setShownCards((n) => n + 12)}>Show 12 more</Button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </Screen>
  );
}
