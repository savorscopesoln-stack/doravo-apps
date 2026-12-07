import React, { useEffect, useMemo, useRef, useState } from "react";
import { sortByCode, sortSubjectsByCode } from "../../utils/subjectOrder";
import API, { resolveFileUrl, isReportLinkPath } from "../../api";
import { confirmOfficialDownload } from "../../utils/officialDownload";
import { SavannahCard } from "../../components/savannah/SavannahKit";
import { downloadServerPdf } from "../../utils/serverPdf";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { useTheme } from "../../context/ThemeContext";
import ThemeToggle from "../../components/ThemeToggle";
import { Screen, PageHeader, Panel, Button, EmptyState } from "../../components/dashboard/DashboardKit";
import { FileText, Download, AlertTriangle, RefreshCw, Camera, FileX2 } from "lucide-react";
import useSchoolSettings from "../../hooks/useSchoolSettings";
import useReportTheme from "../../hooks/useReportTheme";
import useGradingSystem from "../../hooks/useGradingSystem";
import { getGradeForScore, getOverallResult, countFailedSubjects, getRemarkForScore, getTotalMarksPossible, scaleHasPoints, maxPointsPerSubject } from "../../utils/grading";
import useInstitutionProfile from "../../hooks/useInstitutionProfile";
import { floorMark } from "../../utils/cbetMarks";
import { reportColumns, reportCells, scaleLegend, CBE_CATALOG } from "../../utils/institutionProfile";
import { buildGeneralRemarks } from "../../utils/generalRemarks";

/* ================= GRADING =================
   Sourced from Admin → E-Assessments → Grading System (see
   hooks/useGradingSystem.js) instead of this page's own hard-coded
   CBC-style scale — keeps subject/overall grades in sync with
   reports.jsx and TeacherReports.jsx. getOverallResult used to run
   off a raw summed-total scale (out of ~1700) that assumed a fixed
   subject count and didn't match how `total` is actually computed
   below (a sum of percentages, not out-of-1700 marks); it now uses
   the same average-based overall bands as everywhere else. */

/* ================= A4 SIZING CONSTANTS =================
   Fixed 96dpi reference pixels for 210mm × 297mm, used only
   to compute the on-screen display scale. The actual DOM node
   captured for print/PDF always renders at true 210mm/297mm —
   scaling here is a pure visual transform, reset to 1 whenever
   printing or exporting so output stays physically accurate. */
const A4_WIDTH_PX = 794;
const A4_HEIGHT_PX = 1123;

/* ================= GLOBAL / PRINT STYLES =================
   Inline style objects can't express @page, @media print, or
   @font-face keyframes — those are injected once here.

   Also injects the app's shared design tokens (--bg, --card,
   --text, --primary, etc. — same values as Dashboard.jsx and
   Login.jsx) so the SCREEN CHROME around the report follows
   the app's light/dark theme.

   The printed A4 sheet itself ("sr-sheet") intentionally does
   NOT use these tokens — it's an official document that gets
   printed and exported to PDF, so its palette follows the
   school's chosen Report Theme (School Settings → Report Theme)
   instead of the viewer's light/dark preference; see
   useReportTheme()/getStyles() below. Nothing in this block
   touches data or computation logic. */
function useReportGlobalStyles() {
  useEffect(() => {
    const linkId = "sr-font-link";
    if (!document.getElementById(linkId)) {
      const link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";
      link.href =
        "https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700;800&family=Inter:wght@400;500;600;700;800&display=swap";
      document.head.appendChild(link);
    }
    const styleId = "sr-print-rules";
    if (!document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;
      style.textContent = `
        /* Force background colours to actually print */
        .sr-sheet, .sr-sheet * {
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          color-adjust: exact !important;
        }

        @media (max-width: 860px) {
          .sr-stage { justify-content: flex-start !important; }
          .sr-scroll-hint { display: block !important; }
        }


        @page { size: A4; margin: 0; }

        @media print {
          html, body { background: #ffffff !important; }
          .sr-page-chrome { background: #ffffff !important; padding: 0 !important; }
          .no-print { display: none !important; }

          /* (Historic: the old screen-capture PDF export) captures live screen DOM, not
             print media, so @media print above doesn't hide
             .no-print elements (e.g. the screen-only chart) on its
             own — this class is toggled on the sheet only while
             exporting to get the same effect for the PDF. */
          .sr-exporting .no-print { display: none !important; }
          .sr-stage { padding: 0 !important; overflow: visible !important; display: block !important; }
          .sr-scale-box { width: 210mm !important; height: 297mm !important; }
          .sr-sheet {
            transform: none !important;
            position: static !important;
            box-shadow: none !important;
            margin: 0 !important;
            width: 210mm !important;
            height: 297mm !important;
            overflow: hidden !important;
            page-break-after: avoid;
            page-break-inside: avoid;
          }

          /* Exactly ONE printed page: only the report sheet prints (the
             portal's navigation, header and notices are hidden), pinned to
             the top-left of a single A4 page. */
          html, body {
            height: 297mm !important;
            min-height: 0 !important;
            overflow: hidden !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          body * { visibility: hidden !important; }
          .sr-sheet, .sr-sheet * { visibility: visible !important; }
          .sr-sheet {
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            border: 0 !important;
            border-radius: 0 !important;
          }
        }
      `;
      document.head.appendChild(style);
    }
  }, []);
}

