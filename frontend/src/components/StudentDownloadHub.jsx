import React, { useEffect, useState } from "react";
import { FileText, ScrollText, AlertTriangle, Clock, TrendingUp, BarChart3 } from "lucide-react";
import API from "../api";
import StudentReport from "../pages/Student/StudentReport";
import TranscriptSheet from "./TranscriptSheet";
import PersonalReportPanel from "./PersonalReportPanel";
import { useDashboardStyles, Tabs, Button } from "./dashboard/DashboardKit";

/* =========================================================================
   STUDENT DOWNLOAD HUB — what a student sees after opening a report link
   (/r/…) or the public Download page (/report-download).

   `downloads` comes from the server (Report Download Link → "When can students
   download?"):  { mode: "report" | "transcript" | "both", opensAt, closesAt }
     report      → just the report form (with its own Download PDF button)
     transcript  → just the transcript download
     both        → two tabs: Report form | Transcript

   The transcript comes from GET /report-access/transcript with this tab's
   report-only session (api.js attaches it on these pages). The server checks
   the open/close window again on every download.

   Was: filled pill tabs; a hand-styled 420px card with inline link-buttons,
   hard-coded red errors and a "← Back" text link.
   Now: the dashboard's underline tabs (with icons) in a full-width bar that is
   hidden when printing; the transcript step is the kit's centred card — icon,
   title, the exam checklist as an outlined list with a "3 of 4 selected"
   count and Select all / Clear buttons, kit error alert, full-width primary
   button with a spinner, and the closing date with a clock icon. Once the
   transcript is shown, "Change exams" / "Back" is a kit button.
   Data flow, endpoints and the file download are unchanged.

   Update 22: individualised reports (My progress / My performance) appear as
   extra tabs when the school offers them (downloads.personalReports).

   Props (unchanged): downloads.
========================================================================= */
const fmtWhen = (iso) => {
  if (!iso) return "";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }); } catch { return ""; }
};

const CSS = `
.sdh-font, .sdh-font .dc-center { font-family: 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; -webkit-font-smoothing: antialiased; }
.sdh-bar { display: flex; justify-content: center; padding: 0 16px; background: var(--card); border-bottom: 1px solid var(--border); }
.sdh-bar .dc-tabs { margin-bottom: 0; border-bottom: 0; }
.sdh-card { text-align: left; }
.sdh-head { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
.sdh-icon { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 11px; background: var(--primary-tint); color: var(--primary); flex-shrink: 0; }
.sdh-title { margin: 0; font-size: 17px; font-weight: 600; letter-spacing: -0.01em; }
.sdh-sub { margin: 2px 0 0; font-size: 13.5px; color: var(--text-secondary); line-height: 1.5; }
.sdh-exams-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin: 18px 0 8px; }
.sdh-exams-label { font-size: 13px; font-weight: 600; color: var(--text); }
.sdh-count { font-size: 12.5px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.sdh-list { border: 1px solid var(--border); border-radius: var(--radius-sm); max-height: 220px; overflow: auto; }
.sdh-opt { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border-top: 1px solid var(--border); font-size: 13.5px; cursor: pointer; transition: background-color .15s ease; }
.sdh-opt:first-child { border-top: 0; }
.sdh-opt:hover { background: var(--hover); }
.sdh-opt input { width: 16px; height: 16px; margin: 1px 0 0; accent-color: var(--primary); flex-shrink: 0; cursor: pointer; }
.sdh-opt-meta { display: block; font-size: 12px; color: var(--text-muted); margin-top: 1px; }
.sdh-tools { display: flex; gap: 6px; margin-top: 8px; }
.sdh-go { width: 100%; justify-content: center; height: 42px; margin-top: 18px; }
.sdh-note { display: flex; align-items: center; justify-content: center; gap: 6px; margin: 12px 0 0; font-size: 12.5px; color: var(--text-muted); }
.sdh-back { display: flex; padding: 14px 16px 0; }
.sdh-pick { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 14px; padding: 12px 24px; border-bottom: 1px solid var(--border); background: var(--card); }
.sdh-pick-label { font-size: 13px; font-weight: 600; color: var(--text); display: inline-flex; gap: 8px; align-items: baseline; }
.sdh-chips { display: flex; flex-wrap: wrap; gap: 6px; flex: 1; min-width: 0; }
.sdh-chip { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border: 1px solid var(--border); border-radius: 999px; font-size: 12.5px; cursor: pointer; background: var(--bg); transition: background-color .15s ease, border-color .15s ease; }
.sdh-chip.is-on { border-color: #1F4D3A; background: rgba(31, 77, 58, 0.08); color: var(--text); }
.sdh-chip input { width: 14px; height: 14px; margin: 0; accent-color: #1F4D3A; cursor: pointer; }
.sdh-chip .sdh-opt-meta { display: inline; margin: 0; }
.sdh-loading { display: flex; gap: 6px; justify-content: center; padding: 14px 0 4px; }
.sdh-loading span { width: 8px; height: 8px; border-radius: 50%; background: #1F4D3A; opacity: .3; animation: sdh-dot 1s infinite ease-in-out; }
.sdh-loading span:nth-child(2) { animation-delay: .15s; } .sdh-loading span:nth-child(3) { animation-delay: .3s; }
@keyframes sdh-dot { 0%, 100% { opacity: .25; transform: translateY(0); } 50% { opacity: 1; transform: translateY(-3px); } }
@media (prefers-reduced-motion: reduce) { .sdh-loading span { animation: none; opacity: .6; } }
@media print { .dl-hub-tabs, .sdh-back, .sdh-pick { display: none !important; } }
`;

