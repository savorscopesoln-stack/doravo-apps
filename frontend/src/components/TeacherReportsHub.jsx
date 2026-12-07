import React, { useEffect, useState } from "react";
import { BarChart3, ListOrdered, Trophy, FileText, FileSpreadsheet, AlertTriangle, CalendarRange, FileBarChart } from "lucide-react";
import API from "../api";
import useInstitutionProfile from "../hooks/useInstitutionProfile";
import { Screen, PageHeader, Panel, Button, EmptyState, Skeleton } from "./dashboard/DashboardKit";

/* =========================================================================
   TEACHER REPORTS HUB — what a TEACHER sees after typing their username on the
   public Download page (/report-download).

   Students never get this screen: the server (POST /report-access/verify) only
   answers "teacher_ready" for a username that belongs to a teacher, and the
   endpoints below accept nothing but that teacher-only session (api.js attaches
   it from this tab's sessionStorage on this page).

   Three reports, each as PDF or Excel, for the examination the teacher picks:
     Subject Analysis · Overall Performance · Class Ranking
   They are the same files the Main Examination dashboard exports, so the
   numbers (and the Result column) always match.

   Was: a 760px-capped column (UI_RULES §2), hard-coded red error colours,
   plain text for loading, three stacked white boxes.
   Now: the dashboard page — kit header, the examination picker in a panel,
   the three reports as a card grid (icon, title, what's inside, PDF primary +
   Excel secondary buttons with spinners), kit error alert, skeleton loading
   and an empty state. The download itself is unchanged (the server sends the
   file; this only saves it).

   Props (unchanged): onExpired.
========================================================================= */
/* Without positions (CBE, CBET, international) the server lists candidates alphabetically with no
   rank column (utils/profileWording.js), so the cards say so. */
const reportsFor = (profile) => (profile.showPositions ? REPORTS : REPORTS.map((r) => (
  r.key === "subject-analysis" ? { ...r, title: `${profile.terms.subject} Analysis`, desc: `Every ${profile.terms.subject.toLowerCase()} by mean, with the result, highest and lowest marks and the ${profile.isCbet ? "competence" : "pass"} rate.` }
    : r.key === "overall-performance" ? { ...r, title: "Candidate Results", Icon: ListOrdered, desc: "Every candidate across the whole examination in alphabetical order, with marks, mean and result. No positions." }
      : { ...r, title: "Class Results", Icon: ListOrdered, desc: "Every candidate within their own class in alphabetical order, with marks, mean and result. No positions." })));

const REPORTS = [
  { key: "subject-analysis", title: "Subject Analysis", Icon: BarChart3, desc: "Every subject ranked by mean, with the Result, highest and lowest candidate and pass rate." },
  { key: "overall-performance", title: "Overall Performance", Icon: ListOrdered, desc: "Every candidate ranked across the whole examination, with marks per subject, mean and Result." },
  { key: "class-ranking", title: "Class Ranking", Icon: Trophy, desc: "Every candidate ranked within their own class, with marks per subject, mean and Result." },
];

const CSS = `
.trh-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: 16px; margin-top: 20px; }
.trh-card { display: flex; flex-direction: column; gap: 10px; padding: 18px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--card); box-shadow: var(--shadow-sm); }
.trh-icon { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 10px; background: var(--primary-tint); color: var(--primary); }
.trh-title { margin: 0; font-size: 15px; font-weight: 600; color: var(--text); }
.trh-desc { margin: 0; font-size: 13px; line-height: 1.55; color: var(--text-secondary); flex: 1; }
.trh-actions { display: flex; gap: 8px; flex-wrap: wrap; padding-top: 4px; }
.trh-actions .dc-btn { flex: 1 1 140px; justify-content: center; }
.trh-picker { display: flex; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
.trh-picker .dc-field { flex: 1 1 320px; }
.trh-hint { font-size: 12.5px; color: var(--text-muted); display: flex; align-items: center; gap: 6px; }
`;

