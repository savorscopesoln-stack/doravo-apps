/* =========================================================================
   RESULTS INSIGHTS (update 22) — the arithmetic behind the redesigned
   Academics → Results and reports page (Overview, Learners, Print centre).

   Input rows are the ones pages/reports.jsx builds (one per learner):
     { studentId, student: { name, studentClass, gender, admissionNo }, avg, total,
       subjects: [{ subject, code, score, marked, counted, status, optional }],
       grade: { grade, label }, result, failedCount }
   `prev` is the latest earlier result from utils/examHistory.loadHistory:
     { label, byStudent: Map(studentId -> average), bySubject: Map(subject -> mean) } | null

   Pure functions only: the screen, the printed reports and the CSVs all
   use these, so they always agree. Means are shown to one decimal place.
========================================================================= */
import { getGradeForScore } from "./grading";
import { takes } from "./examAnalysis";

/* A real score for subject statistics. "AB" (registered, did not sit) still counts as 0 in the learner's
   own mean (the school's rule, already in r.avg), but it is not an entry with a mark of 0 for the subject:
   subject means, lowest marks, the heat map and top-per-subject only use learners who sat.
   `marked` is set on both the exam rows (sat / sat_not_counted) and the term rows (has a score). */
export const scored = (s) => !!s && (s.marked !== undefined ? !!s.marked : takes(s)) && Number.isFinite(Number(s.score));
import { compareSubjectCodes } from "./subjectOrder";

export const r1 = (n) => (n == null || !Number.isFinite(Number(n)) ? null : Math.round(Number(n) * 10) / 10);
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const quantile = (sorted, q) => {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
};
const sd = (xs) => {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, v) => a + (v - m) ** 2, 0) / (xs.length - 1));
};
const nameOf = (r) => r?.student?.name || "Unknown";
const classOf = (r) => r?.student?.studentClass || null;
export const genderOf = (r) => {
  const g = String(r?.student?.gender || "").trim().toLowerCase();
  if (!g) return null;
  if (["m", "male", "boy", "boys"].includes(g)) return "Male";
  if (["f", "female", "girl", "girls"].includes(g)) return "Female";
  return g.charAt(0).toUpperCase() + g.slice(1);
};
const subjectScore = (s) => (scored(s) ? Number(s.score) || 0 : null);

/** Descriptive statistics for a list of numbers. */
export function describe(values, passMark = 50) {
  const xs = values.map(Number).filter((v) => Number.isFinite(v));
  const sorted = [...xs].sort((a, b) => a - b);
  const n = xs.length;
  return {
    n,
    mean: r1(mean(xs)),
    median: r1(quantile(sorted, 0.5)),
    q1: r1(quantile(sorted, 0.25)),
    q3: r1(quantile(sorted, 0.75)),
    sd: r1(sd(xs)),
    highest: n ? r1(sorted[n - 1]) : null,
    lowest: n ? r1(sorted[0]) : null,
    range: n ? r1(sorted[n - 1] - sorted[0]) : null,
    passCount: xs.filter((v) => v >= passMark).length,
    passRate: n ? Math.round((xs.filter((v) => v >= passMark).length / n) * 100) : null,
    distinctions: xs.filter((v) => v >= 75).length,
    below40: xs.filter((v) => v < 40).length,
  };
}

/** Headline numbers for the whole selection, with the change against the previous result. */
export function overallSummary(rows, passMark, gradingSystem, prev = null) {
  const d = describe(rows.map((r) => r.avg), passMark);
  const prevVals = prev ? rows.map((r) => prev.byStudent.get(String(r.studentId))).filter((v) => v != null) : [];
  const prevMean = prevVals.length ? r1(mean(prevVals)) : null;
  const sameNow = prev ? rows.filter((r) => prev.byStudent.get(String(r.studentId)) != null).map((r) => r.avg) : [];
  return {
    ...d,
    meanGrade: d.mean == null ? null : getGradeForScore(d.mean, gradingSystem),
    prevLabel: prev?.label || null,
    prevMean,
    change: prevMean == null || !sameNow.length ? null : r1(mean(sameNow) - prevMean),
    classes: new Set(rows.map(classOf).filter(Boolean)).size,
  };
}

