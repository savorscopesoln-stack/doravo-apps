/* =========================================================================
   RESULTS OVERVIEW (update 22) — the redesigned first tab of Academics →
   Results and reports. A full picture of one assessment / main examination:
     • scope bar (all classes or one class) and the earlier result compared with
     • eight headline figures with the change from the earlier result
     • grade distribution, score spread (with quartiles) and pass / fail split
     • subject performance (codes, mean, median, spread, pass rate, rank, change, top learner)
     • class comparison and the class × subject heat map
     • learner spotlight: highest averages, most improved, needs support
     • boys / girls comparison and plain-language key findings
   All numbers come from utils/resultsInsights.js (the Print centre uses the same).
========================================================================= */
import React, { useMemo, useState } from "react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, PieChart, Pie,
} from "recharts";
import {
  Users, Gauge, Target, Trophy, TrendingUp, TrendingDown, AlertTriangle, Sigma, Layers, Grid3X3,
  Lightbulb, School, BarChart3, ArrowUpRight, ArrowDownRight, Minus, BookOpen, UserRound, Sparkles,
} from "lucide-react";
import { Panel, Badge, EmptyState } from "../dashboard/DashboardKit";
import { gradeDistribution, scoreBands, classSubjectMatrix } from "../../utils/examAnalysis";
import {
  overallSummary, subjectTable, classTable, genderTable, learnerTable, keyFindings, heat, heatText, r1,
} from "../../utils/resultsInsights";

