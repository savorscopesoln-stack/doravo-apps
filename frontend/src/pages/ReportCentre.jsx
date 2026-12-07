/* Academics → Report centre
   Every report an admin can download, in one place. Each card names the report, asks only for the
   options that report needs, and offers the formats the report supports:
     • server reports (main examinations, transcripts, attendance PDF, e-assessment registers) are
       downloaded as the server builds them;
     • list reports (registers, fees, gate, leave-outs, meals, graduation, voting, ranks) are built
       here from the same API the module pages use, then saved with downloadCsv / downloadPdf.
   A card only shows when the account has the page that owns the data; the API still enforces access. */
import React, { useEffect, useMemo, useState } from "react";
import useTenantPageAccess from "../hooks/useTenantPageAccess";
import { useNavigate } from "react-router-dom";
import {
  NotebookPen,
  FileDown, Search, FileText, FileSpreadsheet, Table2, BarChart3, GraduationCap, Wallet, CalendarCheck,
  Users, Vote, ArrowRight, ShoppingBag,
} from "lucide-react";
import API from "../api";
import { Screen, PageHeader, Panel, Button, Tabs, Toast, EmptyState } from "../components/dashboard/DashboardKit";
import { downloadCsv, downloadPdf } from "../utils/tableExport";
import { getStoredUser, hasPage } from "../permissions";

/* ---------------- helpers ---------------- */
const listOf = (d, ...keys) => {
  if (Array.isArray(d)) return d;
  for (const k of keys) if (Array.isArray(d?.[k])) return d[k];
  return [];
};
const day = (v) => (v ? String(v).slice(0, 10) : "");
const dateTime = (v) => (v ? new Date(v).toLocaleString() : "");
const money = (n) => (n == null || n === "" ? "" : Number(n).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 }));
const yesNo = (v) => (v ? "Yes" : "No");
const today = () => new Date().toISOString().slice(0, 10);
const fileSafe = (s) => String(s || "report").replace(/[^\w .-]+/g, "_").trim().slice(0, 90) || "report";

