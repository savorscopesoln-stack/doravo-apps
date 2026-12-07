import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { sortByCode } from "../utils/subjectOrder";
import { examHeading } from "../utils/examHeading";
import QRCode from "../utils/QRCode";
import { BeadStrip, Crest, Seal, MicroLine, Watermark, SavannahFonts } from "./savannah/SavannahKit";
import { SAV, initialsOf } from "./savannah/savannahTokens";
import { resolveFileUrl } from "../api";
import OfficialAuthorisation from "./OfficialAuthorisation";
import { Download, AlertTriangle } from "lucide-react";
import { useDashboardStyles, Button } from "./dashboard/DashboardKit";

/* =========================================================================
   TRANSCRIPT SHEET

   The full transcript drawn on screen the way the Student Report Card is
   drawn (pages/Student/StudentReport.jsx): a real A4 sheet in the school's
   report-theme colours — header band with both logos, student information
   with the passport photo, then the results — scaled to fit the screen.

   The Download button sits in the bar ABOVE the sheet. It does not capture this
   page: it asks the server for the official PDF (the same numbers, built by
   transcript.controller.js), so what is downloaded is exactly what is shown.

   `data` is the JSON from GET /auth/transcript-link/view (or
   /report-access/transcript-view):
     { filename, title, subtitle, branding, students: [{ student, exams, generalRemarks, cumulativeAverage, cumulativeResult }] }

   The sheet is hidden when printing on purpose — students download the PDF
   rather than print this page.

   Redesign: ONLY the screen around the sheet changed. The A4 sheet itself
   (header band, watermark, student information, result tables, cumulative
   line, key, Official Authorisation) is untouched, because it is the
   official document and mirrors both the Report Form and the PDF built by
   backend/utils/transcriptPdf.js.
     • the top bar was capped at 1100px (UI_RULES §2) — it now spans the
       page like the dashboard's page header (title 20/600, muted subtitle)
       with the kit primary "Download PDF" button (spinner while preparing);
     • the download error is the kit's alert (no hard-coded reds, no cap);
     • the sheet's heavy black drop shadow is now the dashboard's soft shadow;
     • the sheet is sized from the space actually available (screen width
       minus the page padding), so on phones it no longer pokes out past
       the right edge;
     • the sheet root carries data-no-export (UI_RULES §4) as well as the tables.
   Props (unchanged): data, onDownload, downloading, error.
========================================================================= */

const A4_WIDTH_PX = 794;
const A4_MIN_HEIGHT_PX = 1123;
const PAGE_PAD_PX = 24; // horizontal page padding — the sheet is scaled to fit inside it

const pct = (n) => Math.floor(Number(n) + 1e-9);

/* ---- Savannah transcript (update 21) ----
   Was: the old report-theme sheet (maroon header band). Now the same house style as the
   transcript PDF (backend/utils/transcriptPdf.js): bead strips, crest, green rule + microprint,
   "Official record" title, green table heads with cream zebra rows, the seal by the remarks. */