/* ================= ICONS =================
   Thin single-stroke set, one family. */
const Icon = ({ children, size = 16, style }) => (
  <svg
    width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
    style={{ display: "block", flexShrink: 0, ...style }}
  >
    {children}
  </svg>
);

/* ================= SUB-COMPONENTS =================
   These are defined at module scope (outside StudentReport), so they
   have no access to the component's local `styles` variable — it has
   to be passed in explicitly as a prop from every call site. */

const BADGE_COLORS = [
  { bg: "#dcfce7", color: "#14532d" }, // top band
  { bg: "#dbeafe", color: "#1e3a8a" },
  { bg: "#fef9c3", color: "#713f12" },
  { bg: "#ffedd5", color: "#7c2d12" },
  { bg: "#fee2e2", color: "#7f1d1d" },
  { bg: "#f1f5f9", color: "#64748b" }, // lowest band
];

// Colors cycle by the band's rank (best → worst) rather than being
// tied to specific score numbers, so this stays sensible no matter
// how an admin configures the bands. Text comes straight from the
// configured band's label.
// Round to 1 decimal place, dropping trailing float noise (e.g. 74.3000001).
const round2 = (n) => Math.floor(Number(n) + 1e-9);

const getScoreBadgeStyle = (score, gradingSystem) => {
  const bands = gradingSystem?.gradeBands?.length ? gradingSystem.gradeBands : [];
  const sorted = [...bands].sort((a, b) => b.minScore - a.minScore);
  const n = Number(score) || 0;
  let idx = sorted.findIndex((b) => n >= Number(b.minScore));
  if (idx === -1) idx = sorted.length - 1;
  const colors = BADGE_COLORS[Math.min(idx, BADGE_COLORS.length - 1)] || BADGE_COLORS[BADGE_COLORS.length - 1];
  return { ...colors, text: sorted[idx]?.label || "—" };
};

/* ================= MAIN COMPONENT ================= */
/* The download page / report link tells us (in the "downloads" answer it saves with the session) whether the
   school still requires a passport photo. Anything unreadable means "required" — the safe default. */
const readPhotoRequirement = () => {
  try { return JSON.parse(sessionStorage.getItem("report_link_downloads") || "{}").requirePhoto; } catch { return true; }
};

