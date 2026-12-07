import React, { useCallback, useEffect, useState } from "react";
import { TrendingUp, BarChart3, AlertTriangle, Clock, Download, ArrowUpRight, ArrowDownRight, Minus } from "lucide-react";
import API from "../api";
import { useDashboardStyles, Button } from "./dashboard/DashboardKit";

/* =========================================================================
   PERSONAL (INDIVIDUALISED) REPORTS on the report download link — update 22.
   Shown as extra tabs in StudentDownloadHub when the school turns them on
   (Report Download Link → Individual reports):
     progress     every examination compared, subject by subject (change, trend, best)
     performance  one examination against the class: class mean, class best, standing
   Drawn on screen as soon as the tab opens (like the report form and the
   transcript). The Download button asks the server for the registered PDF
   (verification code + QR) — that request is what the download history records.
   Only the learner's own marks and class aggregates are ever sent.
========================================================================= */
const CSS = `
.prp { font-family: 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; max-width: 980px; margin: 0 auto; padding: 18px 16px 40px; color: var(--text); }
.prp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; }
.prp-title { margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.01em; }
.prp-sub { margin: 3px 0 0; font-size: 13.5px; color: var(--text-secondary); }
.prp-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin: 0 0 16px; }
.prp-stat { border: 1px solid var(--border); border-radius: 12px; padding: 12px 14px; background: var(--card); }
.prp-stat-l { font-size: 11.5px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: var(--text-muted); }
.prp-stat-v { font-size: 24px; font-weight: 800; margin-top: 4px; font-variant-numeric: tabular-nums; }
.prp-stat-f { font-size: 12px; color: var(--text-muted); margin-top: 2px; }
.prp-card { border: 1px solid var(--border); border-radius: 12px; background: var(--card); padding: 14px; margin-bottom: 14px; }
.prp-card h2 { margin: 0 0 10px; font-size: 15px; font-weight: 700; }
.prp-table-wrap { overflow-x: auto; }
.prp-table { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
.prp-table th { text-align: left; font-weight: 600; font-size: 12px; color: var(--text-muted); padding: 7px 8px; border-bottom: 1px solid var(--border); white-space: nowrap; }
.prp-table td { padding: 7px 8px; border-bottom: 1px solid var(--border); white-space: nowrap; }
.prp-table td.num, .prp-table th.num { text-align: right; }
.prp-code { font-family: ui-monospace, monospace; font-size: 12px; color: var(--text-muted); }
.prp-pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; }
.prp-up { color: #1F7A4D; background: rgba(31,122,77,.1); } .prp-down { color: #B42318; background: rgba(180,35,24,.1); } .prp-flat { color: var(--text-muted); background: var(--hover); }
.prp-bar { position: relative; height: 10px; border-radius: 6px; background: var(--hover); min-width: 120px; }
.prp-bar > i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 6px; }
.prp-bar > b { position: absolute; top: -3px; bottom: -3px; width: 2px; background: var(--text); opacity: .55; }
.prp-remarks { font-size: 14px; line-height: 1.6; margin: 0; }
.prp-legend { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12px; color: var(--text-muted); margin-top: 8px; }
.prp-legend span { display: inline-flex; align-items: center; gap: 6px; }
.prp-sel { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; }
.prp-sel select { padding: 6px 10px; border-radius: 9px; border: 1px solid var(--border); background: var(--bg); color: var(--text); font: inherit; }
.prp-err { margin: 10px 0 0; }
@media print { .prp-actions { display: none !important; } .prp { padding: 0; } }
`;

const signed = (n) => (n == null ? "—" : n > 0 ? `+${n}` : String(n));
const tone = (n) => (n == null ? "flat" : n > 0 ? "up" : n < 0 ? "down" : "flat");
const Trend = ({ n }) => {
  const t = tone(n);
  const Icon = t === "up" ? ArrowUpRight : t === "down" ? ArrowDownRight : Minus;
  return <span className={`prp-pill prp-${t}`}><Icon size={12} />{signed(n)}</span>;
};
const barColour = (pct) => (pct == null ? "transparent" : pct >= 70 ? "#1F4D3A" : pct >= 50 ? "#D9A23A" : "#B5502B");
const STANDING = { above: ["Above class", "up"], level: ["Near class mean", "flat"], below: ["Below class", "down"], none: ["—", "flat"] };