const TS_CSS = `
.svt { position: relative; background: #fff; color: ${SAV.ink}; font-family: "DV Body", "DM Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; -webkit-font-smoothing: antialiased; display: flex; flex-direction: column; min-height: ${A4_MIN_HEIGHT_PX}px; }
.svt *, .svt *::before, .svt *::after { box-sizing: border-box; }
.svt p, .svt h1, .svt h2 { margin: 0; }
.svt-edge { position: absolute; left: 14px; top: 11px; bottom: 11px; width: 4px; background: repeating-linear-gradient(180deg, ${SAV.terra} 0 10px, ${SAV.ochre} 10px 20px, ${SAV.green} 20px 30px); opacity: .85; z-index: 1; }
.svt-in { position: relative; z-index: 2; padding: 22px 46px 10px 52px; flex: 1; display: flex; flex-direction: column; }
.svt-head { display: flex; align-items: center; gap: 16px; }
.svt-school { flex: 1; text-align: center; }
.svt-name { font-family: "DV Head", "Space Grotesk", system-ui, sans-serif; font-size: 19px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; }
.svt-motto { color: ${SAV.terra}; font-size: 11px; margin-top: 8px; }
.svt-contact { color: ${SAV.mid}; font-size: 10px; margin-top: 6px; }
.svt-rule { height: 1.6px; background: ${SAV.green}; margin: 12px 0 1px; }
.svt-titlebar { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-top: 10px; }
.svt-k { font-size: 9px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: ${SAV.terra}; }
.svt-title { font-family: "DV Head", "Space Grotesk", system-ui, sans-serif; font-size: 16px; font-weight: 700; color: ${SAV.green}; letter-spacing: .02em; text-transform: uppercase; margin-top: 3px; }
.svt-sub { font-size: 12px; font-weight: 700; margin-top: 4px; }
.svt-class { font-size: 10.5px; color: ${SAV.mid}; margin-top: 2px; }
.svt-verify { display: flex; gap: 10px; align-items: center; border: 1px solid ${SAV.line}; border-radius: 6px; padding: 6px 10px 6px 6px; background: ${SAV.cream}; min-width: 230px; }
.svt-verify-k { font-size: 8px; letter-spacing: .12em; text-transform: uppercase; color: ${SAV.mid}; }
.svt-verify-v { font-family: "DV Head", "Space Grotesk", system-ui, sans-serif; font-size: 11.5px; font-weight: 700; }
.svt-verify-code { font-family: "DV Head", "Space Grotesk", system-ui, sans-serif; font-size: 13px; font-weight: 700; color: ${SAV.terra}; letter-spacing: .04em; }
.svt-intro { font-size: 11px; color: ${SAV.body}; margin: 14px 0 10px; line-height: 1.5; }
.svt-info { display: flex; gap: 16px; align-items: flex-start; }
.svt-grid { flex: 1; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px 18px; }
.svt-lab { font-size: 9px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: ${SAV.ink}; }
.svt-val { font-size: 13px; font-weight: 700; margin-top: 1px; overflow-wrap: anywhere; }
.svt-photo { width: 76px; height: 94px; object-fit: cover; border-radius: 5px; border: 2px solid ${SAV.ochre}; flex-shrink: 0; background: ${SAV.cream}; }
.svt-exam { margin-top: 14px; }
.svt-exam-t { font-size: 11.5px; font-weight: 700; color: ${SAV.green}; margin-bottom: 5px; }
.svt-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 10px; }
.svt-table th { background: ${SAV.green}; color: #fff; font-size: 8.6px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; padding: 5px 6px; text-align: center; }
.svt-table th:first-child, .svt-table td:first-child { text-align: left; }
.svt-table td { padding: 4.5px 6px; text-align: center; border-bottom: 1px solid ${SAV.line}; }
.svt-table td.svt-code { font-family: "DV Head", "Space Grotesk", system-ui, sans-serif; font-weight: 600; color: ${SAV.mid}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.svt-table tbody tr:nth-child(even) td { background: ${SAV.cream}; }
.svt-table tr.svt-total td { background: #fff; font-weight: 700; font-size: 9.4px; }
.svt-table tr.svt-avg td { background: ${SAV.green}; color: #fff; font-weight: 700; font-size: 9.4px; border-bottom: 0; }
.svt-ab { color: ${SAV.terra}; font-weight: 700; }
.svt-crnm { color: ${SAV.terra}; font-weight: 700; font-size: 9px; letter-spacing: .04em; }
.svt-agg { text-align: right; font-size: 10.5px; font-weight: 700; color: ${SAV.mid}; margin-top: 5px; }
.svt-cum { background: ${SAV.cream}; color: ${SAV.green}; font-weight: 700; font-size: 12px; padding: 12px 14px; border-radius: 4px; margin-top: 16px; }
.svt-key { font-size: 9.5px; font-weight: 700; margin-top: 14px; }
.svt-auth { margin-top: auto; padding-top: 12px; position: relative; }
.svt-seal { position: absolute; left: 230px; bottom: 6px; z-index: 3; pointer-events: none; }
.svt-foot { position: relative; z-index: 2; padding: 4px 46px 6px 52px; display: flex; justify-content: space-between; gap: 12px; font-size: 9px; color: ${SAV.mid}; }
.svt .sv-micro { height: 5px; overflow: hidden; white-space: nowrap; font-size: 3px; line-height: 5px; letter-spacing: .05em; opacity: .85; }
.svt .sv-wm { position: absolute; inset: -60px; display: flex; flex-wrap: wrap; align-content: space-around; justify-content: space-around; transform: rotate(-28deg); pointer-events: none; user-select: none; z-index: 0; }
.svt .sv-wm span { font-family: "DV Head", "Space Grotesk", system-ui, sans-serif; font-size: 12px; font-weight: 700; letter-spacing: .08em; color: ${SAV.green}; opacity: .032; white-space: nowrap; padding: 12px 18px; }
`;