function saveBlob(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

/** Download a file the server builds; the server's filename wins. */
async function serverFile(path, params, fallbackName) {
  const res = await API.get(path, { params, responseType: "blob", noCache: true });
  const disposition = res.headers?.["content-disposition"] || "";
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  saveBlob(new Blob([res.data], { type: res.headers?.["content-type"] }), m ? decodeURIComponent(m[1]) : fallbackName);
}

/** Error text from a JSON or a blob error body. */
async function errorText(err, fallback) {
  const d = err?.response?.data;
  if (d instanceof Blob) {
    try { const j = JSON.parse(await d.text()); return j.message || fallback; } catch { return fallback; }
  }
  return d?.message || err?.message || fallback;
}

/** Save a table in the chosen format. */
async function saveTable(format, { title, subtitle, head, body, filename }) {
  if (!body.length) throw new Error("There is nothing to download for these options.");
  const args = { title, subtitle, head, body, filename: fileSafe(filename || title) };
  if (format === "csv") await downloadCsv(args);
  else await downloadPdf(args);
}

/* Option lists, loaded once per visit (cleared when the page opens). Names and ids only, never marks or money. */
const optionCache = new Map();
function loadOptions(key, loader) {
  if (!optionCache.has(key)) optionCache.set(key, loader().catch((e) => { optionCache.delete(key); throw e; }));
  return optionCache.get(key);
}

const OPTION_LOADERS = {
  exams: () => API.get("/main-exams").then((r) => listOf(r.data, "examinations", "data").map((e) => ({
    value: String(e.id), label: [e.name, e.term, e.academic_year].filter(Boolean).join(" · "),
  }))),
  examSubjects: (examId) => API.get(`/main-exams/${examId}/dashboard`).then((r) => (r.data?.subjects || []).map((s) => ({
    value: String(s.id), label: s.class_name ? `${s.subject} · ${s.class_name}` : s.year_of_study ? `${s.subject} · Year ${s.year_of_study}` : s.subject,
  }))),
  examStudents: (examId) => API.get(`/main-exams/${examId}/analytics/students`).then((r) => (r.data?.students || []).map((s) => ({
    value: String(s.student_id), label: `${s.name}${s.admission_no ? ` (${s.admission_no})` : ""}`,
  }))),
  // classes that actually sat one examination (names, as the analysis reports read them)
  examRollClasses: (examId) => API.get(`/main-exams/${examId}/analytics/insights`, { params: { only: "classes" } }).then((r) => (r.data?.classes || []).map((c) => ({
    value: c.name, label: `${c.name} (${c.candidates})`,
  }))),
  examClasses: () => API.get("/e-assessments/classes").then((r) => listOf(r.data, "data").map((c) => ({ value: String(c.id), label: c.name }))),
  classNames: () => API.get("/meta/classes").then((r) => listOf(r.data, "data", "classes")
    .map((c) => (typeof c === "string" ? c : c?.class_name || c?.name)).filter((c) => typeof c === "string" && c.trim())
    .map((c) => ({ value: c, label: c }))),
  attendanceClasses: () => API.get("/attendance-checkin/classes").then((r) => listOf(r.data, "classes").map((c) => ({ value: c, label: c }))),
  classStudents: (cls) => API.get("/students", { params: { classLevel: cls } }).then((r) => listOf(r.data, "data")
    .map((s) => ({ value: String(s.id), label: `${s.name}${s.admissionNo ? ` (${s.admissionNo})` : ""}` }))),
  assessments: () => API.get("/e-assessments").then((r) => listOf(r.data, "data", "assessments").map((a) => ({
    value: String(a.id), label: [a.title || a.name, a.class_name || a.className, day(a.start_time || a.startTime)].filter(Boolean).join(" · "),
  }))),
  elections: () => API.get("/student-council/elections").then((r) => listOf(r.data, "elections").map((e) => ({
    value: String(e.id), label: `${e.title}${e.status ? ` · ${String(e.status).toLowerCase()}` : ""}`,
  }))),
  ceremonies: () => API.get("/graduation/ceremonies").then((r) => (r.data?.ceremonies || []).map((c) => ({
    value: String(c.id), label: `${c.name}${c.graduation_year ? ` · ${c.graduation_year}` : ""} · ${c.status_label || c.status}`,
  }))),
};

/* ---------------- report catalogue ---------------- */
const MAIN_EXAM_REPORTS = [
  // update 26: the analysis reports (same figures as the Analytics tab). Optional: one class, and an earlier examination to compare with.
  { key: "analysis", title: "Examination analysis (board report)", desc: "Key findings, headline figures, score distribution, overall results, subjects and classes ranked, subject-by-class means, boys and girls, top candidates, who needs support and progress against an earlier examination. One class or all.", path: "analysis", scoped: true, compare: true },
  { key: "class-analysis", title: "Class analysis", desc: "Every class compared, then one page per class: headline figures, score bands, subject means against the whole examination, top ten and who needs support.", path: "class-analysis", scoped: true, compare: true },
  { key: "subject-top", title: "Top candidates per subject", desc: "The five highest marks in every subject (ties included), with class and grade.", path: "subject-top", scoped: true },
  { key: "needs-support", title: "Candidates needing support", desc: "Candidates well below the pass mark or below it in half their subjects, with the reason and their weakest subjects. One class or all.", path: "needs-support", scoped: true, compare: true },
  { key: "score-distribution", title: "Score distribution", desc: "Candidates in each 10-point band with cumulative percentages, quartiles, grade spread per subject and each class by band.", path: "score-distribution", scoped: true },
  { key: "individual-analysis", title: "Individual candidate analysis", desc: "One page per candidate: marks chart, every subject against the class and examination mean, position in each subject, progress and a written comment. Choose a class for big examinations (up to 400 pages per file).", path: "individual-analysis", scoped: true, compare: true },
  { key: "summary", title: "Examination summary", desc: "Candidates, means, pass rate, overall results, subject and class rankings, gender analysis and the nominal roll.", path: "summary" },
  { key: "subject-analysis", title: "Subject analysis", desc: "Every subject ranked by mean, with median, highest, lowest, pass rate and grades per subject.", path: "subject-analysis" },
  { key: "class-ranking", title: "Class performance ranking", desc: "Every candidate ranked within their own class, with marks per subject and the result.", path: "class-ranking" },
  { key: "overall-performance", title: "Candidate ranking (merit list)", desc: "All candidates ranked by overall average, with marks per subject.", path: "overall-performance" },
  { key: "grade-distribution", title: "Grade distribution", desc: "How many candidates got each overall result, and each grade per subject, from the Grading System.", path: "grade-distribution" },
  { key: "class-gender-analysis", title: "Class and gender analysis", desc: "Class means, boys against girls per class, and each subject's mean per class.", path: "class-gender-analysis" },
  { key: "exam-comparison", title: "Progress against an earlier examination", desc: "Subject means and every candidate's average now against an earlier examination, with the most improved.", needs: "compare", path: "exam-comparison" },
  { key: "missing-marks", title: "Absentees and missing marks", desc: "Every registered paper with no mark: absent candidates and marks still to come.", path: "missing-marks" },
  { key: "marking-progress", title: "Marking progress", desc: "Scripts marked and outstanding per online paper. Papers written on paper are marked by hand, so they are left out.", path: "marking-progress" },
  { key: "timetable", title: "Examination timetable", desc: "Every paper with date, time and venue.", path: "timetable" },
  { key: "subject-results", title: "Subject results", desc: "Every candidate's mark in one subject.", needs: "subject", path: (s) => `subjects/${s}/results` },
  { key: "question-analysis", title: "Question analysis", desc: "How candidates did on each question of one online paper. Papers written on paper have one mark per candidate, so there is no question breakdown.", needs: "subject", path: (s) => `subjects/${s}/question-analysis` },
  { key: "class-results", title: "Class results", desc: "Mark sheet for one class.", needs: "class", path: (s) => `classes/${s}/results` },
  { key: "student-result", title: "Candidate result slip", desc: "One candidate's results in every subject.", needs: "student", path: (s) => `students/${s}/result` },
  { key: "candidate-schedule", title: "Candidate examination schedule", desc: "One candidate's personal timetable.", needs: "student", path: (s) => `students/${s}/schedule` },
];

const needOf = (type) => MAIN_EXAM_REPORTS.find((r) => r.key === type)?.needs || null;
const reportOf = (type) => MAIN_EXAM_REPORTS.find((r) => r.key === type) || null;

const GROUPS = [
  { key: "exams", label: "Examinations", Icon: BarChart3 },
  { key: "teaching", label: "Teaching documents", Icon: NotebookPen },
  { key: "students", label: "Students and staff", Icon: Users },
  { key: "fees", label: "Fees", Icon: Wallet },
  { key: "market", label: "Marketplace", Icon: ShoppingBag },
  { key: "attendance", label: "Attendance and boarding", Icon: CalendarCheck },
  { key: "graduation", label: "Graduation", Icon: GraduationCap },
  { key: "voting", label: "Voting and ranks", Icon: Vote },
];

const REPORTS = [
  {
    id: "main-exam", group: "exams", page: "E-Assessments", title: "Main examination reports", tag: "Main examination",
    desc: "Examination analysis (board report), class analysis, top candidates per subject, candidates needing support, score distribution, individual candidate analysis, summary, subject and class rankings, grade distribution, class and gender analysis, progress against an earlier examination, absentees, marking progress, timetable, and results per subject, class or candidate.",
    fields: [
      { key: "exam", label: "Main examination", type: "select", source: "exams", wide: true },
      { key: "type", label: "Report", type: "select", initial: "summary", wide: true,
        options: MAIN_EXAM_REPORTS.map((r) => ({ value: r.key, label: r.title })) },
      { key: "subject", label: "Subject paper", type: "select", source: "examSubjects", dependsOn: "exam", wide: true, showIf: (v) => needOf(v.type) === "subject" },
      { key: "cls", label: "Class", type: "select", source: "examClasses", wide: true, showIf: (v) => needOf(v.type) === "class" },
      { key: "student", label: "Candidate", type: "select", source: "examStudents", dependsOn: "exam", wide: true, showIf: (v) => needOf(v.type) === "student" },
      { key: "compare", label: "Compare with (earlier examination)", type: "select", source: "exams", wide: true, showIf: (v) => needOf(v.type) === "compare" },
      { key: "scopeClass", label: "Class", type: "select", source: "examRollClasses", dependsOn: "exam", allLabel: "All classes", optional: true, wide: true, showIf: (v) => !!reportOf(v.type)?.scoped },
      { key: "compareWith", label: "Compare with (optional)", type: "select", source: "exams", allLabel: "No comparison", optional: true, wide: true, showIf: (v) => !!reportOf(v.type)?.compare },
    ],
    hint: (v) => MAIN_EXAM_REPORTS.find((r) => r.key === v.type)?.desc,
    formats: ["pdf", "excel"],
    run: (v, fmt) => {
      const r = MAIN_EXAM_REPORTS.find((x) => x.key === v.type) || MAIN_EXAM_REPORTS[0];
      const sel = { subject: v.subject, class: v.cls, student: v.student }[r.needs];
      const sub = typeof r.path === "function" ? r.path(sel) : r.path;
      if (r.needs === "compare" && String(v.compare) === String(v.exam)) throw new Error("Choose a different examination to compare with.");
      const params = r.needs === "compare" ? { compare: v.compare } : {};
      if (r.scoped && v.scopeClass) params.class = v.scopeClass;
      if (r.compare && v.compareWith) {
        if (String(v.compareWith) === String(v.exam)) throw new Error("Choose a different examination to compare with.");
        params.compare = v.compareWith;
      }
      return serverFile(`/main-exams/${v.exam}/reports/${sub}/${fmt}`, params, `${r.key}.${fmt === "excel" ? "xlsx" : "pdf"}`);
    },
  },
  {
    id: "transcripts", group: "exams", page: "E-Assessments", title: "Transcripts", tag: "Main examination",
    desc: "Official transcripts for the whole school, one class or one student, for one examination or all of them.",
    fields: [
      { key: "scope", label: "Who", type: "select", options: [{ value: "class", label: "One class" }, { value: "student", label: "One student" }, { value: "all", label: "Whole school" }], initial: "class" },
      { key: "className", label: "Class", type: "select", source: "classNames", showIf: (v) => v.scope !== "all" },
      { key: "studentId", label: "Student", type: "select", source: "classStudents", dependsOn: "className", showIf: (v) => v.scope === "student" },
      { key: "examId", label: "Examination", type: "select", source: "exams", allLabel: "All examinations", optional: true },
      { key: "separate", label: "Files", type: "select", options: [{ value: "", label: "One combined PDF" }, { value: "1", label: "One file per student" }], showIf: (v) => v.scope !== "student", optional: true },
    ],
    formats: ["download"],
    run: (v) => serverFile("/main-exams/transcripts/download", {
      scope: v.scope || "class",
      className: v.scope === "all" ? undefined : v.className,
      studentId: v.scope === "student" ? v.studentId : undefined,
      examId: v.examId || "all",
      separate: v.separate && v.scope !== "student" ? 1 : undefined,
    }, "transcripts.pdf"),
  },
  {
    id: "ea-attendance", group: "exams", page: "E-Assessments", title: "E-assessment attendance register", tag: "E-assessment",
    desc: "Who sat an e-assessment, when they started and submitted.",
    fields: [{ key: "assessment", label: "E-assessment", type: "select", source: "assessments" }],
    formats: ["pdf"],
    run: (v) => serverFile(`/e-assessments/admin/${v.assessment}/attendance-pdf`, { tz: Intl.DateTimeFormat().resolvedOptions().timeZone }, "attendance.pdf"),
  },
  {
    id: "results-analysis", group: "exams", page: "Reports", title: "Results reports with analysis", tag: "Results",
    desc: "Report cards, merit lists, grade spread, trends, predictions and notes for any e-assessment or main examination.",
    link: "/reports",
  },

  /* teaching documents (update 27) */
  {
    id: "prof-docs-compliance", group: "teaching", page: "Professional Documents", title: "Professional documents submission report", tag: "Professional documents",
    desc: "Every teaching assignment for the term: whether its scheme of work and record of work covered are submitted and approved, the lesson plans made, and the teachers still to submit.",
    fields: [
      { key: "term", label: "Term", type: "select", initial: "1", options: [1, 2, 3].map((t) => ({ value: String(t), label: `Term ${t}` })) },
      { key: "year", label: "Year", type: "select", initial: String(new Date().getFullYear()), options: [-1, 0, 1].map((d) => { const y = String(new Date().getFullYear() + d); return { value: y, label: y }; }) },
    ],
    formats: ["pdf", "excel"],
    run: (v, fmt) => serverFile(`/prof-docs/compliance/${fmt}`, { term: v.term || 1, year: v.year || new Date().getFullYear() }, `professional-documents-submission.${fmt === "excel" ? "xlsx" : "pdf"}`),
  },
  {
    id: "prof-docs-open", group: "teaching", page: "Professional Documents", title: "Schemes of work, lesson plans and records of work", tag: "Professional documents",
    desc: "Each teacher's documents download from the Professional documents page as PDF, Word or Excel, with the approval stamp once approved.",
    link: "/professional-documents", linkLabel: "Open professional documents",
  },

  /* Contributors marketplace (update 33) */
  {
    id: "market-purchases", group: "market", page: "Marketplace", title: "Marketplace purchases", tag: "Marketplace",
    desc: "Every marketplace order with its M-Pesa receipt and who bought it, the total paid, and the papers in the school library with their licence numbers and how often each was used.",
    fields: [
      { key: "from", label: "From", type: "date", optional: true },
      { key: "to", label: "To", type: "date", optional: true },
    ],
    formats: ["pdf", "excel"],
    run: (v, fmt) => serverFile(`/market/shop/report/${fmt}`, { from: v.from || undefined, to: v.to || undefined }, `marketplace-purchases.${fmt === "excel" ? "xlsx" : "pdf"}`),
  },
  {
    id: "market-papers", group: "market", page: "Marketplace", title: "Bought papers and marking schemes", tag: "Marketplace",
    desc: "Each bought paper and its marking scheme download from the Marketplace library as PDF or Word with the school letterhead.",
    link: "/marketplace", linkLabel: "Open the marketplace",
  },

  /* Live Classes (update 35, module "live") */
  {
    id: "live-attendance", group: "attendance", page: "Live Classes", title: "Live lesson attendance", tag: "Live Classes",
    desc: "Every live lesson of the last 60 days with students joined, learner minutes and the most at once, and for each lesson every student's minutes, share of the lesson and present / partly / brief. Download as PDF or CSV with the school letterhead from the Live Classes page.",
    link: "/live", linkLabel: "Open Live Classes",
  },

  /* students and staff */
  {
    id: "students", group: "students", page: "Students", title: "Student register",
    desc: "Every student with class, year, gender, contacts and status.",
    fields: [{ key: "cls", label: "Class", type: "select", source: "classNames", allLabel: "All classes", optional: true },
      { key: "status", label: "Status", type: "select", optional: true, options: [{ value: "", label: "All" }, { value: "active", label: "Active" }, { value: "graduated", label: "Graduated" }, { value: "other", label: "Other" }] }],
    formats: ["pdf", "csv"],
    run: async (v, fmt) => {
      const { data } = await API.get("/records", { params: { type: "students", page: 1, limit: 2000 }, noCache: true });
      let rows = data?.records || [];
      if (v.cls) rows = rows.filter((s) => String(s.studentClass || "").toLowerCase() === v.cls.toLowerCase());
      if (v.status) rows = rows.filter((s) => {
        const st = String(s.status || "").toLowerCase();
        return v.status === "other" ? st !== "active" && st !== "graduated" : st === v.status;
      });
      const head = ["Adm. no", "Name", "Class", "Year", "Gender", "Phone", "Email", "Status"];
      await saveTable(fmt, {
        title: "Student register", subtitle: [v.cls || "All classes", v.status ? `Status: ${v.status}` : "", `${rows.length} students`].filter(Boolean).join(" · "),
        head, body: rows.map((s) => [s.admissionNo, s.name, s.studentClass, s.yearOfStudy, s.gender, s.phone, s.email, s.status]),
      });
    },
  },
  {
    id: "teachers", group: "students", page: "Teachers", title: "Teacher register",
    desc: "Every teacher with staff number, subject and contacts.",
    formats: ["pdf", "csv"],
    run: async (_v, fmt) => {
      const { data } = await API.get("/records", { params: { type: "teachers", page: 1, limit: 2000 }, noCache: true });
      const rows = data?.records || [];
      const pick = (t, ...k) => k.map((x) => t[x]).find((x) => x != null && x !== "") ?? "";
      await saveTable(fmt, {
        title: "Teacher register", subtitle: `${rows.length} teachers`,
        head: ["Staff no", "Name", "Subject", "Phone", "Email"],
        body: rows.map((t) => [pick(t, "staffId", "staffNo", "tscNo"), t.name, pick(t, "subject", "subjects", "department"), pick(t, "phone"), pick(t, "email")]),
      });
    },
  },
  {
    id: "ranks-staff", group: "voting", page: "Teachers", title: "Staff ranks", desc: "Principal, deputies, deans, HODs and every other staff rank.",
    formats: ["pdf", "csv"],
    run: async (_v, fmt) => {
      const { data } = await API.get("/ranks/holders", { params: { kind: "teacher" }, noCache: true });
      await saveTable(fmt, {
        title: "Staff ranks", subtitle: `${(data?.holders || []).length} holders`,
        head: ["Rank", "Name", "Staff no", "Note", "Since"],
        body: (data?.holders || []).map((h) => [h.rank_name, h.name, h.number, h.note, day(h.assigned_at)]),
      });
    },
  },
  {
    id: "ranks-students", group: "voting", page: "Students", title: "Student leaders",
    desc: "Student ranks (captain, prefects …) and the elected council from published voting results.",
    formats: ["pdf", "csv"],
    run: async (_v, fmt) => {
      const { data } = await API.get("/ranks/holders", { params: { kind: "student" }, noCache: true });
      const body = [
        ...(data?.holders || []).map((h) => [h.rank_name, h.name, h.number, h.studentClass, "Assigned", h.note || ""]),
        ...(data?.council || []).map((c) => [c.post_title, c.name, c.admissionNo, c.studentClass, `Elected: ${c.election_title}`, `${c.votes} votes${c.tie ? " (tie)" : ""}`]),
      ];
      await saveTable(fmt, { title: "Student leaders", subtitle: `${body.length} positions`, head: ["Position", "Name", "Adm. no", "Class", "Source", "Note"], body });
    },
  },

  /* fees */
  {
    id: "fee-balances", group: "fees", page: "Fees", title: "Fee balances",
    desc: "Charged, paid and balance for every student, with overdue amounts and lock status.",
    fields: [
      { key: "filter", label: "Students", type: "select", initial: "all", options: [
        { value: "all", label: "All students" }, { value: "owing", label: "Owing" }, { value: "overdue", label: "Overdue" },
        { value: "locked", label: "Locked" }, { value: "credit", label: "In credit" }, { value: "clear", label: "Cleared" }] },
      { key: "cls", label: "Class", type: "select", source: "classNames", allLabel: "All classes", optional: true },
    ],
    formats: ["pdf", "csv"],
    run: async (v, fmt) => {
      const { data } = await API.get("/student-fees/admin/students", { params: { filter: v.filter || "all", class: v.cls || "" }, noCache: true });
      const rows = listOf(data, "students", "rows");
      const total = rows.reduce((a, r) => a + (Number(r.balance) || 0), 0);
      await saveTable(fmt, {
        title: "Fee balances", subtitle: `${v.cls || "All classes"} · ${rows.length} students · total balance ${money(total)}`,
        head: ["Adm. no", "Name", "Class", "Charged", "Paid", "Balance", "Overdue", "Last paid", "Locked"],
        body: rows.map((r) => [r.admissionNo, r.name, r.studentClass, money(r.charged), money(r.paid), money(r.balance), money(r.overdue), day(r.lastPaidAt), yesNo(r.locked)]),
      });
    },
  },
  {
    id: "fee-payments", group: "fees", page: "Fees", title: "Fee payments",
    desc: "Receipts in a date range, with channel, reference and status.",
    fields: [
      { key: "from", label: "From", type: "date", optional: true },
      { key: "to", label: "To", type: "date", optional: true },
      { key: "status", label: "Status", type: "select", optional: true, options: [{ value: "", label: "All" }, { value: "confirmed", label: "Confirmed" }, { value: "unmatched", label: "Unmatched" }, { value: "reversed", label: "Reversed" }] },
    ],
    formats: ["pdf", "csv"],
    run: async (v, fmt) => {
      const { data } = await API.get("/student-fees/admin/payments", { params: { from: v.from || undefined, to: v.to || undefined, status: v.status || undefined, limit: 2000 }, noCache: true });
      const rows = listOf(data, "payments");
      const total = rows.filter((p) => p.status === "confirmed").reduce((a, p) => a + (Number(p.amount) || 0), 0);
      await saveTable(fmt, {
        title: "Fee payments", subtitle: `${v.from || "start"} to ${v.to || "today"} · ${rows.length} payments · confirmed ${money(total)}`,
        head: ["Receipt", "Date", "Adm. no", "Student", "Class", "Amount", "Channel", "Reference", "Status"],
        body: rows.map((p) => [p.receiptNo, dateTime(p.paid_at), p.admission_no, p.student_name, p.student_class, money(p.amount), p.bankName || p.channelLabel, p.reference, p.status]),
      });
    },
  },
  {
    id: "fee-audit", group: "fees", page: "Fees", title: "Fees audit trail", desc: "The last 500 fee actions: who did what, and when.",
    formats: ["pdf", "csv"],
    run: async (_v, fmt) => {
      const { data } = await API.get("/student-fees/admin/audit", { params: { limit: 500 }, noCache: true });
      const rows = listOf(data, "audit", "entries", "rows");
      const detail = (d) => (d == null ? "" : typeof d === "string" ? d : Object.entries(d).map(([k, x]) => `${k}: ${typeof x === "object" ? JSON.stringify(x) : x}`).join("; "));
      await saveTable(fmt, {
        title: "Fees audit trail", subtitle: `${rows.length} entries`,
        head: ["When", "By", "Action", "Student", "Adm. no", "Detail"],
        body: rows.map((a) => [dateTime(a.created_at), a.actor, a.action, a.student_name, a.admission_no, detail(a.detail)]),
      });
    },
  },

  /* attendance and boarding */
  {
    id: "attendance", group: "attendance", page: "AttendanceReport", title: "Class attendance",
    desc: "Registers for one class over a date range: present, late, excused and absent per student. The PDF includes check-in photos.",
    fields: [
      { key: "cls", label: "Class", type: "select", source: "attendanceClasses" },
      { key: "from", label: "From", type: "date", initial: today },
      { key: "to", label: "To", type: "date", initial: today },
    ],
    formats: ["pdf", "csv"],
    run: async (v, fmt) => {
      const params = { class: v.cls, from: v.from || undefined, to: v.to || undefined };
      if (fmt === "pdf") return serverFile("/attendance-checkin/report.pdf", params, `attendance-${v.cls}.pdf`);
      const { data } = await API.get("/attendance-checkin/report", { params, noCache: true });
      const rows = data?.rows || [];
      await saveTable("csv", {
        title: `Attendance ${data?.className || v.cls}`, subtitle: `${data?.from} to ${data?.to} · ${(data?.sessions || []).length} registers`,
        head: ["Adm. no", "Name", "Present", "Late", "Excused", "Absent", "Rate %"],
        body: rows.map((r) => [r.student?.admissionNo, r.student?.name, r.totals?.present, r.totals?.late, r.totals?.excused, r.totals?.absent, r.totals?.rate ?? ""]),
      });
    },
  },
  {
    id: "gate", group: "attendance", page: "Gate", title: "Gate movements", desc: "Students who left or came back through the gate on a day.",
    fields: [{ key: "date", label: "Date", type: "date", initial: today }],
    formats: ["pdf", "csv"],
    run: async (v, fmt) => {
      const { data } = await API.get("/gate/report", { params: { date: v.date || today() }, noCache: true });
      const rows = data?.rows || [];
      await saveTable(fmt, {
        title: "Gate movements", subtitle: `${data?.date || v.date} · ${rows.length} movements`,
        head: ["Adm. no", "Student", "Class", "Leave type", "Out", "Checked out by", "Back", "Checked in by", "Status"],
        body: rows.map((r) => [r.admissionNo, r.student_name, r.studentClass, r.leave_type, dateTime(r.exit_time), r.exit_verified_by_name, dateTime(r.reentry_time), r.reentry_verified_by_name, r.gate_status]),
      });
    },
  },
  {
    id: "leave-outs", group: "attendance", page: "Leave-out", title: "Leave-out requests", desc: "Leave-out requests in a date range with type, duration and decision.",
    fields: [
      { key: "from", label: "From", type: "date", optional: true },
      { key: "to", label: "To", type: "date", optional: true },
    ],
    formats: ["pdf", "csv"],
    run: async (v, fmt) => {
      const [lo, st] = await Promise.all([
        API.get("/leave-outs", { noCache: true }),
        API.get("/students").catch(() => ({ data: [] })),
      ]);
      const names = new Map(listOf(st.data, "data").map((s) => [String(s.id), s]));
      const rows = listOf(lo.data, "data").filter((r) => {
        const d = day(r.request_date || r.created_at);
        return (!v.from || d >= v.from) && (!v.to || d <= v.to);
      });
      await saveTable(fmt, {
        title: "Leave-out requests", subtitle: `${v.from || "start"} to ${v.to || "today"} · ${rows.length} requests`,
        head: ["Requested", "Adm. no", "Student", "Class", "Type", "Duration", "Reason", "Status"],
        body: rows.map((r) => {
          const s = names.get(String(r.student_id)) || {};
          return [day(r.request_date || r.created_at), s.admissionNo, s.name, s.studentClass, r.leave_type, r.duration, r.locked ? "" : r.reason, r.status];
        }),
      });
    },
  },
  {
    id: "meals", group: "attendance", page: "Meals", title: "Meal cards", desc: "Every meal card with meals per day, meals left and status.",
    formats: ["pdf", "csv"],
    run: async (_v, fmt) => {
      const { data } = await API.get("/meals/all", { noCache: true });
      const rows = listOf(data, "data");
      await saveTable(fmt, {
        title: "Meal cards", subtitle: `${rows.length} cards`,
        head: ["Card", "Adm. no", "Name", "Class", "Meals / day", "Meals left", "Status"],
        body: rows.map((m) => [m.card_number, m.admissionNo, m.name, m.studentClass, m.meals_per_day, m.meals_remaining, m.status]),
      });
    },
  },

  /* graduation */
  {
    id: "grad-list", group: "graduation", page: "Graduation", title: "Graduation list",
    desc: "Prospective graduates, the tentative list or the final list of a ceremony, with marks, fees and clearance.",
    fields: [
      { key: "ceremony", label: "Ceremony", type: "select", source: "ceremonies" },
      { key: "list", label: "List", type: "select", initial: "final", options: [
        { value: "final", label: "Final list" }, { value: "tentative", label: "Tentative list" },
        { value: "included", label: "Current list (not yet published)" }, { value: "all", label: "All prospective graduates" }] },
    ],
    formats: ["pdf", "csv"],
    run: async (v, fmt) => {
      const { data } = await API.get(`/graduation/ceremonies/${v.ceremony}`, { noCache: true });
      const pick = { final: (x) => x.on_final, tentative: (x) => x.on_tentative, included: (x) => x.included, all: () => true }[v.list || "final"];
      const rows = (data?.candidates || []).filter(pick);
      const label = { final: "Final list", tentative: "Tentative list", included: "Current list", all: "Prospective graduates" }[v.list || "final"];
      await saveTable(fmt, {
        title: `${data?.ceremony?.name || "Graduation"} · ${label}`, subtitle: `${rows.length} students`,
        head: ["#", "Adm. no", "Name", "Class", "Mean %", "Grade", "Balance", "Clearance", "Gown", "Status"],
        body: rows.map((x, i) => [
          i + 1, x.admission_no, x.name, x.student_class, x.marks?.mean ?? "", x.marks?.grade || "", money(x.balance),
          [x.clear_library && "Library", x.clear_property && "Property", x.clear_deposit && "Deposit"].filter(Boolean).join(", ") || "None",
          x.gown?.state === "issued" ? `Issued${x.gown.number ? ` #${x.gown.number}` : ""}` : x.gown?.state === "returned" ? "Returned" : "Not issued",
          x.included ? "On list" : (x.failing || []).map((f) => (typeof f === "string" ? data?.rule_labels?.[f] || f : f.label)).join("; ") || "Not on list",
        ]),
      });
    },
  },
  {
    id: "grad-gowns", group: "graduation", page: "Graduation", title: "Gown register", desc: "Gowns issued and returned for a ceremony, with deposits.",
    fields: [{ key: "ceremony", label: "Ceremony", type: "select", source: "ceremonies" }],
    formats: ["pdf", "csv"],
    run: async (v, fmt) => {
      const { data } = await API.get(`/graduation/ceremonies/${v.ceremony}`, { noCache: true });
      const rows = (data?.candidates || []).filter((x) => x.gown && x.gown.state !== "not_issued");
      await saveTable(fmt, {
        title: `${data?.ceremony?.name || "Graduation"} · Gown register`, subtitle: `${rows.length} gowns`,
        head: ["Adm. no", "Name", "Class", "Gown no", "Size", "Deposit", "Issued", "Returned", "Condition", "Deposit refunded"],
        body: rows.map((x) => [x.admission_no, x.name, x.student_class, x.gown.number, x.gown.size, money(x.gown.deposit), day(x.gown.issued_at), day(x.gown.returned_at), x.gown.condition, yesNo(x.gown.deposit_refunded)]),
      });
    },
  },
  {
    id: "graduates", group: "graduation", page: "Graduation", title: "Graduate records", desc: "Every graduate by year and class.",
    formats: ["pdf", "csv"],
    run: async (_v, fmt) => {
      const { data } = await API.get("/graduations", { noCache: true });
      const rows = listOf(data, "data");
      await saveTable(fmt, {
        title: "Graduate records", subtitle: `${rows.length} graduates`,
        head: ["Year", "Adm. no", "Name", "Class"],
        body: rows.map((g) => [g.graduationYear, g.admissionNo, g.name, g.studentClass]),
      });
    },
  },

  /* voting */
  {
    id: "election-results", group: "voting", page: "Student Council", title: "Election results", desc: "Votes per candidate for every post, with turnout.",
    fields: [{ key: "election", label: "Election", type: "select", source: "elections" }],
    formats: ["pdf", "csv"],
    run: async (v, fmt) => {
      const { data } = await API.get(`/student-council/elections/${v.election}/live`, { noCache: true });
      const t = data?.turnout || {};
      const body = [];
      (data?.posts || []).forEach((p) => (p.candidates || []).forEach((c) => body.push([p.title, c.name, c.votes, `${c.pct ?? 0}%`, c.leading ? "Leading" : ""])));
      await saveTable(fmt, {
        title: "Election results", subtitle: `Turnout ${t.voted ?? 0} of ${t.registered ?? 0}${t.pct != null ? ` (${t.pct}%)` : ""} · ${String(data?.status || "").toLowerCase()}`,
        head: ["Post", "Candidate", "Votes", "Share", ""], body,
      });
    },
  },
  {
    id: "voting-blacklist", group: "voting", page: "Student Council", title: "Voting blacklist", desc: "Students barred from voting or viewing, with reasons and expiry.",
    formats: ["pdf", "csv"],
    run: async (_v, fmt) => {
      const { data } = await API.get("/student-council/blacklist", { params: { all: 1 }, noCache: true });
      const rows = data?.entries || [];
      await saveTable(fmt, {
        title: "Voting blacklist", subtitle: `${rows.length} entries`,
        head: ["Adm. no", "Name", "Class", "Election", "Bars voting", "Bars viewing", "Reason", "Expires", "Active"],
        body: rows.map((b) => [b.admissionNo, b.name, b.studentClass, b.election_title || "All elections", yesNo(b.bar_vote), yesNo(b.bar_view), b.reason, day(b.expires_at), yesNo(b.active)]),
      });
    },
  },
];

const FORMAT = {
  pdf: { label: "PDF", Icon: FileText },
  excel: { label: "Excel", Icon: FileSpreadsheet },
  csv: { label: "CSV", Icon: Table2 },
  download: { label: "Download", Icon: FileDown },
};

/* ---------------- fields ---------------- */
function SelectField({ field, values, onChange }) {
  const dep = field.dependsOn ? values[field.dependsOn] : null;
  const cacheKey = field.options ? null : `${field.source}:${dep || ""}`;
  const [state, setState] = useState({ key: null, options: [], error: "" });
  const waiting = field.dependsOn && !dep;

  useEffect(() => {
    if (!cacheKey || waiting) return undefined;
    let live = true;
    loadOptions(cacheKey, () => OPTION_LOADERS[field.source](dep))
      .then((options) => { if (live) setState({ key: cacheKey, options, error: "" }); })
      .catch(() => { if (live) setState({ key: cacheKey, options: [], error: "Could not load the list" }); });
    return () => { live = false; };
  }, [cacheKey, waiting, field.source, dep]);

  const options = field.options || (state.key === cacheKey ? state.options : []);
  const loading = !field.options && !waiting && state.key !== cacheKey;
  const placeholder = waiting ? `Choose ${field.dependsOn === "exam" ? "an examination" : "a class"} first`
    : loading ? "Loading…" : state.key === cacheKey && state.error ? state.error
    : field.allLabel || (options.length ? "Select…" : "Nothing to choose");

  return (
    <select className="dc-select" value={values[field.key] ?? ""} disabled={waiting || loading} aria-label={field.label}
      onChange={(e) => onChange(field.key, e.target.value)}>
      {!field.options && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

function ReportCard({ report, notify }) {
  const navigate = useNavigate();
  const [values, setValues] = useState(() => Object.fromEntries((report.fields || [])
    .filter((f) => f.initial !== undefined).map((f) => [f.key, typeof f.initial === "function" ? f.initial() : f.initial])));
  const [busy, setBusy] = useState(null);

  const set = (key, val) => setValues((v) => {
    const next = { ...v, [key]: val };
    (report.fields || []).forEach((f) => { if (f.dependsOn === key) next[f.key] = ""; });
    return next;
  });
  const shown = (report.fields || []).filter((f) => !f.showIf || f.showIf(values));
  const missing = shown.filter((f) => !f.optional && !values[f.key]);

  const run = async (fmt) => {
    if (missing.length) return notify(`Choose ${missing.map((f) => f.label.toLowerCase()).join(" and ")} first`, "error");
    setBusy(fmt);
    try {
      await report.run(values, fmt);
      notify(`${report.title} downloaded`);
    } catch (e) {
      notify(await errorText(e, "Could not build this report"), "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <article className="rc-card">
      <div className="rc-head">
        <h3 className="rc-title">{report.title}</h3>
        {report.tag && <span className="rc-tag">{report.tag}</span>}
      </div>
      <p className="rc-desc">{report.desc}</p>
      {shown.length > 0 && (
        <div className="rc-fields">
          {shown.map((f) => (
            <label key={f.key} className={`rc-field${f.wide ? " rc-field-wide" : ""}`}>
              <span className="dc-field-label">{f.label}{f.optional ? "" : " *"}</span>
              {f.type === "date"
                ? <input type="date" className="dc-input" value={values[f.key] || ""} onChange={(e) => set(f.key, e.target.value)} />
                : <SelectField field={f} values={values} onChange={set} />}
            </label>
          ))}
        </div>
      )}
      {report.hint && report.hint(values) && <p className="rc-hint">{report.hint(values)}</p>}
      <div className="rc-actions">
        {report.link ? (
          <Button size="sm" variant="primary" Icon={ArrowRight} onClick={() => navigate(report.link)}>{report.linkLabel || "Open results reports"}</Button>
        ) : report.formats.map((fmt) => {
          const F = FORMAT[fmt];
          return (
            <Button key={fmt} size="sm" variant={fmt === report.formats[0] ? "primary" : "secondary"} Icon={F.Icon}
              loading={busy === fmt} disabled={!!busy} onClick={() => run(fmt)}>{F.label}</Button>
          );
        })}
      </div>
    </article>
  );
}

/* ---------------- page ---------------- */
export default function ReportCentre() {
  const user = useMemo(() => getStoredUser(), []);
  const [group, setGroup] = useState("all");
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState(null);
  const notify = (msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => { optionCache.clear(); return () => optionCache.clear(); }, []);

  // update 13: a report whose page Doravo Finance has switched off (a module, or one feature such as Gate) is not listed.
  const { isAdminPageOff } = useTenantPageAccess();
  const allowed = useMemo(() => REPORTS.filter((r) => hasPage(user, r.page) && !isAdminPageOff(r.page)), [user, isAdminPageOff]);
  const q = query.trim().toLowerCase();
  const visible = allowed.filter((r) => (group === "all" || r.group === group)
    && (!q || `${r.title} ${r.desc} ${r.tag || ""}`.toLowerCase().includes(q)));
  const groups = GROUPS.filter((g) => allowed.some((r) => r.group === g.key));

  return (
    <Screen>
      <style>{RC_CSS}</style>
      <Toast toast={toast} />
      <PageHeader
        title="Report centre"
        Icon={FileDown}
        desc={`Every report you can download, in one place: ${allowed.length} reports. Choose the options and the format.`}
      />

      <div className="rc-toolbar">
        <Tabs value={group} onChange={setGroup} tabs={[
          { key: "all", label: "All", count: allowed.length },
          ...groups.map((g) => ({ key: g.key, label: g.label, Icon: g.Icon, count: allowed.filter((r) => r.group === g.key).length })),
        ]} />
        <label className="rc-search">
          <Search size={15} />
          <input className="dc-input" placeholder="Find a report" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Find a report" />
        </label>
      </div>

      {!visible.length ? (
        <EmptyState Icon={FileDown} title={allowed.length ? "No report matches" : "No reports available"}
          hint={allowed.length ? "Try another word or show all groups." : "Your account has no pages with downloadable reports."} />
      ) : (
        <div className="rc-groups">
          {groups.filter((g) => visible.some((r) => r.group === g.key)).map((g) => (
            <Panel key={g.key} title={g.label} Icon={g.Icon} desc={`${visible.filter((r) => r.group === g.key).length} reports`}>
              <div className="rc-grid">
                {visible.filter((r) => r.group === g.key).map((r) => <ReportCard key={r.id} report={r} notify={notify} />)}
              </div>
            </Panel>
          ))}
        </div>
      )}
    </Screen>
  );
}

const RC_CSS = `
.rc-toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px}
.rc-toolbar .dc-tabs{flex:1 1 100%;min-width:0;overflow-x:auto}
.rc-search{display:flex;align-items:center;gap:6px;color:var(--text-muted)}
.rc-search .dc-input{width:min(100%,240px)}
.rc-groups{display:grid;gap:20px}
.rc-grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr))}
.rc-card{display:flex;flex-direction:column;gap:10px;border:1px solid var(--border);border-radius:var(--radius-sm,10px);padding:14px;background:var(--card);min-width:0}
.rc-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.rc-title{margin:0;font-size:14.5px;font-weight:600;color:var(--text);line-height:1.35}
.rc-tag{flex:none;font-size:11px;font-weight:500;color:var(--text-secondary);border:1px solid var(--border);border-radius:999px;padding:2px 8px;white-space:nowrap}
.rc-desc{margin:0;font-size:13px;color:var(--text-secondary);line-height:1.45}
.rc-fields{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr))}
.rc-field{display:grid;gap:5px;min-width:0}
.rc-field-wide{grid-column:1/-1}
.rc-hint{margin:0;font-size:12.5px;color:var(--text-muted);line-height:1.45}
.rc-field .dc-select,.rc-field .dc-input{width:100%;min-width:0}
.rc-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:auto;padding-top:4px}
`;