export default function TeacherReportsHub({ onExpired }) {
  const profile = useInstitutionProfile();
  const reports = reportsFor(profile);
  const [exams, setExams] = useState(null); // null = loading
  const [examId, setExamId] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [error, setError] = useState("");

  const readError = async (err, fallback) => {
    if (err?.response?.status === 401) { onExpired?.(); return "Your session timed out. Please enter your username again."; }
    try {
      const text = await err?.response?.data?.text?.();
      if (text) return JSON.parse(text).message || fallback;
    } catch { /* keep the fallback */ }
    return err?.response?.data?.message || fallback;
  };

  useEffect(() => {
    let cancelled = false;
    API.get("/report-access/teacher/exams")
      .then((r) => {
        if (cancelled) return;
        const list = r.data?.exams || [];
        setExams(list);
        if (list.length) setExamId(String(list[0].id));
      })
      .catch(async (err) => { if (!cancelled) { setExams([]); setError(await readError(err, "Could not load the examinations. Please try again.")); } });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const download = async (report, format) => {
    setError("");
    const key = `${report.key}:${format}`;
    try {
      setBusyKey(key);
      const res = await API.get(`/report-access/teacher/reports/${report.key}/${format}`, { responseType: "blob", params: { examId } });
      const disposition = res.headers?.["content-disposition"] || "";
      const ext = format === "pdf" ? "pdf" : "xlsx";
      const name = /filename="?([^";]+)"?/i.exec(disposition)?.[1] || `${report.key}.${ext}`;
      // the file is built by the server — this only saves the response
      const url = window.URL.createObjectURL(new Blob([res.data], { type: res.headers?.["content-type"] || undefined }));
      const a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(await readError(err, "Could not prepare the report. Please try again."));
    } finally {
      setBusyKey("");
    }
  };

  const exam = (exams || []).find((e) => String(e.id) === String(examId));

  return (
    <Screen>
      <style>{CSS}</style>
      <PageHeader
        title="Examination reports"
        desc="For teachers only. Choose an examination, then download each report as a PDF or an Excel file."
        Icon={FileBarChart}
      />

      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}

      {exams === null ? (
        <>
          <Panel><Skeleton w={120} h={12} /><Skeleton h={40} style={{ marginTop: 10 }} /></Panel>
          <div className="trh-grid" aria-hidden="true">
            {reports.map((r) => (
              <div key={r.key} className="trh-card">
                <Skeleton w={36} h={36} r={10} /><Skeleton w="50%" h={14} /><Skeleton h={12} /><Skeleton w="80%" h={12} /><Skeleton h={36} style={{ marginTop: 6 }} />
              </div>
            ))}
          </div>
        </>
      ) : exams.length === 0 ? (
        <Panel>
          <EmptyState Icon={CalendarRange} title="No examinations to report on yet" hint="Reports appear here once an examination has results." />
        </Panel>
      ) : (
        <>
          <Panel>
            <div className="trh-picker">
              <label className="dc-field" htmlFor="tr-exam">
                <span className="dc-field-label">Examination</span>
                <select id="tr-exam" className="dc-select" value={examId} onChange={(e) => setExamId(e.target.value)}>
                  {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.name}{ex.academic_year ? ` · ${ex.academic_year}` : ""}</option>)}
                </select>
              </label>
              <span className="trh-hint"><CalendarRange size={14} />{exams.length} examination{exams.length === 1 ? "" : "s"} with results</span>
            </div>
          </Panel>

          <div className="trh-grid">
            {reports.map((r) => {
              const pdfBusy = busyKey === `${r.key}:pdf`;
              const xlsBusy = busyKey === `${r.key}:excel`;
              const off = !!busyKey || !examId;
              return (
                <section key={r.key} className="trh-card" aria-label={r.title}>
                  <span className="trh-icon"><r.Icon size={18} /></span>
                  <h3 className="trh-title">{r.title}</h3>
                  <p className="trh-desc">{r.desc}</p>
                  <div className="trh-actions">
                    <Button variant="primary" Icon={FileText} loading={pdfBusy} disabled={off} onClick={() => download(r, "pdf")}
                      aria-label={`Download ${r.title} as PDF${exam ? ` for ${exam.name}` : ""}`}>
                      {pdfBusy ? "Preparing…" : "PDF"}
                    </Button>
                    <Button Icon={FileSpreadsheet} loading={xlsBusy} disabled={off} onClick={() => download(r, "excel")}
                      aria-label={`Download ${r.title} as Excel${exam ? ` for ${exam.name}` : ""}`}>
                      {xlsBusy ? "Preparing…" : "Excel"}
                    </Button>
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
    </Screen>
  );
}