const CSS = `
.ro { display: grid; gap: 20px; }
.ro-scope { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 14px 18px; border: 1px solid var(--border); border-radius: var(--radius, 14px); background: linear-gradient(135deg, color-mix(in srgb, #1F4D3A 9%, var(--card)), var(--card) 60%); }
.ro-scope-title { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.01em; color: var(--text); }
.ro-scope-sub { margin: 2px 0 0; font-size: 13px; color: var(--text-muted); }
.ro-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.ro-chip { padding: 6px 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--card); color: var(--text); font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer; }
.ro-chip.is-on { background: #1F4D3A; border-color: #1F4D3A; color: #fff; }
.ro-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.ro-kpi { position: relative; border: 1px solid var(--border); border-radius: var(--radius-sm, 12px); padding: 14px 16px; background: var(--card); overflow: hidden; }
.ro-kpi-l { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: .04em; }
.ro-kpi-v { margin-top: 6px; font-size: 26px; font-weight: 800; color: var(--text); font-variant-numeric: tabular-nums; line-height: 1.1; }
.ro-kpi-v small { font-size: 14px; font-weight: 600; color: var(--text-muted); margin-left: 2px; }
.ro-kpi-f { margin-top: 4px; font-size: 12px; color: var(--text-muted); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-height: 18px; }
.ro-kpi-ico { position: absolute; right: 12px; top: 12px; width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; background: color-mix(in srgb, #1F4D3A 10%, transparent); color: #1F4D3A; }
.ro-delta { display: inline-flex; align-items: center; gap: 2px; padding: 1px 7px; border-radius: 999px; font-size: 11.5px; font-weight: 700; }
.ro-up { color: #1F7A4D; background: rgba(31,122,77,.12); } .ro-down { color: #B42318; background: rgba(180,35,24,.1); } .ro-flat { color: var(--text-muted); background: var(--hover); }
.ro-g3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; }
.ro-g2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
.ro-g2.wide-left { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); }
.ro-table.tight td, .ro-table.tight th { padding: 8px 7px; }
.ro-table.tight .ro-meanbar { min-width: 96px; }
.ro-chart { height: 220px; }
.ro-box { margin-top: 10px; }
.ro-box-track { position: relative; height: 22px; border-radius: 6px; background: var(--hover); }
.ro-box-whisk { position: absolute; top: 10px; height: 2px; background: var(--text-muted); opacity: .6; }
.ro-box-iqr { position: absolute; top: 3px; bottom: 3px; border-radius: 4px; background: color-mix(in srgb, #1F4D3A 30%, transparent); border: 1px solid #1F4D3A; }
.ro-box-med { position: absolute; top: 0; bottom: 0; width: 3px; background: #B5502B; border-radius: 2px; }
.ro-box-pass { position: absolute; top: -4px; bottom: -4px; width: 0; border-left: 2px dashed var(--text); opacity: .45; }
.ro-box-scale { display: flex; justify-content: space-between; font-size: 10.5px; color: var(--text-muted); margin-top: 3px; }
.ro-box-legend { display: flex; gap: 12px; flex-wrap: wrap; font-size: 11.5px; color: var(--text-muted); margin-top: 6px; }
.ro-pie-wrap { display: flex; align-items: center; gap: 12px; }
.ro-pie-legend { display: grid; gap: 8px; font-size: 13px; }
.ro-dot { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; }
.ro-tablewrap { overflow-x: auto; }
.ro-table { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
.ro-table th { text-align: left; font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--text-muted); padding: 8px 10px; border-bottom: 1px solid var(--border); white-space: nowrap; background: var(--card); position: sticky; top: 0; }
.ro-table td { padding: 8px 10px; border-bottom: 1px solid var(--border); white-space: nowrap; color: var(--text); }
.ro-table tr:hover td { background: var(--hover); }
.ro-table .n { text-align: right; }
.ro-code { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; color: var(--text-muted); }
.ro-meanbar { display: flex; align-items: center; gap: 8px; min-width: 150px; }
.ro-meanbar-t { flex: 1; height: 8px; border-radius: 5px; background: var(--hover); position: relative; overflow: hidden; }
.ro-meanbar-t > i { position: absolute; inset: 0 auto 0 0; border-radius: 5px; }
.ro-rank { display: inline-grid; place-items: center; min-width: 24px; height: 22px; padding: 0 6px; border-radius: 6px; font-size: 12px; font-weight: 700; background: var(--hover); color: var(--text); }
.ro-rank.r1 { background: #D9A23A; color: #1C1917; }
.ro-seg { display: inline-flex; border: 1px solid var(--border); border-radius: 999px; overflow: hidden; }
.ro-seg button { border: 0; background: transparent; padding: 5px 12px; font: inherit; font-size: 12px; font-weight: 600; color: var(--text); cursor: pointer; }
.ro-seg button.is-on { background: #1F4D3A; color: #fff; }
.ro-heat { border-collapse: separate; border-spacing: 3px; font-size: 12px; font-variant-numeric: tabular-nums; }
.ro-heat th { font-size: 11px; font-weight: 700; color: var(--text-muted); padding: 4px 6px; white-space: nowrap; }
.ro-heat th.sub { writing-mode: vertical-rl; transform: rotate(180deg); text-align: left; height: 110px; vertical-align: bottom; }
.ro-heat td { min-width: 44px; height: 32px; text-align: center; border-radius: 6px; font-weight: 700; }
.ro-heat td.cls { text-align: left; font-weight: 700; color: var(--text); background: transparent; padding-right: 10px; white-space: nowrap; }
.ro-heat-legend { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 10px; font-size: 11.5px; color: var(--text-muted); }
.ro-list { display: grid; }
.ro-li { display: grid; grid-template-columns: 26px minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--border); font-size: 13px; }
.ro-li:last-child { border-bottom: 0; }
.ro-li-n { font-size: 12px; font-weight: 700; color: var(--text-muted); text-align: center; }
.ro-li-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text); font-weight: 600; }
.ro-li-sub { display: block; font-size: 11.5px; font-weight: 400; color: var(--text-muted); }
.ro-findings { margin: 0; padding: 0; list-style: none; display: grid; gap: 10px; }
.ro-findings li { display: grid; grid-template-columns: 26px 1fr; gap: 8px; font-size: 13.5px; line-height: 1.55; color: var(--text); }
.ro-findings li span.ix { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: color-mix(in srgb, #D9A23A 25%, transparent); color: #7A5413; font-size: 11.5px; font-weight: 800; }
.ro-gender { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin-bottom: 12px; }
.ro-gcard { border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; }
.ro-gcard b { font-size: 20px; font-variant-numeric: tabular-nums; }
@media (max-width: 1100px) { .ro-g3 { grid-template-columns: 1fr 1fr; } }
@media (max-width: 1100px) { .ro-g2.wide-left { grid-template-columns: 1fr; } }
@media (max-width: 760px) { .ro-g3, .ro-g2, .ro-g2.wide-left { grid-template-columns: 1fr; } .ro-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } .ro-kpi-v { font-size: 22px; } }
`;

const tick = { fontSize: 11, fill: "var(--text-muted)" };
const tip = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--text)" };
const GRADE_COLOURS = ["#1F4D3A", "#2E6B4F", "#3F7A5C", "#6E9A63", "#A9B85A", "#D9A23A", "#D98A3A", "#D06E36", "#C25A30", "#B5502B", "#9C3F22", "#7E3019"];

