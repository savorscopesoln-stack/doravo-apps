/* =========================================================================
   DASH CHARTS (update 34)
   Small, theme-aware chart pieces shared by the Student, Teacher and Admin
   dashboards. Built on recharts; colours come from the theme variables so
   light and dark mode both work. Every chart has a text alternative
   (aria-label) and an empty state, and none of them pops anything up.
========================================================================= */
import React from "react";
import {
  ResponsiveContainer, AreaChart, Area, LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip,
  CartesianGrid, Cell, PieChart, Pie, ReferenceLine, Legend,
} from "recharts";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { TONE, SERIES, scoreTone, ksh, kshShort } from "./dashChartUtil";



const axis = { fontSize: 11.5, fill: "var(--text-muted)" };
const grid = { stroke: "var(--border)", strokeDasharray: "3 4", vertical: false };

export function ChartTip({ active, payload, label, unit = "%", labelFormat, valueFormat }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="dch-tip">
      <div className="dch-tip-title">{labelFormat ? labelFormat(label, payload[0]?.payload) : label}</div>
      {payload.filter((p) => p.value != null).map((p) => (
        <div key={p.dataKey} className="dch-tip-row">
          <i style={{ background: p.color || p.fill }} />
          <span>{p.name}</span>
          <b>{valueFormat ? valueFormat(p.value, p.dataKey) : `${p.value}${unit}`}</b>
        </div>
      ))}
    </div>
  );
}

