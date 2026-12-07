/* =========================================================================
   LEARNER ANALYSIS (update 22) — Academics → Results and reports → Learners.
   Every learner in one searchable table (class, flag and sort filters):
   mean, grade, overall and class position, change from the earlier result,
   subjects passed / failed, best and weakest subject against the subject
   mean. Open a learner for their individual analysis — each subject against
   the mean and the class mean, position in the subject, a chart — and
   download it as a registered PDF (the same report as "My performance").
========================================================================= */
import React, { useMemo, useState } from "react";
import { ResponsiveContainer, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, ReferenceLine, Line, ComposedChart } from "recharts";
import { Search, Users, X, FileText, Download, ArrowUpRight, ArrowDownRight, Minus, UserRound } from "lucide-react";
import { Panel, Button, Badge, EmptyState } from "../dashboard/DashboardKit";
import { downloadCsv } from "../../utils/tableExport";
import { renderDocument } from "../../utils/serverPdf";
import { learnerTable, subjectTable, learnerProfile, heat } from "../../utils/resultsInsights";
import { individualSpec } from "../../utils/resultsPrint";

const CSS = `
.la-bar { display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end; margin-bottom: 12px; }
.la-bar .dc-field { display: grid; gap: 4px; font-size: 12.5px; }
.la-search { position: relative; flex: 1 1 220px; }
.la-search input { width: 100%; padding-left: 32px; }
.la-search svg { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--text-muted); }
.la-wrap { overflow: auto; max-height: 560px; border: 1px solid var(--border); border-radius: 10px; }
.la-table { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
.la-table th { position: sticky; top: 0; z-index: 1; background: var(--card); text-align: left; font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--text-muted); padding: 8px 10px; border-bottom: 1px solid var(--border); white-space: nowrap; cursor: pointer; user-select: none; }
.la-table td { padding: 8px 10px; border-bottom: 1px solid var(--border); white-space: nowrap; color: var(--text); }
.la-table tbody tr { cursor: pointer; }
.la-table tbody tr:hover td { background: var(--hover); }
.la-table tbody tr.is-on td { background: color-mix(in srgb, #1F4D3A 9%, transparent); }
.la-table .n { text-align: right; }
.la-pill { display: inline-flex; align-items: center; gap: 2px; padding: 1px 7px; border-radius: 999px; font-size: 11.5px; font-weight: 700; }
.la-up { color: #1F7A4D; background: rgba(31,122,77,.12); } .la-down { color: #B42318; background: rgba(180,35,24,.1); } .la-flat { color: var(--text-muted); background: var(--hover); }
.la-flag { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; }
.la-flag.support { background: rgba(181,80,43,.14); color: #8A3A1E; } .la-flag.drop { background: rgba(180,35,24,.1); color: #B42318; }
.la-flag.improved { background: rgba(31,122,77,.12); color: #1F7A4D; } .la-flag.top { background: rgba(217,162,58,.2); color: #7A5413; }
.la-detail { display: grid; gap: 14px; }
.la-dhead { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; align-items: flex-start; }
.la-dname { margin: 0; font-size: 18px; font-weight: 700; color: var(--text); }
.la-dsub { margin: 2px 0 0; font-size: 13px; color: var(--text-muted); }
.la-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; }
.la-kpi { border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; }
.la-kpi-l { font-size: 11.5px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: .04em; }
.la-kpi-v { font-size: 22px; font-weight: 800; color: var(--text); margin-top: 2px; font-variant-numeric: tabular-nums; }
.la-code { font-family: ui-monospace, monospace; font-size: 12px; color: var(--text-muted); }
`;

const tick = { fontSize: 11, fill: "var(--text-muted)" };
const tip = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--text)" };
const FLAG = { support: "Needs support", drop: "Dropped 10+", improved: "Improved 10+", top: "75%+" };

function Change({ v }) {
  if (v == null) return <span className="dc-muted">—</span>;
  const c = v > 0 ? "la-up" : v < 0 ? "la-down" : "la-flat";
  const I = v > 0 ? ArrowUpRight : v < 0 ? ArrowDownRight : Minus;
  return <span className={`la-pill ${c}`}><I size={11} />{v > 0 ? "+" : ""}{v}</span>;
}

