import React, { useEffect, useMemo, useState } from "react";
import API from "../../api";
import ExportButtons from "../ExportButtons";
import { Copy, ExternalLink, MessageCircle, History, ChevronDown, ChevronRight, Users, List } from "lucide-react";
import QRCode from "../../utils/QRCode";
import { useC, Modal, FieldLabel, ModalTextarea, SaveButton, fmtDateTime } from "./shared";
import { copyText, miniBtn } from "./LinksResult";
import ProfileStatusPanel from "./ProfileStatusPanel";

/* =========================================================================
   REPORT DOWNLOAD LINK — one link for the whole school (no per-student
   tokens, nothing to send out one by one).

   The link opens /report-download (pages/ReportDownload.jsx): the student
   types their username; if their profile is already filled in their report
   form opens with a Download PDF button, and if not they are first asked to
   fill in their details (like after their first login) and the download then
   unlocks. While downloads are closed they can still fill in their details; the
   "Profile status" list below shows who has and who has not. The page also shows the
   school logo, the government logo and the message typed in "Message on the download page".
   Share it however you like: copy it, send it on WhatsApp, put it on
   a notice board as the QR code, or paste it in a class group.
========================================================================= */

/* ISO <-> the value a <input type="datetime-local"> uses (the admin's own local time). */
const toLocalInput = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromLocalInput = (v) => (v ? new Date(v).toISOString() : null);
const fromServer = (d = {}) => ({
  mode: d.mode || "report", opensAt: toLocalInput(d.opensAt), closesAt: toLocalInput(d.closesAt), requirePhoto: d.requirePhoto !== false,
  transcriptExamIds: d.transcriptExamIds || [], notice: d.notice || "", personalReports: Array.isArray(d.personalReports) ? d.personalReports : ["progress", "performance"],
});

const MODE_OPTIONS = [
  { key: "report", label: "Report form" },
  { key: "transcript", label: "Transcript" },
  { key: "both", label: "Both" },
];

const KIND_LABEL = { report: "Report form", transcript: "Transcript", progress: "Progress report", performance: "Performance report" };
/* Update 22: individualised reports a learner can download from the link (backend utils/downloadAccess.js PERSONAL). */
const PERSONAL_OPTIONS = [
  { key: "progress", label: "Progress report", hint: "Every examination compared, subject by subject, with the change and trend." },
  { key: "performance", label: "Performance report", hint: "One examination against the class: class mean, class best and the learner's standing per subject." },
];
const SOURCE_LABEL = { "download-page": "Download page", "report-link": "Report link", "transcript-link": "Transcript link" };
const METHOD_LABEL = { pdf: "PDF", print: "Print", "transcript-pdf": "PDF", "progress-pdf": "PDF", "performance-pdf": "PDF" };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/* "Report form ×2 · Transcript ×1 · Individual ×1" for one learner's grouped row. */
const whatText = (row) => [
  row.reports ? `Report form ×${row.reports}` : null,
  row.transcripts ? `Transcript ×${row.transcripts}` : null,
  row.personal ? `Individual ×${row.personal}` : null,
].filter(Boolean).join(" · ") || "—";

const NOTICE_MAX = 1000;
const DEFAULT_MESSAGE =
  "Hello, you can download your report form here: {link} — type your username, update your details if asked, then tap Download PDF.";