function Delta({ v, suffix = "" }) {
  if (v == null) return null;
  const cls = v > 0 ? "ro-up" : v < 0 ? "ro-down" : "ro-flat";
  const Icon = v > 0 ? ArrowUpRight : v < 0 ? ArrowDownRight : Minus;
  return <span className={`ro-delta ${cls}`}><Icon size={11} />{v > 0 ? "+" : ""}{v}{suffix}</span>;
}

function Kpi({ label, value, suffix, foot, delta, Icon }) {
  return (
    <div className="ro-kpi">
      {Icon && <span className="ro-kpi-ico"><Icon size={16} /></span>}
      <div className="ro-kpi-l">{label}</div>
      <div className="ro-kpi-v">{value ?? "—"}{value != null && suffix ? <small>{suffix}</small> : null}</div>
      <div className="ro-kpi-f">{delta}{foot}</div>
    </div>
  );
}

function MeanBar({ v, passMark }) {
  return (
    <div className="ro-meanbar">
      <div className="ro-meanbar-t"><i style={{ width: `${Math.max(0, Math.min(100, v ?? 0))}%`, background: heat(v, passMark) }} /></div>
      <b style={{ minWidth: 38, textAlign: "right" }}>{v ?? "—"}</b>
    </div>
  );
}

export default function ResultsOverview({ rows, passMark, gradingSystem, prev, history = [], historyLoading, showPositions, terms = {}, title, onOpenLearner }) {
  const [scope, setScope] = useState("ALL");
  const [subjOrder, setSubjOrder] = useState("code");
  const classes = useMemo(() => [...new Set(rows.map((r) => r.student?.studentClass).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true })), [rows]);
  const scoped = useMemo(() => (scope === "ALL" ? rows : rows.filter((r) => r.student?.studentClass === scope)), [rows, scope]);
  const learnersWord = terms.learners || "Learners";

  const a = useMemo(() => {
    const summary = overallSummary(scoped, passMark, gradingSystem, prev);
    const subjects = subjectTable(scoped, passMark, gradingSystem, prev);
    const cls = classTable(scoped, passMark, prev);
    const genders = genderTable(scoped, passMark);
    const learners = learnerTable(scoped, passMark, prev, subjects);
    return {
      summary, subjects, classes: cls, genders, learners,
      grades: gradeDistribution(scoped, gradingSystem).filter((g, i, arr) => g.count > 0 || arr.some((x, j) => j > i && x.count > 0) || i === 0),
      bands: scoreBands(scoped),
      matrix: classSubjectMatrix(scoped),
      findings: keyFindings({ summary, subjects, classes: cls, genders, learners, passMark }),
    };
  }, [scoped, passMark, gradingSystem, prev]);

  if (!rows.length) return <EmptyState Icon={Gauge} title="No results to analyse" hint="Choose an assessment or examination with marks." />;
  const s = a.summary;
  const orderedSubjects = subjOrder === "rank" ? [...a.subjects].sort((x, y) => x.rank - y.rank) : a.subjects;
  const matrixSubjects = [...a.matrix.subjects].sort((x, y) => {
    const cx = a.subjects.find((q) => q.subject === x)?.code, cy = a.subjects.find((q) => q.subject === y)?.code;
    return String(cx || "~").localeCompare(String(cy || "~"), undefined, { numeric: true }) || x.localeCompare(y);
  });
  const codeOf = (name) => a.subjects.find((q) => q.subject === name)?.code || "";
  const top = [...a.learners].sort((x, y) => y.avg - x.avg).slice(0, 10);
  const improved = a.learners.filter((l) => l.change != null && l.change > 0).sort((x, y) => y.change - x.change).slice(0, 10);
  const dropped = a.learners.filter((l) => l.change != null && l.change < 0).sort((x, y) => x.change - y.change).slice(0, 5);
  const support = [...a.learners].filter((l) => l.avg < Math.max(40, passMark - 10) || l.failed >= Math.max(3, Math.ceil(l.sat / 2))).sort((x, y) => x.avg - y.avg).slice(0, 10);
  const passFail = [{ name: "Pass", value: s.passCount, fill: "#1F4D3A" }, { name: "Below pass", value: s.n - s.passCount, fill: "#B5502B" }];
  const pctX = (v) => `${Math.max(0, Math.min(100, v ?? 0))}%`;

  return (
    <div className="ro">
      <style>{CSS}</style>

      <div className="ro-scope">
        <div>
          <h2 className="ro-scope-title">{title || "Results"}{scope !== "ALL" ? ` · ${scope}` : ""}</h2>
          <p className="ro-scope-sub">
            {s.n} {learnersWord.toLowerCase()} · {a.subjects.length} subject{a.subjects.length === 1 ? "" : "s"}{scope === "ALL" ? ` · ${s.classes} class${s.classes === 1 ? "" : "es"}` : ""} ·{" "}
            {historyLoading ? "reading earlier results…" : prev ? `compared with ${prev.label}` : "no earlier result to compare with"}
          </p>
        </div>
        {classes.length > 1 && (
          <div className="ro-chips" role="group" aria-label="Analyse class">
            {["ALL", ...classes].map((c) => (
              <button key={c} type="button" className={`ro-chip${scope === c ? " is-on" : ""}`} onClick={() => setScope(c)}>{c === "ALL" ? "All classes" : c}</button>
            ))}
          </div>
        )}
      </div>

      <div className="ro-kpis">
        <Kpi label={learnersWord} value={s.n} Icon={Users} foot={scope === "ALL" ? `${s.classes} class${s.classes === 1 ? "" : "es"}` : scope} />
        <Kpi label="Mean" value={s.mean} suffix="%" Icon={Gauge} delta={<Delta v={s.change} />} foot={s.meanGrade ? `Grade ${s.meanGrade.grade}${s.prevMean != null ? ` · was ${s.prevMean}%` : ""}` : ""} />
        <Kpi label="Median" value={s.median} suffix="%" Icon={Sigma} foot={`Middle half ${s.q1}–${s.q3}%`} />
        <Kpi label="Pass rate" value={s.passRate} suffix="%" Icon={Target} foot={`${s.passCount} of ${s.n} at ${passMark}%+`} />
        <Kpi label="Highest" value={s.highest} suffix="%" Icon={Trophy} foot={top[0]?.name || ""} />
        <Kpi label="Lowest" value={s.lowest} suffix="%" Icon={TrendingDown} foot={`Range ${s.range} marks`} />
        <Kpi label="Spread (SD)" value={s.sd} Icon={Layers} foot={s.sd >= 15 ? "Widely spread" : s.sd >= 8 ? "Moderate spread" : "Close together"} />
        <Kpi label="75% and above" value={s.distinctions} Icon={Sparkles} foot={`${s.below40} below 40%`} />
      </div>

      <div className="ro-g3">
        <Panel title="Grade distribution" Icon={BarChart3}>
          <div className="ro-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={a.grades}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="grade" tick={tick} />
                <YAxis tick={tick} allowDecimals={false} width={30} />
                <Tooltip contentStyle={tip} cursor={{ fill: "var(--hover)" }} formatter={(v, _n, p) => [`${v} (${p.payload.pct}%)`, learnersWord]} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {a.grades.map((g, i) => <Cell key={g.grade} fill={GRADE_COLOURS[Math.round((i / Math.max(1, a.grades.length - 1)) * (GRADE_COLOURS.length - 1))]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Score spread" Icon={Sigma}>
          <div className="ro-chart" style={{ height: 160 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={a.bands}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="band" tick={{ ...tick, fontSize: 10 }} interval={0} />
                <YAxis tick={tick} allowDecimals={false} width={30} />
                <Tooltip contentStyle={tip} cursor={{ fill: "var(--hover)" }} formatter={(v) => [v, learnersWord]} />
                <Bar dataKey="count" radius={[3, 3, 0, 0]}>
                  {a.bands.map((b, i) => <Cell key={b.band} fill={heat(i * 10 + 5, passMark)} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="ro-box" aria-label={`Lowest ${s.lowest}, lower quartile ${s.q1}, median ${s.median}, upper quartile ${s.q3}, highest ${s.highest}`}>
            <div className="ro-box-track">
              <span className="ro-box-whisk" style={{ left: pctX(s.lowest), width: `${Math.max(0, (s.highest ?? 0) - (s.lowest ?? 0))}%` }} />
              <span className="ro-box-iqr" style={{ left: pctX(s.q1), width: `${Math.max(1, (s.q3 ?? 0) - (s.q1 ?? 0))}%` }} />
              <span className="ro-box-med" style={{ left: pctX(s.median) }} />
              <span className="ro-box-pass" style={{ left: pctX(passMark) }} />
            </div>
            <div className="ro-box-scale"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
            <div className="ro-box-legend"><span><i className="ro-dot" style={{ background: "#B5502B" }} />Median {s.median}</span><span>Middle half {s.q1}–{s.q3}</span><span>Dashed: pass mark {passMark}</span></div>
          </div>
        </Panel>

        <Panel title="Pass and below pass" Icon={Target}>
          <div className="ro-pie-wrap">
            <div style={{ width: 150, height: 150, flex: "none" }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={passFail} dataKey="value" nameKey="name" innerRadius={44} outerRadius={70} paddingAngle={2} stroke="none">
                    {passFail.map((d) => <Cell key={d.name} fill={d.fill} />)}
                  </Pie>
                  <Tooltip contentStyle={tip} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="ro-pie-legend">
              <div><span className="ro-dot" style={{ background: "#1F4D3A" }} /><b>{s.passCount}</b> reached {passMark}% <span className="dc-muted">({s.passRate}%)</span></div>
              <div><span className="ro-dot" style={{ background: "#B5502B" }} /><b>{s.n - s.passCount}</b> below pass <span className="dc-muted">({100 - (s.passRate ?? 0)}%)</span></div>
              <div className="dc-muted" style={{ fontSize: 12 }}>{a.learners.filter((l) => l.failed > 0).length} {learnersWord.toLowerCase()} failed at least one subject</div>
            </div>
          </div>
        </Panel>
      </div>

      <Panel title="Subject performance" Icon={BookOpen}
        desc={`Every subject with its code. Rank 1 = highest mean.${prev ? ` Change = against ${prev.label}.` : ""}`}
        actions={<div className="ro-seg" role="radiogroup" aria-label="Order subjects">
          <button type="button" role="radio" aria-checked={subjOrder === "code"} className={subjOrder === "code" ? "is-on" : ""} onClick={() => setSubjOrder("code")}>By code</button>
          <button type="button" role="radio" aria-checked={subjOrder === "rank"} className={subjOrder === "rank" ? "is-on" : ""} onClick={() => setSubjOrder("rank")}>By rank</button>
        </div>}>
        <div className="ro-tablewrap">
          <table className="ro-table" data-no-export>
            <thead><tr>
              <th>Code</th><th>Subject</th><th className="n">Entries</th><th>Mean</th><th className="n">Median</th><th className="n">SD</th>
              <th className="n">High</th><th className="n">Low</th><th className="n">Pass %</th><th>Grade</th><th>Rank</th>{prev && <th>Change</th>}<th>Top {(terms.learner || "learner").toLowerCase()}</th>
            </tr></thead>
            <tbody>{orderedSubjects.map((x) => (
              <tr key={x.subject}>
                <td className="ro-code">{x.code || "—"}</td><td><b>{x.subject}</b></td><td className="n">{x.n}</td>
                <td><MeanBar v={x.mean} passMark={passMark} /></td><td className="n">{x.median}</td><td className="n">{x.sd}</td>
                <td className="n">{x.highest}</td><td className="n">{x.lowest}</td>
                <td className="n"><Badge tone={x.passRate >= 75 ? "success" : x.passRate >= 50 ? "info" : x.passRate >= 30 ? "warning" : "danger"}>{x.passRate}%</Badge></td>
                <td>{x.grade || "—"}</td><td><span className={`ro-rank${x.rank === 1 ? " r1" : ""}`}>{x.rank}</span></td>
                {prev && <td>{x.change == null ? <span className="dc-muted">—</span> : <Delta v={x.change} />}</td>}
                <td>{x.topStudent ? <>{x.topStudent} <span className="dc-muted">({x.topScore})</span></> : "—"}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Panel>

      {a.classes.length > 1 && (
        <div className="ro-g2 wide-left">
          <Panel title="Class comparison" Icon={School} desc="Mean of learner averages per class.">
            <div className="ro-tablewrap">
              <table className="ro-table tight" data-no-export>
                <thead><tr><th>Rank</th><th>Class</th><th className="n">Entries</th><th>Mean</th><th className="n">Pass %</th>{prev && <th>Change</th>}<th>Best subject</th><th>Weakest</th></tr></thead>
                <tbody>{[...a.classes].sort((x, y) => x.rank - y.rank).map((c) => (
                  <tr key={c.name}>
                    <td><span className={`ro-rank${c.rank === 1 ? " r1" : ""}`}>{c.rank}</span></td><td><b>{c.name}</b></td><td className="n">{c.n}</td>
                    <td><MeanBar v={c.mean} passMark={passMark} /></td><td className="n">{c.passRate}%</td>
                    {prev && <td>{c.change == null ? <span className="dc-muted">—</span> : <Delta v={c.change} />}</td>}
                    <td>{c.bestSubject ? `${c.bestSubject} (${c.bestSubjectMean})` : "—"}</td><td>{c.weakSubject ? `${c.weakSubject} (${c.weakSubjectMean})` : "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </Panel>
          <Panel title="Class means" Icon={BarChart3}>
            <div className="ro-chart" style={{ height: Math.max(200, a.classes.length * 34) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[...a.classes].sort((x, y) => y.mean - x.mean)} layout="vertical" margin={{ left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tick={tick} />
                  <YAxis type="category" dataKey="name" tick={tick} width={90} />
                  <Tooltip contentStyle={tip} cursor={{ fill: "var(--hover)" }} formatter={(v) => [`${v}%`, "Mean"]} />
                  <Bar dataKey="mean" radius={[0, 4, 4, 0]}>{[...a.classes].sort((x, y) => y.mean - x.mean).map((c) => <Cell key={c.name} fill={heat(c.mean, passMark)} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>
      )}

      {a.matrix.classes.length > 0 && matrixSubjects.length > 0 && (
        <Panel title="Class × subject heat map" Icon={Grid3X3} desc="Mean per class in each subject. Darker green is stronger; terracotta is below the pass mark.">
          <div className="ro-tablewrap">
            <table className="ro-heat" data-no-export>
              <thead><tr><th />{matrixSubjects.map((sub) => <th key={sub} className="sub" title={sub}>{codeOf(sub) ? `${codeOf(sub)} ` : ""}{sub.length > 16 ? `${sub.slice(0, 15)}…` : sub}</th>)}<th className="sub">Class mean</th></tr></thead>
              <tbody>{a.matrix.classes.map((c) => {
                const cm = a.classes.find((x) => x.name === c)?.mean ?? null;
                return (
                  <tr key={c}>
                    <td className="cls">{c}</td>
                    {matrixSubjects.map((sub) => { const v = a.matrix.value(c, sub); return <td key={sub} style={{ background: heat(v, passMark), color: heatText(v, passMark) }} title={`${c} · ${sub}: ${v ?? "—"}`}>{v ?? "—"}</td>; })}
                    <td style={{ background: heat(cm, passMark), color: heatText(cm, passMark), outline: "2px solid var(--border)" }}>{cm ?? "—"}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          <div className="ro-heat-legend">
            {[["75+", 80], ["60–74", 65], [`${passMark}–59`, Math.max(passMark, 52)], [`${passMark - 10}–${passMark - 1}`, passMark - 5], [`below ${passMark - 10}`, 10]].map(([l, v]) => (
              <span key={l}><i className="ro-dot" style={{ background: heat(v, passMark) }} />{l}</span>
            ))}
          </div>
        </Panel>
      )}

      <div className="ro-g3">
        <Panel title={showPositions ? "Top ten" : "Highest averages"} Icon={Trophy}>
          <div className="ro-list">{top.map((l, i) => (
            <button key={l.studentId} type="button" className="ro-li" style={{ background: "none", border: 0, borderBottom: "1px solid var(--border)", textAlign: "left", cursor: onOpenLearner ? "pointer" : "default", font: "inherit" }} onClick={() => onOpenLearner?.(l.studentId)}>
              <span className="ro-li-n">{showPositions ? l.rank : i + 1}</span>
              <span className="ro-li-name">{l.name}<span className="ro-li-sub">{l.className}{l.best ? ` · best: ${l.best.subject}` : ""}</span></span>
              <Badge tone="success">{l.avg}%</Badge>
            </button>
          ))}</div>
        </Panel>
        <Panel title="Most improved" Icon={TrendingUp} desc={prev ? `Against ${prev.label}` : undefined}>
          {!prev ? <p className="dc-muted" style={{ margin: 0 }}>{historyLoading ? "Reading earlier results…" : "Needs an earlier result for the same learners."}</p> : improved.length === 0 ? <p className="dc-muted" style={{ margin: 0 }}>No learner improved on {prev.label}.</p> : (
            <div className="ro-list">{improved.map((l, i) => (
              <button key={l.studentId} type="button" className="ro-li" style={{ background: "none", border: 0, borderBottom: "1px solid var(--border)", textAlign: "left", cursor: onOpenLearner ? "pointer" : "default", font: "inherit" }} onClick={() => onOpenLearner?.(l.studentId)}>
                <span className="ro-li-n">{i + 1}</span>
                <span className="ro-li-name">{l.name}<span className="ro-li-sub">{l.className} · {l.prev}% → {l.avg}%</span></span>
                <Delta v={l.change} />
              </button>
            ))}</div>
          )}
          {dropped.length > 0 && <p className="dc-muted" style={{ margin: "10px 0 0", fontSize: 12 }}>Biggest drops: {dropped.map((l) => `${l.name} (${l.change})`).join(", ")}</p>}
        </Panel>
        <Panel title="Needs support" Icon={AlertTriangle} desc={`Below ${Math.max(40, passMark - 10)}% or failing half the subjects`}>
          {support.length === 0 ? <div className="dc-inline" data-tone="success">No {learnersWord.toLowerCase()} need urgent support.</div> : (
            <div className="ro-list">{support.map((l, i) => (
              <button key={l.studentId} type="button" className="ro-li" style={{ background: "none", border: 0, borderBottom: "1px solid var(--border)", textAlign: "left", cursor: onOpenLearner ? "pointer" : "default", font: "inherit" }} onClick={() => onOpenLearner?.(l.studentId)}>
                <span className="ro-li-n">{i + 1}</span>
                <span className="ro-li-name">{l.name}<span className="ro-li-sub">{l.className} · failed {l.failed} of {l.sat}{l.weakest ? ` · weakest: ${l.weakest.subject}` : ""}</span></span>
                <Badge tone="danger">{l.avg}%</Badge>
              </button>
            ))}</div>
          )}
        </Panel>
      </div>

      <div className="ro-g2">
        <Panel title="Boys and girls" Icon={UserRound} desc={a.genders.unknown ? `${a.genders.unknown} without a gender on file are left out.` : undefined}>
          {a.genders.names.length < 2 ? <p className="dc-muted" style={{ margin: 0 }}>Needs both genders on the learners' records.</p> : (
            <>
              <div className="ro-gender">{a.genders.overall.map((g) => (
                <div key={g.name} className="ro-gcard"><div className="dc-muted" style={{ fontSize: 12, fontWeight: 600 }}>{g.name} · {g.n}</div><b>{g.mean}%</b><div className="dc-muted" style={{ fontSize: 12 }}>Pass {g.passRate}% · best {g.highest}%</div></div>
              ))}</div>
              <div className="ro-tablewrap">
                <table className="ro-table" data-no-export>
                  <thead><tr><th>Code</th><th>Subject</th>{a.genders.names.map((g) => <th key={g} className="n">{g}</th>)}<th className="n">Gap</th></tr></thead>
                  <tbody>{a.genders.subjects.map((x) => {
                    const [g1, g2] = a.genders.names;
                    const gap = x[g1] != null && x[g2] != null ? r1(x[g1] - x[g2]) : null;
                    return <tr key={x.subject}><td className="ro-code">{x.code || "—"}</td><td>{x.subject}</td>{a.genders.names.map((g) => <td key={g} className="n">{x[g] ?? "—"}</td>)}<td className="n">{gap == null ? "—" : <Delta v={gap} />}</td></tr>;
                  })}</tbody>
                </table>
              </div>
              <p className="dc-muted" style={{ fontSize: 12, margin: "6px 0 0" }}>Gap = {a.genders.names[0]} minus {a.genders.names[1]}.</p>
            </>
          )}
        </Panel>
        <Panel title="Key findings" Icon={Lightbulb}>
          <ol className="ro-findings">{a.findings.map((f, i) => <li key={i}><span className="ix">{i + 1}</span><span>{f}</span></li>)}</ol>
          {history.length > 1 && (
            <p className="dc-muted" style={{ fontSize: 12, margin: "12px 0 0" }}>
              Earlier means: {history.map((h) => `${h.label} ${r1([...h.byStudent.values()].reduce((x, y) => x + y, 0) / (h.byStudent.size || 1))}%`).join(" · ")}. Trends and predictions are on the Analysis tab.
            </p>
          )}
        </Panel>
      </div>
    </div>
  );
}
