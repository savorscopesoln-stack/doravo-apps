/* =========================================================
   GRADING UTILITIES
   ---------------------------------------------------------
   One shared scale, configured from Admin → E-Assessments →
   Grading System, and read by every screen that used to have
   its own hard-coded getKnecGrade/getGrade/getRemark function
   (reports.jsx, StudentReport.jsx, TeacherReports.jsx). See
   hooks/useGradingSystem.js for the fetch/cache side of this.

   A "band" is { minScore, label, remark? } (gradeBand also has
   `grade`, e.g. "1"/"2"..., the KNEC-style grade point). Bands
   are expected highest-minScore-first; these helpers re-sort
   defensively so a caller never has to think about order.
========================================================= */

// Hard-coded fallback — identical to the numbers the old
// getKnecGrade/getRemark/getOverallResult functions used — so a
// report still renders sensibly if the grading-system fetch hasn't
// resolved yet (or failed) rather than showing blank grades.
export const DEFAULT_GRADING_SYSTEM = {
  systemName: "KNEC Standard",
  passMark: 40,
  totalMarks: null,
  // "Minimum failed subjects" rule (Grading System): failing this many subjects makes
  // the overall result failOverallLabel. null = rule off.
  minFailsForOverallFail: null,
  failOverallLabel: "FAIL",
  gradeBands: [
    { minScore: 80, grade: "1", label: "Distinction", remark: "Excellent Performance" },
    { minScore: 75, grade: "2", label: "Distinction", remark: "Good Performance" },
    { minScore: 70, grade: "3", label: "Credit", remark: "Good Performance" },
    { minScore: 60, grade: "4", label: "Credit", remark: "Fair Performance" },
    { minScore: 50, grade: "5", label: "Pass", remark: "Weak Performance" },
    { minScore: 40, grade: "6", label: "Pass", remark: "Needs Improvement" },
    { minScore: 0, grade: "7", label: "Fail", remark: "Needs Improvement" },
  ],
  overallBands: [
    { minScore: 75, label: "DISTINCTION" },
    { minScore: 60, label: "CREDIT" },
    { minScore: 40, label: "PASS" },
    { minScore: 0, label: "REFERRED" },
  ],
};

// A blank/null admin field must read as "not set", not as 0 (Number("") === 0).
const num = (v) => (v === null || v === undefined || String(v).trim() === "" ? NaN : Number(v));

// Bands with a blank or non-numeric minScore are skipped: NaN breaks the sort and
// would otherwise scramble which band a score lands in.
const sortedDesc = (bands) =>
  Array.isArray(bands) && bands.length
    ? bands.filter((b) => b && Number.isFinite(num(b.minScore))).sort((a, b) => num(b.minScore) - num(a.minScore))
    : [];

// Returns the band whose minScore the score meets/exceeds (highest
// qualifying band), falling back to the lowest band if the score is
// below every configured minScore.
const matchBand = (score, bands) => {
  const list = sortedDesc(bands);
  if (!list.length) return null;
  const n = Number(score) || 0;
  return list.find((b) => n >= num(b.minScore)) || list[list.length - 1];
};

/** { grade, label, remark } for a raw subject/overall score, e.g. old getKnecGrade(). */
export function getGradeForScore(score, gradingSystem) {
  const bands = gradingSystem?.gradeBands?.length
    ? gradingSystem.gradeBands
    : DEFAULT_GRADING_SYSTEM.gradeBands;
  const band = matchBand(score, bands);
  // points: optional per band (CBE EE1 = 8, KCSE A = 12); null on scales without points (the original KNEC scale).
  const pts = band && Number.isFinite(num(band.points)) ? num(band.points) : null;
  return band
    ? { grade: band.grade, label: band.label, remark: band.remark || "", points: pts }
    : { grade: "", label: "", remark: "", points: null };
}

/** True when the configured scale gives points per band (CBE 8-level, KCSE 12-point...). */
export function scaleHasPoints(gradingSystem) {
  const bands = gradingSystem?.gradeBands?.length ? gradingSystem.gradeBands : [];
  return bands.length > 0 && bands.every((b) => Number.isFinite(num(b.points)));
}

/** Highest points one subject can earn on this scale (0 when the scale has no points). */
export function maxPointsPerSubject(gradingSystem) {
  if (!scaleHasPoints(gradingSystem)) return 0;
  return Math.max(...gradingSystem.gradeBands.map((b) => num(b.points)));
}

/** Just the remark text for a score, e.g. old getRemark(). */
export function getRemarkForScore(score, gradingSystem) {
  return getGradeForScore(score, gradingSystem).remark;
}

/** Overall-result label for an average, e.g. old getOverallResult() → "DISTINCTION"/"CREDIT"/... */
export function getOverallResultForScore(avg, gradingSystem) {
  const bands = gradingSystem?.overallBands?.length
    ? gradingSystem.overallBands
    : DEFAULT_GRADING_SYSTEM.overallBands;
  const band = matchBand(avg, bands);
  return band?.label || "";
}

/** How many of these subject scores are below the pass mark (blank/absent ignored). */
export function countFailedSubjects(scores, gradingSystem) {
  const pm = getPassMark(gradingSystem);
  return (scores || []).filter((s) => s !== null && s !== undefined && s !== "" && Number.isFinite(Number(s)) && Number(s) < pm).length;
}

/** Overall result for a student. When the Grading System has a "minimum failed subjects"
    rule and the student failed that many subjects or more, the result is the configured
    fail label (default "FAIL") whatever the average; otherwise the normal overall band.
    Mirrors getOverallResultWithFails in backend/utils/grading.js. */
export function getOverallResult(avg, failedCount, gradingSystem) {
  const min = Number(gradingSystem?.minFailsForOverallFail);
  if (Number.isInteger(min) && min > 0 && Number(failedCount) >= min) {
    return String(gradingSystem?.failOverallLabel || "FAIL").trim() || "FAIL";
  }
  return getOverallResultForScore(avg, gradingSystem);
}

/** The configured pass mark (falls back to 40), e.g. for pass-rate analytics. */
export function getPassMark(gradingSystem) {
  const n = num(gradingSystem?.passMark);
  return Number.isFinite(n) ? n : DEFAULT_GRADING_SYSTEM.passMark;
}

/** Total marks that can be achieved on a report. Uses the "Total marks" set in
    Admin → E-Assessments → Grading System; when that is blank it falls back to
    (counted subjects x 100), the original behaviour. */
export function getTotalMarksPossible(gradingSystem, countedSubjects) {
  const n = Number(gradingSystem?.totalMarks);
  if (Number.isFinite(n) && n > 0) return n;
  return (Number(countedSubjects) || 0) * 100;
}