export default function StudentReport() {
  useReportGlobalStyles();
  useTheme();
  const { settings: school, getOfficial, signatory, signatories } = useSchoolSettings();
  const { gradingSystem } = useGradingSystem();
  // Institution type (Finance): TTC keeps this report exactly as it was (layout "knec_legacy");
  // CBE schools get levels + points and no positions, TVET (CBET) gets competence ratings.
  const profile = useInstitutionProfile();
  const T = profile.terms;
  const legacy = profile.layout === "knec_legacy";
  const hasPoints = scaleHasPoints(gradingSystem);
  const dean = getOfficial("dean");
  const principal = getOfficial("principal");

  // On a report link (/r/…) the student is the one named by that link's own session
  // (see pages/ReportLink.jsx); everywhere else it is the logged-in student.
  const user = JSON.parse(
    (isReportLinkPath(window.location.pathname) && sessionStorage.getItem("report_link_user")) ||
    localStorage.getItem("user") || "{}"
  );
  const admissionNo = user.admissionNo || user.id;

  const [marks, setMarks] = useState([]);
  const [subjects, setSubjects] = useState([]);
  // What the admin picked under E-Assessments → "Report card marks":
  // { mode: "none" | "assessment" | "exam", name, subjects: [{id,name,code}] }
  const [source, setSource] = useState({ mode: "none", name: null, subjects: [] });
  const [students, setStudents] = useState([]);
  const [positions, setPositions] = useState({ classPosition: null, overallPosition: null });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const reportRef = useRef();

  /* ================= LOAD =================
     Same three existing endpoints as before. The only change is a
     real error state: a failed request used to leave the page stuck
     showing zeroed-out data with no explanation — now it shows a
     dedicated "Unable to load" screen with a retry action instead of
     a raw Axios error or a silently broken report. */
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setLoadError(false);
      try {
        const rankingStudentId = user.id || admissionNo;
        const [m, s, st, src, rank] = await Promise.all([
          API.get("/student/marks", { params: { studentId: admissionNo, reportCard: 1 } }),
          API.get("/subjects"),
          API.get("/students"),
          API.get("/report-card-source", { params: { studentId: admissionNo } }),
          API.get("/student/positions", { params: { studentId: rankingStudentId } }),
        ]);
        if (cancelled) return;
        setSource(src.data || { mode: "none", name: null, subjects: [] });
        setMarks(m.data || []);
        setSubjects(s.data || []);
        setStudents(st.data || []);
        setPositions({
          classPosition: rank.data?.classPosition ?? null,
          overallPosition: rank.data?.overallPosition ?? null,
        });
      } catch (err) {
        console.error("STUDENT REPORT LOAD ERROR:", err);
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [admissionNo, reloadToken]);

  const retry = () => setReloadToken((n) => n + 1);

  /* CBE: core competencies + values for the latest rated term; TVET: theory / practical per unit.
     Loaded separately so a missing table never blocks the report card. */
  const [competencies, setCompetencies] = useState(null);
  const [cbetUnits, setCbetUnits] = useState(null);
  useEffect(() => {
    let off = false;
    setCompetencies(null); setCbetUnits(null);
    if (profile.competencies) {
      API.get("/student/competencies", { params: { studentId: admissionNo } })
        .then((r) => { if (!off) setCompetencies(r.data || null); }).catch(() => {});
    }
    if (profile.cbetComponents) {
      API.get("/student/cbet-units", { params: { studentId: admissionNo } })
        .then((r) => { if (!off) setCbetUnits(r.data || null); }).catch(() => {});
    }
    return () => { off = true; };
  }, [admissionNo, reloadToken, profile.competencies, profile.cbetComponents]);
  const ratedItems = useMemo(() => {
    if (!competencies?.ratings || !Object.keys(competencies.ratings).length) return null;
    const cat = competencies.catalog || CBE_CATALOG;
    // The server sends {code, label}; the bundled catalogue is [code, label]. Accept both.
    const item = (x) => { const [code, label] = Array.isArray(x) ? x : [x.code, x.label]; return { code, label, level: competencies.ratings[code] || null }; };
    return {
      competencies: (cat.competencies || []).map(item),
      values: (cat.values || []).map(item),
      // PCIs only when the school rates them (Curriculum setup); listed only if at least one is rated.
      pcis: (cat.pcis || []).map(item).filter((x, _i, all) => all.some((y) => y.level)),
    };
  }, [competencies]);
  const compNotes = competencies?.notes || {};
  const showCbet = !!(cbetUnits?.units?.length);

  /* ================= SCREEN SCALE =================
     Displays the A4 sheet at ~95% of the viewport on screen.
     Purely visual (CSS transform on a wrapper); the captured
     node keeps its true 210mm × 297mm layout box, and is reset
     to scale(1) during export so the PDF is never distorted. */
  const [screenScale, setScreenScale] = useState(1);
  const [isExporting, setIsExporting] = useState(false);
  const [photoNotice, setPhotoNotice] = useState(false);
  const [downloadNote, setDownloadNote] = useState(""); // update 8: "confirm it's you" / offline message

  useEffect(() => {
    const computeScale = () => {
      const chromeAllowance = 130; // top bar + hint + page padding, roughly
      const availW = window.innerWidth * 0.95;
      const availH = (window.innerHeight - chromeAllowance) * 0.95;
      const next = Math.min(availW / A4_WIDTH_PX, availH / A4_HEIGHT_PX, 1.15);
      setScreenScale(Math.max(next, 0.28));
    };
    computeScale();
    window.addEventListener("resize", computeScale);
    return () => window.removeEventListener("resize", computeScale);
  }, []);

  const effectiveScale = isExporting ? 1 : screenScale;

  /* ================= STUDENT (unchanged lookup) ================= */
  const student = useMemo(() => {
    return students.find((s) => s.id === admissionNo) || {};
  }, [students, admissionNo]);

  const studentClass = student?.class || student?.className || student?.studentClass || "Not assigned";
  const yearOfStudy = Number(student?.yearOfStudy || 0);
  // Student's profile photo (from the Students list, or the logged-in / report-link session).
  const studentPhotoSrc = resolveFileUrl(student?.photoUrl || user.photoUrl);
  // The school can switch the passport-photo requirement OFF (Report Download Link → "Require passport photo").
  // Only the link pages are told so; the normal portal keeps requiring it.
  const photoRequired = !(isReportLinkPath(window.location.pathname) && readPhotoRequirement() === false);
  const photoMissing = photoRequired && !studentPhotoSrc;
  // Tells the server a report form was really downloaded / printed, for the school's download history.
  const recordDownload = (method) => {
    if (!isReportLinkPath(window.location.pathname)) return;
    const source = /^\/report-download/.test(window.location.pathname) ? "download-page" : "report-link";
    API.post("/report-access/log", { method, source }).catch(() => { /* history is best-effort */ });
  };

  // The Class Teacher / Lecturer assigned to this student's class in
  // School Settings (see useSchoolSettings.getClassTeacher) — printed
  // in the "Class Teacher / Lecturer's Remarks" box below in place of
  // a blank hand-signed line when one has been assigned.
  // Every Class Teacher / Lecturer assigned to this class (main +
  // any assistants), so the report can print one remarks box per
  // teacher instead of only the single top-ranked one.

  // Report Theme (School Settings → Report Theme) — resolves the full
  // color palette { primary, onPrimary, zebra, rule } for whatever key
  // is saved on SchoolSettings.reportTheme (falls back to the same
  // "slate" default the backend PDF engine uses). This is what makes
  // the report card's header band, section labels, table header and
  // zebra rows follow the school's chosen theme instead of a fixed
  // maroon regardless of what's picked.
  const reportTheme = useReportTheme(school?.reportTheme);
  const styles = useMemo(() => getStyles(reportTheme), [reportTheme.key]);

  /* ================= REPORT SUBJECTS (School Settings → Subjects
     shown on report cards) =================
     An admin can restrict which subjects appear on the report card
     via school.reportSubjects (an array of subject ids). Empty/unset
     means "show everything" — unchanged behaviour for schools that
     never touch the setting. Filtering here (once) keeps the table,
     chart, average, highest/lowest and position calc all consistent
     with what the admin picked, instead of showing a full-subject
     average next to a partial-subject table. */
  // Nothing picked under "Report card marks" -> the report card stays blank.
  const reportBlank = source.mode === "none";
  const visibleSubjects = useMemo(() => {
    if (source.mode === "none") return [];
    // An assessment shows only its own subject; an exam shows every subject
    // scheduled in it (CRNM where that paper has no mark yet). The picked
    // source decides the subjects — not the School Settings subject filter.
    return sortSubjectsByCode((source.subjects || []).map((ss) => {
      const full = subjects.find((x) => (ss.id != null && x.id === ss.id) || x.name === ss.name);
      // `optional` comes from E-Assessments → "Report Form Subjects": shown on
      // the form but never counted in the total / average / grade / position.
      // split / paper_label / split_group: split (concurrent) papers of one subject, e.g. 9819 + 9820 —
      // both are listed, but the subject counts once (the paper the student sat).
      return { ...(full || { id: ss.id, name: ss.name, code: ss.code }), over: !!ss.over, optional: !!ss.optional, split: !!ss.split, paper_label: ss.paper_label || null, split_group: ss.split_group || null };
    }));
  }, [subjects, source]);

  const visibleSubjectNames = useMemo(
    () => new Set(visibleSubjects.map((s) => s.name)),
    [visibleSubjects]
  );


  const visibleMarks = useMemo(() => {
    if (source.mode === "none") return [];
    return marks.filter((m) => visibleSubjectNames.has(m.subjectName));
  }, [marks, source, visibleSubjectNames]);

  /* ================= POSITIONS =================
     These are calculated by the backend from all students' marks in
     the selected report-card source. The current student's marks array
     is intentionally not used to rank other students. */
  const overallPosition = positions.overallPosition ?? "-";
  const classPosition = positions.classPosition ?? "-";

  /* ================= CRNM PROPAGATION =================
     If any subject the admin has chosen to show is missing a score
     (CRNM — "Cannot Report, No Mark"), the report's final grade and
     overall result are shown as CRNM too, rather than being quietly
     computed from just the subjects that do have marks. One CRNM
     subject among the selected ones is enough to flip this. */
  const visibleMarkedNames = useMemo(
    () => new Set(visibleMarks.map((m) => m.subjectName)),
    [visibleMarks]
  );
  // A subject whose name contains "(Optional)" (e.g. "9829 -- French (Optional)")
  // is not required: without a mark it is simply not taken, and must NOT
  // turn the overall grade/result into CRNM. If it DOES have a mark it is
  // counted like any other subject.
  const isOptionalSubject = (name) => /\(\s*optional\s*\)/i.test(String(name || ""));
  const hasCrnm = useMemo(
    () => {
      // a split paper whose sibling paper was sat is not "missing": the subject counts once
      const sat = new Set(visibleSubjects.filter((x) => x.split_group && visibleMarkedNames.has(x.name)).map((x) => x.split_group));
      return visibleSubjects.some((s) => !visibleMarkedNames.has(s.name) && !s.optional && !isOptionalSubject(s.name) && !(s.split_group && sat.has(s.split_group)));
    },
    [visibleSubjects, visibleMarkedNames]
  );

  /* ================= ANALYTICS =================
     `avg` (and everything derived from it — grade, overall result,
     the AVERAGE row, the summary cards) is a genuine mean of this
     student's subject percentages. The old "Total Marks" card summed
     raw percentages across subjects (e.g. 5 subjects could show
     "350"), which reads as a real total but isn't one on a
     percentage scale — dropped in favour of metrics that are
     actually meaningful on their own: average, highest, lowest, and
     how many learning areas were assessed. */
  const analytics = useMemo(() => {
    // Optional subjects (Report Form Subjects) count ONLY IF the student did
    // them (has a mark): 20 subjects with 1 optional → a student who took it is
    // averaged over 20, one who didn't over the other 19 — and never gets a CRNM.
    const groupByName = new Map(visibleSubjects.filter((x) => x.split_group).map((x) => [x.name, x.split_group]));
    const plain = [];
    const bestOfGroup = new Map(); // split group -> highest score (only ONE paper of a split subject counts)
    visibleMarks
      .filter((m) => m.percentage !== null && m.percentage !== undefined && m.percentage !== "")
      .forEach((m) => {
        const n = Number(m.percentage);
        if (!Number.isFinite(n)) return;
        const g = groupByName.get(m.subjectName);
        if (!g) plain.push(n);
        else if (!bestOfGroup.has(g) || n > bestOfGroup.get(g)) bestOfGroup.set(g, n);
      });
    const scores = plain.concat([...bestOfGroup.values()]);
    const avg = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    const pm = Number(gradingSystem?.passMark ?? 40);
    return {
      // Points (CBE 8-level, KCSE 12-point): sum of each counted subject's band points, out of subjects x top points.
      totalPoints: scores.reduce((a, n) => a + (getGradeForScore(n, gradingSystem).points || 0), 0),
      maxPoints: scores.length * maxPointsPerSubject(gradingSystem),
      // Competence (CBET): units at or above the pass mark are competent.
      competentCount: scores.filter((n) => n >= pm).length,
      avg: round2(avg),
      totalMarks: scores.reduce((a, b) => a + b, 0),
      // "Total Marks That Can Be Achieved" from the Grading System (blank → subjects × 100)
      maximumMarks: getTotalMarksPossible(gradingSystem, scores.length),
      highest: scores.length ? round2(Math.max(...scores)) : null,
      lowest: scores.length ? round2(Math.min(...scores)) : null,
      assessedCount: scores.length,
      grade: reportBlank ? { grade: "", label: "—", remark: "" } : hasCrnm ? { grade: "", label: "CRNM", remark: "" } : getGradeForScore(avg, gradingSystem),
      failedCount: countFailedSubjects(scores, gradingSystem),
      result: reportBlank ? "—" : hasCrnm ? "CRNM" : getOverallResult(avg, countFailedSubjects(scores, gradingSystem), gradingSystem),
    };
  }, [visibleMarks, visibleSubjects, gradingSystem, hasCrnm, reportBlank]);

  /* ================= SUBJECT MAP (unchanged) ================= */
  const subjectMap = useMemo(() => {
    const map = {};
    visibleMarks.forEach((m) => { map[m.subjectName] = round2(Number(m.percentage)); });

    // Update 22: by subject code, smallest first (no code: last, by name) — the same rule on every report.
    return sortByCode(visibleSubjects)
      .map((s) => ({
        subject: s.name,
        code: s.code,
        optional: !!s.optional,
        split: !!s.split,
        paperLabel: s.paper_label || null,
        splitGroup: s.split_group || null,
        over: !!s.over,
        score: map[s.name] ?? null,
      }));
  }, [visibleMarks, visibleSubjects]);



  const highestSubject = useMemo(() => {
    const valid = subjectMap.filter((s) => s.score !== null);
    return valid.reduce((max, cur) => (max === null || cur.score > max.score ? cur : max), null);
  }, [subjectMap]);

  const lowestSubject = useMemo(() => {
    const valid = subjectMap.filter((s) => s.score !== null);
    return valid.reduce((min, cur) => (min === null || cur.score < min.score ? cur : min), null);
  }, [subjectMap]);

  // A neutral "needs attention" read-out: any subject below the
  // configured pass mark, driven entirely by the admin's own grading
  // configuration — never a hard-coded threshold.
  const passMark = Number(gradingSystem?.passMark ?? 40);

  /* Column wording and cells per institution layout (TTC "knec_legacy" keeps its original cells). */
  const cols = reportColumns(profile, hasPoints);
  const cellFor = (score) => reportCells(profile, hasPoints, getGradeForScore(score, gradingSystem));
  const scaleKey = useMemo(() => scaleLegend(profile, gradingSystem, hasPoints), [profile, gradingSystem, hasPoints]);

  // General remarks (replace the class teacher's remarks): subjects under the pass mark + absent papers (AB).
  const generalRemarks = useMemo(() => buildGeneralRemarks({
    passMark,
    weak: subjectMap.filter((s) => s.score !== null && s.score < passMark).map((s) => ({ name: s.subject, score: s.score })),
    absent: subjectMap.filter((s) => s.score === null && !s.optional && !isOptionalSubject(s.subject)
      && !(s.splitGroup && subjectMap.some((o) => o.splitGroup === s.splitGroup && o.score !== null))).map((s) => s.subject),
    all: subjectMap.filter((s) => s.score !== null).map((s) => ({ name: s.subject, score: s.score })),
  }), [subjectMap, passMark, visibleMarks]);

  /* ================= EXAM NAME =================
     Report cards need to say WHICH exam/term this is for. Marks
     records commonly carry this on each row (examName / exam /
     term), so pick it up from there first; school-level settings
     as a second source; and only fall back to a generic label if
     neither is present, rather than showing nothing.

     NOTE: this must run before the early loading/error/empty
     returns below — every hook in this component has to run on
     every render, in the same order, or React throws the "change
     in the order of Hooks" error. */
  const examName = useMemo(() => {
    if (source.mode === "none") return "No exam selected";
    if (source.name) return source.name;
    // Each field is searched for independently (rather than finding
    // one record that has *any* of the three fields and reading
    // .examName off of it) — a record matching the predicate via
    // .term isn't guaranteed to also have .examName, which previously
    // meant a mark row's mere .term could shadow another row's real
    // .examName and get shown instead of it.
    const fromMarks = marks.find((m) => m.examName)?.examName
      || marks.find((m) => m.exam)?.exam
      || marks.find((m) => m.term)?.term
      || marks.find((m) => m.currentExam)?.currentExam
      || marks.find((m) => m.currentTerm)?.currentTerm;
    return fromMarks || school?.examName || school?.currentExam || school?.currentTerm || "Current Exam";
  }, [marks, school, source]);

  // A student who sat nothing has no marks at all, but must still get a report form
  // (every finished paper shows AB / ABSENT / CRNM), so a finished subject counts as a result too.
  // A student registered for the picked exam gets a report card even with no marks in the marks table.
  const hasResults = marks.length > 0
    || (source.mode !== "none" && (source.subjects || []).length > 0 && (!!source.registered || (source.subjects || []).some((x) => x.over)));

  /* ================= VERIFICATION (update 17) =================
     The old browser-computed "checksum" is gone. The official PDF is drawn
     by the server (Savannah house style, seal, security features) and
     registered: the server answers with a real document number and
     verification code, shown here after a download. */
  const [issued, setIssued] = useState(null); // { docNo, code, url }


  /* Update 19: the html2canvas page capture is gone (Phase 5 of the report overhaul). The PDF is drawn
     by the server from the record (see buildCard below and /api/documents/report-card). */
  /* The card exactly as this page shows it, for the server-drawn PDF. The server checks every mark
     against the record and takes the learner's name, class and positions from the database. */
  const buildCard = () => {
    const maxPts = hasPoints ? maxPointsPerSubject(gradingSystem) : 0;
    const rows = subjectMap.map((s) => {
      const valid = s.score !== null && s.score !== undefined;
      const splitSpare = !!s.splitGroup && subjectMap.some((o) => o.splitGroup === s.splitGroup && o.score !== null && o.score !== undefined);
      const notRequired = s.optional || splitSpare || isOptionalSubject(s.subject);
      const g = valid ? getGradeForScore(s.score, gradingSystem) : null;
      const cells = valid ? cellFor(s.score) : null;
      return {
        name: s.split && s.paperLabel ? `${s.subject} (${s.paperLabel})` : s.subject,
        code: s.code || "",
        score: valid ? Number(s.score) : null,
        note: valid ? "" : notRequired ? "—" : "AB",
        grade: valid ? (legacy ? getScoreBadgeStyle(s.score, gradingSystem).text : cells.c3) : "",
        points: valid && hasPoints && g && g.points != null && g.points !== "" ? Number(g.points) : null,
        remark: valid ? (legacy ? getRemarkForScore(s.score, gradingSystem) : cells.c5) : notRequired ? "" : "Did not attempt this assessment",
        optional: !!s.optional,
      };
    });
    const signers = signatories.length > 0
      ? signatories.map((x) => ({ title: x.title || "Approved by", name: [x.name, x.title].filter(Boolean).join(", "), text: "" }))
      : [{ title: (dean || principal || signatory)?.title || "Approved by", name: (dean || principal || signatory)?.name || "", text: "" }];
    const blocks = [];
    if (ratedItems) {
      if (ratedItems.competencies.length) blocks.push({ heading: "Core competencies", items: ratedItems.competencies.map((x) => [x.label, x.level || "—"]) });
      if (ratedItems.values.length) blocks.push({ heading: "Values", items: ratedItems.values.map((x) => [x.label, x.level || "—"]) });
      if (ratedItems.pcis.length) blocks.push({ heading: "Pertinent and contemporary issues", items: ratedItems.pcis.map((x) => [x.label, x.level || "—"]) });
    }
    if (compNotes.co_curricular) blocks.push({ heading: "Co-curricular activities", items: [[String(compNotes.co_curricular).slice(0, 160), ""]] });
    if (compNotes.pci_note) blocks.push({ heading: "Pertinent and contemporary issues", items: [[String(compNotes.pci_note).slice(0, 160), ""]] });
    if (showCbet) blocks.push({ heading: "Units: theory / practical", items: cbetUnits.units.slice(0, 14).map((u) => [`${u.subjectCode ? `${u.subjectCode} ` : ""}${u.subjectName || "Unit"}`, `${u.theoryWeight > 0 ? floorMark(u.theory) : "n/a"} / ${u.theoryWeight < 100 ? floorMark(u.practical) : "n/a"}`]) });
    const teacherRemark = compNotes.teacher_remark ? [{ title: `${T.classTeacher || "Class teacher"}'s remarks`, name: "", text: compNotes.teacher_remark }] : [];
    const blank = reportBlank || hasCrnm;
    return {
      title: "Report Form",
      learner: { name: user.name || student?.name || "", admissionNo: String(student?.admissionNo || user.admissionNo || ""), className: studentClass, details: yearOfStudy ? [["Year of study", String(yearOfStudy)]] : [] },
      photoUrl: student?.photoUrl || user.photoUrl || null,
      exam: { name: examName, year: String(school?.academicYear || school?.currentYear || new Date().getFullYear()) },
      labels: { subject: cols.subject, grade: cols.c3, points: profile.pointsHeader || "Points", remark: cols.c5, classPosition: "Class position", overallPosition: legacy ? "Overall position" : "Overall position" },
      maxPoints: maxPts,
      subjects: rows,
      summary: {
        mean: blank ? null : analytics.avg,
        grade: analytics.grade.grade || analytics.grade.label || "",
        result: analytics.result || "",
        totalMarks: blank ? null : analytics.totalMarks,
        maxMarks: analytics.maximumMarks || null,
        totalPoints: hasPoints && !blank ? analytics.totalPoints : null,
        maxPoints: hasPoints ? analytics.maxPoints : null,
        assessed: analytics.assessedCount,
      },
      showPositions: !!profile.showPositions,
      insights: [
        highestSubject ? ["Best", `${highestSubject.subject} ${Math.floor(highestSubject.score)}`] : null,
        lowestSubject && lowestSubject !== highestSubject ? [lowestSubject.score < passMark ? "Focus next" : "Lowest", `${lowestSubject.subject} ${Math.floor(lowestSubject.score)}`] : null,
        [`${T.subjects || "Subjects"} assessed`, `${analytics.assessedCount} · ${analytics.competentCount} at or above ${passMark}`],
      ].filter(Boolean),
      blocks,
      remarks: [...teacherRemark, ...signers].slice(0, 4),
      generalRemark: reportBlank ? "" : (generalRemarks || ""),
      scale: scaleKey || "",
      side: [],
    };
  };

  const downloadPDF = async () => {
    // A report form needs the student's photo on file — ask them to upload one first.
    if (photoMissing) { setPhotoNotice(true); return; }
    // Official report: a student on the 30-day app sign-in confirms it's them first (update 8).
    setDownloadNote("");
    if (!(await confirmOfficialDownload(setDownloadNote))) return;
    setIsExporting(true);
    try {
      const safeName = String(user.name || "Student").trim().replace(/\s+/g, "_").replace(/[^\w-]/g, "");
      const out = await downloadServerPdf("/documents/report-card", { card: buildCard() }, `${safeName}_ReportCard.pdf`);
      if (out.ok) {
        setIssued({ docNo: out.docNo, code: out.code, url: out.url });
        recordDownload("pdf");
      } else if (out.code === "MARKS_CHANGED") {
        setDownloadNote(out.message);
        retry();
      } else {
        setDownloadNote(out.message);
      }
    } finally {
      setIsExporting(false);
    }
  };

  /* ================= PRINT (unchanged) ================= */

  /* ================= LOADING ================= */
  const onReportLink = isReportLinkPath(window.location.pathname);
  const header = (actions) => (
    <PageHeader
      title="Report card"
      desc="Your official academic report for the current examination."
      Icon={FileText}
      actions={actions}
    />
  );

  if (loading) {
    return (
      <Screen>
        {header()}
        <Panel><p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>Preparing your report card…</p></Panel>
      </Screen>
    );
  }

  /* ================= ERROR ================= */
  if (loadError) {
    return (
      <Screen>
        {header()}
        <Panel>
          <EmptyState Icon={AlertTriangle} title="Report card could not be loaded" hint="Check your connection and try again.">
            <Button Icon={RefreshCw} onClick={retry}>Try again</Button>
          </EmptyState>
        </Panel>
      </Screen>
    );
  }

  /* ================= EMPTY ================= */
  if (!hasResults) {
    return (
      <Screen>
        {header()}
        <Panel>
          <EmptyState Icon={FileX2} title="No report card yet" hint="Your results have not been published. Check back once your subjects have been assessed.">
            <Button Icon={RefreshCw} onClick={retry}>Refresh</Button>
          </EmptyState>
        </Panel>
      </Screen>
    );
  }

  /* ================= UI ================= */
  const logoSrc = resolveFileUrl(school?.logoUrl);
  // Government / ministry emblem from School Settings — top right, balancing the school logo (top left).
  // Fallback-only school-wide stamp (School Settings → main tab). Used
  // when a signatory/class teacher hasn't uploaded their OWN personal
  // stamp — never as the only source, since each official can now
  // upload their own from School Settings and a report showing one
  // shared image for every signer is what this was fixed away from.
  const schoolStampSrc = resolveFileUrl(school?.stampUrl);

  // the card exactly as the PDF will draw it, plus the officials' own signature / stamp images for the screen copy
  const screenCard = buildCard();
  const screenSigners = (signatories.length > 0
    ? signatories.map((x) => ({ title: x.title || "Approved by", name: x.name, signatureSrc: resolveFileUrl(x.signatureUrl), stampSrc: resolveFileUrl(x.stampUrl) || schoolStampSrc }))
    : [dean || principal || signatory].filter(Boolean).map((x) => ({ title: x.title || "Approved by", name: x.name, signatureSrc: resolveFileUrl(x.signatureUrl), stampSrc: resolveFileUrl(x.stampUrl) || schoolStampSrc })));

  return (
    <Screen className="sr-page-chrome">
      <div className="no-print">
        {header(
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <Button variant="primary" Icon={Download} loading={isExporting} disabled={isExporting} onClick={downloadPDF}>Download PDF</Button>
            {onReportLink && <ThemeToggle />}
          </div>
        )}

        {downloadNote && (
          <div role="alert" className="dc-inline" data-tone="warning" style={{ marginTop: 0, marginBottom: 16 }}>
            <span className="dc-inline-text">{downloadNote}</span>
          </div>
        )}

        {(photoNotice || photoMissing) && (
          <div role="alert" className="dc-inline" data-tone="warning" style={{ marginTop: 0, marginBottom: 16 }}>
            <Camera size={15} style={{ flexShrink: 0 }} />
            <span className="dc-inline-text">
              Upload a clear passport photo to your profile before you download or print your report form.
            </span>
            {!onReportLink && <a href="/student/profile" className="dc-btn dc-btn-secondary dc-btn-sm" style={{ textDecoration: "none" }}>Go to my profile</a>}
          </div>
        )}

        <p className="sr-scroll-hint dc-muted" style={{ display: "none", fontSize: 12.5, margin: "0 0 8px" }}>
          Scroll sideways to see the whole report card.
        </p>
      </div>

      {/* ── A4 STAGE ──
          Update 21: the sheet on screen is the Savannah report form, drawn from the SAME card object
          the server uses for the PDF (buildCard), so what is shown is what is downloaded. */}
      <div style={styles.a4Stage} className="sr-stage">
        <div
          className="sr-scale-box"
          style={{ width: A4_WIDTH_PX * effectiveScale, height: A4_HEIGHT_PX * effectiveScale, position: "relative" }}
        >
          <div
            ref={reportRef}
            style={{ ...styles.reportCard, transform: `scale(${effectiveScale})`, transformOrigin: "top left", position: "absolute", top: 0, left: 0 }}
            className={`sr-sheet${isExporting ? " sr-exporting" : ""}`}
            data-no-export
          >
            <SavannahCard
              id="sr"
              card={{ ...screenCard, positions: profile.showPositions ? { classPosition, overallPosition } : {} }}
              school={school || {}}
              logoSrc={logoSrc}
              photoSrc={studentPhotoSrc}
              issued={issued}
              signers={screenSigners}
            />
          </div>
        </div>
      </div>
    </Screen>
  );
}