/** One row per subject: code, entries, mean, median, sd, highest, lowest, pass rate, grade counts, top learner, change. */
export function subjectTable(rows, passMark, gradingSystem, prev = null) {
  const by = new Map();
  rows.forEach((r) => (r.subjects || []).forEach((s) => {
    const v = subjectScore(s);
    if (v == null) return;
    if (!by.has(s.subject)) by.set(s.subject, { subject: s.subject, code: s.code || "", list: [] });
    const e = by.get(s.subject);
    if (!e.code && s.code) e.code = s.code;
    e.list.push({ v, r });
  }));
  const out = [...by.values()].map((e) => {
    const vals = e.list.map((x) => x.v);
    const d = describe(vals, passMark);
    const top = e.list.reduce((a, b) => (b.v > a.v ? b : a), e.list[0]);
    const grades = new Map();
    vals.forEach((v) => { const g = String(getGradeForScore(v, gradingSystem)?.grade ?? ""); grades.set(g, (grades.get(g) || 0) + 1); });
    const p = prev?.bySubject?.get(e.subject);
    return {
      subject: e.subject, code: e.code, ...d,
      grade: d.mean == null ? "" : getGradeForScore(d.mean, gradingSystem)?.grade ?? "",
      grades, topStudent: top ? nameOf(top.r) : null, topScore: top ? top.v : null,
      prevMean: p == null ? null : r1(p), change: p == null || d.mean == null ? null : r1(d.mean - p),
    };
  });
  // rank by mean (1 = best), ties share a rank
  const means = out.map((x) => x.mean ?? -1);
  out.forEach((x) => { x.rank = means.filter((m) => m > (x.mean ?? -1)).length + 1; });
  return out.sort((a, b) => compareSubjectCodes(a.code, b.code) || a.subject.localeCompare(b.subject));
}

/** One row per class: entries, mean, median, pass rate, highest, top learner, best / weakest subject, change. */
export function classTable(rows, passMark, prev = null) {
  const by = new Map();
  rows.forEach((r) => { const c = classOf(r); if (!c) return; if (!by.has(c)) by.set(c, []); by.get(c).push(r); });
  const out = [...by.entries()].map(([name, list]) => {
    const d = describe(list.map((r) => r.avg), passMark);
    const top = list.reduce((a, b) => (b.avg > a.avg ? b : a), list[0]);
    const subj = subjectTable(list, passMark, null).filter((s) => s.mean != null);
    const bySubj = [...subj].sort((a, b) => b.mean - a.mean);
    const prevVals = prev ? list.map((r) => prev.byStudent.get(String(r.studentId))).filter((v) => v != null) : [];
    const nowSame = prev ? list.filter((r) => prev.byStudent.get(String(r.studentId)) != null).map((r) => r.avg) : [];
    return {
      name, ...d, top: nameOf(top), topAvg: r1(top?.avg),
      bestSubject: bySubj[0] ? bySubj[0].subject : null, bestSubjectMean: bySubj[0]?.mean ?? null,
      weakSubject: bySubj.length > 1 ? bySubj[bySubj.length - 1].subject : null, weakSubjectMean: bySubj.length > 1 ? bySubj[bySubj.length - 1].mean : null,
      change: prevVals.length && nowSame.length ? r1(mean(nowSame) - mean(prevVals)) : null,
    };
  });
  const means = out.map((x) => x.mean ?? -1);
  out.forEach((x) => { x.rank = means.filter((m) => m > (x.mean ?? -1)).length + 1; });
  return out.sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true }));
}

/** Male / Female (and other) comparison, overall and per subject. */
export function genderTable(rows, passMark) {
  const groups = new Map();
  rows.forEach((r) => { const g = genderOf(r); if (!g) return; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); });
  const names = [...groups.keys()].sort();
  const overall = names.map((g) => ({ name: g, ...describe(groups.get(g).map((r) => r.avg), passMark) }));
  const subjects = subjectTable(rows, passMark, null).map((s) => {
    const row = { subject: s.subject, code: s.code };
    names.forEach((g) => {
      const vals = groups.get(g).map((r) => (r.subjects || []).find((x) => x.subject === s.subject)).filter((x) => x && scored(x)).map((x) => Number(x.score) || 0);
      row[g] = vals.length ? r1(mean(vals)) : null;
    });
    return row;
  });
  return { names, overall, subjects, unknown: rows.filter((r) => !genderOf(r)).length };
}