/* A small SVG line of averages across examinations. */
function AverageLine({ exams }) {
  const pts = exams.filter((e) => e.average != null);
  if (pts.length < 2) return null;
  const W = 640, H = 170, P = 28, PX = 64; // wider side margins so the first and last exam names fit
  const x = (i) => PX + (i * (W - 2 * PX)) / (pts.length - 1);
  const y = (v) => H - P - (Math.max(0, Math.min(100, v)) / 100) * (H - 2 * P);
  const d = pts.map((e, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(e.average).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Average across examinations" style={{ width: "100%", height: "auto", display: "block" }}>
      {[0, 25, 50, 75, 100].map((g) => (
        <g key={g}><line x1={30} x2={W - 12} y1={y(g)} y2={y(g)} stroke="currentColor" opacity=".08" /><text x={4} y={y(g) + 4} fontSize="10" fill="currentColor" opacity=".5">{g}</text></g>
      ))}
      <path d={d} fill="none" stroke="#1F4D3A" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map((e, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(e.average)} r="4.5" fill="#fff" stroke="#1F4D3A" strokeWidth="2" />
          <text x={x(i)} y={y(e.average) - 10} fontSize="11" fontWeight="700" textAnchor="middle" fill="currentColor">{e.average}%</text>
          <text x={x(i)} y={H - 8} fontSize="10" textAnchor="middle" fill="currentColor" opacity=".6">{String(e.name).length > 16 ? `${String(e.name).slice(0, 15)}…` : e.name}</text>
        </g>
      ))}
    </svg>
  );
}