/* ═══════════════════════════════════════════════════════════
   STYLES
   Screen-chrome styles (page, topBar, buttons, loading state)
   use the app's shared CSS variable tokens so they follow
   light/dark mode. The printed A4 sheet ("reportCard" and all
   its children below) intentionally keeps its own fixed
   maroon/blue/green/amber palette — it's an official document
   that gets printed and exported to PDF, not a themed UI.
═══════════════════════════════════════════════════════════ */
/* ================= REPORT THEME COLOR HELPERS =================
   The printed report card's palette now follows the school's chosen
   Report Theme (School Settings → Report Theme) instead of a fixed
   maroon. A theme only supplies 4 colors (primary, onPrimary, zebra,
   rule — see backend/utils/reportThemes.js), so withAlpha() derives the
   soft tinted text (tagline/subtitle/labels on the header band) that
   used to be hard-coded maroon-specific hex values like #fecaca. */
function hexToRgb(hex) {
  const h = String(hex || "#7f1d1d").replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const int = parseInt(full, 16) || 0x7f1d1d;
  return { r: (int >> 16) & 255, g: (int >> 8) & 255, b: int & 255 };
}
function withAlpha(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getStyles(theme) {
  const primary = theme?.primary || "#7f1d1d";
  return {
  /* ── A4 stage: centres the (scaled) sheet on screen ── */
  a4Stage: {
    display: "flex",
    justifyContent: "center",
    overflowX: "auto",
    padding: "4px 0 16px",
  },
  /* ── The literal A4 sheet: 210mm × 297mm for screen, print and PDF.
       Exactly one page — anything taller is scaled to fit (see ONE-PAGE FIT). ── */
  reportCard: {
    width: "210mm",
    height: "297mm",
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    background: "#ffffff",
    color: "#0f172a",
    overflow: "hidden",
    boxSizing: "border-box",
    boxShadow: "0 1px 3px rgba(16,24,40,0.10)",
    border: "1px solid #e5e7eb",
    position: "relative",
    "--sr-primary": primary,
    "--sr-primary-soft": withAlpha(primary, 0.07),
  },
  /* ── ANTI-FORGERY: tiled pantograph watermark, behind everything ── */
  pantograph: {
    position: "absolute",
    inset: 0,
    display: "flex",
    flexWrap: "wrap",
    alignContent: "space-around",
    justifyContent: "space-around",
    padding: "40px 20px",
    pointerEvents: "none",
    userSelect: "none",
    zIndex: 0,
    overflow: "hidden",
    opacity: 0.03,
  },
  pantographItem: {
    fontSize: 20,
    fontWeight: 800,
    color: primary,
    transform: "rotate(-28deg)",
    whiteSpace: "nowrap",
    letterSpacing: "0.08em",
  },
  /* ── ANTI-FORGERY: guilloche frame overlay ── */
  guillocheBorder: {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    zIndex: 2,
  },
  };
}

/* The printed sheet — white, neutral, 1px rules, one accent colour taken
   from the school's Report Theme (--sr-primary). */