/* screen chrome around the sheet (follows the app's light/dark tokens) */
const CHROME = {
  page: { background: "var(--bg, #f8fafc)", minHeight: "100vh", width: "100%", padding: `20px ${PAGE_PAD_PX}px 40px`, color: "var(--text, #0f172a)", boxSizing: "border-box", fontFamily: "'Inter', 'Segoe UI', sans-serif" },
  topBar: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20, flexWrap: "wrap", gap: 12 },
  portalTitle: { margin: 0, fontSize: 20, fontWeight: 600, letterSpacing: "-0.015em", color: "var(--text, #0f172a)" },
  portalSub: { margin: "4px 0 0", fontSize: 13.5, color: "var(--text-secondary, #475569)" },
  stage: { display: "flex", flexDirection: "column", alignItems: "center", gap: 22, padding: "4px 0 16px" },
};

const InfoItem = ({ label, value }) => (
  <div>
    <p className="svt-lab">{label}</p>
    <p className="svt-val">{value === null || value === undefined || value === "" ? "—" : value}</p>
  </div>
);

/* One student's whole transcript on one (or, with many exams, a taller) A4 sheet. */
function Sheet({ page, data, index = 0 }) {
  const b = data.branding || {};
  const logoSrc = resolveFileUrl(b.logoUrl);
  const govLogoSrc = resolveFileUrl(b.governmentLogoUrl);
  const photoSrc = resolveFileUrl(page.student.photoUrl);
  const contactLine = [b.address, b.phone && `Tel: ${b.phone}`, b.email, b.website].filter(Boolean).join("  ·  ");
  const st = page.student;
  const schoolName = b.schoolName || "School";
  const initials = initialsOf(schoolName);
  const issued = page.issued || data.issued || null; // { docNo, code, url } when the server sends one
  const generated = new Date().toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="svt" data-no-export>
      <SavannahFonts />
      <style>{TS_CSS}</style>
      <Watermark text={`${schoolName.toUpperCase()} · ${issued?.docNo || "OFFICIAL RECORD"}`} rows={22} />
      <BeadStrip height={10} id={`ts${index}-t`} style={{ position: "relative", zIndex: 2 }} />
      <div className="svt-edge" aria-hidden="true" />
      <div className="svt-in">
        {/* ── letterhead ── */}
        <div className="svt-head">
          <Crest size={56} initials={initials} logoSrc={logoSrc} />
          <div className="svt-school">
            <h1 className="svt-name">{schoolName}</h1>
            {b.motto && <p className="svt-motto">“{b.motto}”</p>}
            {contactLine && <p className="svt-contact">{contactLine}</p>}
          </div>
          {govLogoSrc ? <img src={govLogoSrc} alt="" crossOrigin="anonymous" style={{ width: 56, height: 56, objectFit: "contain" }} onError={(e) => { e.currentTarget.style.display = "none"; }} /> : <div style={{ width: 47 }} aria-hidden="true" />}
        </div>
        <div className="svt-rule" />
        <MicroLine text={`${schoolName} · ${issued?.docNo || "transcript"} · ${st.name || ""} · genuine`} />

        {/* ── title + verification ── */}
        <div className="svt-titlebar">
          <div style={{ minWidth: 0 }}>
            <p className="svt-k">Official record</p>
            <h2 className="svt-title">Student Academic Transcript</h2>
            <p className="svt-sub">{data.title}</p>
            {st.studentClass && <p className="svt-class">Class: {st.studentClass}</p>}
          </div>
          <div className="svt-verify">
            <div style={{ width: 62, height: 62, background: "#fff", display: "grid", placeItems: "center", borderRadius: 4, flexShrink: 0 }}>
              {issued?.url ? <QRCode value={issued.url} size={56} fgColor={SAV.ink} /> : <span style={{ fontSize: 7.5, color: SAV.mid, textAlign: "center", lineHeight: 1.25 }}>QR on the PDF</span>}
            </div>
            <div style={{ minWidth: 0 }}>
              <p className="svt-verify-k">Document no.</p>
              <p className="svt-verify-v">{issued?.docNo || "Issued on download"}</p>
              <p className="svt-verify-k" style={{ marginTop: 4 }}>Verification code</p>
              <p className="svt-verify-code">{issued?.code || "On the PDF"}</p>
            </div>
          </div>
        </div>

        <p className="svt-intro">This is to confirm that the student named below sat for {data.title} and attained the results shown below.</p>
        <div className="svt-info">
          <div className="svt-grid">
            <InfoItem label="Student name" value={st.name} />
            <InfoItem label="Gender" value={st.gender} />
            <InfoItem label="Email" value={st.email} />
            <InfoItem label="Assessment no." value={st.username || st.assessmentNumber} />
            <InfoItem label="Class" value={st.studentClass} />
            <InfoItem label="Year of study" value={st.yearOfStudy || null} />
          </div>
          {photoSrc && <img className="svt-photo" src={photoSrc} alt={st.name ? `${st.name} — photo` : "Student photo"} crossOrigin="anonymous" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
        </div>

        {/* ── one results table per exam ── */}
        {page.exams.map((exam, ei) => {
          const examLabel = examHeading(exam);
          const subs = sortByCode(exam.subjects || [], { code: (x) => x.subjectCode, name: (x) => x.subjectName }); // update 22
          const hasCodes = subs.some((x) => String(x.subjectCode || "").trim());
          const lead = hasCodes ? 2 : 1; // label cells before the marks column in the total rows
          return (
            <div className="svt-exam" key={ei}>
              <p className="svt-exam-t">{examLabel || "Academic performance"}</p>
              <table className="svt-table" data-no-export>
                <colgroup>{hasCodes && <col style={{ width: "10%" }} />}<col style={{ width: hasCodes ? "34%" : "44%" }} /><col style={{ width: "16%" }} /><col style={{ width: "20%" }} /><col style={{ width: "20%" }} /></colgroup>
                <thead><tr>{hasCodes && <th>Code</th>}<th style={hasCodes ? { textAlign: "left" } : undefined}>Subject</th><th>Marks %</th><th>Points</th><th>Description</th></tr></thead>
                <tbody>
                  {subs.map((sub, i) => {
                    const name = String(sub.subjectName || "-").replace(/\s+/g, " ").trim();
                    const shown = sub.optional && !/\(\s*optional\s*\)/i.test(name) ? `${name} (Optional)` : name;
                    const hasScore = sub.percentage != null && !Number.isNaN(Number(sub.percentage));
                    return (
                      <tr key={i}>
                        {hasCodes && <td className="svt-code">{sub.subjectCode || "—"}</td>}
                        <td style={hasCodes ? { textAlign: "left" } : undefined}>{shown}</td>
                        <td>{sub.absent ? <span className="svt-ab">AB</span> : hasScore ? `${pct(sub.percentage)}%` : "—"}</td>
                        <td>{sub.absent ? <span className="svt-ab">ABSENT</span> : (sub.points || "—")}</td>
                        <td>{sub.absent ? <span className="svt-crnm">CRNM</span> : (sub.result || "—")}</td>
                      </tr>
                    );
                  })}
                  {exam.totalMarks != null && (
                    <tr className="svt-total"><td colSpan={lead} style={{ textAlign: "left" }}>TOTAL MARKS</td><td>{pct(exam.totalMarks)}{exam.totalPossible ? ` / ${exam.totalPossible}` : ""}</td><td /><td /></tr>
                  )}
                  <tr className="svt-avg">
                    <td colSpan={lead} style={{ textAlign: "left" }}>EXAM AVERAGE</td>
                    <td>{exam.average != null ? `${pct(exam.average)}%` : (exam.subjects.some((x) => x.absent) ? "AB" : "—")}</td>
                    <td colSpan={2}>{exam.overallResult || "—"}</td>
                  </tr>
                </tbody>
              </table>
              {exam.aggregatePoints != null && <p className="svt-agg">Aggregate Points: {exam.aggregatePoints}</p>}
            </div>
          );
        })}

        {page.exams.length > 1 && (
          <div className="svt-cum">
            Cumulative Average across {page.exams.length} exams: {page.cumulativeAverage != null ? `${pct(page.cumulativeAverage)}%` : "—"}  ({page.cumulativeResult || "—"})
          </div>
        )}

        <p className="svt-key">Key: CRNM = Course Requirement Not Met; AB = Absent.</p>

        {/* ── official authorisation: general remarks + signatures and stamps, seal pressed beside them ── */}
        <div className="svt-auth">
          <OfficialAuthorisation
            primary={SAV.green}
            generalRemarks={page.generalRemarks || "No remarks."}
            signatories={b.signatories || []}
            signatory={b.fallbackApprover}
            schoolStampUrl={b.stampUrl}
          />
          <div className="svt-seal"><Seal size={78} name={schoolName} initials={initials} logoSrc={logoSrc} id={`ts${index}-seal`} /></div>
        </div>
      </div>
      <div style={{ padding: "0 46px 0 52px", position: "relative", zIndex: 2 }}><MicroLine text={`${schoolName} · ${issued?.docNo || "transcript"} · ${st.name || ""} · genuine`} color={SAV.mid} /></div>
      <div className="svt-foot">
        <span>{[data.title, schoolName].filter(Boolean).join("  ·  ")}</span>
        <span>{[issued?.docNo, `Generated ${generated}`].filter(Boolean).join("  ·  ")}</span>
      </div>
      <BeadStrip height={10} id={`ts${index}-b`} style={{ position: "relative", zIndex: 2 }} />
    </div>
  );
}