/** Per learner: rank, average, change, subjects passed / failed, best / weakest subject vs the subject mean, flag. */
export function learnerTable(rows, passMark, prev = null, subjects = null) {
  const subj = subjects || subjectTable(rows, passMark, null);
  const subjMean = new Map(subj.map((s) => [s.subject, s.mean]));
  const avgs = rows.map((r) => Number(r.avg) || 0);
  const classAvgs = new Map();
  rows.forEach((r) => { const c = classOf(r); if (!c) return; if (!classAvgs.has(c)) classAvgs.set(c, []); classAvgs.get(c).push(Number(r.avg) || 0); });
  return rows.map((r) => {
    const sat = (r.subjects || []).filter(scored).map((s) => ({ subject: s.subject, code: s.code || "", v: Number(s.score) || 0, diff: subjMean.get(s.subject) == null ? null : r1((Number(s.score) || 0) - subjMean.get(s.subject)) }));
    const rel = [...sat].filter((x) => x.diff != null).sort((a, b) => b.diff - a.diff);
    const p = prev?.byStudent?.get(String(r.studentId));
    const change = p == null ? null : r1(r.avg - p);
    const failed = sat.filter((x) => x.v < passMark).length;
    const ca = classAvgs.get(classOf(r)) || [];
    const flag = r.avg < 40 ? "support" : change != null && change <= -10 ? "drop" : change != null && change >= 10 ? "improved" : r.avg >= 75 ? "top" : null;
    return {
      studentId: r.studentId, name: nameOf(r), className: classOf(r) || "—", gender: genderOf(r), admissionNo: r.student?.admissionNo || "",
      avg: r1(r.avg), grade: r.grade?.grade || r.grade?.label || "", result: r.result || "",
      rank: avgs.filter((v) => v > (Number(r.avg) || 0)).length + 1, of: rows.length,
      classRank: ca.filter((v) => v > (Number(r.avg) || 0)).length + 1, classOf: ca.length,
      prev: p == null ? null : r1(p), change,
      sat: sat.length, passed: sat.length - failed, failed,
      best: rel[0] || null, weakest: rel.length > 1 ? rel[rel.length - 1] : null,
      flag,
    };
  });
}

/** The N best learners in each subject (ties keep the earlier learner). */
export function topPerSubject(rows, n = 3) {
  const out = new Map();
  rows.forEach((r) => (r.subjects || []).forEach((s) => {
    if (!scored(s)) return;
    if (!out.has(s.subject)) out.set(s.subject, { subject: s.subject, code: s.code || "", list: [] });
    out.get(s.subject).list.push({ name: nameOf(r), className: classOf(r) || "—", score: Number(s.score) || 0 });
  }));
  return [...out.values()].map((e) => ({ ...e, list: e.list.sort((a, b) => b.score - a.score).slice(0, n) }))
    .sort((a, b) => compareSubjectCodes(a.code, b.code) || a.subject.localeCompare(b.subject));
}

/** One learner's subjects against the subject mean (and the class mean of each subject). */
export function learnerProfile(row, rows, passMark) {
  const same = rows.filter((r) => classOf(r) === classOf(row));
  const all = subjectTable(rows, passMark, null);
  const cls = subjectTable(same, passMark, null);
  const allM = new Map(all.map((s) => [s.subject, s]));
  const clsM = new Map(cls.map((s) => [s.subject, s]));
  return (row.subjects || []).filter((s) => s.status !== "spare").map((s) => {
    const has = scored(s);
    const v = has ? Number(s.score) || 0 : null;
    const a = allM.get(s.subject), c = clsM.get(s.subject);
    const vals = rows.map((r) => (r.subjects || []).find((x) => x.subject === s.subject)).filter((x) => x && scored(x)).map((x) => Number(x.score) || 0);
    return {
      subject: s.subject, code: s.code || "", score: v, display: has ? `${Math.floor(v + 1e-9)}` : (s.display && s.display !== `${s.score}%` ? s.display : s.optional ? "—" : "AB"),
      mean: a?.mean ?? null, classMean: c?.mean ?? null, highest: a?.highest ?? null,
      diff: v == null || a?.mean == null ? null : r1(v - a.mean),
      position: v == null ? null : vals.filter((x) => x > v).length + 1, of: vals.length,
    };
  }).sort((a, b) => compareSubjectCodes(a.code, b.code) || a.subject.localeCompare(b.subject));
}

