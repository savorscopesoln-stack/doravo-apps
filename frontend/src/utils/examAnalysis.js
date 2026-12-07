/* =========================================================================
   EXAM ANALYSIS — pure helpers behind Academics → Results → Analysis.

   Input rows are the ones the Results page already builds (one per student):
     { studentId, student: { name, studentClass, gender }, avg,
       subjects: [{ subject, score, marked, counted, status }], grade: { grade, label }, result }

   Everything here is plain arithmetic, so the screen, the printed report and
   the CSV always agree. Predictions are a straight-line trend through each
   student's (or subject's) earlier results; the method is explained on screen.
========================================================================= */
import { getGradeForScore, getOverallResultForScore } from "./grading";

const floor = (n) => (n == null || Number.isNaN(Number(n)) ? null : Math.floor(Number(n) + 1e-9));
const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
const clamp = (n) => Math.max(0, Math.min(100, n));

/** A subject entry counts for this student (combined exam: counted; single assessment: has a mark). */
export const takes = (s) => (s.counted !== undefined ? !!s.counted : !!s.marked);
/** Update 22: a real mark for SUBJECT statistics. AB (registered, did not sit) counts as 0 in the learner's
    own mean, but it is not an entry with a mark of 0 for the subject (entries, mean, lowest, class x subject). */
export const satPaper = (s) => (s.marked !== undefined ? !!s.marked : takes(s));

export function gradeDistribution(rows, gradingSystem) {
  const bands = (gradingSystem?.gradeBands?.length ? gradingSystem.gradeBands : [])
    .slice().sort((a, b) => Number(b.minScore) - Number(a.minScore));
  const counts = new Map();
  rows.forEach((r) => {
    const g = r.grade?.grade ?? getGradeForScore(r.avg, gradingSystem).grade;
    counts.set(String(g), (counts.get(String(g)) || 0) + 1);
  });
  const ordered = bands.length
    ? bands.map((b) => ({ grade: String(b.grade), label: b.label, min: Number(b.minScore) }))
    : [...counts.keys()].sort().map((g) => ({ grade: g, label: "", min: null }));
  const total = rows.length || 1;
  return ordered.map((b) => {
    const n = counts.get(b.grade) || 0;
    return { ...b, count: n, pct: Math.round((n / total) * 100) };
  });
}

export function scoreBands(rows) {
  const bands = Array.from({ length: 10 }, (_, i) => ({ band: i === 9 ? "90–100" : `${i * 10}–${i * 10 + 9}`, count: 0 }));
  rows.forEach((r) => {
    const v = Number(r.avg);
    if (!Number.isFinite(v)) return;
    bands[Math.min(9, Math.max(0, Math.floor(v / 10)))].count += 1;
  });
  return bands;
}

export function subjectStats(rows, passMark) {
  const by = new Map();
  rows.forEach((r) => (r.subjects || []).forEach((s) => {
    if (!satPaper(s)) return;
    const k = s.subject;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push({ v: Number(s.score) || 0, r });
  }));
  return [...by.entries()].map(([subject, list]) => {
    const vals = list.map((x) => x.v);
    const top = list.reduce((a, b) => (b.v > a.v ? b : a), list[0]);
    return {
      subject, sat: vals.length, mean: floor(mean(vals)),
      passRate: Math.round((vals.filter((v) => v >= passMark).length / vals.length) * 100),
      highest: Math.max(...vals), lowest: Math.min(...vals),
      topStudent: top?.r?.student?.name || null,
    };
  }).sort((a, b) => (b.mean ?? -1) - (a.mean ?? -1));
}

function groupStats(rows, keyOf, passMark) {
  const by = new Map();
  rows.forEach((r) => {
    const k = keyOf(r);
    if (!k) return;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(Number(r.avg) || 0);
  });
  return [...by.entries()].map(([name, vals]) => ({
    name, count: vals.length, mean: floor(mean(vals)),
    passRate: Math.round((vals.filter((v) => v >= passMark).length / vals.length) * 100),
    highest: Math.max(...vals), lowest: Math.min(...vals),
  })).sort((a, b) => (b.mean ?? -1) - (a.mean ?? -1));
}

export const classStats = (rows, passMark) => groupStats(rows, (r) => r.student?.studentClass || null, passMark);
export const genderStats = (rows, passMark) => groupStats(rows, (r) => {
  const g = String(r.student?.gender || "").trim();
  return g ? g.charAt(0).toUpperCase() + g.slice(1).toLowerCase() : null;
}, passMark);