/* A line / area chart over time. lines: [{ key, name, color, dashed, area }] */
export function TrendChart({ data, xKey = "name", lines, height = 220, unit = "%", domain = [0, 100], labelFormat, tickFormat, valueFormat, refLine, ariaLabel }) {
  const anyArea = lines.some((l) => l.area);
  const Chart = anyArea ? AreaChart : LineChart;
  return (
    <div role="img" aria-label={ariaLabel} style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <Chart data={data} margin={{ top: 8, right: 10, left: -14, bottom: 0 }}>
          <defs>
            {lines.filter((l) => l.area).map((l) => (
              <linearGradient key={l.key} id={`dch-g-${l.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={l.color} stopOpacity={0.28} />
                <stop offset="100%" stopColor={l.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid {...grid} />
          <XAxis dataKey={xKey} tick={axis} tickLine={false} axisLine={false} tickFormatter={tickFormat} interval="preserveStartEnd" minTickGap={14} />
          <YAxis tick={axis} tickLine={false} axisLine={false} domain={domain} width={unit === "KSh" ? 52 : 40} tickFormatter={unit === "KSh" ? kshShort : undefined} />
          <Tooltip content={<ChartTip unit={unit === "KSh" ? "" : unit} labelFormat={labelFormat} valueFormat={valueFormat || (unit === "KSh" ? (v) => ksh(v) : undefined)} />} cursor={{ stroke: "var(--border-strong, var(--border))" }} />
          {refLine != null && <ReferenceLine y={refLine.value} stroke="var(--text-muted)" strokeDasharray="4 4" label={{ value: refLine.label, position: "insideTopRight", fontSize: 11, fill: "var(--text-muted)" }} />}
          {lines.map((l) => anyArea ? (
            <Area key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={l.color} strokeWidth={2.2} fill={l.area ? `url(#dch-g-${l.key})` : "transparent"}
              strokeDasharray={l.dashed ? "5 4" : undefined} dot={l.dots === false ? false : { r: 3, strokeWidth: 0, fill: l.color }} activeDot={{ r: 5 }} connectNulls isAnimationActive />
          ) : (
            <Line key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={l.color} strokeWidth={2.2} strokeDasharray={l.dashed ? "5 4" : undefined}
              dot={{ r: 3.5, strokeWidth: 0, fill: l.color }} activeDot={{ r: 5.5 }} connectNulls isAnimationActive />
          ))}
          {lines.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />}
        </Chart>
      </ResponsiveContainer>
    </div>
  );
}

/* Vertical bars. colorOf(row) picks each bar's colour. */
export function Bars({ data, xKey, yKey, name = "", height = 220, unit = "%", domain, colorOf, color = TONE.primary, labelFormat, tickFormat, valueFormat, layout = "horizontal", ariaLabel, refLine }) {
  const vertical = layout === "vertical";
  // category axis wide enough for "121 Mathematics" on one line (about 6.4px a character at 11px)
  const catWidth = vertical ? Math.min(170, Math.max(64, 22 + 7 * Math.max(0, ...(data || []).map((r) => String(tickFormat ? tickFormat(r[xKey]) : r[xKey]).length)))) : 0;
  // value axis wide enough for its biggest number (a 4-digit count was clipped)
  const maxVal = Math.max(0, ...(data || []).map((r) => Number(r[yKey]) || 0));
  const top = Array.isArray(domain) && typeof domain[1] === "number" ? domain[1] : Math.round(maxVal * 1.25);
  const valWidth = unit === "KSh" ? 48 : Math.max(26, 10 + 7 * String(top).length);
  const crowded = !vertical && (data || []).length > 6;
  return (
    <div role="img" aria-label={ariaLabel} style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <BarChart data={data} layout={vertical ? "vertical" : "horizontal"} margin={{ top: 8, right: 12, left: vertical ? 4 : 0, bottom: 0 }} barCategoryGap={vertical ? 6 : "22%"}>
          <CartesianGrid {...grid} vertical={vertical} horizontal={!vertical} />
          {vertical ? (
            <>
              <XAxis type="number" tick={axis} tickLine={false} axisLine={false} domain={domain || [0, "auto"]} tickFormatter={unit === "KSh" ? kshShort : undefined} />
              <YAxis type="category" dataKey={xKey} tick={axis} tickLine={false} axisLine={false} width={catWidth} tickFormatter={tickFormat} interval={0} />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} tick={crowded ? { ...axis, fontSize: 10 } : axis} tickLine={false} axisLine={false} tickFormatter={tickFormat} interval={crowded && (data || []).length <= 12 ? 0 : "preserveStartEnd"} minTickGap={4} />
              <YAxis tick={axis} tickLine={false} axisLine={false} domain={domain || [0, "auto"]} width={valWidth} allowDecimals={false} tickFormatter={unit === "KSh" ? kshShort : undefined} />
            </>
          )}
          <Tooltip content={<ChartTip unit={unit === "KSh" ? "" : unit} labelFormat={labelFormat} valueFormat={valueFormat || (unit === "KSh" ? (v) => ksh(v) : undefined)} />} cursor={{ fill: "var(--hover)" }} />
          {refLine != null && <ReferenceLine {...(vertical ? { x: refLine.value } : { y: refLine.value })} stroke="var(--text-muted)" strokeDasharray="4 4" />}
          <Bar dataKey={yKey} name={name} radius={vertical ? [0, 6, 6, 0] : [6, 6, 0, 0]} maxBarSize={vertical ? 18 : 38} isAnimationActive>
            {data.map((row, i) => <Cell key={i} fill={colorOf ? colorOf(row, i) : color} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* A donut with a centre figure. data: [{ name, value, color }] */
export function Donut({ data, height = 190, centre, centreSub, ariaLabel, valueFormat = (v) => v.toLocaleString("en-KE") }) {
  const total = data.reduce((s, d) => s + (Number(d.value) || 0), 0);
  return (
    <div className="dch-donut" role="img" aria-label={ariaLabel}>
      <div style={{ position: "relative", width: height, height, flexShrink: 0 }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={total ? data : [{ name: "none", value: 1, color: "var(--hover)" }]} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="100%" paddingAngle={total && data.length > 1 ? 2 : 0} stroke="none" isAnimationActive>
              {(total ? data : [{ color: "var(--hover)" }]).map((d, i) => <Cell key={i} fill={d.color || SERIES[i % SERIES.length]} />)}
            </Pie>
            {total > 0 && <Tooltip content={<ChartTip unit="" valueFormat={valueFormat} labelFormat={(l, p) => p?.name} />} />}
          </PieChart>
        </ResponsiveContainer>
        <div className="dch-donut-centre">
          <b className="dc-num">{centre}</b>
          {centreSub && <span>{centreSub}</span>}
        </div>
      </div>
      <ul className="dch-legend">
        {data.map((d, i) => (
          <li key={d.name}>
            <i style={{ background: d.color || SERIES[i % SERIES.length] }} />
            <span className="dch-legend-name">{d.name}</span>
            <b className="dc-num">{valueFormat(Number(d.value) || 0)}</b>
            <span className="dc-muted dc-num">{total ? Math.round(((Number(d.value) || 0) / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* A round progress ring (SVG, no library). */
export function Ring({ value, size = 112, stroke = 10, tone, label, sub }) {
  const v = value == null ? 0 : Math.max(0, Math.min(100, Number(value)));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const colour = TONE[tone || scoreTone(value)] || TONE.primary;
  return (
    <div className="dch-ring" style={{ width: size, height: size }} role="img" aria-label={`${label || ""} ${value == null ? "no data" : `${v}%`}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--hover)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colour} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (v / 100) * c} transform={`rotate(-90 ${size / 2} ${size / 2})`} className="dch-ring-arc" />
      </svg>
      <div className="dch-ring-centre">
        <b className="dc-num">{value == null ? "—" : `${Math.round(v)}%`}</b>
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}

/* A tiny up / down / flat change chip: +4.2 pts */
export function Delta({ value, unit = " pts", invert = false }) {
  if (value == null || !Number.isFinite(Number(value))) return null;
  const v = Number(value);
  const good = invert ? v < 0 : v > 0;
  const Icon = v > 0 ? TrendingUp : v < 0 ? TrendingDown : Minus;
  return (
    <span className="dch-delta" data-tone={v === 0 ? "muted" : good ? "success" : "danger"}>
      <Icon size={12} strokeWidth={2.4} /> {v > 0 ? "+" : ""}{Math.round(v * 10) / 10}{unit}
    </span>
  );
}

/* A count tile that links somewhere (approvals, to-do). */
export function ActionTile({ Icon, label, count, tone = "primary", onClick, hint, suffix = "" }) {
  const zero = !count;
  return (
    <button type="button" className="dch-action" data-tone={zero ? "muted" : tone} onClick={onClick} aria-label={`${label}: ${count || 0}${suffix}${onClick ? ". Open" : ""}`}>
      <span className="dch-action-icon">{Icon && <Icon size={17} />}</span>
      <span className="dch-action-text">
        <b className="dc-num">{(count || 0).toLocaleString("en-KE")}{suffix}</b>
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </span>
    </button>
  );
}