/** Plain-language findings for the Overview and the analysis print. */
export function keyFindings({ summary, subjects, classes, genders, learners, passMark }) {
  const out = [];
  if (summary?.n) {
    out.push(`${summary.n} learner${summary.n === 1 ? "" : "s"} averaged ${summary.mean}% (median ${summary.median}%); ${summary.passRate}% reached the pass mark of ${passMark}%.`);
    if (summary.change != null) out.push(summary.change >= 0 ? `The mean rose ${summary.change} marks from ${summary.prevLabel}.` : `The mean fell ${Math.abs(summary.change)} marks from ${summary.prevLabel}.`);
    if (summary.sd != null && summary.sd >= 15) out.push(`Results are widely spread (standard deviation ${summary.sd}); consider grouping for revision.`);
  }
  const ranked = [...(subjects || [])].filter((s) => s.mean != null).sort((a, b) => b.mean - a.mean);
  if (ranked.length) {
    const b = ranked[0], w = ranked[ranked.length - 1];
    out.push(`Strongest subject: ${b.code ? `${b.code} ` : ""}${b.subject} (${b.mean}%, ${b.passRate}% pass). Weakest: ${w.code ? `${w.code} ` : ""}${w.subject} (${w.mean}%, ${w.passRate}% pass).`);
    const down = [...subjects].filter((s) => s.change != null && s.change <= -5).sort((a, b) => a.change - b.change);
    if (down.length) out.push(`Dropped by 5 or more marks: ${down.slice(0, 4).map((s) => `${s.subject} (${s.change})`).join(", ")}.`);
    const up = [...subjects].filter((s) => s.change != null && s.change >= 5).sort((a, b) => b.change - a.change);
    if (up.length) out.push(`Improved by 5 or more marks: ${up.slice(0, 4).map((s) => `${s.subject} (+${s.change})`).join(", ")}.`);
  }
  const cr = [...(classes || [])].filter((c) => c.mean != null).sort((a, b) => b.mean - a.mean);
  if (cr.length > 1) out.push(`Best class: ${cr[0].name} (${cr[0].mean}%). The gap to ${cr[cr.length - 1].name} (${cr[cr.length - 1].mean}%) is ${r1(cr[0].mean - cr[cr.length - 1].mean)} marks.`);
  if (genders?.overall?.length === 2) {
    const [a, b] = genders.overall;
    if (a.mean != null && b.mean != null) out.push(a.mean === b.mean ? `${a.name} and ${b.name} learners averaged the same.` : `${a.mean > b.mean ? a.name : b.name} learners averaged ${r1(Math.abs(a.mean - b.mean))} marks higher.`);
  }
  if (learners?.length) {
    const support = learners.filter((l) => l.flag === "support").length;
    if (support) out.push(`${support} learner${support === 1 ? "" : "s"} averaged below 40% and need${support === 1 ? "s" : ""} support.`);
    const imp = learners.filter((l) => l.change != null && l.change >= 10).length;
    if (imp) out.push(`${imp} learner${imp === 1 ? "" : "s"} improved by 10 marks or more.`);
  }
  return out;
}

/** Colour for a mean in a heat map / bar (Savannah palette). */
export const heat = (v, passMark = 50) => (v == null ? "transparent" : v >= 75 ? "#1F4D3A" : v >= 60 ? "#3F7A5C" : v >= passMark ? "#D9A23A" : v >= passMark - 10 ? "#D97A3A" : "#B5502B");
export const heatText = (v, passMark = 50) => (v == null ? "inherit" : v >= passMark && v < 60 ? "#1C1917" : "#fff");