function ProgressView({ data }) {
  const { learner, words } = data;
  const p = learner.progress;
  const o = p.overall;
  const shown = p.exams.slice(-6);
  const off = p.exams.length - shown.length;
  const subj = words?.subject || "Subject";
  return (
    <>
      <div className="prp-stats">
        <div className="prp-stat"><div className="prp-stat-l">Examinations</div><div className="prp-stat-v">{o.examsCount}</div></div>
        <div className="prp-stat"><div className="prp-stat-l">Latest average</div><div className="prp-stat-v">{o.latest ? `${o.latest.average}%` : "—"}</div><div className="prp-stat-f">{o.latest?.name}</div></div>
        <div className="prp-stat"><div className="prp-stat-l">Change from last</div><div className="prp-stat-v"><Trend n={o.changeSinceLast} /></div></div>
        <div className="prp-stat"><div className="prp-stat-l">Best examination</div><div className="prp-stat-v">{o.best ? `${o.best.average}%` : "—"}</div><div className="prp-stat-f">{o.best?.name}</div></div>
      </div>
      <div className="prp-card"><h2>Average across examinations</h2><AverageLine exams={p.exams} />
        <div className="prp-table-wrap" style={{ marginTop: 8 }}>
          <table className="prp-table">
            <thead><tr><th>Examination</th><th>Term</th><th>Year</th><th className="num">Average</th><th>Change</th><th>Result</th>{p.exams.some((e) => e.position != null) && <th>Position</th>}</tr></thead>
            <tbody>{p.exams.map((e) => (
              <tr key={`${e.id}-${e.index}`}><td>{e.name}</td><td>{e.term || "—"}</td><td>{e.year || "—"}</td><td className="num"><b>{e.average ?? "—"}{e.average != null ? "%" : ""}</b></td><td><Trend n={e.change} /></td><td>{e.result}</td>
                {p.exams.some((x) => x.position != null) && <td>{e.position != null ? `${e.position} of ${e.classSize}` : "—"}</td>}</tr>
            ))}</tbody>
          </table>
        </div>
      </div>
      <div className="prp-card"><h2>{subj === "Subject" ? "Subjects" : subj} across examinations</h2>
        <div className="prp-table-wrap">
          <table className="prp-table">
            <thead><tr><th>Code</th><th>{subj}</th>{shown.map((e) => <th key={e.index} className="num" title={e.name}>{String(e.name).length > 14 ? `${String(e.name).slice(0, 13)}…` : e.name}</th>)}<th>Change</th><th className="num">Best</th><th className="num">Mean</th></tr></thead>
            <tbody>{p.subjects.map((s) => (
              <tr key={`${s.code}-${s.name}`}><td className="prp-code">{s.code || "—"}</td><td>{s.name}</td>
                {shown.map((_, i) => { const c = s.cells[i + off]; return <td key={i} className="num">{!c ? "—" : c.absent ? "AB" : c.pct == null ? "—" : `${c.pct}${c.grade ? ` ${c.grade}` : ""}`}</td>; })}
                <td><Trend n={s.change} /></td><td className="num">{s.best ? s.best.pct : "—"}</td><td className="num">{s.mean ?? "—"}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </div>
      <div className="prp-card"><h2>Remarks</h2><p className="prp-remarks">{learner.remarks}</p></div>
    </>
  );
}

function PerformanceView({ data }) {
  const p = data.performance;
  const subj = data.words?.subject || "Subject";
  const showPos = !!data.profile?.showPositions;
  const vsClass = p.average != null && p.classMean != null ? Math.round((p.average - p.classMean) * 10) / 10 : null;
  return (
    <>
      <div className="prp-stats">
        <div className="prp-stat"><div className="prp-stat-l">Your average</div><div className="prp-stat-v">{p.average != null ? `${p.average}%` : "—"}</div><div className="prp-stat-f">{p.result}</div></div>
        <div className="prp-stat"><div className="prp-stat-l">Class mean</div><div className="prp-stat-v">{p.classMean != null ? `${p.classMean}%` : "—"}</div><div className="prp-stat-f"><Trend n={vsClass} /> vs class</div></div>
        <div className="prp-stat"><div className="prp-stat-l">Class best</div><div className="prp-stat-v">{p.classBest != null ? `${p.classBest}%` : "—"}</div></div>
        {showPos && p.position
          ? <div className="prp-stat"><div className="prp-stat-l">Class position</div><div className="prp-stat-v">{p.position.position}<small style={{ fontSize: 14, fontWeight: 600 }}> of {p.position.size}</small></div></div>
          : <div className="prp-stat"><div className="prp-stat-l">Above class mean</div><div className="prp-stat-v">{p.bands.above}<small style={{ fontSize: 14, fontWeight: 600 }}> of {p.total}</small></div></div>}
        {p.previous && <div className="prp-stat"><div className="prp-stat-l">Change from last</div><div className="prp-stat-v"><Trend n={p.previous.change} /></div><div className="prp-stat-f">{p.previous.name}</div></div>}
      </div>
      <div className="prp-card"><h2>{subj} by {subj.toLowerCase()} against the class</h2>
        <div className="prp-table-wrap">
          <table className="prp-table">
            <thead><tr><th>Code</th><th>{subj}</th><th className="num">Mark</th><th>Level</th><th style={{ minWidth: 140 }}>You vs class mean</th><th className="num">Class mean</th><th>Difference</th><th className="num">Class best</th>{showPos && <th>Position</th>}<th>Standing</th></tr></thead>
            <tbody>{p.subjects.map((s) => {
              const [label, t] = STANDING[s.status] || STANDING.none;
              return (
                <tr key={`${s.code}-${s.name}`}>
                  <td className="prp-code">{s.code || "—"}</td><td>{s.name}</td>
                  <td className="num"><b>{s.absent ? "AB" : s.pct ?? "—"}</b></td><td>{s.grade || "—"}</td>
                  <td><div className="prp-bar" aria-hidden="true"><i style={{ width: `${s.pct ?? 0}%`, background: barColour(s.pct) }} />{s.classMean != null && <b style={{ left: `${s.classMean}%` }} />}</div></td>
                  <td className="num">{s.classMean ?? "—"}</td><td><Trend n={s.diff} /></td><td className="num">{s.classBest ?? "—"}</td>
                  {showPos && <td>{s.position ? `${s.position} of ${s.size}` : "—"}</td>}
                  <td><span className={`prp-pill prp-${t}`}>{label}</span></td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
        <div className="prp-legend"><span><i style={{ width: 2, height: 12, background: "currentColor", opacity: .55 }} /> class mean</span><span>Above / below = 5 marks or more from the class mean</span></div>
      </div>
      <div className="prp-card"><h2>Remarks</h2><p className="prp-remarks">{data.remarks}</p></div>
    </>
  );
}

export default function PersonalReportPanel({ kind, closesAt }) {
  useDashboardStyles();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);
  const [examId, setExamId] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  const load = useCallback(async (exam) => {
    setBusy(true); setError("");
    try {
      const res = await API.get(`/report-access/personal/${kind}/view`, { params: exam ? { examId: exam } : undefined });
      setData(res.data);
    } catch (err) {
      setData(null);
      setError(err?.response?.data?.message || "Could not load your report. Kindly check your connection and try again.");
    } finally { setBusy(false); }
  }, [kind]);

  useEffect(() => {
    let alive = true;
    (async () => { if (alive) await load(""); })();
    return () => { alive = false; };
  }, [load]);

  const download = async () => {
    setDownloadError("");
    try {
      setDownloading(true);
      const params = kind === "performance" && data?.performance?.exam?.id ? { examId: data.performance.exam.id } : undefined;
      const res = await API.get(`/report-access/personal/${kind}`, { responseType: "blob", params });
      const disposition = res.headers?.["content-disposition"] || "";
      const name = /filename="?([^";]+)"?/i.exec(disposition)?.[1] || `${kind}-report.pdf`;
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (err) {
      let message = "Could not download your report. Kindly check your connection and try again.";
      try { const text = await err?.response?.data?.text?.(); if (text) message = JSON.parse(text).message || message; } catch { /* keep the generic message */ }
      setDownloadError(message);
    } finally { setDownloading(false); }
  };

  const Icon = kind === "progress" ? TrendingUp : BarChart3;
  const title = kind === "progress" ? "My progress report" : "My performance report";
  const student = kind === "progress" ? data?.learner?.student : data?.student;
  const exams = data?.performance?.exams || [];

  return (
    <div className="prp">
      <style>{CSS}</style>
      <div className="prp-head">
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span className="sdh-icon" style={{ display: "grid", placeItems: "center", width: 40, height: 40, borderRadius: 11, background: "var(--primary-tint)", color: "var(--primary)" }}><Icon size={19} /></span>
          <div>
            <h1 className="prp-title">{title}</h1>
            <p className="prp-sub">
              {student ? [student.name, student.studentClass, student.admissionNo && `Adm. ${student.admissionNo}`].filter(Boolean).join(" · ") : busy ? "Loading your results…" : ""}
              {kind === "performance" && data?.performance?.exam ? ` · ${data.performance.exam.name}` : ""}
            </p>
          </div>
        </div>
        <div className="prp-actions" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {kind === "performance" && exams.length > 1 && (
            <label className="prp-sel">Examination
              <select value={examId || data?.performance?.exam?.id || ""} onChange={(e) => { setExamId(e.target.value); load(e.target.value); }} disabled={busy}>
                {exams.map((e) => <option key={e.id} value={e.id}>{e.name}{e.year ? ` · ${e.year}` : ""}</option>)}
              </select>
            </label>
          )}
          <Button variant="primary" Icon={Download} onClick={download} loading={downloading} disabled={!data || busy}>Download PDF</Button>
        </div>
      </div>
      {downloadError && <div className="dc-alert prp-err" role="alert"><AlertTriangle size={16} /><span>{downloadError}</span></div>}
      {busy && !data && <div className="sdh-loading" aria-hidden="true" style={{ display: "flex", gap: 6, justifyContent: "center", padding: 20 }}><span /><span /><span /></div>}
      {error && (
        <div className="prp-card">
          <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>
          {!busy && <Button variant="primary" onClick={() => load(examId)} style={{ marginTop: 12 }}>Try again</Button>}
        </div>
      )}
      {data && !error && (kind === "progress" ? <ProgressView data={data} /> : <PerformanceView data={data} />)}
      {closesAt && <p className="sdh-note" style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "center", fontSize: 12.5, color: "var(--text-muted)" }}><Clock size={13} />Downloads close on {new Date(closesAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.</p>}
    </div>
  );
}
