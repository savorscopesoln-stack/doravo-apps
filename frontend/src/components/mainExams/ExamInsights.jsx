import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell, Legend,
  ComposedChart, Line, PieChart, Pie, RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ScatterChart, Scatter, ZAxis, ReferenceLine, LabelList,
} from "recharts";
import {
  RefreshCw, Users, Gauge, Target, TrendingUp, TrendingDown, Minus, AlertTriangle, Award, BookOpenCheck,
  Building2, Download, FileSpreadsheet, FileText, Search, Lightbulb, Layers, Package, ChevronRight,
  ClipboardCheck, Sigma, Crown, Activity, UserCircle2, Grid3X3, ExternalLink, ArrowUpDown,
} from "lucide-react";
import API from "../../api";
import { downloadServerGet } from "../../utils/serverPdf";
import ExportButtons from "../ExportButtons";

/* =========================================================================
   EXAMINATION INSIGHTS — the Analytics tab of a main examination (update 26).
   One call: GET /main-exams/:id/analytics/insights?class=&compare=
   (backend utils/examInsights.js). Every PDF / Excel offered here is drawn
   from the same computation, so the screen and the downloads always agree,
   and every report here is also in the Report Centre.
   Numbers follow the school rule: whole percentages, rounded down.
========================================================================= */

const V = {
  text: "var(--text)", sec: "var(--text-secondary)", muted: "var(--text-muted)", card: "var(--card)", bg: "var(--bg)",
  border: "var(--border)", primary: "var(--primary)", success: "var(--success)", warning: "var(--warning)",
  danger: "var(--destructive)", info: "var(--info, #2563EB)",
};
const SERIES = ["#8B1E2D", "#1D6B4F", "#C68A1D", "#2563EB", "#7C3AED", "#0E7490", "#BE185D", "#4D7C0F"];
const RESULT_COLOURS = { DISTINCTION: "#15803D", CREDIT: "#2563EB", PASS: "#C68A1D", REFERRED: "#EA580C", FAIL: "#B42318" };
const resultColour = (label, i) => RESULT_COLOURS[String(label || "").toUpperCase()] || SERIES[i % SERIES.length];

const ico = (Comp, props) => (Comp ? React.createElement(Comp, props) : null);
const pct = (v) => (v == null || v === "" ? "—" : `${v}%`);
const num = (v) => (v == null ? "—" : String(v));
const signed = (v) => (v == null ? "" : v > 0 ? `+${v}` : `${v}`);
/* score → colour: below the pass mark, below 60, below 75, 75 and above */
function toneOf(p, passMark = 40) {
  if (p == null || p === "AB") return V.muted;
  if (p < passMark) return V.danger;
  if (p < 60) return V.warning;
  if (p < 75) return V.info;
  return V.success;
}
function heat(p, passMark = 40) {
  if (p == null) return "transparent";
  const c = toneOf(p, passMark);
  const strength = p < passMark ? 26 : p < 60 ? 20 : p < 75 ? 18 : 24;
  return `color-mix(in srgb, ${c} ${strength}%, var(--card))`;
}

const CSS = `
.ins { --gap: 14px; }
.ins-grid { display: grid; gap: var(--gap); }
.ins-g2 { grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); }
.ins-g3 { grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }
.ins-kpis { grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); }
.ins-box { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 16px; min-width: 0; }
.ins-h { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin: 0 0 10px; }
.ins-h h3 { margin: 0; font-size: 14.5px; font-weight: 700; color: var(--text); display: flex; align-items: center; gap: 8px; }
.ins-h small { color: var(--text-muted); font-size: 12px; }
.ins-sec { margin: 26px 0 0; scroll-margin-top: calc(var(--navbar-h, 0px) + 70px); }
.ins-sec > .ins-title { display: flex; align-items: center; gap: 10px; margin: 0 0 12px; }
.ins-sec > .ins-title h2 { margin: 0; font-size: 17px; font-weight: 800; color: var(--text); }
.ins-sec > .ins-title span { font-size: 12.5px; color: var(--text-muted); }
.ins-ico { width: 30px; height: 30px; border-radius: 9px; display: inline-flex; align-items: center; justify-content: center;
  background: color-mix(in srgb, var(--primary) 12%, var(--card)); color: var(--primary); flex-shrink: 0; }
.ins-nav { position: sticky; top: var(--navbar-h, 0px); z-index: 5; display: flex; gap: 6px; overflow-x: auto; padding: 8px 2px;
  background: var(--bg); margin: 0 0 4px; scrollbar-width: thin; }
.ins-chip { border: 1px solid var(--border); background: var(--card); color: var(--text-secondary); border-radius: 999px; padding: 6px 12px;
  font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center; gap: 6px; }
.ins-chip:hover { color: var(--text); }
.ins-chip.on { background: var(--primary); border-color: var(--primary); color: var(--card); }
.ins-kpi { position: relative; overflow: hidden; }
.ins-kpi .lbl { font-size: 11.5px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--text-muted); display: flex; align-items: center; gap: 6px; }
.ins-kpi .val { font-size: 28px; font-weight: 800; color: var(--text); line-height: 1.1; margin: 8px 0 4px; font-variant-numeric: tabular-nums; }
.ins-kpi .sub { font-size: 12px; color: var(--text-secondary); }
.ins-delta { display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; font-weight: 700; border-radius: 999px; padding: 2px 7px; margin-left: 6px; vertical-align: middle; }
.ins-pill { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; border-radius: 999px; padding: 2px 8px; font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; }
.ins-tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
.ins-tbl th { text-align: left; font-size: 11.5px; text-transform: uppercase; letter-spacing: .03em; color: var(--text-muted); font-weight: 700; padding: 9px 10px; border-bottom: 1px solid var(--border); white-space: nowrap; background: var(--card); position: sticky; top: 0; }
.ins-tbl td { padding: 8px 10px; border-bottom: 1px solid var(--border); color: var(--text); white-space: nowrap; font-variant-numeric: tabular-nums; }
.ins-tbl tr.click { cursor: pointer; }
.ins-tbl tr.click:hover td { background: color-mix(in srgb, var(--primary) 5%, var(--card)); }
.ins-scroll { overflow: auto; border: 1px solid var(--border); border-radius: 12px; }
.ins-bar { height: 7px; border-radius: 99px; background: color-mix(in srgb, var(--text) 8%, transparent); overflow: hidden; min-width: 60px; }
.ins-bar > i { display: block; height: 100%; border-radius: 99px; }
.ins-find { display: flex; gap: 10px; align-items: flex-start; padding: 9px 0; border-bottom: 1px dashed var(--border); font-size: 13.5px; color: var(--text); line-height: 1.45; }
.ins-find:last-child { border-bottom: 0; }
.ins-find b { width: 22px; height: 22px; border-radius: 7px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; font-size: 11.5px;
  background: color-mix(in srgb, var(--primary) 12%, var(--card)); color: var(--primary); }
.ins-sel { height: 36px; border-radius: 9px; border: 1px solid var(--border); background: var(--card); color: var(--text); font: inherit; font-size: 13px; padding: 0 10px; min-width: 180px; }
.ins-btn { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 11px; border-radius: 8px; border: 1px solid var(--border);
  background: var(--card); color: var(--text); font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap; }
.ins-btn:hover:not(:disabled) { border-color: var(--primary); color: var(--primary); }
.ins-btn:disabled { opacity: .5; cursor: not-allowed; }
.ins-btn.pri { background: var(--primary); border-color: var(--primary); color: var(--card); }
.ins-btn.pri:hover:not(:disabled) { color: var(--card); filter: brightness(1.08); }
.ins-person { display: flex; align-items: center; gap: 10px; padding: 8px 4px; border-bottom: 1px solid var(--border); cursor: pointer; }
.ins-person:last-child { border-bottom: 0; }
.ins-person:hover { background: color-mix(in srgb, var(--primary) 4%, transparent); }
.ins-av { width: 32px; height: 32px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 800; flex-shrink: 0; }
.ins-podium { display: grid; grid-template-columns: 1fr 1.15fr 1fr; gap: 10px; align-items: end; margin: 6px 0 14px; }
.ins-step { text-align: center; border-radius: 12px; padding: 12px 8px; border: 1px solid var(--border); cursor: pointer; background: var(--card); }
.ins-step .medal { width: 34px; height: 34px; border-radius: 50%; margin: 0 auto 6px; display: flex; align-items: center; justify-content: center; font-weight: 800; color: #fff; }
.ins-dl { display: flex; gap: 12px; align-items: flex-start; padding: 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--card); }
.ins-dl h4 { margin: 0 0 3px; font-size: 13.5px; color: var(--text); }
.ins-dl p { margin: 0 0 8px; font-size: 12px; color: var(--text-secondary); line-height: 1.4; }
.ins-tag { display: inline-flex; font-size: 10.5px; font-weight: 700; padding: 1px 7px; border-radius: 999px; background: color-mix(in srgb, var(--success) 14%, var(--card)); color: var(--success); margin-left: 6px; vertical-align: middle; }
.ins-legend { display: flex; gap: 12px; flex-wrap: wrap; font-size: 11.5px; color: var(--text-muted); margin-top: 8px; }
.ins-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; }
.ins-empty { padding: 26px; text-align: center; color: var(--text-muted); font-size: 13px; }
.ins-stack { display: flex; height: 12px; border-radius: 99px; overflow: hidden; background: color-mix(in srgb, var(--text) 8%, transparent); }
.ins-stack > i { display: block; height: 100%; }
@media (max-width: 640px) { .ins-g2, .ins-g3 { grid-template-columns: 1fr; } .ins-kpi .val { font-size: 24px; } }
`;