export default function ReportDownloadLinkModal({ onClose, onToast }) {
  const C = useC();
  const link = useMemo(() => `${window.location.origin}/report-download`, []);
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const text = message.replace(/\{link\}/gi, link);
  const btn = miniBtn(C);

  /* What students may download, and when (utils/downloadAccess.js on the server). */
  const [access, setAccess] = useState({ mode: "report", opensAt: "", closesAt: "", requirePhoto: true, transcriptExamIds: [], notice: "", personalReports: ["progress", "performance"] });
  const [state, setState] = useState("open");
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let cancelled = false;
    API.get("/main-exams/download-access").then((r) => {
      if (cancelled) return;
      setAccess(fromServer(r.data));
      setState(r.data.state || "open");
      setLoaded(true);
    }).catch(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, []);

  const saveAccess = async () => {
    try {
      setSaving(true);
      const r = await API.put("/main-exams/download-access", {
        mode: access.mode, opensAt: fromLocalInput(access.opensAt), closesAt: fromLocalInput(access.closesAt),
        requirePhoto: access.requirePhoto, transcriptExamIds: access.transcriptExamIds, notice: access.notice, personalReports: access.personalReports,
      });
      setAccess(fromServer(r.data));
      setState(r.data.state || "open");
      onToast?.("Download settings saved", "success");
    } catch (err) {
      onToast?.(err?.response?.data?.message || "Could not save the download settings", "error");
    } finally { setSaving(false); }
  };

  /* Exams that can be shown on the transcript (none ticked = all exams). */
  const [exams, setExams] = useState([]);
  useEffect(() => {
    API.get("/main-exams").then((r) => setExams(r.data?.examinations || [])).catch(() => {});
  }, []);
  const toggleExam = (id) => setAccess((a) => ({
    ...a, transcriptExamIds: a.transcriptExamIds.includes(id) ? a.transcriptExamIds.filter((x) => x !== id) : [...a.transcriptExamIds, id],
  }));

  /* Download history: who downloaded which report form / transcript / individual report, and when.
     Update 22: listed BY LEARNER by default — a learner who downloads several times appears once, with the
     number of downloads and the last time; tap a row to see each download. "Every download" lists them all. */
  const [showHistory, setShowHistory] = useState(true);
  const [histView, setHistView] = useState("learner"); // learner | all
  const [history, setHistory] = useState({ items: [], total: 0, students: 0 });
  const [histLoading, setHistLoading] = useState(false);
  const [histError, setHistError] = useState("");
  const [histKind, setHistKind] = useState("all");
  const [histSearch, setHistSearch] = useState("");
  const [openRow, setOpenRow] = useState(null); // grouped row key
  const [rowDetail, setRowDetail] = useState({}); // key -> items | "loading" | "error"
  const kindParam = (k) => (k === "all" ? undefined : k);

  // Export = everything matching the current filter (not just the rows shown), with the school letterhead.
  const getHistoryExport = async () => {
    const base = { kind: kindParam(histKind), search: histSearch.trim() || undefined, limit: 500, group: histView === "learner" ? "student" : undefined };
    const all = [];
    for (let offset = 0; offset < 20000; offset += 500) {
      const r = await API.get("/main-exams/download-history", { params: { ...base, offset } });
      const items = r.data?.items || [];
      all.push(...items);
      if (items.length < 500) break;
    }
    if (histView === "learner") {
      return {
        head: ["Student", "Username", "Class", "Downloads", "Report forms", "Transcripts", "Individual reports", "First download", "Last download"],
        body: all.map((row) => [
          row.studentName || row.username || `#${row.studentId}`, row.username || "", row.studentClass || "",
          row.downloads, row.reports, row.transcripts, row.personal, fmtDateTime(row.firstAt), fmtDateTime(row.lastAt),
        ]),
      };
    }
    return {
      head: ["Student", "Username", "Class", "Document", "Method", "How", "When"],
      body: all.map((row) => [
        row.studentName || row.username || `#${row.studentId}`, row.username || "", row.studentClass || "",
        KIND_LABEL[row.kind] || row.kind || "", METHOD_LABEL[row.method] || row.method || "", SOURCE_LABEL[row.source] || row.source || "",
        fmtDateTime(row.createdAt),
      ]),
    };
  };

  const loadHistory = async (kind = histKind, search = histSearch, view = histView) => {
    try {
      setHistLoading(true); setHistError(""); setOpenRow(null); setRowDetail({});
      const r = await API.get("/main-exams/download-history", { params: { limit: view === "learner" ? 300 : 100, kind: kindParam(kind), search: search.trim() || undefined, group: view === "learner" ? "student" : undefined } });
      setHistory({ items: r.data.items || [], total: r.data.total || 0, students: r.data.students || 0 });
    } catch (err) {
      setHistError(err?.response?.data?.message || "Could not load the download history");
    } finally { setHistLoading(false); }
  };
  useEffect(() => { if (showHistory) loadHistory(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [showHistory, histKind, histView]);

  // One learner's downloads, loaded when their row is opened.
  const toggleRow = async (row) => {
    if (openRow === row.key) { setOpenRow(null); return; }
    setOpenRow(row.key);
    if (Array.isArray(rowDetail[row.key]) || row.studentId == null) return;
    setRowDetail((d) => ({ ...d, [row.key]: "loading" }));
    try {
      const r = await API.get("/main-exams/download-history", { params: { studentId: row.studentId, kind: kindParam(histKind), limit: 100 } });
      setRowDetail((d) => ({ ...d, [row.key]: r.data?.items || [] }));
    } catch {
      setRowDetail((d) => ({ ...d, [row.key]: "error" }));
    }
  };

  const stateText = { open: "Downloads are open now", not_open: "Downloads have not opened yet", closed: "Downloads are closed" }[state] || "";
  const stateColor = state === "open" ? C.success : state === "closed" ? C.danger : C.textMuted;
  const dtInput = { width: "100%", boxSizing: "border-box", padding: "9px 10px", fontSize: 13.5, borderRadius: 9, border: `1px solid ${C.border}`, background: C.bgAlt, color: C.textPri };

  const copy = async (what, value) => {
    const ok = await copyText(value);
    onToast?.(ok ? `${what} copied` : "Could not copy", ok ? "success" : "error");
  };

  return (
    <Modal title="Report download link" onClose={onClose} maxWidth={560}>
      <p style={{ margin: "0 0 14px", fontSize: 12.5, color: C.textMuted, lineHeight: 1.5 }}>
        One link for every student. They type their username — if their profile details are filled in they can
        download their report form or transcript (as set below) straight away, and if not they are asked to fill them in first (like after
        their first login). Outside the download window students can still fill in their details; only the download waits.
      </p>

      {/* ── What can students download, and when? ── */}
      <div style={{ border: `1px solid ${C.border}`, borderRadius: 12, padding: 14, margin: "0 0 18px", background: C.card }}>
        <FieldLabel>What can students download?</FieldLabel>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "0 0 14px" }} role="radiogroup" aria-label="What students can download">
          {MODE_OPTIONS.map((o) => {
            const on = access.mode === o.key;
            return (
              <button key={o.key} type="button" role="radio" aria-checked={on} onClick={() => setAccess((a) => ({ ...a, mode: o.key }))}
                style={{ padding: "8px 16px", borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: "pointer",
                  border: `1px solid ${on ? C.accent : C.border}`, background: on ? C.accent : "transparent", color: on ? "#fff" : C.textPri }}>
                {o.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 200px" }}>
            <FieldLabel>Downloads open</FieldLabel>
            <input type="datetime-local" value={access.opensAt} style={dtInput}
              onChange={(e) => setAccess((a) => ({ ...a, opensAt: e.target.value }))} />
          </div>
          <div style={{ flex: "1 1 200px" }}>
            <FieldLabel>Downloads close</FieldLabel>
            <input type="datetime-local" value={access.closesAt} style={dtInput}
              onChange={(e) => setAccess((a) => ({ ...a, closesAt: e.target.value }))} />
          </div>
        </div>
        <p style={{ margin: "8px 0 12px", fontSize: 12, color: C.textMuted, lineHeight: 1.5 }}>
          Leave a time empty for no limit. Outside this window nobody can download a report form or transcript (this page,
          the links sent to students and transcript links), but students who have not filled in their profile can still do that on the download page.
        </p>
        {/* Exams shown on the transcript */}
        {access.mode !== "report" && (
          <div style={{ margin: "0 0 14px" }}>
            <FieldLabel>Exams shown on the transcript</FieldLabel>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, margin: "0 0 6px", color: C.textPri, cursor: "pointer" }}>
              <input type="checkbox" checked={access.transcriptExamIds.length === 0} onChange={() => setAccess((a) => ({ ...a, transcriptExamIds: [] }))} />
              <b>All exams</b>
            </label>
            <div style={{ maxHeight: 150, overflow: "auto", border: `1px solid ${C.border}`, borderRadius: 9, padding: "6px 10px" }}>
              {exams.length === 0 && <div style={{ fontSize: 12.5, color: C.textMuted, padding: 4 }}>No examinations found.</div>}
              {exams.map((ex) => (
                <label key={ex.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, padding: "4px 0", color: C.textPri, cursor: "pointer" }}>
                  <input type="checkbox" checked={access.transcriptExamIds.includes(ex.id)} onChange={() => toggleExam(ex.id)} />
                  <span>{ex.name}{ex.academic_year ? ` · ${ex.academic_year}` : ""}{ex.term ? ` · ${ex.term}` : ""}</span>
                </label>
              ))}
            </div>
            <p style={{ margin: "6px 0 0", fontSize: 12, color: C.textMuted }}>
              Tick only the exams students should see when they download their transcript. Leave "All exams" ticked to show everything with released marks.
            </p>
          </div>
        )}

        {/* Update 22: individualised reports on the link */}
        <div style={{ margin: "0 0 14px" }} data-guide="rdl-personal">
          <FieldLabel>Individual reports</FieldLabel>
          <div style={{ display: "grid", gap: 6 }}>
            {PERSONAL_OPTIONS.map((o) => {
              const on = access.personalReports.includes(o.key);
              return (
                <label key={o.key} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, color: C.textPri, cursor: "pointer", padding: "8px 10px", border: `1px solid ${on ? C.accent : C.border}`, borderRadius: 9 }}>
                  <input type="checkbox" checked={on} style={{ marginTop: 2 }}
                    onChange={() => setAccess((a) => ({ ...a, personalReports: on ? a.personalReports.filter((k) => k !== o.key) : [...a.personalReports, o.key] }))} />
                  <span><b>{o.label}</b><span style={{ display: "block", fontSize: 12, color: C.textMuted, lineHeight: 1.45 }}>{o.hint}</span></span>
                </label>
              );
            })}
          </div>
          <p style={{ margin: "6px 0 0", fontSize: 12, color: C.textMuted, lineHeight: 1.5 }}>
            Each student gets their own copy on the download page, next to the report form and transcript, with a verification code and QR code. They follow the same
            download window, photo and fee rules. Only the student's own marks and the class averages are shown, never another student's marks.
          </p>
        </div>

        {/* The admin's message, shown big on the download page */}
        <div style={{ margin: "0 0 12px" }}>
          <FieldLabel>Message on the download page</FieldLabel>
          <ModalTextarea value={access.notice} rows={4}
            onChange={(v) => setAccess((a) => ({ ...a, notice: v.slice(0, NOTICE_MAX) }))}
            placeholder="e.g. Term 3 report forms will be available from Monday 8:00 am. Please update your profile details first." />
          <p style={{ margin: "-8px 0 0", fontSize: 12, color: C.textMuted, lineHeight: 1.5, display: "flex", justifyContent: "space-between", gap: 10 }}>
            <span>Shown in big letters under the school and government logos on the download page, whether downloads are open or closed. Leave empty to show no message. Press Save to publish it.</span>
            <span style={{ flex: "none" }}>{access.notice.length}/{NOTICE_MAX}</span>
          </p>
        </div>

        {/* Passport photo on/off */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 0", margin: "0 0 12px", borderTop: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}` }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: C.textPri }}>Require passport photo</div>
            <div style={{ fontSize: 12, color: C.textMuted, lineHeight: 1.45 }}>
              {access.requirePhoto
                ? "ON: a student with no photo on file is asked to add one before the report form or transcript unlocks."
                : "OFF: students can download without a passport photo."}
            </div>
          </div>
          <button type="button" role="switch" aria-checked={access.requirePhoto} aria-label="Require passport photo"
            onClick={() => setAccess((a) => ({ ...a, requirePhoto: !a.requirePhoto }))}
            style={{ flex: "none", width: 46, height: 26, borderRadius: 999, border: "none", padding: 3, cursor: "pointer",
              background: access.requirePhoto ? C.accent : C.border, display: "flex", justifyContent: access.requirePhoto ? "flex-end" : "flex-start", transition: "background .15s" }}>
            <span style={{ width: 20, height: 20, borderRadius: "50%", background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,.3)" }} />
          </button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ width: 130 }}><SaveButton onClick={saveAccess} loading={saving} label="Save" disabled={!loaded} /></div>
          {loaded && <span style={{ fontSize: 12.5, fontWeight: 700, color: stateColor }}>{stateText}</span>}
        </div>
      </div>

      {/* ── Who has / has not filled in their profile ── */}
      <ProfileStatusPanel />

      {/* ── Download history ── */}
      <div style={{ border: `1px solid ${C.border}`, borderRadius: 12, padding: 14, margin: "0 0 18px", background: C.card }} data-guide="rdl-history">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <div>
            <FieldLabel>Download history</FieldLabel>
            <div style={{ fontSize: 12, color: C.textMuted, lineHeight: 1.45 }}>See who downloaded their report form, transcript or individual reports, how many times, and when.</div>
          </div>
          <button type="button" style={btn} onClick={() => setShowHistory((v) => !v)}><History size={13} /> {showHistory ? "Hide" : "Show history"}</button>
        </div>
        {showHistory && (
          <div style={{ marginTop: 12 }}>
            {/* Summary: downloads vs unique learners — the count never repeats a name */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, margin: "0 0 10px" }}>
              {[
                ["Learners", history.students, "each counted once"],
                ["Downloads", history.total, "every download"],
                ["Per learner", history.students ? (Math.round((history.total / history.students) * 10) / 10).toString() : "0", "average"],
              ].map(([label, value, foot]) => (
                <div key={label} style={{ border: `1px solid ${C.border}`, borderRadius: 9, padding: "8px 10px", background: C.bgAlt }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: C.textMuted, textTransform: "uppercase", letterSpacing: ".04em" }}>{label}</div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: C.textPri, lineHeight: 1.2 }}>{histLoading ? "…" : Number(value).toLocaleString?.() ?? value}</div>
                  <div style={{ fontSize: 11, color: C.textMuted }}>{foot}</div>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "0 0 10px", alignItems: "center" }}>
              <div role="radiogroup" aria-label="History view" style={{ display: "inline-flex", border: `1px solid ${C.border}`, borderRadius: 999, overflow: "hidden" }}>
                {[["learner", "By learner", <Users key="u" size={13} />], ["all", "Every download", <List key="l" size={13} />]].map(([k, label, icon]) => (
                  <button key={k} type="button" role="radio" aria-checked={histView === k} onClick={() => setHistView(k)}
                    style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "6px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", border: "none",
                      background: histView === k ? C.accent : "transparent", color: histView === k ? "#fff" : C.textPri }}>{icon} {label}</button>
                ))}
              </div>
              {[["all", "All"], ["report", "Report forms"], ["transcript", "Transcripts"], ["progress", "Progress"], ["performance", "Performance"]].map(([k, label]) => (
                <button key={k} type="button" onClick={() => setHistKind(k)}
                  style={{ padding: "6px 12px", borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: "pointer",
                    border: `1px solid ${histKind === k ? C.accent : C.border}`, background: histKind === k ? C.accent : "transparent", color: histKind === k ? "#fff" : C.textPri }}>{label}</button>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "0 0 10px" }}>
              <form onSubmit={(e) => { e.preventDefault(); loadHistory(); }} style={{ display: "flex", gap: 6, flex: "1 1 180px" }}>
                <input value={histSearch} onChange={(e) => setHistSearch(e.target.value)} placeholder="Search name, username or class"
                  style={{ flex: 1, minWidth: 0, padding: "6px 10px", fontSize: 12.5, borderRadius: 9, border: `1px solid ${C.border}`, background: C.bgAlt, color: C.textPri }} />
                <button type="submit" style={btn}>Search</button>
              </form>
              <ExportButtons title={histView === "learner" ? "Report Downloads by Learner" : "Report & Transcript Downloads"}
                subtitle={`${plural(history.students, "learner")} · ${plural(history.total, "download")}`}
                filename={histView === "learner" ? "report-downloads-by-learner" : "report-transcript-downloads"} orientation="landscape" disabled={histLoading || !history.total} getData={getHistoryExport} />
            </div>
            {histError && <p style={{ margin: "0 0 8px", fontSize: 12.5, color: C.danger }}>{histError}</p>}
            <p style={{ margin: "0 0 8px", fontSize: 12, color: C.textMuted }}>
              {histLoading ? "Loading…" : histView === "learner"
                ? `${plural(history.students, "learner")} downloaded ${plural(history.total, "time")}. Each learner is listed once — tap a row to see every download.${history.students > history.items.length ? ` Showing the latest ${history.items.length}.` : ""}`
                : `${plural(history.total, "download")} by ${plural(history.students, "learner")}${history.total > history.items.length ? ` (showing the latest ${history.items.length})` : ""}`}
            </p>
            <div data-no-export style={{ maxHeight: 320, overflow: "auto", border: `1px solid ${C.border}`, borderRadius: 9 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5, color: C.textPri }}>
                <thead>
                  <tr style={{ textAlign: "left", background: C.bgAlt, position: "sticky", top: 0 }}>
                    {(histView === "learner" ? ["Student", "Class", "Downloads", "What", "Last downloaded"] : ["Student", "Class", "Downloaded", "How", "When"])
                      .map((h) => <th key={h} style={{ padding: "7px 9px", fontWeight: 700, whiteSpace: "nowrap" }}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {histView === "learner" ? history.items.map((row) => {
                    const open = openRow === row.key;
                    const detail = rowDetail[row.key];
                    return (
                      <React.Fragment key={row.key}>
                        <tr style={{ borderTop: `1px solid ${C.border}`, cursor: row.studentId != null ? "pointer" : "default", background: open ? C.bgAlt : "transparent" }}
                          onClick={() => toggleRow(row)} aria-expanded={open}>
                          <td style={{ padding: "7px 9px" }}>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                              {row.studentId != null && (open ? <ChevronDown size={13} /> : <ChevronRight size={13} />)}
                              <b>{row.studentName || row.username || `#${row.studentId}`}</b>
                            </span>
                            {row.username && <div style={{ fontSize: 11, color: C.textMuted, paddingLeft: 17 }}>{row.username}</div>}
                          </td>
                          <td style={{ padding: "7px 9px", whiteSpace: "nowrap" }}>{row.studentClass || "—"}</td>
                          <td style={{ padding: "7px 9px", whiteSpace: "nowrap" }}>
                            <span style={{ display: "inline-block", minWidth: 26, textAlign: "center", padding: "1px 8px", borderRadius: 999, fontWeight: 800, background: row.downloads > 1 ? C.accent : C.bgAlt, color: row.downloads > 1 ? "#fff" : C.textPri, border: `1px solid ${row.downloads > 1 ? C.accent : C.border}` }}>{row.downloads}</span>
                          </td>
                          <td style={{ padding: "7px 9px" }}>{whatText(row)}</td>
                          <td style={{ padding: "7px 9px", whiteSpace: "nowrap" }}>{fmtDateTime(row.lastAt)}</td>
                        </tr>
                        {open && (
                          <tr><td colSpan={5} style={{ padding: "4px 9px 10px 26px", background: C.bgAlt }}>
                            {detail === "loading" && <span style={{ fontSize: 12, color: C.textMuted }}>Loading…</span>}
                            {detail === "error" && <span style={{ fontSize: 12, color: C.danger }}>Could not load this learner's downloads.</span>}
                            {Array.isArray(detail) && (
                              <div style={{ display: "grid", gap: 3 }}>
                                {detail.map((d, i) => (
                                  <div key={d.id ?? i} style={{ display: "flex", gap: 10, flexWrap: "wrap", fontSize: 12 }}>
                                    <span style={{ color: C.textMuted, minWidth: 18 }}>{i + 1}.</span>
                                    <b>{KIND_LABEL[d.kind] || d.kind}</b>
                                    <span>{METHOD_LABEL[d.method] || d.method || "—"}</span>
                                    <span style={{ color: C.textMuted }}>{SOURCE_LABEL[d.source] || d.source || "—"}</span>
                                    <span style={{ marginLeft: "auto", whiteSpace: "nowrap" }}>{fmtDateTime(d.createdAt)}</span>
                                  </div>
                                ))}
                                {row.firstAt && <div style={{ fontSize: 11.5, color: C.textMuted, marginTop: 4 }}>First download: {fmtDateTime(row.firstAt)}</div>}
                              </div>
                            )}
                          </td></tr>
                        )}
                      </React.Fragment>
                    );
                  }) : history.items.map((row) => (
                    <tr key={row.id} style={{ borderTop: `1px solid ${C.border}` }}>
                      <td style={{ padding: "7px 9px" }}>{row.studentName || row.username || `#${row.studentId}`}</td>
                      <td style={{ padding: "7px 9px", whiteSpace: "nowrap" }}>{row.studentClass || "—"}</td>
                      <td style={{ padding: "7px 9px", whiteSpace: "nowrap" }}>{KIND_LABEL[row.kind] || row.kind} · {METHOD_LABEL[row.method] || row.method || "—"}</td>
                      <td style={{ padding: "7px 9px", whiteSpace: "nowrap" }}>{SOURCE_LABEL[row.source] || row.source || "—"}</td>
                      <td style={{ padding: "7px 9px", whiteSpace: "nowrap" }}>{fmtDateTime(row.createdAt)}</td>
                    </tr>
                  ))}
                  {!histLoading && history.items.length === 0 && (
                    <tr><td colSpan={5} style={{ padding: 14, textAlign: "center", color: C.textMuted }}>No downloads recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <FieldLabel>Link</FieldLabel>
      <div style={{ display: "flex", gap: 8, alignItems: "center", margin: "0 0 16px", flexWrap: "wrap" }}>
        <input readOnly value={link} onFocus={(e) => e.target.select()}
          style={{ flex: "1 1 240px", minWidth: 0, padding: "10px 12px", fontSize: 13.5, borderRadius: 9,
            border: `1px solid ${C.border}`, background: C.bgAlt, color: C.textPri }} />
        <button type="button" style={btn} onClick={() => copy("Link", link)}><Copy size={13} /> Copy</button>
        <a href={link} target="_blank" rel="noreferrer" style={{ ...btn, textDecoration: "none" }}><ExternalLink size={13} /> Open</a>
      </div>

      <FieldLabel>Message to share</FieldLabel>
      <ModalTextarea value={message} onChange={setMessage} rows={3} />
      <p style={{ margin: "-6px 0 12px", fontSize: 12, color: C.textMuted }}>{"{link}"} is replaced with the link above.</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "0 0 18px" }}>
        <button type="button" style={btn} onClick={() => copy("Message", text)}><Copy size={13} /> Copy message</button>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"
          style={{ ...btn, textDecoration: "none" }}><MessageCircle size={13} /> Share on WhatsApp</a>
      </div>

      <FieldLabel>QR code</FieldLabel>
      <div style={{ display: "inline-block", background: "#fff", padding: 12, borderRadius: 10, border: `1px solid ${C.border}` }}>
        {QRCode ? <QRCode value={link} size={132} /> : null}
      </div>
      <p style={{ margin: "8px 0 0", fontSize: 12, color: C.textMuted }}>Print it or show it on a screen — scanning opens the same page.</p>
    </Modal>
  );
}
