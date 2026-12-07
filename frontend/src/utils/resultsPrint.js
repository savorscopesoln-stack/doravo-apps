/* =========================================================================
   RESULTS PRINT CENTRE (update 22) — document descriptions for the extra
   reports on Academics → Results and reports → Print centre.
   Each builder returns a spec for POST /documents/render (utils/serverPdf
   renderDocument): the server draws it in the Savannah house style with
   the letterhead, seal, QR code and its own registered verification code.

   ctx = { rows, passMark, gradingSystem, prev, title, year, terms, showPositions, scope, gradeHeader, refBase }
     rows   — the results rows of pages/reports.jsx (already filtered to the chosen class)
     prev   — the latest earlier result (utils/examHistory) or null
     scope  — "All classes" or the class name (shown on the document)
   All figures come from utils/resultsInsights.js, so they match the screen.
   Subjects are always listed in code order, smallest first (update 22).
========================================================================= */
import { gradeDistribution } from "./examAnalysis";
import {
  overallSummary, subjectTable, classTable, genderTable, learnerTable, topPerSubject, learnerProfile, keyFindings, r1, scored,
} from "./resultsInsights";
import { compareSubjectCodes } from "./subjectOrder";

const MAX_SUBJECT_COLS = 22;
const signed = (n) => (n == null ? "—" : n > 0 ? `+${n}` : String(n));
const pct = (n) => (n == null ? "—" : `${n}%`);
const word = (ctx, k, d) => (ctx.terms && ctx.terms[k]) || d;
const classesOf = (rows) => [...new Set(rows.map((r) => r.student?.studentClass).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
const subjectsInOrder = (rows) => {
  const code = new Map();
  rows.forEach((r) => (r.subjects || []).forEach((s) => { if (s.status === "spare") return; if (!code.has(s.subject) || (!code.get(s.subject) && s.code)) code.set(s.subject, s.code || ""); }));
  return [...code.entries()].map(([subject, c]) => ({ subject, code: c })).sort((a, b) => compareSubjectCodes(a.code, b.code) || a.subject.localeCompare(b.subject));
};
const head = (s) => (s.code ? String(s.code).slice(0, 9) : String(s.subject).split(/\s+/).map((w) => w.slice(0, 3)).join(" ").slice(0, 9));
const subjectKey = (subs) => (subs.some((s) => s.code) ? [{ heading: "Subject key", text: subs.map((s) => `${s.code || "—"} = ${s.subject}`).join("   ·   ") }] : []);
const base = (ctx, extra) => ({
  examinationName: ctx.title, academicYear: ctx.year, landscape: true, ...extra,
  ref: `${extra.ref || "results"}:${ctx.refBase || ""}:${ctx.scope || "all"}`,
});
const statsOf = (ctx, s) => [
  { label: word(ctx, "learners", "Learners"), value: String(s.n) },
  { label: "Mean", value: pct(s.mean), sub: s.change != null ? `${signed(s.change)} vs ${s.prevLabel}` : undefined },
  { label: "Median", value: pct(s.median) },
  { label: "Pass rate", value: pct(s.passRate), sub: `pass mark ${ctx.passMark}%` },
  { label: "Highest", value: pct(s.highest) },
  { label: "Lowest", value: pct(s.lowest) },
];
const signs = (ctx) => ["Prepared by: Examinations Officer", ...(ctx.signatories || ["Approved by: Principal"])];

/* 1. Full examination analysis — the summary report for staff meetings and the board. */
export function fullAnalysisSpec(ctx) {
  const { rows, passMark, gradingSystem, prev } = ctx;
  const s = overallSummary(rows, passMark, gradingSystem, prev);
  const subjects = subjectTable(rows, passMark, gradingSystem, prev);
  const classes = classTable(rows, passMark, prev);
  const genders = genderTable(rows, passMark);
  const learners = learnerTable(rows, passMark, prev, subjects);
  const grades = gradeDistribution(rows, gradingSystem);
  return base(ctx, {
    type: "analysis", title: "Examination Analysis Report", ref: "analysis-full",
    subtitle: `${ctx.scope} · ${s.n} ${word(ctx, "learners", "learners").toLowerCase()}${prev ? ` · compared with ${prev.label}` : ""}`,
    lines: [["Scope", ctx.scope], ["Mean", pct(s.mean)], ["Pass rate", pct(s.passRate)]],
    sections: [
      { stats: statsOf(ctx, s), statsPerRow: 6 },
      { heading: "Key findings", text: keyFindings({ summary: s, subjects, classes, genders, learners, passMark }).map((f, i) => `${i + 1}. ${f}`).join("\n") },
      { heading: "Grade distribution", bars: { items: grades.map((g) => ({ label: `Grade ${g.grade}`, value: g.count, sub: `${g.pct}%` })), unit: "", max: Math.max(1, ...grades.map((g) => g.count)) } },
      {
        heading: "Subject performance", aside: prev ? `Change against ${prev.label}` : "Rank 1 = highest mean",
        columns: [
          { key: "code", header: "Code" }, { key: "subject", header: "Subject" }, { key: "n", header: "Entries", align: "center" },
          { key: "mean", header: "Mean", align: "center" }, { key: "median", header: "Median", align: "center" }, { key: "sd", header: "SD", align: "center" },
          { key: "hi", header: "High", align: "center" }, { key: "lo", header: "Low", align: "center" }, { key: "pass", header: "Pass %", align: "center" },
          { key: "grade", header: ctx.gradeHeader || "Grade", align: "center" }, { key: "rank", header: "Rank", align: "center" },
          ...(prev ? [{ key: "chg", header: "Change", align: "center" }] : []), { key: "top", header: "Top learner" },
        ],
        rows: subjects.map((x) => ({ code: x.code || "—", subject: x.subject, n: x.n, mean: x.mean, median: x.median, sd: x.sd, hi: x.highest, lo: x.lowest, pass: `${x.passRate}%`, grade: x.grade || "—", rank: x.rank, chg: signed(x.change), top: x.topStudent ? `${x.topStudent} (${x.topScore})` : "—" })),
      },
      { heading: "Subject means", bars: { items: subjects.filter((x) => x.mean != null).map((x) => ({ label: `${x.code ? `${x.code} ` : ""}${x.subject}`, value: x.mean })), max: 100, unit: "%", mark: passMark } },
      ...(classes.length > 1 ? [{
        heading: "Class comparison", pageBreakBefore: true,
        columns: [{ key: "rank", header: "Rank", align: "center" }, { key: "name", header: "Class" }, { key: "n", header: "Entries", align: "center" }, { key: "mean", header: "Mean", align: "center" }, { key: "median", header: "Median", align: "center" }, { key: "pass", header: "Pass %", align: "center" }, { key: "hi", header: "Highest", align: "center" }, ...(prev ? [{ key: "chg", header: "Change", align: "center" }] : []), { key: "top", header: "Top learner" }, { key: "best", header: "Best subject" }, { key: "weak", header: "Weakest subject" }],
        rows: [...classes].sort((a, b) => a.rank - b.rank).map((c) => ({ rank: c.rank, name: c.name, n: c.n, mean: c.mean, median: c.median, pass: `${c.passRate}%`, hi: c.highest, chg: signed(c.change), top: `${c.top} (${c.topAvg})`, best: c.bestSubject ? `${c.bestSubject} (${c.bestSubjectMean})` : "—", weak: c.weakSubject ? `${c.weakSubject} (${c.weakSubjectMean})` : "—" })),
      }, classSubjectSection(rows, subjects)] : []),
      ...(genders.names.length >= 2 ? [{
        heading: "Boys and girls", aside: genders.unknown ? `${genders.unknown} without a gender left out` : undefined,
        columns: [{ key: "code", header: "Code" }, { key: "subject", header: "Subject" }, ...genders.names.map((g, i) => ({ key: `g${i}`, header: g, align: "center" }))],
        rows: [
          { code: "", subject: "Overall mean", ...Object.fromEntries(genders.overall.map((g, i) => [`g${i}`, `${g.mean} (${g.n})`])) },
          ...genders.subjects.map((x) => ({ code: x.code || "—", subject: x.subject, ...Object.fromEntries(genders.names.map((g, i) => [`g${i}`, x[g] ?? "—"])) })),
        ],
      }] : []),
      { signatures: signs(ctx) },
    ],
    filename: `examination-analysis-${ctx.scope}`,
  });
}

function classSubjectSection(rows, subjects) {
  const classes = classesOf(rows);
  const subs = subjects.slice(0, MAX_SUBJECT_COLS);
  const cell = (c, s) => {
    const vals = rows.filter((r) => r.student?.studentClass === c).map((r) => (r.subjects || []).find((x) => x.subject === s)).filter((x) => x && scored(x)).map((x) => Number(x.score) || 0);
    return vals.length ? r1(vals.reduce((a, b) => a + b, 0) / vals.length) : "—";
  };
  return {
    heading: "Class × subject means",
    columns: [{ key: "cls", header: "Class" }, ...subs.map((s, i) => ({ key: `s${i}`, header: head(s), align: "center" }))],
    rows: classes.map((c) => ({ cls: c, ...Object.fromEntries(subs.map((s, i) => [`s${i}`, cell(c, s.subject)])) })),
    totals: { cls: "All", ...Object.fromEntries(subs.map((s, i) => [`s${i}`, s.mean ?? "—"])) },
  };
}

/* 2. Class broadsheet — every learner, every subject (by code), total, mean, grade, positions; one class per page. */
export function broadsheetSpec(ctx) {
  const { rows, passMark, gradingSystem } = ctx;
  const subs = subjectsInOrder(rows).slice(0, MAX_SUBJECT_COLS);
  const classes = classesOf(rows);
  const groups = classes.length ? classes : ["All"];
  const all = [...rows].sort((a, b) => b.avg - a.avg);
  const overallRank = (r) => all.filter((x) => x.avg > r.avg).length + 1;
  const sections = [];
  groups.forEach((c, gi) => {
    const list = (c === "All" ? rows : rows.filter((r) => r.student?.studentClass === c)).slice().sort((a, b) => b.avg - a.avg);
    const st = subjectTable(list, passMark, gradingSystem, null);
    const meanOf = new Map(st.map((x) => [x.subject, x.mean]));
    sections.push({
      heading: c === "All" ? "Broadsheet" : `${c}`, aside: `${list.length} ${word(ctx, "learners", "learners").toLowerCase()} · mean ${r1(list.reduce((a, r) => a + r.avg, 0) / (list.length || 1))}%`,
      pageBreakBefore: gi > 0,
      columns: [
        ...(ctx.showPositions ? [{ key: "pos", header: "Pos", align: "center" }] : []),
        { key: "name", header: "Name" }, { key: "adm", header: "Adm" },
        ...subs.map((s, i) => ({ key: `s${i}`, header: head(s), align: "center" })),
        { key: "tot", header: "Total", align: "center" }, { key: "avg", header: "Mean", align: "center" }, { key: "gr", header: ctx.gradeHeader || "Grade", align: "center" },
        ...(ctx.showPositions && groups.length > 1 ? [{ key: "op", header: "Overall", align: "center" }] : []),
      ],
      rows: (ctx.showPositions ? list : [...list].sort((a, b) => String(a.student?.name || "").localeCompare(String(b.student?.name || "")))).map((r) => {
        const o = { pos: list.filter((x) => x.avg > r.avg).length + 1, name: r.student?.name || "", adm: r.student?.admissionNo || "", tot: Math.floor(Number(r.total) + 1e-9), avg: r1(r.avg), gr: r.grade?.grade || r.grade?.label || "—", op: overallRank(r) };
        subs.forEach((s, i) => { const x = (r.subjects || []).find((y) => y.subject === s.subject); o[`s${i}`] = !x ? "—" : scored(x) ? Math.floor(Number(x.score) + 1e-9) : (x.display && !String(x.display).endsWith("%") ? x.display : x.optional ? "—" : "AB"); });
        return o;
      }),
      totals: { name: "Subject mean", ...Object.fromEntries(subs.map((s, i) => [`s${i}`, meanOf.get(s.subject) ?? "—"])) },
    });
  });
  return base(ctx, {
    type: "list", title: "Class Broadsheet", ref: "broadsheet",
    subtitle: `${ctx.scope} · subjects by code${ctx.showPositions ? " · ranked by mean" : " · alphabetical"}`,
    lines: [["Scope", ctx.scope], ["Learners", String(rows.length)], ["Subjects", String(subs.length)]],
    sections: [...subjectKey(subs), ...sections, { signatures: signs(ctx) }],
    filename: `broadsheet-${ctx.scope}`,
  });
}

/* 3. Subject analysis — per subject statistics, grade counts per subject and the top learners in each. */
export function subjectAnalysisSpec(ctx) {
  const { rows, passMark, gradingSystem, prev } = ctx;
  const subjects = subjectTable(rows, passMark, gradingSystem, prev);
  const bands = (gradingSystem?.gradeBands || []).slice().sort((a, b) => Number(b.minScore) - Number(a.minScore)).map((b) => String(b.grade)).slice(0, 12);
  const tops = topPerSubject(rows, 3);
  return base(ctx, {
    type: "analysis", title: "Subject Analysis", ref: "subject-analysis",
    subtitle: `${ctx.scope} · ${subjects.length} subjects in code order`,
    lines: [["Scope", ctx.scope], ["Subjects", String(subjects.length)]],
    sections: [
      {
        heading: "Subject statistics",
        columns: [{ key: "code", header: "Code" }, { key: "subject", header: "Subject" }, { key: "n", header: "Entries", align: "center" }, { key: "mean", header: "Mean", align: "center" }, { key: "median", header: "Median", align: "center" }, { key: "sd", header: "SD", align: "center" }, { key: "q", header: "Middle half", align: "center" }, { key: "hi", header: "High", align: "center" }, { key: "lo", header: "Low", align: "center" }, { key: "pass", header: "Passed", align: "center" }, { key: "rate", header: "Pass %", align: "center" }, { key: "rank", header: "Rank", align: "center" }, ...(prev ? [{ key: "chg", header: "Change", align: "center" }] : [])],
        rows: subjects.map((x) => ({ code: x.code || "—", subject: x.subject, n: x.n, mean: x.mean, median: x.median, sd: x.sd, q: `${x.q1}–${x.q3}`, hi: x.highest, lo: x.lowest, pass: x.passCount, rate: `${x.passRate}%`, rank: x.rank, chg: signed(x.change) })),
      },
      ...(bands.length ? [{
        heading: "Grade count per subject",
        columns: [{ key: "code", header: "Code" }, { key: "subject", header: "Subject" }, ...bands.map((g, i) => ({ key: `g${i}`, header: g, align: "center" })), { key: "mg", header: "Mean grade", align: "center" }],
        rows: subjects.map((x) => ({ code: x.code || "—", subject: x.subject, ...Object.fromEntries(bands.map((g, i) => [`g${i}`, x.grades.get(g) || 0])), mg: x.grade || "—" })),
      }] : []),
      {
        heading: "Top three in each subject", pageBreakBefore: subjects.length > 12,
        columns: [{ key: "code", header: "Code" }, { key: "subject", header: "Subject" }, { key: "a", header: "1st" }, { key: "b", header: "2nd" }, { key: "c", header: "3rd" }],
        rows: tops.map((t) => ({ code: t.code || "—", subject: t.subject, ...Object.fromEntries(["a", "b", "c"].map((k, i) => [k, t.list[i] ? `${t.list[i].name} · ${t.list[i].className} (${t.list[i].score})` : "—"])) })),
      },
      { signatures: signs(ctx) },
    ],
    filename: `subject-analysis-${ctx.scope}`,
  });
}

/* 4. Class analysis — one page per class: figures, subject means, top five and who needs support. */
export function classAnalysisSpec(ctx) {
  const { rows, passMark, gradingSystem, prev } = ctx;
  const classes = classesOf(rows);
  const sections = [];
  classes.forEach((c, i) => {
    const list = rows.filter((r) => r.student?.studentClass === c);
    const s = overallSummary(list, passMark, gradingSystem, prev);
    const subj = subjectTable(list, passMark, gradingSystem, prev);
    const learners = learnerTable(list, passMark, prev, subj).sort((a, b) => b.avg - a.avg);
    const weak = learners.filter((l) => l.avg < Math.max(40, passMark - 10)).sort((a, b) => a.avg - b.avg);
    sections.push(
      { heading: c, pageBreakBefore: i > 0, stats: statsOf(ctx, s), statsPerRow: 6 },
      {
        heading: "Subjects", aside: prev ? `Change against ${prev.label}` : undefined,
        columns: [{ key: "code", header: "Code" }, { key: "subject", header: "Subject" }, { key: "n", header: "Entries", align: "center" }, { key: "mean", header: "Mean", align: "center" }, { key: "pass", header: "Pass %", align: "center" }, { key: "hi", header: "High", align: "center" }, { key: "lo", header: "Low", align: "center" }, { key: "rank", header: "Rank", align: "center" }, ...(prev ? [{ key: "chg", header: "Change", align: "center" }] : []), { key: "top", header: "Top learner" }],
        rows: subj.map((x) => ({ code: x.code || "—", subject: x.subject, n: x.n, mean: x.mean, pass: `${x.passRate}%`, hi: x.highest, lo: x.lowest, rank: x.rank, chg: signed(x.change), top: x.topStudent ? `${x.topStudent} (${x.topScore})` : "—" })),
      },
      {
        heading: ctx.showPositions ? "Top five" : "Highest averages",
        columns: [{ key: "n", header: "#", align: "center" }, { key: "name", header: "Name" }, { key: "avg", header: "Mean", align: "center" }, { key: "gr", header: ctx.gradeHeader || "Grade", align: "center" }, { key: "best", header: "Best subject" }],
        rows: learners.slice(0, 5).map((l, k) => ({ n: k + 1, name: l.name, avg: l.avg, gr: l.grade || "—", best: l.best ? `${l.best.subject} (${l.best.v})` : "—" })),
      },
      weak.length ? {
        heading: "Needs support",
        columns: [{ key: "name", header: "Name" }, { key: "avg", header: "Mean", align: "center" }, { key: "f", header: "Failed", align: "center" }, { key: "weak", header: "Weakest subject" }],
        rows: weak.slice(0, 15).map((l) => ({ name: l.name, avg: l.avg, f: `${l.failed} of ${l.sat}`, weak: l.weakest ? `${l.weakest.subject} (${l.weakest.v})` : "—" })),
      } : { heading: "Needs support", text: `No ${word(ctx, "learners", "learners").toLowerCase()} averaged below ${Math.max(40, passMark - 10)}%.` },
    );
  });
  return base(ctx, {
    type: "analysis", title: "Class Analysis", ref: "class-analysis",
    subtitle: `${classes.length} class${classes.length === 1 ? "" : "es"} · one page each`,
    lines: [["Classes", String(classes.length)], ["Learners", String(rows.length)]],
    sections: [...sections, { signatures: signs(ctx) }],
    filename: `class-analysis-${ctx.scope}`,
  });
}

/* 5. Grade distribution — overall, per class and per subject. */
export function gradeDistributionSpec(ctx) {
  const { rows, gradingSystem, passMark } = ctx;
  const overall = gradeDistribution(rows, gradingSystem);
  const grades = overall.map((g) => g.grade).slice(0, 14);
  const classes = classesOf(rows);
  const subjects = subjectTable(rows, passMark, gradingSystem, null);
  return base(ctx, {
    type: "analysis", title: "Grade Distribution", ref: "grade-distribution",
    subtitle: `${ctx.scope} · overall, by class and by subject`,
    lines: [["Scope", ctx.scope], ["Learners", String(rows.length)]],
    sections: [
      { heading: "Mean grades (all learners)", bars: { items: overall.map((g) => ({ label: `Grade ${g.grade}${g.label ? ` · ${g.label}` : ""}`, value: g.count, sub: `${g.pct}%` })), unit: "", max: Math.max(1, ...overall.map((g) => g.count)) } },
      ...(classes.length > 1 ? [{
        heading: "By class (mean grade of each learner)",
        columns: [{ key: "c", header: "Class" }, ...grades.map((g, i) => ({ key: `g${i}`, header: g, align: "center" })), { key: "n", header: "Total", align: "center" }],
        rows: classes.map((c) => { const d = gradeDistribution(rows.filter((r) => r.student?.studentClass === c), gradingSystem); return { c, ...Object.fromEntries(grades.map((g, i) => [`g${i}`, d.find((x) => x.grade === g)?.count || 0])), n: rows.filter((r) => r.student?.studentClass === c).length }; }),
        totals: { c: "All", ...Object.fromEntries(overall.slice(0, 14).map((g, i) => [`g${i}`, g.count])), n: rows.length },
      }] : []),
      {
        heading: "By subject (grade in each subject)",
        columns: [{ key: "code", header: "Code" }, { key: "s", header: "Subject" }, ...grades.map((g, i) => ({ key: `g${i}`, header: g, align: "center" })), { key: "n", header: "Entries", align: "center" }],
        rows: subjects.map((x) => ({ code: x.code || "—", s: x.subject, ...Object.fromEntries(grades.map((g, i) => [`g${i}`, x.grades.get(g) || 0])), n: x.n })),
      },
      { signatures: signs(ctx) },
    ],
    filename: `grade-distribution-${ctx.scope}`,
  });
}

/* 6. Top learners per subject (N each). */
export function topPerSubjectSpec(ctx, n = 5) {
  const tops = topPerSubject(ctx.rows, n);
  return base(ctx, {
    type: "list", title: `Top ${n} in Each Subject`, ref: `top-${n}-per-subject`, landscape: false,
    subtitle: `${ctx.scope} · subjects in code order`,
    lines: [["Scope", ctx.scope], ["Per subject", String(n)]],
    sections: [
      ...tops.map((t) => ({
        heading: `${t.code ? `${t.code} · ` : ""}${t.subject}`,
        columns: [{ key: "n", header: "#", align: "center" }, { key: "name", header: "Name" }, { key: "cls", header: "Class" }, { key: "sc", header: "Mark", align: "center" }],
        rows: t.list.map((l, i) => ({ n: i + 1, name: l.name, cls: l.className, sc: l.score })),
      })),
      { signatures: signs(ctx) },
    ],
    filename: `top-${n}-per-subject-${ctx.scope}`,
  });
}

/* 7. Most improved and biggest drops against the earlier result. */
export function improvementSpec(ctx) {
  const { rows, passMark, prev } = ctx;
  const learners = learnerTable(rows, passMark, prev).filter((l) => l.change != null);
  const up = [...learners].filter((l) => l.change > 0).sort((a, b) => b.change - a.change);
  const down = [...learners].filter((l) => l.change < 0).sort((a, b) => a.change - b.change);
  const cols = [{ key: "n", header: "#", align: "center" }, { key: "name", header: "Name" }, { key: "cls", header: "Class" }, { key: "was", header: prev ? prev.label.slice(0, 24) : "Before", align: "center" }, { key: "now", header: "Now", align: "center" }, { key: "chg", header: "Change", align: "center" }];
  const row = (l, i) => ({ n: i + 1, name: l.name, cls: l.className, was: l.prev, now: l.avg, chg: signed(l.change) });
  return base(ctx, {
    type: "analysis", title: "Most Improved Learners", ref: "improvement", landscape: false,
    subtitle: `${ctx.scope} · compared with ${prev ? prev.label : "the earlier result"}`,
    lines: [["Compared with", prev ? prev.label : "—"], ["Improved", String(up.length)], ["Dropped", String(down.length)]],
    sections: [
      { stats: [{ label: "Compared", value: String(learners.length) }, { label: "Improved", value: String(up.length) }, { label: "Dropped", value: String(down.length) }, { label: "Up 10+ marks", value: String(up.filter((l) => l.change >= 10).length) }] },
      up.length ? { heading: "Most improved", columns: cols, rows: up.slice(0, 40).map(row) } : { heading: "Most improved", text: "No learner improved." },
      down.length ? { heading: "Biggest drops", columns: cols, rows: down.slice(0, 25).map(row) } : { heading: "Biggest drops", text: "No learner dropped." },
      { signatures: signs(ctx) },
    ],
    filename: `most-improved-${ctx.scope}`,
  });
}

/* 8. Learners needing support — below the support line or failing half their subjects. */
export function supportListSpec(ctx) {
  const { rows, passMark, prev } = ctx;
  const line = Math.max(40, passMark - 10);
  const learners = learnerTable(rows, passMark, prev).filter((l) => l.avg < line || l.failed >= Math.max(3, Math.ceil(l.sat / 2))).sort((a, b) => String(a.className).localeCompare(String(b.className), undefined, { numeric: true }) || a.avg - b.avg);
  const failedBy = (id) => {
    const r = rows.find((x) => String(x.studentId) === String(id));
    // below the pass mark, plus papers they were registered for but missed (AB), all in code order
    const absent = (s) => !scored(s) && (s.status === "absent" || s.display === "AB");
    return (r?.subjects || []).filter((s) => (scored(s) && Number(s.score) < passMark) || absent(s)).sort((a, b) => compareSubjectCodes(a.code, b.code))
      .map((s) => `${s.code || s.subject} (${absent(s) ? "AB" : Math.floor(Number(s.score) + 1e-9)})`).join(", ");
  };
  return base(ctx, {
    type: "list", title: "Learners Needing Support", ref: "support-list",
    subtitle: `${ctx.scope} · below ${line}% or failing half their subjects`,
    lines: [["Scope", ctx.scope], ["Learners", String(learners.length)]],
    sections: learners.length ? [
      {
        heading: "Support list", aside: `Pass mark ${passMark}%`,
        columns: [{ key: "name", header: "Name" }, { key: "adm", header: "Adm" }, { key: "cls", header: "Class" }, { key: "avg", header: "Mean", align: "center" }, ...(prev ? [{ key: "chg", header: "Change", align: "center" }] : []), { key: "f", header: "Failed", align: "center" }, { key: "subs", header: "Below pass or absent (code, mark)" }],
        rows: learners.map((l) => ({ name: l.name, adm: l.admissionNo, cls: l.className, avg: l.avg, chg: signed(l.change), f: `${l.failed} of ${l.sat}`, subs: failedBy(l.studentId) || "—" })),
      },
      { heading: "Action", text: "Agree a support plan with each learner's class teacher and subject teachers: remedial lessons for the subjects listed, a parent meeting where the mean is below the support line, and a review after the next examination." },
      { signatures: signs(ctx) },
    ] : [{ heading: "Support list", text: `No ${word(ctx, "learners", "learners").toLowerCase()} are below ${line}% or failing half their subjects.` }],
    filename: `support-list-${ctx.scope}`,
  });
}

/* 9. Boys and girls. */
export function genderSpec(ctx) {
  const g = genderTable(ctx.rows, ctx.passMark);
  return base(ctx, {
    type: "analysis", title: "Gender Analysis", ref: "gender", landscape: false,
    subtitle: `${ctx.scope}${g.unknown ? ` · ${g.unknown} without a gender left out` : ""}`,
    lines: [["Scope", ctx.scope]],
    sections: g.names.length < 2 ? [{ heading: "Gender analysis", text: "Both genders are needed on the learners' records for this report." }] : [
      { stats: g.overall.flatMap((x) => [{ label: `${x.name} learners`, value: String(x.n) }, { label: `${x.name} mean`, value: pct(x.mean), sub: `pass ${x.passRate}%` }]) },
      {
        heading: "Overall",
        columns: [{ key: "g", header: "Gender" }, { key: "n", header: "Entries", align: "center" }, { key: "mean", header: "Mean", align: "center" }, { key: "median", header: "Median", align: "center" }, { key: "pass", header: "Pass %", align: "center" }, { key: "hi", header: "Highest", align: "center" }, { key: "lo", header: "Lowest", align: "center" }],
        rows: g.overall.map((x) => ({ g: x.name, n: x.n, mean: x.mean, median: x.median, pass: `${x.passRate}%`, hi: x.highest, lo: x.lowest })),
      },
      {
        heading: "By subject", aside: `Gap = ${g.names[0]} minus ${g.names[1]}`,
        columns: [{ key: "code", header: "Code" }, { key: "s", header: "Subject" }, ...g.names.map((n, i) => ({ key: `g${i}`, header: n, align: "center" })), { key: "gap", header: "Gap", align: "center" }],
        rows: g.subjects.map((x) => ({ code: x.code || "—", s: x.subject, ...Object.fromEntries(g.names.map((n, i) => [`g${i}`, x[n] ?? "—"])), gap: x[g.names[0]] != null && x[g.names[1]] != null ? signed(r1(x[g.names[0]] - x[g.names[1]])) : "—" })),
      },
      { signatures: signs(ctx) },
    ],
    filename: `gender-analysis-${ctx.scope}`,
  });
}

/* 10. Individual performance analysis — one page per learner (the same report as "My performance" on the download link). */
export function individualSpec(ctx, ids = null) {
  const { rows, passMark, gradingSystem, prev } = ctx;
  const all = ctx.allRows || rows;
  const subjects = subjectTable(all, passMark, gradingSystem, null);
  const learners = learnerTable(all, passMark, prev, subjects);
  const byId = new Map(learners.map((l) => [String(l.studentId), l]));
  const pick = (ids ? rows.filter((r) => ids.map(String).includes(String(r.studentId))) : rows)
    .slice().sort((a, b) => String(a.student?.studentClass || "").localeCompare(String(b.student?.studentClass || ""), undefined, { numeric: true }) || String(a.student?.name || "").localeCompare(String(b.student?.name || "")));
  const sections = [];
  pick.forEach((r, i) => {
    const l = byId.get(String(r.studentId));
    const prof = learnerProfile(r, all, passMark);
    const above = prof.filter((p) => p.diff != null && p.diff >= 5).map((p) => p.subject);
    const below = prof.filter((p) => p.diff != null && p.diff <= -5).map((p) => p.subject);
    sections.push(
      {
        heading: r.student?.name || "Learner", aside: [r.student?.admissionNo && `Adm. ${r.student.admissionNo}`, r.student?.studentClass].filter(Boolean).join(" · "), pageBreakBefore: i > 0,
        stats: [
          { label: "Mean", value: pct(l?.avg), sub: l?.grade ? `${ctx.gradeHeader || "Grade"} ${l.grade}` : undefined },
          { label: "Result", value: String(r.result || "—").slice(0, 40) },
          ctx.showPositions ? { label: "Class position", value: `${l?.classRank} of ${l?.classOf}` } : { label: "Subjects passed", value: `${l?.passed} of ${l?.sat}` },
          ctx.showPositions ? { label: "Overall position", value: `${l?.rank} of ${l?.of}` } : { label: "Above the mean", value: String(above.length), sub: `of ${prof.length}` },
          { label: "Change", value: signed(l?.change), sub: prev ? `vs ${prev.label}`.slice(0, 60) : "no earlier result" },
        ],
        statsPerRow: 5,
      },
      {
        heading: "Subject by subject",
        columns: [{ key: "code", header: "Code" }, { key: "s", header: "Subject" }, { key: "m", header: "Mark", align: "center" }, { key: "mean", header: "Mean (all)", align: "center" }, { key: "cm", header: "Class mean", align: "center" }, { key: "d", header: "Difference", align: "center" }, { key: "hi", header: "Highest", align: "center" }, ...(ctx.showPositions ? [{ key: "p", header: "Position", align: "center" }] : [])],
        rows: prof.map((p) => ({ code: p.code || "—", s: p.subject, m: p.display, mean: p.mean ?? "—", cm: p.classMean ?? "—", d: signed(p.diff), hi: p.highest ?? "—", p: p.position ? `${p.position} of ${p.of}` : "—" })),
      },
      { bars: { items: prof.filter((p) => p.score != null).map((p) => ({ label: `${p.code ? `${p.code} ` : ""}${p.subject}`, value: Math.floor(p.score + 1e-9), sub: p.mean != null ? `mean ${p.mean}` : undefined })), max: 100, unit: "%", mark: passMark } },
      { heading: "Remarks", text: [
        above.length ? `Strong against the group in ${above.slice(0, 4).join(", ")}.` : "",
        below.length ? `Needs more work in ${below.slice(0, 4).join(", ")}.` : "",
        l?.change != null ? (l.change > 0 ? `Up ${l.change} marks from ${prev.label}.` : l.change < 0 ? `Down ${Math.abs(l.change)} marks from ${prev.label}.` : `The same mean as ${prev.label}.`) : "",
      ].filter(Boolean).join(" ") || "A steady performance across the subjects." },
    );
  });
  const one = pick.length === 1;
  return base(ctx, {
    type: "analysis", title: one ? "Individual Performance Analysis" : "Individual Performance Analyses", ref: one ? `individual:${pick[0]?.studentId}` : "individual-all", landscape: false,
    subtitle: one ? `${pick[0]?.student?.name || ""} · ${pick[0]?.student?.studentClass || ""}` : `${ctx.scope} · ${pick.length} ${word(ctx, "learners", "learners").toLowerCase()}, one page each`,
    holderName: one ? pick[0]?.student?.name || null : null,
    lines: [["Learners", String(pick.length)], ["Scope", one ? pick[0]?.student?.studentClass || "" : ctx.scope]],
    sections,
    filename: one ? `performance-${pick[0]?.student?.name || "learner"}` : `individual-analyses-${ctx.scope}`,
  });
}

/* The Print centre catalogue: key, title, what it contains, builder, whether it needs an earlier result. */
export const ANALYSIS_REPORTS = [
  { key: "analysis", title: "Examination analysis", desc: "Headline figures, key findings, grade distribution, subject performance, class comparison, class × subject means and boys / girls.", build: fullAnalysisSpec },
  { key: "broadsheet", title: "Class broadsheet", desc: "Every learner and every subject (by code) with total, mean, grade and positions. One class per page, subject means at the foot.", build: broadsheetSpec },
  { key: "subjects", title: "Subject analysis", desc: "Statistics for every subject, grade counts per subject and the top three learners in each.", build: subjectAnalysisSpec },
  { key: "classes", title: "Class analysis", desc: "One page per class: figures, subject means and ranks, top five and who needs support.", build: classAnalysisSpec },
  { key: "grades", title: "Grade distribution", desc: "Mean grades overall and by class, and the grades in every subject.", build: gradeDistributionSpec },
  { key: "top", title: "Top 5 in each subject", desc: "The five best learners in every subject, in code order.", build: (ctx) => topPerSubjectSpec(ctx, 5) },
  { key: "improved", title: "Most improved", desc: "Learners who improved most, and the biggest drops, against the earlier result.", build: improvementSpec, needsPrev: true },
  { key: "support", title: "Needs support", desc: "Learners below the support line or failing half their subjects, with the subjects below pass.", build: supportListSpec },
  { key: "gender", title: "Gender analysis", desc: "Boys and girls compared overall and subject by subject.", build: genderSpec },
  { key: "individual", title: "Individual analyses", desc: "One page per learner: every subject against the mean and the class mean, position, change and remarks.", build: (ctx) => individualSpec(ctx) },
];