/* The sheet is laid out at true A4 width and scaled down for small screens. A transcript with many exams is
   taller than one A4 page, so the scaled box follows the sheet's real height instead of a fixed A4 height. */
function ScaledSheet({ scale, children }) {
  const ref = useRef(null);
  const [height, setHeight] = useState(A4_MIN_HEIGHT_PX);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setHeight(el.offsetHeight || A4_MIN_HEIGHT_PX);
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="ts-scale-box" style={{ width: A4_WIDTH_PX * scale, height: height * scale, position: "relative" }}>
      <div ref={ref} className="ts-sheet" data-no-export style={{ width: A4_WIDTH_PX, minHeight: A4_MIN_HEIGHT_PX, overflow: "hidden", borderRadius: 3, border: "1px solid #E7DCC6", boxShadow: "0 1px 2px rgba(16,24,40,0.06), 0 12px 32px rgba(16,24,40,0.12)", background: "#fff", transform: `scale(${scale})`, transformOrigin: "top left", position: "absolute", top: 0, left: 0 }}>
        {children}
      </div>
    </div>
  );
}

export default function TranscriptSheet({ data, onDownload, downloading = false, error = "" }) {
  useDashboardStyles();
  const styles = CHROME;
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const compute = () => {
      const pad = window.innerWidth < 600 ? 16 : PAGE_PAD_PX;
      setScale(Math.max(Math.min((window.innerWidth - pad * 2 - 2) / A4_WIDTH_PX, 1.15), 0.28));
    };
    compute();
    window.addEventListener("resize", compute);
    return () => window.removeEventListener("resize", compute);
  }, []);

  if (!data || !Array.isArray(data.students) || !data.students.length) return null;

  return (
    <div className="ts-root" style={styles.page}>
      <style>{`
        .ts-sheet, .ts-sheet * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        @media (max-width: 860px) { .ts-stage { align-items: flex-start !important; } }
        @media (max-width: 599px) { .ts-root { padding-left: 16px !important; padding-right: 16px !important; } }
        @media print { .ts-root { display: none !important; } }
      `}</style>

      {/* ── TOP BAR: the download button lives here, above the transcript ── */}
      <div style={styles.topBar}>
        <div>
          <h2 style={styles.portalTitle}>Student Academic Transcript</h2>
          <p style={styles.portalSub}>Official examination results — review, then download the PDF</p>
        </div>
        <Button variant="primary" Icon={Download} loading={downloading} disabled={downloading} onClick={onDownload}>
          {downloading ? "Preparing PDF…" : "Download PDF"}
        </Button>
      </div>
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}

      {/* ── THE TRANSCRIPT ── */}
      <div className="ts-stage" style={styles.stage}>
        {data.students.map((page, i) => (
          <ScaledSheet key={i} scale={scale}>
            <Sheet page={page} data={data} index={i} />
          </ScaledSheet>
        ))}
      </div>
    </div>
  );
}