export default function LearnerAnalysis({ rows, passMark, gradingSystem, prev, showPositions, terms = {}, ctxBase, selectedId, onSelect, notify, onReportCard }) {
  const [q, setQ] = useState("");
  const [cls, setCls] = useState("ALL");
  const [flag, setFlag] = useState("all");
  const [sort, setSort] = useState({ key: "rank", dir: 1 });
  const [busy, setBusy] = useState("");

  const subjects = useMemo(() => subjectTable(rows, passMark, gradingSystem, null), [rows, passMark, gradingSystem]);
  const learners = useMemo(() => learnerTable(rows, passMark, prev, subjects), [rows, passMark, prev, subjects]);
  const classes = useMemo(() => [...new Set(learners.map((l) => l.className).filter((c) => c && c !== "—"))].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true })), [learners]);

  const shown = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const list = learners.filter((l) => (cls === "ALL" || l.className === cls)
      && (flag === "all" || l.flag === flag || (flag === "failing" && l.failed > 0))
      && (!ql || [l.name, l.admissionNo, l.className].some((v) => String(v || "").toLowerCase().includes(ql))));
    const val = (l) => (sort.key === "name" ? l.name : sort.key === "className" ? l.className : sort.key === "change" ? (l.change ?? -999) : sort.key === "failed" ? l.failed : sort.key === "rank" ? l.rank : l.avg);
    return [...list].sort((a, b) => {
      const x = val(a), y = val(b);
      return (typeof x === "string" ? x.localeCompare(y, undefined, { numeric: true }) : x - y) * sort.dir;
    });
  }, [learners, q, cls, flag, sort]);

  const sel = selectedId != null ? learners.find((l) => String(l.studentId) === String(selectedId)) : null;
  const selRow = sel ? rows.find((r) => String(r.studentId) === String(sel.studentId)) : null;
  const profile = useMemo(() => (selRow ? learnerProfile(selRow, rows, passMark) : []), [selRow, rows, passMark]);

  const th = (key, label, cls2 = "") => (
    <th className={cls2} onClick={() => setSort((s) => ({ key, dir: s.key === key ? -s.dir : (key === "avg" || key === "change" || key === "failed" ? -1 : 1) }))} aria-sort={sort.key === key ? (sort.dir > 0 ? "ascending" : "descending") : "none"}>
      {label}{sort.key === key ? (sort.dir > 0 ? " ▲" : " ▼") : ""}
    </th>
  );

  const exportCsv = async () => {
    try {
      await downloadCsv({
        title: "Learner analysis", subtitle: `${ctxBase.title} · ${cls === "ALL" ? "All classes" : cls}`,
        head: [...(showPositions ? ["Position", "Class position"] : []), "Name", "Adm", "Class", "Gender", "Mean", "Grade", "Result", ...(prev ? [prev.label, "Change"] : []), "Sat", "Passed", "Failed", "Best subject", "Weakest subject", "Flag"],
        body: shown.map((l) => [...(showPositions ? [l.rank, `${l.classRank} of ${l.classOf}`] : []), l.name, l.admissionNo, l.className, l.gender || "", l.avg, l.grade, l.result, ...(prev ? [l.prev ?? "", l.change ?? ""] : []), l.sat, l.passed, l.failed, l.best ? `${l.best.subject} (${l.best.v})` : "", l.weakest ? `${l.weakest.subject} (${l.weakest.v})` : "", l.flag ? FLAG[l.flag] : ""]),
        filename: "learner-analysis",
      });
    } catch { notify?.("The CSV could not be generated.", "error"); }
  };

  const printIndividual = async (ids, key) => {
    if (ids.length > 140) { notify?.("Choose a class first: one PDF can hold about 140 individual analyses.", "error"); return; }
    setBusy(key);
    try {
      const spec = individualSpec({ ...ctxBase, rows: rows.filter((r) => ids.map(String).includes(String(r.studentId))), allRows: rows, scope: cls === "ALL" ? "All classes" : cls }, ids);
      const out = await renderDocument(spec);
      if (!out.ok) notify?.(out.message, "error");
      else notify?.(ids.length === 1 ? "Individual analysis saved as PDF." : `${ids.length} individual analyses saved as one PDF.`);
    } finally { setBusy(""); }
  };

  if (!rows.length) return <EmptyState Icon={Users} title="No learners to analyse" />;

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <style>{CSS}</style>
      {sel && selRow && (
        <Panel title="Individual analysis" Icon={UserRound}
          actions={<>
            <Button size="sm" variant="primary" Icon={FileText} onClick={() => printIndividual([sel.studentId], "one")} loading={busy === "one"} disabled={!!busy}>Download analysis</Button>
            {onReportCard && <Button size="sm" Icon={FileText} onClick={() => onReportCard(sel.studentId)}>Report card</Button>}
            <Button size="sm" variant="ghost" Icon={X} onClick={() => onSelect(null)}>Close</Button>
          </>}>
          <div className="la-detail">
            <div className="la-dhead">
              <div>
                <h3 className="la-dname">{sel.name}</h3>
                <p className="la-dsub">{[sel.admissionNo && `Adm. ${sel.admissionNo}`, sel.className, sel.gender].filter(Boolean).join(" · ")}</p>
              </div>
              {sel.flag && <span className={`la-flag ${sel.flag}`}>{FLAG[sel.flag]}</span>}
            </div>
            <div className="la-kpis">
              <div className="la-kpi"><div className="la-kpi-l">Mean</div><div className="la-kpi-v">{sel.avg}%</div><div className="dc-muted" style={{ fontSize: 12 }}>{sel.grade} · {sel.result}</div></div>
              {showPositions && <div className="la-kpi"><div className="la-kpi-l">Class position</div><div className="la-kpi-v">{sel.classRank}<small style={{ fontSize: 13 }}> of {sel.classOf}</small></div></div>}
              {showPositions && <div className="la-kpi"><div className="la-kpi-l">Overall</div><div className="la-kpi-v">{sel.rank}<small style={{ fontSize: 13 }}> of {sel.of}</small></div></div>}
              <div className="la-kpi"><div className="la-kpi-l">Change</div><div className="la-kpi-v"><Change v={sel.change} /></div><div className="dc-muted" style={{ fontSize: 12 }}>{prev ? `vs ${prev.label}` : "No earlier result"}</div></div>
              <div className="la-kpi"><div className="la-kpi-l">Passed</div><div className="la-kpi-v">{sel.passed}<small style={{ fontSize: 13 }}> of {sel.sat}</small></div></div>
            </div>
            <div style={{ height: Math.max(220, profile.length * 26) }}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={profile.filter((p) => p.score != null).map((p) => ({ name: `${p.code ? `${p.code} ` : ""}${p.subject}`, mark: Math.floor(p.score + 1e-9), mean: p.mean, classMean: p.classMean }))} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tick={tick} />
                  <YAxis type="category" dataKey="name" tick={tick} width={150} />
                  <Tooltip contentStyle={tip} cursor={{ fill: "var(--hover)" }} />
                  <ReferenceLine x={passMark} stroke="var(--text-muted)" strokeDasharray="4 4" />
                  <Bar dataKey="mark" name="Mark" radius={[0, 4, 4, 0]} barSize={14}>
                    {profile.filter((p) => p.score != null).map((p) => <Cell key={p.subject} fill={heat(p.score, passMark)} />)}
                  </Bar>
                  <Line dataKey="mean" name="Mean (all)" stroke="#1C1917" strokeWidth={0} dot={{ r: 4, fill: "#1C1917" }} isAnimationActive={false} />
                  <Line dataKey="classMean" name="Class mean" stroke="#B5502B" strokeWidth={0} dot={{ r: 4, fill: "#fff", stroke: "#B5502B", strokeWidth: 2 }} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <p className="dc-muted" style={{ margin: "-6px 0 0", fontSize: 12 }}>Bars: marks · black dot: mean of all · ring: class mean · dashed: pass mark {passMark}%</p>
            <div style={{ overflowX: "auto" }}>
              <table className="la-table" data-no-export>
                <thead><tr><th>Code</th><th>Subject</th><th className="n">Mark</th><th className="n">Mean (all)</th><th className="n">Class mean</th><th>Difference</th><th className="n">Highest</th>{showPositions && <th>Position</th>}</tr></thead>
                <tbody>{profile.map((p) => (
                  <tr key={p.subject} style={{ cursor: "default" }}>
                    <td className="la-code">{p.code || "—"}</td><td>{p.subject}</td><td className="n"><b>{p.display}</b></td>
                    <td className="n">{p.mean ?? "—"}</td><td className="n">{p.classMean ?? "—"}</td><td><Change v={p.diff} /></td><td className="n">{p.highest ?? "—"}</td>
                    {showPositions && <td>{p.position ? `${p.position} of ${p.of}` : "—"}</td>}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </div>
        </Panel>
      )}

      <Panel title={`${terms.learners || "Learners"}`} Icon={Users}
        desc={`${shown.length} of ${learners.length} shown. Tap a ${String(terms.learner || "learner").toLowerCase()} for their individual analysis.`}
        actions={<>
          <Button size="sm" Icon={Download} onClick={exportCsv} disabled={!shown.length}>CSV</Button>
          <Button size="sm" Icon={FileText} onClick={() => printIndividual(shown.map((l) => l.studentId), "all")} loading={busy === "all"} disabled={!shown.length || !!busy}>Analyses for these {shown.length}</Button>
        </>}>
        <div className="la-bar">
          <label className="la-search"><Search size={15} /><input className="dc-input" aria-label="Search learners" placeholder="Search name, admission number or class" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          {classes.length > 1 && (
            <label className="dc-field"><span>Class</span>
              <select className="dc-select" value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Class">
                <option value="ALL">All classes</option>{classes.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          )}
          <label className="dc-field"><span>Show</span>
            <select className="dc-select" value={flag} onChange={(e) => setFlag(e.target.value)} aria-label="Show">
              <option value="all">Everyone</option><option value="top">75% and above</option><option value="improved">Improved 10+</option>
              <option value="drop">Dropped 10+</option><option value="support">Needs support</option><option value="failing">Failed a subject</option>
            </select>
          </label>
        </div>
        <div className="la-wrap">
          <table className="la-table" data-no-export>
            <thead><tr>
              {showPositions && th("rank", "Pos")}{th("name", "Name")}{th("className", "Class")}{th("avg", "Mean", "n")}<th>Grade</th>
              {prev && th("change", "Change")}{th("failed", "Passed / failed")}<th>Best subject</th><th>Weakest subject</th><th>Flag</th>
            </tr></thead>
            <tbody>{shown.map((l) => (
              <tr key={l.studentId} className={String(selectedId) === String(l.studentId) ? "is-on" : ""} onClick={() => { onSelect(l.studentId); window.scrollTo?.({ top: 0, behavior: "smooth" }); }}>
                {showPositions && <td>{l.rank}</td>}
                <td><b>{l.name}</b>{l.admissionNo && <div className="dc-muted" style={{ fontSize: 11.5 }}>{l.admissionNo}</div>}</td>
                <td>{l.className}{showPositions && <div className="dc-muted" style={{ fontSize: 11.5 }}>{l.classRank} of {l.classOf}</div>}</td>
                <td className="n"><Badge tone={l.avg >= 75 ? "success" : l.avg >= passMark ? "info" : l.avg >= 40 ? "warning" : "danger"}>{l.avg}%</Badge></td>
                <td>{l.grade || "—"}</td>
                {prev && <td><Change v={l.change} /></td>}
                <td>{l.passed} / <span style={{ color: l.failed ? "#B42318" : "inherit", fontWeight: l.failed ? 700 : 400 }}>{l.failed}</span></td>
                <td>{l.best ? <>{l.best.subject} <span className="dc-muted">({l.best.v})</span></> : "—"}</td>
                <td>{l.weakest ? <>{l.weakest.subject} <span className="dc-muted">({l.weakest.v})</span></> : "—"}</td>
                <td>{l.flag ? <span className={`la-flag ${l.flag}`}>{FLAG[l.flag]}</span> : ""}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