/** Class × subject mean table. */
export function classSubjectMatrix(rows) {
  const classes = [...new Set(rows.map((r) => r.student?.studentClass).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
  const subjects = [...new Set(rows.flatMap((r) => (r.subjects || []).filter(satPaper).map((s) => s.subject)))];
  const cell = new Map();
  rows.forEach((r) => (r.subjects || []).forEach((s) => {
    if (!satPaper(s) || !r.student?.studentClass) return;
    const k = `${r.student.studentClass}||${s.subject}`;
    if (!cell.has(k)) cell.set(k, []);
    cell.get(k).push(Number(s.score) || 0);
  }));
  return {
    classes, subjects,
    value: (c, s) => { const v = cell.get(`${c}||${s}`); return v && v.length ? floor(mean(v)) : null; },
  };
}

/** Least-squares line through equally spaced points; returns the next value and the slope per step. */
export function linearTrend(points) {
  const ys = points.map(Number).filter((v) => Number.isFinite(v));
  const n = ys.length;
  if (n === 0) return { next: null, slope: 0, basis: 0 };
  if (n === 1) return { next: ys[0], slope: 0, basis: 1 };
  if (n === 2) {
    const slope = ys[1] - ys[0];
    return { next: clamp(ys[1] + slope * 0.5), slope, basis: 2 }; // damped: one step is not yet a trend
  }
  const xs = ys.map((_, i) => i);
  const mx = mean(xs); const my = mean(ys);
  let num = 0; let den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
  const slope = den ? num / den : 0;
  return { next: clamp(my + slope * (n - mx)), slope, basis: n };
}

export const trendLabel = (slope, basis) => (basis < 2 ? "No history" : slope >= 2 ? "Improving" : slope <= -2 ? "Declining" : "Steady");

/**
 * history: [{ label, byStudent: Map<studentId, avg> }] oldest → newest (earlier exams / assessments).
 * Returns one row per current student with their path and the predicted next average.
 */
export function predictStudents(rows, history, passMark, gradingSystem) {
  return rows.map((r) => {
    const path = history.map((h) => h.byStudent.get(String(r.studentId))).filter((v) => v != null && Number.isFinite(Number(v))).map(Number);
    path.push(Number(r.avg) || 0);
    const t = linearTrend(path);
    const predicted = t.next == null ? null : floor(t.next);
    return {
      studentId: r.studentId, name: r.student?.name || "", studentClass: r.student?.studentClass || "",
      current: floor(r.avg), previous: path.length > 1 ? floor(path[path.length - 2]) : null,
      results: path.length, predicted,
      predictedGrade: predicted == null ? "" : getGradeForScore(predicted, gradingSystem).grade,
      predictedResult: predicted == null ? "" : getOverallResultForScore(predicted, gradingSystem),
      trend: trendLabel(t.slope, t.basis), slope: Math.round(t.slope * 10) / 10,
      atRisk: predicted != null && predicted < passMark,
    };
  });
}

/** history: [{ label, bySubject: Map<subject, mean> }] oldest → newest. current: [{ subject, mean }]. */
export function predictSubjects(current, history) {
  return current.map((s) => {
    const path = history.map((h) => h.bySubject.get(s.subject)).filter((v) => v != null).map(Number);
    path.push(Number(s.mean) || 0);
    const t = linearTrend(path);
    return { subject: s.subject, current: s.mean, results: path.length, predicted: t.next == null ? null : floor(t.next), trend: trendLabel(t.slope, t.basis) };
  });
}

/** Plain-language observations for the report. */
export function buildNotes({ rows, passMark, gradingSystem, subjects, classes, genders, predictions }) {
  if (!rows.length) return [];
  const notes = [];
  const avg = floor(mean(rows.map((r) => Number(r.avg) || 0)));
  const passed = rows.filter((r) => Number(r.avg) >= passMark).length;
  notes.push(`${rows.length} student${rows.length === 1 ? "" : "s"} were graded. The mean score is ${avg}% (${getOverallResultForScore(avg, gradingSystem) || "—"}), and ${Math.round((passed / rows.length) * 100)}% reached the pass mark of ${passMark}%.`);
  if (subjects.length >= 2) {
    const best = subjects[0]; const worst = subjects[subjects.length - 1];
    notes.push(`${best.subject} is the strongest subject (mean ${best.mean}%, ${best.passRate}% passed). ${worst.subject} is the weakest (mean ${worst.mean}%, ${worst.passRate}% passed).`);
    const gap = (best.mean ?? 0) - (worst.mean ?? 0);
    if (gap >= 20) notes.push(`There is a ${gap}-point gap between the strongest and weakest subject; ${worst.subject} needs attention.`);
  }
  const lowPass = subjects.filter((s) => s.passRate < 50);
  if (lowPass.length) notes.push(`Fewer than half of the students passed ${lowPass.map((s) => s.subject).join(", ")}.`);
  if (classes.length >= 2) {
    const b = classes[0]; const w = classes[classes.length - 1];
    notes.push(`${b.name} has the highest class mean (${b.mean}%), ${w.name} the lowest (${w.mean}%).`);
  }
  if (genders.length === 2) {
    const [a, b] = genders;
    const d = Math.abs((a.mean ?? 0) - (b.mean ?? 0));
    notes.push(d < 3 ? `Boys and girls performed about the same (${a.name} ${a.mean}%, ${b.name} ${b.mean}%).` : `${a.name} students averaged ${d} points more than ${b.name} students (${a.mean}% against ${b.mean}%).`);
  }
  const below = rows.filter((r) => Number(r.avg) < passMark).length;
  if (below) notes.push(`${below} student${below === 1 ? " is" : "s are"} below the pass mark now.`);
  if (predictions && predictions.some((p) => p.results > 1)) {
    const up = predictions.filter((p) => p.trend === "Improving").length;
    const down = predictions.filter((p) => p.trend === "Declining").length;
    const risk = predictions.filter((p) => p.atRisk).length;
    notes.push(`Compared with earlier results, ${up} student${up === 1 ? " is" : "s are"} improving and ${down} declining. ${risk} ${risk === 1 ? "is" : "are"} predicted to score below the pass mark next time unless supported.`);
  }
  return notes;
}