function TranscriptPanel({ closesAt }) {
  useDashboardStyles();
  const [busy, setBusy] = useState(true);         // loading the on-screen transcript (starts at once, update 21)
  const [error, setError] = useState("");
  const [view, setView] = useState(null);         // the transcript data — drawn on screen like a report card
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  // Exams the student may choose from (the school's allowed list). All are shown at first; they can narrow it down.
  const [exams, setExams] = useState([]);
  const [picked, setPicked] = useState([]);
  const [shown, setShown] = useState([]);         // the exam ids the transcript on screen was drawn for

  // Every exam ticked = no filter (the server then uses the school's full list).
  const paramsFor = (ids, all) => (all.length > 1 && ids.length < all.length ? { examIds: ids.join(",") } : undefined);

  const load = async (ids, all) => {
    setError(""); setDownloadError("");
    try {
      setBusy(true);
      const res = await API.get("/report-access/transcript-view", { params: paramsFor(ids, all) });
      setView(res.data);
      setShown(ids);
    } catch (err) {
      setView(null);
      setError(err?.response?.data?.message || "Could not load your transcript. Kindly check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  // Like the report form, the transcript is drawn as soon as the tab opens — no "View transcript" step.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let list = [];
      try { list = (await API.get("/report-access/transcript-exams")).data?.exams || []; } catch { list = []; }
      if (cancelled) return;
      const ids = list.map((e) => e.id);
      setExams(list); setPicked(ids);
      load(ids, list);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const changed = picked.length !== shown.length || picked.some((id) => !shown.includes(id));
  const nothingPicked = exams.length > 1 && picked.length === 0;

  // The Download button (on top of the transcript) asks for the PDF — that request is what the school's history records.
  const download = async () => {
    setDownloadError("");
    try {
      setDownloading(true);
      const res = await API.get("/report-access/transcript", { responseType: "blob", params: paramsFor(shown, exams) });
      const disposition = res.headers?.["content-disposition"] || "";
      const name = /filename="?([^";]+)"?/i.exec(disposition)?.[1] || view?.filename || "transcript.pdf";
      // the PDF is built by the server — this only saves the response
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (err) {
      let message = "Could not download your transcript. Kindly check your connection and try again.";
      try {
        const text = await err?.response?.data?.text?.();
        if (text) message = JSON.parse(text).message || message;
      } catch { /* keep the generic message */ }
      setDownloadError(message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <style>{CSS}</style>
      {/* exam choice: a slim bar above the transcript (only when the school allows more than one exam) */}
      {exams.length > 1 && (
        <div className="sdh-pick sdh-font" role="group" aria-label="Exams included">
          <span className="sdh-pick-label">Exams included <span className="sdh-count">{picked.length} of {exams.length}</span></span>
          <div className="sdh-chips">
            {exams.map((ex) => (
              <label key={ex.id} className={`sdh-chip${picked.includes(ex.id) ? " is-on" : ""}`}>
                <input type="checkbox" checked={picked.includes(ex.id)} onChange={() => toggle(ex.id)} />
                {ex.name}{(ex.academic_year || ex.term) ? <span className="sdh-opt-meta">{[ex.term, ex.academic_year].filter(Boolean).join(" · ")}</span> : null}
              </label>
            ))}
          </div>
          <Button size="sm" variant="primary" onClick={() => load(picked, exams)} loading={busy} disabled={busy || nothingPicked || !changed}>
            {nothingPicked ? "Choose an exam" : "Update transcript"}
          </Button>
        </div>
      )}

      {view && !error ? (
        <TranscriptSheet data={view} onDownload={download} downloading={downloading} error={downloadError} />
      ) : (
        <div className="dc-center sdh-font">
          <div className="dc-center-card sdh-card">
            <div className="sdh-head">
              <span className="sdh-icon"><ScrollText size={19} /></span>
              <div>
                <h1 className="sdh-title">Your transcript</h1>
                <p className="sdh-sub">{busy ? "Loading your examination results…" : "Your examination results could not be shown."}</p>
              </div>
            </div>
            {busy && <div className="sdh-loading" aria-hidden="true"><span /><span /><span /></div>}
            {error && <div className="dc-alert" role="alert" style={{ margin: "8px 0 0" }}><AlertTriangle size={16} /><span>{error}</span></div>}
            {!busy && error && <Button variant="primary" className="sdh-go" onClick={() => load(picked, exams)} disabled={nothingPicked}>Try again</Button>}
            {closesAt && <p className="sdh-note"><Clock size={13} />Downloads close on {fmtWhen(closesAt)}.</p>}
          </div>
        </div>
      )}
    </>
  );
}

/* Update 22: the individualised reports the school offers on the link (downloads.personalReports). */
const PERSONAL_TABS = [
  { key: "progress", label: "My progress", Icon: TrendingUp },
  { key: "performance", label: "My performance", Icon: BarChart3 },
];

export default function StudentDownloadHub({ downloads }) {
  useDashboardStyles();
  const mode = downloads?.mode || "report";
  const personal = Array.isArray(downloads?.personalReports) ? downloads.personalReports : [];
  const tabs = [
    ...(mode !== "transcript" ? [{ key: "report", label: "Report form", Icon: FileText }] : []),
    ...(mode !== "report" ? [{ key: "transcript", label: "Transcript", Icon: ScrollText }] : []),
    ...PERSONAL_TABS.filter((t) => personal.includes(t.key)),
  ];
  const [tab, setTab] = useState(tabs[0]?.key || "report");

  const body = tab === "transcript" ? <TranscriptPanel closesAt={downloads?.closesAt} />
    : tab === "progress" || tab === "performance" ? <PersonalReportPanel key={tab} kind={tab} closesAt={downloads?.closesAt} />
    : <StudentReport />;
  if (tabs.length < 2) return body;

  return (
    <>
      <style>{CSS}</style>
      <div className="dl-hub-tabs sdh-bar sdh-font">
        <Tabs value={tab} onChange={setTab} tabs={tabs} />
      </div>
      {body}
    </>
  );
}