const tipStyle = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--text)" };
const axisTick = { fontSize: 11, fill: "var(--text-muted)" };

/* ── small building blocks ── */
function Delta({ value, suffix = "", invert = false }) {
  if (value == null) return null;
  const good = invert ? value < 0 : value > 0;
  const flat = value === 0;
  const c = flat ? V.muted : good ? V.success : V.danger;
  const arrow = flat ? Minus : value > 0 ? TrendingUp : TrendingDown;
  return (
    <span className="ins-delta" style={{ color: c, background: `color-mix(in srgb, ${c} 13%, var(--card))` }}>
      {ico(arrow, { size: 11 })}{signed(value)}{suffix}
    </span>
  );
}

function Ring({ value, size = 46, stroke = 6, color = V.primary }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <svg width={size} height={size} aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={`${(v / 100) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" fontSize={size / 4.2} fontWeight="800" fill="var(--text)">{Math.floor(v)}</text>
    </svg>
  );
}

function Kpi({ icon, label, value, sub, delta, deltaSuffix, invert, ring, ringColor, tone }) {
  return (
    <div className="ins-box ins-kpi" style={tone ? { background: `color-mix(in srgb, ${tone} 7%, var(--card))` } : undefined}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <div className="lbl">{ico(icon, { size: 13 })}{label}</div>
          <div className="val">{value}<Delta value={delta} suffix={deltaSuffix} invert={invert} /></div>
          {sub && <div className="sub">{sub}</div>}
        </div>
        {ring != null && <Ring value={ring} color={ringColor} />}
      </div>
    </div>
  );
}

function Box({ title, icon, aside, children, style }) {
  return (
    <div className="ins-box" style={style}>
      {(title || aside) && (
        <div className="ins-h">
          <h3>{ico(icon, { size: 15, color: "var(--primary)" })}{title}</h3>
          {aside && <small>{aside}</small>}
        </div>
      )}
      {children}
    </div>
  );
}

function Section({ id, icon, title, note, children }) {
  return (
    <section id={id} className="ins-sec" data-ins-section>
      <div className="ins-title">
        <span className="ins-ico">{ico(icon, { size: 16 })}</span>
        <div><h2>{title}</h2>{note && <span>{note}</span>}</div>
      </div>
      {children}
    </section>
  );
}

function ScoreBar({ value, passMark, max = 100 }) {
  const w = value == null ? 0 : Math.max(2, Math.min(100, (value / max) * 100));
  return <div className="ins-bar"><i style={{ width: `${w}%`, background: toneOf(value, passMark) }} /></div>;
}

function Pill({ value, passMark, suffix = "%" }) {
  if (value == null) return <span style={{ color: V.muted }}>—</span>;
  const c = toneOf(value, passMark);
  return <span className="ins-pill" style={{ color: c, background: `color-mix(in srgb, ${c} 14%, var(--card))` }}>{value}{suffix}</span>;
}

const initials = (name) => String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

function Person({ c, right, onOpen, passMark }) {
  if (!c) return null;
  const col = toneOf(c.average, passMark);
  return (
    <div className="ins-person" onClick={() => onOpen?.(c.student_id, c.name)} role="button" tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter") onOpen?.(c.student_id, c.name); }}>
      <span className="ins-av" style={{ background: `color-mix(in srgb, ${col} 16%, var(--card))`, color: col }}>{initials(c.name)}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 650, fontSize: 13.5, color: V.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</div>
        <div style={{ fontSize: 11.5, color: V.muted }}>{[c.admission_no, c.class].filter(Boolean).join(" · ")}</div>
      </div>
      {right}
    </div>
  );
}

/* Box-and-whisker per subject: lowest–highest whisker, middle half box, median tick, mean dot, pass mark line. */
function BoxPlot({ subjects, passMark }) {
  const wrap = useRef(null);
  const [w, setW] = useState(900);
  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(560, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const rows = subjects.filter((s) => s.n > 0);
  if (!rows.length) return <div className="ins-empty">No subject has marks yet.</div>;
  const rowH = 30, left = 160, right = 50, top = 22;
  const h = top + rows.length * rowH + 22;
  const x = (v) => left + ((w - left - right) * Math.max(0, Math.min(100, v))) / 100;
  return (
    <div ref={wrap} style={{ overflowX: "auto" }}>
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} style={{ display: "block" }} role="img" aria-label="Spread of marks in each subject">
        {[0, 20, 40, 60, 80, 100].map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={top - 6} y2={h - 18} stroke="var(--border)" strokeDasharray="3 3" />
            <text x={x(t)} y={h - 4} fontSize="10.5" textAnchor="middle" fill="var(--text-muted)">{t}%</text>
          </g>
        ))}
        <line x1={x(passMark)} x2={x(passMark)} y1={top - 10} y2={h - 18} stroke={V.danger} strokeWidth="1.5" />
        <text x={x(passMark)} y={top - 12} fontSize="10" textAnchor="middle" fill={V.danger}>pass {passMark}%</text>
        {rows.map((s, i) => {
          const y = top + i * rowH + rowH / 2;
          const col = toneOf(s.mean, passMark);
          return (
            <g key={s.code || s.subject}>
              <title>{`${s.subject}: lowest ${s.lowest}%, middle half ${s.q1}–${s.q3}%, median ${s.median}%, mean ${s.mean}%, highest ${s.highest}%`}</title>
              <text x={left - 10} y={y + 4} fontSize="11.5" textAnchor="end" fill="var(--text)">{`${s.code ? `${s.code} ` : ""}${s.subject}`.slice(0, 24)}</text>
              <line x1={x(s.lowest)} x2={x(s.highest)} y1={y} y2={y} stroke="var(--text-muted)" strokeWidth="1.3" />
              <line x1={x(s.lowest)} x2={x(s.lowest)} y1={y - 6} y2={y + 6} stroke="var(--text-muted)" strokeWidth="1.3" />
              <line x1={x(s.highest)} x2={x(s.highest)} y1={y - 6} y2={y + 6} stroke="var(--text-muted)" strokeWidth="1.3" />
              <rect x={x(s.q1 ?? s.lowest)} y={y - 9} width={Math.max(2, x(s.q3 ?? s.highest) - x(s.q1 ?? s.lowest))} height="18" rx="4"
                fill={`color-mix(in srgb, ${col} 26%, var(--card))`} stroke={col} strokeWidth="1.2" />
              <line x1={x(s.median)} x2={x(s.median)} y1={y - 9} y2={y + 9} stroke="var(--text)" strokeWidth="2" />
              <circle cx={x(s.mean)} cy={y} r="4" fill={col} stroke="var(--card)" strokeWidth="1.5" />
              <text x={w - right + 8} y={y + 4} fontSize="11" fontWeight="700" fill={col}>{s.mean}%</text>
            </g>
          );
        })}
      </svg>
      <div className="ins-legend">
        <span><i style={{ background: "color-mix(in srgb, var(--info, #2563EB) 26%, var(--card))", border: "1px solid var(--info, #2563EB)" }} />Middle half of the candidates</span>
        <span>┃ Median</span><span>● Mean</span><span>├─┤ Lowest to highest</span>
        <span style={{ color: V.danger }}>│ Pass mark</span>
      </div>
    </div>
  );
}

/* ── report catalogue for the Downloads panel (the same keys as the Report Centre) ── */
const DOWNLOADS = [
  { key: "analysis", title: "Examination analysis", desc: "The board report: findings, figures, every chart and table on this page.", scoped: true, compare: true, isNew: true },
  { key: "class-analysis", title: "Class analysis", desc: "Classes compared, then a page per class with top ten and support list.", scoped: true, compare: true, isNew: true },
  { key: "subject-top", title: "Top candidates per subject", desc: "The five best marks in every subject, ties included.", scoped: true, isNew: true },
  { key: "needs-support", title: "Candidates needing support", desc: "Who is struggling, why, and in which subjects.", scoped: true, compare: true, isNew: true },
  { key: "score-distribution", title: "Score distribution", desc: "10-point bands, quartiles, grade spread per subject and class.", scoped: true, isNew: true },
  { key: "individual-analysis", title: "Individual candidate analysis", desc: "One page per candidate with a marks chart, class comparison and comment.", scoped: true, compare: true, isNew: true },
  { key: "summary", title: "Examination summary", desc: "Means, results, rankings, gender analysis and nominal roll." },
  { key: "subject-analysis", title: "Subject analysis", desc: "Subjects ranked by mean with grades per subject." },
  { key: "overall-performance", title: "Merit list", desc: "All candidates ranked with marks and grades per subject." },
  { key: "class-ranking", title: "Class ranking", desc: "Candidates ranked within each class." },
  { key: "grade-distribution", title: "Grade distribution", desc: "Overall results and grades per subject." },
  { key: "class-gender-analysis", title: "Class and gender analysis", desc: "Class means and boys against girls." },
  { key: "exam-comparison", title: "Progress against an earlier examination", desc: "Needs an examination in “Compare with”.", needsCompare: true },
  { key: "missing-marks", title: "Absentees and missing marks", desc: "Every registered paper with no mark." },
];

const SECTIONS = [
  { id: "ins-overview", label: "Overview", icon: Gauge },
  { id: "ins-distribution", label: "Distribution", icon: Activity },
  { id: "ins-subjects", label: "Subjects", icon: BookOpenCheck },
  { id: "ins-classes", label: "Classes", icon: Building2 },
  { id: "ins-gender", label: "Boys & girls", icon: Users },
  { id: "ins-candidates", label: "Candidates", icon: UserCircle2 },
  { id: "ins-progress", label: "Progress", icon: TrendingUp },
  { id: "ins-downloads", label: "Downloads", icon: Download },
];

export default function ExamInsights({ id, classes, showToast, onOpenSubject, onOpenStudent, onOpenClass }) {
  const [scope, setScope] = useState("");
  const [compare, setCompare] = useState("");
  const [exams, setExams] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [active, setActive] = useState(SECTIONS[0].id);
  const rootRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const res = await API.get(`/main-exams/${id}/analytics/insights`, { params: { class: scope || undefined, compare: compare || undefined } });
      setData(res.data);
    } catch (err) {
      const msg = err?.response?.data?.message || "Could not load the analysis.";
      setError(msg);
      showToast?.(msg, "error");
    } finally { setLoading(false); }
  }, [id, scope, compare, showToast]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    API.get("/main-exams").then((r) => {
      const list = r.data?.examinations || r.data?.data || [];
      setExams(list.filter((e) => String(e.id) !== String(id)));
    }).catch(() => {});
  }, [id]);

  // highlight the section in view
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive(vis[0].target.id);
    }, { rootMargin: "-120px 0px -60% 0px" });
    el.querySelectorAll("[data-ins-section]").forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [data]);

  const jump = (sid) => { setActive(sid); document.getElementById(sid)?.scrollIntoView({ behavior: "smooth", block: "start" }); };

  const byId = useMemo(() => new Map((data?.candidates || []).map((c) => [c.student_id, c])), [data]);
  const classIdOf = useCallback((name) => (classes || []).find((c) => String(c.name || c.class_name || "").trim().toLowerCase() === String(name).trim().toLowerCase())?.id, [classes]);

  if (loading && !data) {
    return (
      <div>
        <style>{CSS}</style>
        <div className="dash-skeleton" style={{ height: 56, borderRadius: 12, marginBottom: 14 }} />
        <div className="ins-grid ins-kpis">{[...Array(8)].map((_, i) => <div key={i} className="dash-skeleton" style={{ height: 110, borderRadius: 14 }} />)}</div>
        <div className="dash-skeleton" style={{ height: 300, borderRadius: 14, marginTop: 14 }} />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="ins-box ins-empty">
        <style>{CSS}</style>
        <AlertTriangle size={22} /><p>{error || "No analysis yet."}</p>
        <button type="button" className="ins-btn" onClick={() => { setScope(""); setCompare(""); load(); }}><RefreshCw size={13} />Try again</button>
      </div>
    );
  }

  const s = data.summary || {};
  const pm = data.pass_mark ?? s.pass_mark ?? 40;
  const subjects = data.subjects || [];
  const ranked = [...subjects].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  const classesRanked = [...(data.classes || [])].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  const hasPrev = !!data.previous_examination;
  const prevName = data.previous_examination?.name;
  const noScores = !s.scored;

  return (
    <div className="ins" ref={rootRef}>
      <style>{CSS}</style>

      {/* ── controls ── */}
      <div className="ins-box" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
        <label style={{ display: "grid", gap: 4, fontSize: 12, color: V.muted, fontWeight: 600 }}>
          Look at
          <select className="ins-sel" value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Class">
            <option value="">All classes ({(data.classes_available || []).length})</option>
            {(data.classes_available || []).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label style={{ display: "grid", gap: 4, fontSize: 12, color: V.muted, fontWeight: 600 }}>
          Compare with
          <select className="ins-sel" value={compare} onChange={(e) => setCompare(e.target.value)} aria-label="Compare with">
            <option value="">No comparison</option>
            {exams.map((e) => <option key={e.id} value={e.id}>{[e.name, e.term, e.academic_year].filter(Boolean).join(" · ")}</option>)}
          </select>
        </label>
        <button type="button" className="ins-btn" onClick={load} disabled={loading} style={{ height: 36 }}>
          <RefreshCw size={13} className={loading ? "xb-spin" : ""} />{loading ? "Updating…" : "Refresh"}
        </button>
        <div style={{ marginLeft: "auto", fontSize: 12, color: V.muted, textAlign: "right" }}>
          {data.scope ? <>Showing <b style={{ color: V.text }}>{data.scope}</b></> : "Showing all classes"}
          {hasPrev && <> · against <b style={{ color: V.text }}>{prevName}</b></>}
          <br />Grading: {data.grading?.system_name || "school grading"} · pass mark {pm}% · figures rounded down
        </div>
      </div>

      {/* ── section nav ── */}
      <nav className="ins-nav" aria-label="Analysis sections">
        {SECTIONS.filter((x) => x.id !== "ins-progress" || hasPrev).map(({ id: sid, label, icon }) => (
          <button key={sid} type="button" className={`ins-chip${active === sid ? " on" : ""}`} onClick={() => jump(sid)} aria-current={active === sid ? "true" : undefined}>
            {ico(icon, { size: 13 })}{label}
          </button>
        ))}
      </nav>

      {/* ── 1. OVERVIEW ── */}
      <Section id="ins-overview" icon={Gauge} title="At a glance" note={hasPrev ? `Arrows compare with ${prevName}` : "Choose “Compare with” to see changes against an earlier examination"}>
        <div className="ins-grid ins-kpis">
          <Kpi icon={Users} label="Candidates" value={num(s.scored)} sub={`${s.registered ?? 0} registered${s.not_scored ? ` · ${s.not_scored} not yet scored` : ""}`} ring={s.registered ? Math.floor((s.scored / s.registered) * 100) : 0} ringColor={V.primary} />
          <Kpi icon={Gauge} label="Mean" value={pct(s.mean)} delta={s.mean_change} sub={s.mean_grade ? `Grade ${s.mean_grade}${s.mean_result ? ` · ${s.mean_result}` : ""}` : "—"} tone={toneOf(s.mean, pm)} />
          <Kpi icon={Sigma} label="Median" value={pct(s.median)} delta={s.median_change} sub={s.q1 != null ? `Middle half ${s.q1}–${s.q3}%` : "—"} />
          <Kpi icon={Target} label="Pass rate" value={pct(s.pass_rate)} delta={s.pass_rate_change} deltaSuffix=" pts" sub={`${s.passed ?? 0} of ${s.scored ?? 0} at ${pm}%+`} ring={s.pass_rate} ringColor={toneOf(s.pass_rate, 50)} />
          <Kpi icon={Crown} label="Highest" value={pct(s.highest)} sub={s.highest_name || "—"} tone={V.success} />
          <Kpi icon={TrendingDown} label="Lowest" value={pct(s.lowest)} sub={s.range != null ? `Range ${s.range} points` : "—"} />
          <Kpi icon={Activity} label="Spread (SD)" value={num(s.sd)} sub={s.sd == null ? "—" : s.sd >= 15 ? "Widely spread" : s.sd >= 8 ? "Moderate spread" : "Close together"} />
          <Kpi icon={Award} label="75% and above" value={num(s.above_75)} sub={`${s.below_40 ?? 0} below 40%`} />
          <Kpi icon={ClipboardCheck} label="Papers sat" value={pct(s.completion)} sub={`${s.papers_absent ?? 0} absent · ${s.papers_pending ?? 0} pending`} ring={s.completion} ringColor={toneOf(s.completion, 80)} />
          <Kpi icon={AlertTriangle} label="Need support" value={num(s.needs_support)} sub={`Below ${s.support_threshold ?? pm}% or half failed`} tone={s.needs_support ? V.danger : undefined} />
        </div>

        <div className="ins-grid ins-g2" style={{ marginTop: 14 }}>
          <Box title="Key findings" icon={Lightbulb} aside="Written from the figures">
            {(data.findings || []).map((f, i) => <div key={i} className="ins-find"><b>{i + 1}</b><span>{f}</span></div>)}
          </Box>
          <Box title="Overall results" icon={Award} aside={`${s.scored || 0} candidates`}>
            {noScores ? <div className="ins-empty">No candidates have been scored yet.</div> : (
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <div style={{ width: 220, height: 220, position: "relative", flex: "0 0 auto" }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={(data.results || []).filter((r) => r.number > 0)} dataKey="number" nameKey="label" innerRadius={62} outerRadius={96} paddingAngle={2} stroke="var(--card)">
                        {(data.results || []).filter((r) => r.number > 0).map((r, i) => <Cell key={r.label} fill={resultColour(r.label, i)} />)}
                      </Pie>
                      <Tooltip contentStyle={tipStyle} formatter={(v, n) => [`${v} candidates`, n]} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
                    <div style={{ fontSize: 26, fontWeight: 800, color: V.text }}>{pct(s.pass_rate)}</div>
                    <div style={{ fontSize: 11, color: V.muted }}>passed</div>
                  </div>
                </div>
                <div style={{ flex: 1, minWidth: 180 }}>
                  {(data.results || []).map((r, i) => (
                    <div key={r.label} style={{ display: "grid", gridTemplateColumns: "12px 1fr auto", gap: 8, alignItems: "center", padding: "6px 0", fontSize: 13 }}>
                      <i style={{ width: 12, height: 12, borderRadius: 3, background: resultColour(r.label, i) }} />
                      <span style={{ color: V.text, fontWeight: 600 }}>{r.label}</span>
                      <span style={{ color: V.sec, fontVariantNumeric: "tabular-nums" }}>{r.number} · {r.pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Box>
        </div>
      </Section>

      {/* ── 2. DISTRIBUTION ── */}
      <Section id="ins-distribution" icon={Activity} title="How the marks are spread" note="Candidates in each band of overall average, and the grades the Grading System gives">
        <div className="ins-grid ins-g2">
          <Box title="Score distribution" icon={Activity} aside="Bars: candidates · line: % at or above the band">
            {noScores ? <div className="ins-empty">No candidates have been scored yet.</div> : (
              <div style={{ height: 290 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={data.bands || []} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="band" tick={axisTick} interval={0} angle={-30} textAnchor="end" height={46} />
                    <YAxis yAxisId="n" allowDecimals={false} tick={axisTick} />
                    <YAxis yAxisId="p" orientation="right" domain={[0, 100]} tick={axisTick} unit="%" />
                    <Tooltip contentStyle={tipStyle} formatter={(v, n) => (n === "At or above" ? [`${v}%`, n] : [v, n])} />
                    <Bar yAxisId="n" dataKey="count" name="Candidates" radius={[5, 5, 0, 0]}>
                      {(data.bands || []).map((b) => <Cell key={b.band} fill={toneOf((b.from + (b.to ?? b.from + 9)) / 2, pm)} />)}
                    </Bar>
                    <Line yAxisId="p" type="monotone" isAnimationActive={false} dataKey="at_least_pct" name="At or above" stroke="var(--primary)" strokeWidth={2} dot={{ r: 3 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
            <div className="ins-legend">
              <span><i style={{ background: V.danger }} />Below the pass mark ({pm}%)</span>
              <span><i style={{ background: V.warning }} />{pm}–59%</span>
              <span><i style={{ background: V.info }} />60–74%</span>
              <span><i style={{ background: V.success }} />75% and above</span>
            </div>
          </Box>
          <Box title="Grade distribution" icon={Layers} aside={data.grading?.system_name || "Grading System"}>
            {(data.grade_distribution || []).some((g) => g.number > 0) ? (
              <div style={{ height: 290 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.grade_distribution} margin={{ top: 18, right: 8, left: -14, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="grade" tick={axisTick} />
                    <YAxis allowDecimals={false} tick={axisTick} />
                    <Tooltip contentStyle={tipStyle} formatter={(v, n, p) => [`${v} candidates (${p.payload.pct}%)`, "Grade"]} />
                    <Bar dataKey="number" name="Candidates" radius={[5, 5, 0, 0]}><LabelList dataKey="number" position="top" fontSize={11} fill="var(--text-muted)" />
                      {(data.grade_distribution || []).map((g, i) => <Cell key={g.grade} fill={SERIES[i % SERIES.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : <div className="ins-empty">No candidate has an overall average yet.</div>}
          </Box>
        </div>
        <Box title="Bands in numbers" icon={Grid3X3} style={{ marginTop: 14 }}>
          <div className="ins-scroll">
            <table className="ins-tbl" aria-label="Score distribution">
              <thead><tr><th>Band</th><th>Candidates</th><th>% of candidates</th><th>Share</th><th>% at or below</th><th>% at or above</th></tr></thead>
              <tbody>
                {[...(data.bands || [])].reverse().map((b) => (
                  <tr key={b.band}>
                    <td style={{ fontWeight: 650 }}>{b.band}</td><td>{b.count}</td><td>{b.pct}%</td>
                    <td style={{ width: "30%" }}><div className="ins-bar"><i style={{ width: `${b.pct}%`, background: toneOf((b.from + (b.to ?? b.from + 9)) / 2, pm) }} /></div></td>
                    <td>{b.cumulative_pct}%</td><td>{b.at_least_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Box>
      </Section>

      {/* ── 3. SUBJECTS ── */}
      <Section id="ins-subjects" icon={BookOpenCheck} title="Subjects" note="Ranked by mean. Press a subject for its marks and question analysis.">
        <div className="ins-grid ins-g2">
          <Box title="Subject means" icon={BookOpenCheck} aside={hasPrev ? `Now against ${prevName}` : `Red line = pass mark (${pm}%)`}>
            {ranked.some((x) => x.mean != null) ? (
              <div style={{ height: Math.max(240, ranked.length * (hasPrev ? 34 : 28) + 40) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={ranked.map((x) => ({ name: x.subject, mean: x.mean, prev: x.prev_mean, sid: x.session_id }))} layout="vertical" margin={{ top: 4, right: 30, left: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} tick={axisTick} unit="%" />
                    <YAxis type="category" dataKey="name" width={110} tick={axisTick} />
                    <Tooltip contentStyle={tipStyle} formatter={(v) => (v == null ? "—" : `${v}%`)} />
                    {hasPrev && <Legend wrapperStyle={{ fontSize: 12 }} />}
                    <ReferenceLine x={pm} stroke={V.danger} strokeWidth={1.5} />
                    {hasPrev && <Bar dataKey="prev" name={prevName} fill="var(--border)" radius={[0, 4, 4, 0]} barSize={10} />}
                    <Bar dataKey="mean" name="This examination" radius={[0, 5, 5, 0]} barSize={hasPrev ? 10 : 16} cursor="pointer"
                      onClick={(d) => d?.sid && onOpenSubject?.(d.sid, d.name)}>
                      <LabelList dataKey="mean" position="right" fontSize={11} fill="var(--text-muted)" formatter={(v) => (v == null ? "" : `${v}%`)} />
                      {ranked.map((x) => <Cell key={x.code || x.subject} fill={toneOf(x.mean, pm)} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : <div className="ins-empty">No subject has marks yet.</div>}
          </Box>
          <Box title={hasPrev ? "Subject profile: now and before" : "Subject profile: mean and pass rate"} icon={Target} aside="Further out = better">
            {subjects.filter((x) => x.mean != null).length >= 3 ? (
              <div style={{ height: 320 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={subjects.map((x) => ({ s: x.code || x.subject, full: x.subject, mean: x.mean ?? 0, pass: x.pass_rate ?? 0, prev: x.prev_mean ?? 0 }))} outerRadius="72%">
                    <PolarGrid stroke="var(--border)" />
                    <PolarAngleAxis dataKey="s" tick={axisTick} />
                    <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 9, fill: "var(--text-muted)" }} angle={90} />
                    <Tooltip contentStyle={tipStyle} labelFormatter={(l, p) => p?.[0]?.payload?.full || l} formatter={(v) => `${v}%`} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {hasPrev
                      ? <Radar name={prevName} dataKey="prev" stroke="#94A3B8" fill="#94A3B8" fillOpacity={0.18} />
                      : <Radar name="Pass rate" dataKey="pass" stroke="#1D6B4F" fill="#1D6B4F" fillOpacity={0.12} />}
                    <Radar name="Mean" dataKey="mean" stroke="#8B1E2D" fill="#8B1E2D" fillOpacity={0.25} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            ) : <div className="ins-empty">A profile needs at least three subjects with marks.</div>}
          </Box>
        </div>

        <Box title="Spread of marks in each subject" icon={Activity} aside="Box = middle half · line = median · dot = mean" style={{ marginTop: 14 }}>
          <BoxPlot subjects={subjects} passMark={pm} />
        </Box>

        <Box title="Subject table" icon={Grid3X3} aside={`${subjects.length} subjects · sorted by code in downloads`} style={{ marginTop: 14 }}>
          <div className="ins-scroll">
            <table className="ins-tbl" aria-label="Subject analysis">
              <thead><tr>
                <th>Rank</th><th>Code</th><th>Subject</th><th>Sat</th><th>Absent</th><th>Mean</th><th style={{ minWidth: 90 }}></th>
                <th>Grade</th><th>Median</th><th>Highest</th><th>Lowest</th><th>SD</th><th>Pass rate</th><th>75%+</th>
                {hasPrev && <th>Change</th>}<th>Best class</th><th>Weakest class</th><th>Gender gap</th><th></th>
              </tr></thead>
              <tbody>
                {ranked.map((x) => (
                  <tr key={x.code || x.subject} className={x.session_id ? "click" : ""} onClick={() => x.session_id && onOpenSubject?.(x.session_id, x.subject)}>
                    <td style={{ fontWeight: 700 }}>{x.rank ?? "—"}</td><td>{x.code || "—"}</td>
                    <td style={{ fontWeight: 650 }}>{x.subject}</td>
                    <td>{x.sat}</td><td style={{ color: x.absent ? V.danger : undefined }}>{x.absent || 0}</td>
                    <td><Pill value={x.mean} passMark={pm} /></td><td><ScoreBar value={x.mean} passMark={pm} /></td>
                    <td>{x.mean_grade || "—"}</td><td>{pct(x.median)}</td><td>{pct(x.highest)}</td><td>{pct(x.lowest)}</td>
                    <td>{num(x.sd)}</td><td><Pill value={x.pass_rate} passMark={50} /></td><td>{x.above_75 ?? 0}</td>
                    {hasPrev && <td>{x.change != null ? <Delta value={x.change} /> : <span style={{ color: V.muted }}>new</span>}</td>}
                    <td>{x.best_class ? `${x.best_class} (${x.best_class_mean}%)` : "—"}</td>
                    <td>{x.weakest_class ? `${x.weakest_class} (${x.weakest_class_mean}%)` : "—"}</td>
                    <td>{x.gender_gap == null ? "—" : x.gender_gap === 0 ? "Level" : (
                      <span style={{ fontWeight: 650, color: x.gender_gap > 0 ? "#BE185D" : "#2563EB" }}>{x.gender_gap > 0 ? "Girls" : "Boys"} +{Math.abs(x.gender_gap)}</span>
                    )}</td>
                    <td>{x.session_id ? <ChevronRight size={15} color="var(--text-muted)" /> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Box>

        {data.matrix && data.matrix.rows?.length > 0 && (
          <Box title="Heat map: subject means in each class" icon={Grid3X3} aside="Darker green = stronger · red = below the pass mark" style={{ marginTop: 14 }}>
            <div className="ins-scroll">
              <table className="ins-tbl" aria-label="Subject means by class">
                <thead><tr><th>Code</th><th>Subject</th>{data.matrix.classes.map((c) => <th key={c} style={{ textAlign: "center" }}>{c}</th>)}<th style={{ textAlign: "center" }}>All</th></tr></thead>
                <tbody>
                  {data.matrix.rows.map((r) => (
                    <tr key={r.code || r.subject}>
                      <td>{r.code || "—"}</td><td style={{ fontWeight: 650 }}>{r.subject}</td>
                      {data.matrix.classes.map((c) => {
                        const v = r.by_class?.[c];
                        return <td key={c} style={{ textAlign: "center", background: heat(v, pm), color: v == null ? V.muted : toneOf(v, pm), fontWeight: 700 }}>{v == null ? "—" : `${v}%`}</td>;
                      })}
                      <td style={{ textAlign: "center", fontWeight: 800, background: heat(r.overall, pm) }}>{pct(r.overall)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Box>
        )}

        <div className="ins-grid ins-g3" style={{ marginTop: 14 }}>
          {ranked.filter((x) => (x.top || []).length).map((x) => (
            <Box key={x.code || x.subject} title={`${x.code ? `${x.code} · ` : ""}${x.subject}`} icon={Crown} aside={`Mean ${pct(x.mean)}`}>
              {(x.top || []).slice(0, 5).map((t, i) => (
                <Person key={`${t.student_id}-${i}`} passMark={pm} onOpen={onOpenStudent} c={{ ...t, average: t.percentage }}
                  right={<span style={{ display: "flex", gap: 6, alignItems: "center" }}><Pill value={t.percentage} passMark={pm} />{t.grade && <span style={{ fontSize: 11.5, color: V.muted }}>{t.grade}</span>}</span>} />
              ))}
            </Box>
          ))}
        </div>
      </Section>

      {/* ── 4. CLASSES ── */}
      <Section id="ins-classes" icon={Building2} title="Classes" note={data.scope ? `Only ${data.scope} is shown. Choose “All classes” to compare classes.` : "Press a class to look at it on its own."}>
        {(data.classes || []).length === 0 ? <div className="ins-box ins-empty">No class has scored candidates yet.</div> : (
          <>
            {(data.classes || []).length > 1 && (
              <div className="ins-grid ins-g2" style={{ marginBottom: 14 }}>
                <Box title="Class means and pass rates" icon={BarChart2Icon} aside={hasPrev ? `Grey = ${prevName}` : `Red line = pass mark`}>
                  <div style={{ height: 280 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={classesRanked.map((c) => ({ name: c.class, mean: c.mean, pass: c.pass_rate, prev: c.prev_mean }))} margin={{ top: 16, right: 8, left: -14, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                        <XAxis dataKey="name" tick={axisTick} interval={0} />
                        <YAxis domain={[0, 100]} tick={axisTick} unit="%" />
                        <Tooltip contentStyle={tipStyle} formatter={(v) => (v == null ? "—" : `${v}%`)} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <ReferenceLine y={pm} stroke={V.danger} />
                        {hasPrev && <Bar dataKey="prev" name={`Mean, ${prevName}`} fill="#CBD5E1" radius={[4, 4, 0, 0]} />}
                        <Bar dataKey="mean" name="Mean" fill="#8B1E2D" radius={[4, 4, 0, 0]} ><LabelList dataKey="mean" position="top" fontSize={10.5} fill="var(--text-muted)" /></Bar>
                        <Bar dataKey="pass" name="Pass rate" fill="#1D6B4F" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Box>
                <Box title="Results in each class" icon={Layers} aside="Share of candidates">
                  <div style={{ height: 280 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart layout="vertical" stackOffset="expand" margin={{ top: 4, right: 8, left: 8, bottom: 0 }}
                        data={classesRanked.map((c) => ({ name: c.class, ...(c.result_counts || {}) }))}>
                        <XAxis type="number" tickFormatter={(v) => `${Math.round(v * 100)}%`} tick={axisTick} />
                        <YAxis type="category" dataKey="name" width={100} tick={axisTick} />
                        <Tooltip contentStyle={tipStyle} />
                        <Legend wrapperStyle={{ fontSize: 12 }} itemSorter={(item) => (data.results || []).findIndex((r) => r.label === item.value)} />
                        {(data.results || []).map((r, i) => <Bar key={r.label} dataKey={r.label} stackId="r" fill={resultColour(r.label, i)} />)}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Box>
              </div>
            )}
            <div className="ins-grid ins-g3">
              {classesRanked.map((c) => {
                const total = Object.values(c.result_counts || {}).reduce((a, b) => a + b, 0) || 1;
                const cid = classIdOf(c.class);
                return (
                  <div key={c.class} className="ins-box">
                    <div className="ins-h">
                      <h3><span className="ins-pill" style={{ background: "color-mix(in srgb, var(--primary) 12%, var(--card))", color: V.primary, minWidth: 30 }}>#{c.rank}</span>{c.class}</h3>
                      <small>{c.candidates} candidates</small>
                    </div>
                    <div style={{ display: "flex", gap: 16, alignItems: "center", marginBottom: 10 }}>
                      <Ring value={c.mean} size={58} stroke={7} color={toneOf(c.mean, pm)} />
                      <div style={{ fontSize: 12.5, color: V.sec, lineHeight: 1.7 }}>
                        <div>Mean <b style={{ color: V.text }}>{pct(c.mean)}</b>{c.mean_grade ? ` · grade ${c.mean_grade}` : ""}<Delta value={c.change} /></div>
                        <div>Pass rate <b style={{ color: V.text }}>{pct(c.pass_rate)}</b> · median {pct(c.median)}</div>
                        <div>Range {pct(c.lowest)} – {pct(c.highest)} · SD {num(c.sd)}</div>
                      </div>
                    </div>
                    <div className="ins-stack" title="Results">
                      {(data.results || []).map((r, i) => {
                        const n = c.result_counts?.[r.label] || 0;
                        return n ? <i key={r.label} title={`${r.label}: ${n}`} style={{ width: `${(n / total) * 100}%`, background: resultColour(r.label, i) }} /> : null;
                      })}
                    </div>
                    <div style={{ fontSize: 12, color: V.sec, marginTop: 10, lineHeight: 1.7 }}>
                      <div>Top: <b style={{ color: V.text }}>{c.top_name || "—"}</b>{c.top_average != null ? ` (${c.top_average}%)` : ""}</div>
                      <div>Best subject: <span style={{ color: V.success, fontWeight: 650 }}>{c.best_subject || "—"}</span>{c.best_subject_mean != null ? ` ${c.best_subject_mean}%` : ""}</div>
                      <div>Weakest: <span style={{ color: V.danger, fontWeight: 650 }}>{c.weakest_subject || "—"}</span>{c.weakest_subject_mean != null ? ` ${c.weakest_subject_mean}%` : ""}</div>
                      <div>Girls {c.female?.n ? `${c.female.mean}% (${c.female.n})` : "—"} · Boys {c.male?.n ? `${c.male.mean}% (${c.male.n})` : "—"}</div>
                      <div>{c.above_75 || 0} at 75%+ · <span style={{ color: c.needs_support ? V.danger : undefined }}>{c.needs_support || 0} need support</span></div>
                    </div>
                    <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
                      {!data.scope && <button type="button" className="ins-btn" onClick={() => { setScope(c.class); window.scrollTo?.({ top: 0, behavior: "smooth" }); }}><Search size={13} />Analyse this class</button>}
                      {cid && <button type="button" className="ins-btn" onClick={() => onOpenClass?.(cid, c.class)}><Grid3X3 size={13} />Mark sheet</button>}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Section>

      {/* ── 5. GENDER ── */}
      <GenderSection gender={data.gender} pm={pm} results={data.results || []} />

      {/* ── 6. CANDIDATES ── */}
      <CandidatesSection data={data} byId={byId} pm={pm} hasPrev={hasPrev} onOpenStudent={onOpenStudent} />

      {/* ── 7. PROGRESS ── */}
      {hasPrev && <ProgressSection data={data} byId={byId} pm={pm} prevName={prevName} onOpenStudent={onOpenStudent} />}

      {/* ── 8. DOWNLOADS ── */}
      <DownloadsSection id={id} scope={data.scope} compare={hasPrev ? compare : ""} prevName={prevName} showToast={showToast} candidates={(data.candidates || []).length} />
    </div>
  );
}

function BarChart2Icon(props) { return <Activity {...props} />; }

function GenderSection({ gender, pm, results }) {
  const overall = (gender?.overall || []).filter((g) => g.n > 0);
  const subj = (gender?.subjects || []).filter((g) => g.male != null && g.female != null);
  const colour = { Female: "#BE185D", Male: "#2563EB", "Not specified": "#64748B" };
  const gapOf = (g) => (g.gap ?? g.female - g.male);
  const gapMax = Math.max(5, ...subj.map((g) => Math.abs(gapOf(g)))) + 2; // symmetric round 0 so the side shows who is ahead
  return (
    <Section id="ins-gender" icon={Users} title="Boys and girls" note="Overall averages, results and the gap in each subject">
      {overall.length === 0 ? <div className="ins-box ins-empty">No gender is recorded for the scored candidates.</div> : (
        <>
          <div className="ins-grid ins-g3">
            {overall.map((g) => {
              const total = Object.values(g.result_counts || {}).reduce((a, b) => a + b, 0) || 1;
              return (
                <div key={g.gender} className="ins-box" style={{ background: `color-mix(in srgb, ${colour[g.gender] || "#64748B"} 6%, var(--card))` }}>
                  <div className="ins-h"><h3><UserCircle2 size={15} color={colour[g.gender]} />{g.gender === "Female" ? "Girls" : g.gender === "Male" ? "Boys" : g.gender}</h3><small>{g.n} candidates</small></div>
                  <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
                    <Ring value={g.mean} size={58} stroke={7} color={colour[g.gender] || V.primary} />
                    <div style={{ fontSize: 12.5, color: V.sec, lineHeight: 1.7 }}>
                      <div>Mean <b style={{ color: V.text }}>{pct(g.mean)}</b> · median {pct(g.median)}</div>
                      <div>Pass rate <b style={{ color: V.text }}>{pct(g.pass_rate)}</b> ({g.passed})</div>
                      <div>Highest {pct(g.highest)} · {g.top_name || "—"}</div>
                    </div>
                  </div>
                  <div className="ins-stack" style={{ marginTop: 10 }}>
                    {results.map((r, i) => { const n = g.result_counts?.[r.label] || 0; return n ? <i key={r.label} title={`${r.label}: ${n}`} style={{ width: `${(n / total) * 100}%`, background: resultColour(r.label, i) }} /> : null; })}
                  </div>
                </div>
              );
            })}
          </div>
          {subj.length > 0 && (
            <div className="ins-grid ins-g2" style={{ marginTop: 14 }}>
              <Box title="Subject means: girls and boys" icon={BookOpenCheck}>
                <div style={{ height: Math.max(240, subj.length * 30 + 40) }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={subj.map((g) => ({ name: g.subject, Girls: g.female, Boys: g.male }))} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} tick={axisTick} unit="%" />
                      <YAxis type="category" dataKey="name" width={110} tick={axisTick} />
                      <Tooltip contentStyle={tipStyle} formatter={(v) => `${v}%`} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <ReferenceLine x={pm} stroke={V.danger} />
                      <Bar dataKey="Girls" fill="#BE185D" radius={[0, 4, 4, 0]} barSize={9} />
                      <Bar dataKey="Boys" fill="#2563EB" radius={[0, 4, 4, 0]} barSize={9} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Box>
              <Box title="Gap in each subject" icon={ArrowUpDown} aside="Right = girls ahead · left = boys ahead">
                <div style={{ height: Math.max(240, subj.length * 30 + 40) }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={subj.map((g) => ({ name: g.subject, gap: gapOf(g) }))} layout="vertical" margin={{ top: 4, right: 30, left: 8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                      <XAxis type="number" domain={[-gapMax, gapMax]} allowDecimals={false} tick={axisTick} tickFormatter={(v) => (v === 0 ? "0" : `${v > 0 ? "Girls" : "Boys"} +${Math.abs(v)}`)} />
                      <YAxis type="category" dataKey="name" width={110} tick={axisTick} />
                      <Tooltip contentStyle={tipStyle} formatter={(v) => [`${signed(v)} points`, v >= 0 ? "Girls ahead" : "Boys ahead"]} />
                      <ReferenceLine x={0} stroke="var(--text-muted)" />
                      <Bar dataKey="gap" radius={4} barSize={14}><LabelList dataKey="gap" position="right" fontSize={10.5} fill="var(--text-muted)" formatter={(v) => signed(v)} />
                        {subj.map((g) => <Cell key={g.subject} fill={gapOf(g) >= 0 ? "#BE185D" : "#2563EB"} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Box>
            </div>
          )}
        </>
      )}
    </Section>
  );
}

const PAGE = 50;
function SortTh({ k, sort, onSort, children }) {
  return (
    <th onClick={() => onSort(k)} style={{ cursor: "pointer" }} aria-sort={sort.key === k ? (sort.dir > 0 ? "ascending" : "descending") : undefined}>
      {children}{sort.key === k ? (sort.dir > 0 ? " ▲" : " ▼") : ""}
    </th>
  );
}
function CandidatesSection({ data, byId, pm, hasPrev, onOpenStudent }) {
  // Settings › Institution type: where learners are not ranked, no positions and no podium
  const showPos = data.show_positions !== false;
  const [q, setQ] = useState("");
  const [cls, setCls] = useState("");
  const [result, setResult] = useState("");
  const [only, setOnly] = useState("");
  const [sort, setSort] = useState(() => (data.show_positions !== false ? { key: "overall_position", dir: 1 } : { key: "name", dir: 1 }));
  // "show more" resets whenever the filter or the sort changes
  const sig = JSON.stringify([q, cls, result, only, sort]);
  const [more, setMore] = useState({ sig: "", n: PAGE });
  const shown = more.sig === sig ? more.n : PAGE;
  const setShown = (f) => setMore({ sig, n: typeof f === "function" ? f(shown) : f });
  const subj = data.subjects_key || [];
  const all = useMemo(() => data.candidates || [], [data.candidates]);
  const top = (data.top || []).map((sid) => byId.get(sid)).filter(Boolean);
  const support = (data.support || []).map((sid) => byId.get(sid)).filter(Boolean);
  const classNames = [...new Set(all.map((c) => c.class).filter(Boolean))].sort();
  const resultNames = [...new Set(all.map((c) => c.result).filter(Boolean))];

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let r = all.filter((c) => (!needle || `${c.name} ${c.admission_no || ""}`.toLowerCase().includes(needle))
      && (!cls || c.class === cls) && (!result || c.result === result)
      && (!only || (only === "support" ? c.needs_support : only === "absent" ? c.absent > 0 : only === "improved" ? c.change > 0 : only === "dropped" ? c.change < 0 : only === "unscored" ? c.average == null : true)));
    const k = sort.key;
    r = [...r].sort((a, b) => {
      const av = a[k], bv = b[k];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      return (typeof av === "string" ? av.localeCompare(bv) : av - bv) * sort.dir;
    });
    return r;
  }, [all, q, cls, result, only, sort]);

  const sortBy = (key) => setSort((sv) => (sv.key === key ? { key, dir: -sv.dir } : { key, dir: key === "average" || key === "change" ? -1 : 1 }));
  const exportData = async () => ({
    head: [...(showPos ? ["Position"] : []), "Adm No", "Name", "Class", "Gender", ...subj.map((x) => `${x.code ? `${x.code} ` : ""}${x.subject}`), "Average %", "Grade", "Result", ...(hasPrev ? ["Before %", "Change"] : []), "Needs support"],
    body: rows.map((c) => [...(showPos ? [c.overall_position ?? ""] : []), c.admission_no || "", c.name, c.class || "", c.gender || "", ...(c.marks || []).map((m) => (m == null ? "" : m)), c.average ?? "", c.grade || "", c.result || "", ...(hasPrev ? [c.prev_average ?? "", c.change ?? ""] : []), c.needs_support ? `Yes: ${c.support_reason || ""}` : ""]),
  });
  const [first, second, third] = top;

  return (
    <Section id="ins-candidates" icon={UserCircle2} title="Candidates" note="Top performers, who needs support, and every candidate. Press a name for the full profile.">
      <div className="ins-grid ins-g2">
        <Box title={showPos ? "Top performers" : "Highest averages"} icon={Crown} aside={`${top.length} candidates`}>
          {top.length === 0 ? <div className="ins-empty">No candidates have been scored yet.</div> : (
            <>
              {showPos && top.length >= 3 && (
                <div className="ins-podium">
                  {[second, first, third].map((c, i) => {
                    const place = [2, 1, 3][i];
                    const medal = { 1: "#C68A1D", 2: "#94A3B8", 3: "#B45309" }[place];
                    return (
                      <div key={c.student_id} className="ins-step" onClick={() => onOpenStudent?.(c.student_id, c.name)} style={{ paddingTop: place === 1 ? 20 : 12, background: `color-mix(in srgb, ${medal} ${place === 1 ? 14 : 8}%, var(--card))` }}>
                        <div className="medal" style={{ background: medal }}>{place}</div>
                        <div style={{ fontWeight: 700, fontSize: 13, color: V.text }}>{c.name}</div>
                        <div style={{ fontSize: 11.5, color: V.muted }}>{c.class}</div>
                        <div style={{ fontWeight: 800, fontSize: 18, color: V.text, marginTop: 4 }}>{pct(c.average)}</div>
                      </div>
                    );
                  })}
                </div>
              )}
              {top.slice(showPos && top.length >= 3 ? 3 : 0).map((c) => (
                <Person key={c.student_id} c={c} passMark={pm} onOpen={onOpenStudent}
                  right={<span style={{ display: "flex", gap: 6, alignItems: "center" }}>{showPos && c.overall_position != null && <span style={{ fontSize: 11.5, color: V.muted }}>#{c.overall_position}</span>}<Pill value={c.average} passMark={pm} /><Delta value={c.change} /></span>} />
              ))}
            </>
          )}
        </Box>
        <Box title="Needs support" icon={AlertTriangle} aside={`${support.length} candidate${support.length === 1 ? "" : "s"} · below ${data.summary?.support_threshold ?? pm}% or under the pass mark in half their subjects`}>
          {support.length === 0 ? <div className="ins-empty">Nobody meets the support rule. 🎉</div> : (
            <div style={{ maxHeight: 420, overflowY: "auto" }}>
              {support.map((c) => (
                <Person key={c.student_id} c={c} passMark={pm} onOpen={onOpenStudent}
                  right={<div style={{ textAlign: "right" }}><Pill value={c.average} passMark={pm} /><div style={{ fontSize: 11, color: V.muted, marginTop: 3, maxWidth: 220, whiteSpace: "normal" }}>{c.support_reason}</div></div>} />
              ))}
            </div>
          )}
        </Box>
      </div>

      <Box title="All candidates" icon={Users} aside={`${rows.length} of ${all.length}`} style={{ marginTop: 14 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
          <div style={{ position: "relative" }}>
            <Search size={14} style={{ position: "absolute", left: 10, top: 11, color: "var(--text-muted)" }} />
            <input className="ins-sel" style={{ paddingLeft: 30, minWidth: 220 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or admission number" aria-label="Search candidates" />
          </div>
          {classNames.length > 1 && (
            <select className="ins-sel" value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Filter by class" style={{ minWidth: 140 }}>
              <option value="">Every class</option>{classNames.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
          <select className="ins-sel" value={result} onChange={(e) => setResult(e.target.value)} aria-label="Filter by result" style={{ minWidth: 140 }}>
            <option value="">Every result</option>{resultNames.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select className="ins-sel" value={only} onChange={(e) => setOnly(e.target.value)} aria-label="Show only" style={{ minWidth: 160 }}>
            <option value="">Everyone</option>
            <option value="support">Needs support</option>
            <option value="absent">Missed a paper</option>
            <option value="unscored">Not yet scored</option>
            {hasPrev && <option value="improved">Improved</option>}
            {hasPrev && <option value="dropped">Dropped</option>}
          </select>
          <span style={{ marginLeft: "auto" }}>
            <ExportButtons title={`Candidates${data.scope ? ` · ${data.scope}` : ""}`} subtitle={data.examination?.name} getData={exportData} orientation="landscape" />
          </span>
        </div>
        <div className="ins-scroll" style={{ maxHeight: 620 }}>
          <table className="ins-tbl" data-no-export aria-label="All candidates">
            <thead><tr>
              {showPos && <SortTh k="overall_position" sort={sort} onSort={sortBy}>Pos</SortTh>}<SortTh k="name" sort={sort} onSort={sortBy}>Name</SortTh><SortTh k="class" sort={sort} onSort={sortBy}>Class</SortTh>
              {subj.map((x) => <th key={x.code || x.subject} title={x.subject} style={{ textAlign: "center" }}>{x.code || x.subject.slice(0, 4)}</th>)}
              <SortTh k="average" sort={sort} onSort={sortBy}>Average</SortTh><th>Grade</th><SortTh k="result" sort={sort} onSort={sortBy}>Result</SortTh>
              {hasPrev && <SortTh k="change" sort={sort} onSort={sortBy}>Change</SortTh>}<th></th>
            </tr></thead>
            <tbody>
              {rows.slice(0, shown).map((c) => (
                <tr key={c.student_id} className="click" onClick={() => onOpenStudent?.(c.student_id, c.name)}>
                  {showPos && <td style={{ fontWeight: 700 }}>{c.overall_position ?? "—"}</td>}
                  <td><div style={{ fontWeight: 650 }}>{c.name}</div><div style={{ fontSize: 11, color: V.muted }}>{c.admission_no}</div></td>
                  <td>{c.class || "—"}</td>
                  {(c.marks || []).map((m, i) => (
                    <td key={i} style={{ textAlign: "center", background: m === "AB" ? "color-mix(in srgb, var(--destructive) 10%, var(--card))" : heat(m, pm), color: m === "AB" ? V.danger : m == null ? V.muted : V.text, fontWeight: 600 }}>
                      {m == null ? "—" : m}
                    </td>
                  ))}
                  <td><Pill value={c.average} passMark={pm} /></td><td>{c.grade || "—"}</td>
                  <td style={{ color: resultColour(c.result, 0), fontWeight: 700 }}>{c.result || "—"}</td>
                  {hasPrev && <td>{c.change != null ? <Delta value={c.change} /> : <span style={{ color: V.muted }}>new</span>}</td>}
                  <td>{c.needs_support && <AlertTriangle size={14} color="var(--destructive)" aria-label="Needs support" />}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={5 + (showPos ? 1 : 0) + subj.length + (hasPrev ? 1 : 0)} className="ins-empty">No candidate matches.</td></tr>}
            </tbody>
          </table>
        </div>
        {rows.length > shown && (
          <div style={{ textAlign: "center", marginTop: 10 }}>
            <button type="button" className="ins-btn" onClick={() => setShown((n) => n + PAGE * 2)}>Show more ({rows.length - shown} left)</button>{" "}
            <button type="button" className="ins-btn" onClick={() => setShown(rows.length)}>Show all</button>
          </div>
        )}
        <div className="ins-legend">
          <span><i style={{ background: heat(30, 40) }} />Below the pass mark</span><span><i style={{ background: heat(50, 40) }} />{pm}–59</span>
          <span><i style={{ background: heat(65, 40) }} />60–74</span><span><i style={{ background: heat(80, 40) }} />75+</span>
          <span style={{ color: V.danger }}>AB = absent (counts as 0 in the average)</span>
        </div>
      </Box>
    </Section>
  );
}

function ProgressSection({ data, byId, pm, prevName, onOpenStudent }) {
  const p = data.progress || {};
  const pts = (data.candidates || []).filter((c) => c.prev_average != null && c.average != null)
    .map((c) => ({ x: c.prev_average, y: c.average, name: c.name, change: c.change, id: c.student_id }));
  const up = pts.filter((d) => d.change > 0), down = pts.filter((d) => d.change < 0), flat = pts.filter((d) => d.change === 0);
  const mix = [
    { name: "Improved", value: p.improved || 0, fill: "#15803D" },
    { name: "Unchanged", value: p.unchanged || 0, fill: "#94A3B8" },
    { name: "Dropped", value: p.dropped || 0, fill: "#B42318" },
  ].filter((d) => d.value > 0);
  return (
    <Section id="ins-progress" icon={TrendingUp} title={`Progress since ${prevName}`} note={`${p.compared || 0} candidates sat both · ${p.new_candidates || 0} new`}>
      <div className="ins-grid ins-kpis">
        <Kpi icon={TrendingUp} label="Improved" value={num(p.improved)} sub={`of ${p.compared || 0} who sat both`} tone={V.success} />
        <Kpi icon={TrendingDown} label="Dropped" value={num(p.dropped)} sub={`${p.unchanged || 0} unchanged`} tone={p.dropped ? V.danger : undefined} />
        <Kpi icon={Gauge} label="Average change" value={p.average_change == null ? "—" : `${signed(p.average_change)} pts`} sub="Per candidate" />
        <Kpi icon={Award} label="Result moved up" value={num(p.result_moves?.up)} sub={`${p.result_moves?.down || 0} moved down`} />
      </div>
      <div className="ins-grid ins-g2" style={{ marginTop: 14 }}>
        <Box title="Now against before" icon={Activity} aside="Above the line = improved">
          {pts.length === 0 ? <div className="ins-empty">No candidate sat both examinations.</div> : (
            <div style={{ height: 320 }}>
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 12, left: -10, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis type="number" dataKey="x" name={prevName} domain={[0, 100]} tick={axisTick} unit="%" label={{ value: prevName, position: "insideBottom", offset: -4, fontSize: 11, fill: "var(--text-muted)" }} />
                  <YAxis type="number" dataKey="y" name="Now" domain={[0, 100]} tick={axisTick} unit="%" />
                  <ZAxis range={[46, 46]} />
                  <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 100, y: 100 }]} stroke="var(--text-muted)" strokeDasharray="4 4" />
                  <ReferenceLine y={pm} stroke={V.danger} strokeOpacity={0.5} />
                  <Tooltip contentStyle={tipStyle} cursor={{ strokeDasharray: "3 3" }}
                    content={({ payload }) => {
                      const d = payload?.[0]?.payload;
                      return d ? <div style={{ ...tipStyle, padding: 8 }}><b>{d.name}</b><br />{prevName}: {d.x}% → now {d.y}% ({signed(d.change)})</div> : null;
                    }} />
                  <Scatter name="Improved" data={up} fill="#15803D" onClick={(d) => onOpenStudent?.(d.id, d.name)} cursor="pointer" />
                  <Scatter name="Unchanged" data={flat} fill="#94A3B8" />
                  <Scatter name="Dropped" data={down} fill="#B42318" onClick={(d) => onOpenStudent?.(d.id, d.name)} cursor="pointer" />
                  <Legend verticalAlign="top" align="right" wrapperStyle={{ fontSize: 12, paddingBottom: 6 }} />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          )}
        </Box>
        <Box title="Size of the change" icon={Layers} aside="Candidates in each change band">
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ width: 150, height: 150 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart><Pie data={mix} dataKey="value" nameKey="name" innerRadius={42} outerRadius={68} paddingAngle={2} stroke="var(--card)">{mix.map((d) => <Cell key={d.name} fill={d.fill} />)}</Pie><Tooltip contentStyle={tipStyle} /></PieChart>
              </ResponsiveContainer>
            </div>
            <div style={{ flex: 1, minWidth: 200, height: 230 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={p.change_bands || []} margin={{ top: 16, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="band" tick={{ fontSize: 10, fill: "var(--text-muted)" }} interval={0} />
                  <YAxis allowDecimals={false} tick={axisTick} />
                  <Tooltip contentStyle={tipStyle} />
                  <Bar dataKey="count" name="Candidates" radius={[4, 4, 0, 0]}><LabelList dataKey="count" position="top" fontSize={10.5} fill="var(--text-muted)" />
                    {(p.change_bands || []).map((b) => <Cell key={b.band} fill={/^Down/.test(b.band) ? "#B42318" : /^Up/.test(b.band) ? "#15803D" : "#94A3B8"} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </Box>
      </div>
      <div className="ins-grid ins-g2" style={{ marginTop: 14 }}>
        <Box title="Most improved" icon={TrendingUp}>
          {(p.most_improved || []).map((sid) => byId.get(sid)).filter(Boolean).map((c) => (
            <Person key={c.student_id} c={c} passMark={pm} onOpen={onOpenStudent} right={<span style={{ fontSize: 12, color: V.sec }}>{c.prev_average}% → <b style={{ color: V.text }}>{c.average}%</b><Delta value={c.change} /></span>} />
          ))}
          {!(p.most_improved || []).length && <div className="ins-empty">Nobody improved.</div>}
        </Box>
        <Box title="Biggest drops" icon={TrendingDown}>
          {(p.biggest_drops || []).map((sid) => byId.get(sid)).filter(Boolean).map((c) => (
            <Person key={c.student_id} c={c} passMark={pm} onOpen={onOpenStudent} right={<span style={{ fontSize: 12, color: V.sec }}>{c.prev_average}% → <b style={{ color: V.text }}>{c.average}%</b><Delta value={c.change} /></span>} />
          ))}
          {!(p.biggest_drops || []).length && <div className="ins-empty">Nobody dropped.</div>}
        </Box>
      </div>
    </Section>
  );
}

function DownloadsSection({ id, scope, compare, prevName, showToast, candidates }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState("");
  const [pick, setPick] = useState(() => new Set(["analysis", "class-analysis", "subject-top", "needs-support", "score-distribution", "summary", "overall-performance"]));
  const [format, setFormat] = useState("pdf");
  const query = (r) => {
    const p = new URLSearchParams();
    if (scope && r?.scoped) p.set("class", scope);
    if (compare && (r?.compare || r?.needsCompare || !r)) p.set("compare", compare);
    const s = p.toString();
    return s ? `?${s}` : "";
  };
  const get = async (r, fmt) => {
    const tag = `${r.key}:${fmt}`;
    setBusy(tag);
    try {
      const out = await downloadServerGet(`/main-exams/${id}/reports/${r.key}/${fmt}${query(r)}`, `${r.key}.${fmt === "excel" ? "xlsx" : "pdf"}`);
      showToast?.(out?.code ? `Downloaded · verification code ${out.code}` : "Downloaded", "success");
    } catch (e) {
      showToast?.(e.message || "Download failed", "error");
    } finally { setBusy(""); }
  };
  const pack = async () => {
    const keys = [...pick].filter((k) => k !== "exam-comparison" || compare);
    if (!keys.length) { showToast?.("Tick at least one report.", "error"); return; }
    setBusy("pack");
    try {
      const p = new URLSearchParams({ keys: keys.join(","), format });
      if (scope) p.set("class", scope);
      if (compare) p.set("compare", compare);
      await downloadServerGet(`/main-exams/${id}/reports/pack?${p}`, "report-pack.zip");
      showToast?.(`Report pack downloaded (${keys.length} report${keys.length === 1 ? "" : "s"})`, "success");
    } catch (e) {
      showToast?.(e.message || "Could not make the pack", "error");
    } finally { setBusy(""); }
  };
  const toggle = (k) => setPick((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const bigIndividual = !scope && candidates > 400;

  return (
    <Section id="ins-downloads" icon={Download} title="Downloads" note={`PDF and Excel${scope ? ` for ${scope}` : " for all classes"}${compare ? `, compared with ${prevName}` : ""}. Every PDF carries a verification code and QR code. All of these are also in the Report Centre.`}>
      <div className="ins-grid ins-g3">
        {DOWNLOADS.map((r) => {
          const off = (r.needsCompare && !compare) || (r.key === "individual-analysis" && bigIndividual);
          return (
            <div key={r.key} className="ins-dl" style={off ? { opacity: 0.6 } : undefined}>
              <span className="ins-ico">{r.isNew ? <Lightbulb size={16} /> : <FileText size={16} />}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h4>{r.title}{r.isNew && <span className="ins-tag">New</span>}</h4>
                <p>{r.key === "individual-analysis" && bigIndividual ? "Choose a class above first: one file holds up to 400 pages." : r.desc}
                  {scope && r.scoped ? ` · ${scope}` : ""}{compare && (r.compare || r.needsCompare) ? ` · vs ${prevName}` : ""}</p>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button type="button" className="ins-btn" disabled={!!busy || off} onClick={() => get(r, "pdf")}><FileText size={13} />{busy === `${r.key}:pdf` ? "Making…" : "PDF"}</button>
                  <button type="button" className="ins-btn" disabled={!!busy || off} onClick={() => get(r, "excel")}><FileSpreadsheet size={13} />{busy === `${r.key}:excel` ? "Making…" : "Excel"}</button>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: V.sec, marginLeft: "auto", cursor: off ? "not-allowed" : "pointer" }}>
                    <input type="checkbox" checked={pick.has(r.key)} disabled={off} onChange={() => toggle(r.key)} />In pack
                  </label>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="ins-box" style={{ marginTop: 14, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", background: "color-mix(in srgb, var(--primary) 5%, var(--card))" }}>
        <span className="ins-ico"><Package size={16} /></span>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontWeight: 700, color: V.text, fontSize: 14 }}>Report pack</div>
          <div style={{ fontSize: 12.5, color: V.sec }}>The {pick.size} ticked report{pick.size === 1 ? "" : "s"} in one ZIP, ready for a board meeting or for the class teachers.</div>
        </div>
        <select className="ins-sel" value={format} onChange={(e) => setFormat(e.target.value)} aria-label="Pack format" style={{ minWidth: 150 }}>
          <option value="pdf">PDF files</option><option value="excel">Excel files</option><option value="both">PDF and Excel</option>
        </select>
        <button type="button" className="ins-btn pri" disabled={!!busy || !pick.size} onClick={pack} style={{ height: 36 }}>
          <Package size={14} />{busy === "pack" ? "Making the pack…" : "Download pack"}
        </button>
        <button type="button" className="ins-btn" onClick={() => navigate("/report-centre")} style={{ height: 36 }}><ExternalLink size={13} />Report Centre</button>
      </div>
    </Section>
  );
}
