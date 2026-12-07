import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { sortByCode } from "../../utils/subjectOrder";
import QRCode from "../../utils/QRCode";
import { SAV, BEADS, A4W, A4H, levelColour, levelText, ladderOf, initialsOf, floor, has } from "./savannahTokens";

/* =========================================================================
   SAVANNAH SCREEN KIT (update 21)

   The on-screen copies of the official documents in the house style
   ("Direction D — Savannah"), so what a learner or admin sees BEFORE
   downloading is the same design as the server-drawn PDF
   (backend/utils/docKit/reportCard.js + transcriptPdf.js).

   Until update 20 only the PDFs were restyled; the screens still drew the
   old maroon "report theme" sheet, so the report card looked unchanged.

   Pieces:
     SAV               colour tokens (same values as docKit/theme.js SAVANNAH)
     SavannahFonts     @font-face for Space Grotesk + DM Sans (public/fonts/doravo, OFL)
     BeadStrip         the beaded border strip (security + identity)
     Seal              the round school seal (serrated rim, rim text, rosette)
     Crest             the shield with initials when the school has no logo
     Ladder            the points ladder segment bar
     SavannahCard      the full report form (A4, 794 × 1123 px)
     ladderOf, levelColour, levelText, initialsOf   shared rules
========================================================================= */

/* ---------------------------------------------------------------- fonts */
const FONT_CSS = `
@font-face { font-family: "DV Head"; src: url("/fonts/doravo/SpaceGrotesk-700.ttf") format("truetype"); font-weight: 700; font-display: swap; }
@font-face { font-family: "DV Head"; src: url("/fonts/doravo/SpaceGrotesk-500.ttf") format("truetype"); font-weight: 500; font-display: swap; }
@font-face { font-family: "DV Body"; src: url("/fonts/doravo/DMSans-400.ttf") format("truetype"); font-weight: 400; font-display: swap; }
@font-face { font-family: "DV Body"; src: url("/fonts/doravo/DMSans-500.ttf") format("truetype"); font-weight: 500; font-display: swap; }
@font-face { font-family: "DV Body"; src: url("/fonts/doravo/DMSans-700.ttf") format("truetype"); font-weight: 700; font-display: swap; }
`;
export function SavannahFonts() { return <style>{FONT_CSS}</style>; }

/* ---------------------------------------------------------------- bead strip */
export function BeadStrip({ height = 11, style, id = "sv" }) {
  const u = height * 1.6;
  const pid = `${id}-beads-${height}`;
  const bead = (i) => {
    const cx = i * u, col = BEADS[i % 3], d = height * 0.18;
    return (
      <g key={i}>
        <path d={`M${cx} ${height / 2} L${cx + u / 2} 0 L${cx + u} ${height / 2} L${cx + u / 2} ${height} Z`} fill={col} />
        <path d={`M${cx + u / 2 - d} ${height / 2} L${cx + u / 2} ${height * 0.32} L${cx + u / 2 + d} ${height / 2} L${cx + u / 2} ${height * 0.68} Z`} fill="#FFFFFF" />
      </g>
    );
  };
  return (
    <svg aria-hidden="true" width="100%" height={height} style={{ display: "block", ...style }}>
      <defs>
        <pattern id={pid} width={u * 3} height={height} patternUnits="userSpaceOnUse">
          <rect width={u * 3} height={height} fill={SAV.ink} />
          {[0, 1, 2].map(bead)}
        </pattern>
      </defs>
      <rect width="100%" height={height} fill={`url(#${pid})`} />
    </svg>
  );
}

/* ---------------------------------------------------------------- crest */
export function Crest({ size = 64, initials = "D", logoSrc = null }) {
  if (logoSrc) {
    return <img src={logoSrc} alt="" crossOrigin="anonymous" style={{ width: size, height: size, objectFit: "contain", display: "block" }} onError={(e) => { e.currentTarget.style.display = "none"; }} />;
  }
  const w = size * 0.84, h = size;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ display: "block" }}>
      <path d={`M0 0 H${w} V${h * 0.55} C${w} ${h * 0.82} ${w / 2 + w * 0.12} ${h * 0.94} ${w / 2} ${h} C${w / 2 - w * 0.12} ${h * 0.94} 0 ${h * 0.82} 0 ${h * 0.55} Z`} fill={SAV.ochre} />
      <path d={`M${w * 0.2} ${h * 0.68} L${w / 2} ${h * 0.78} L${w * 0.8} ${h * 0.68}`} stroke="#fff" strokeWidth={Math.max(1, size * 0.03)} fill="none" />
      <text x={w / 2} y={h * 0.5} textAnchor="middle" fontFamily="'DV Head', 'Space Grotesk', system-ui, sans-serif" fontWeight="700" fontSize={size * 0.3} fill={SAV.green}>{initials}</text>
    </svg>
  );
}

/* ---------------------------------------------------------------- seal */
export function Seal({ size = 84, name = "", line2 = "Official seal", year = String(new Date().getFullYear()), initials = "", logoSrc = null, id = "sv" }) {
  const r = size / 2, c = r;
  const teeth = 72;
  const pts = [];
  for (let i = 0; i <= teeth * 2; i += 1) {
    const a = (i / (teeth * 2)) * Math.PI * 2;
    const rad = i % 2 ? r * 0.99 : r * 0.93;
    pts.push(`${(c + Math.cos(a) * rad).toFixed(2)},${(c + Math.sin(a) * rad).toFixed(2)}`);
  }
  const rim = r * 0.76;
  const petals = [];
  for (let k = 0; k < 22; k += 1) {
    const a = (k / 22) * Math.PI * 2;
    petals.push(<ellipse key={k} cx={c} cy={c} rx={r * 0.5} ry={r * 0.16} transform={`rotate(${(a * 180) / Math.PI} ${c} ${c})`} fill="none" stroke={SAV.green} strokeOpacity="0.4" strokeWidth="0.35" />);
  }
  const topId = `${id}-seal-top`, botId = `${id}-seal-bot`;
  const top = String(name || "").toUpperCase();
  const bottom = `${String(line2).toUpperCase()}${year ? ` · ${year}` : ""}`;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label="Official seal" role="img" style={{ display: "block", transform: "rotate(-8deg)", opacity: 0.9 }}>
      <defs>
        <path id={topId} d={`M ${c - rim} ${c} A ${rim} ${rim} 0 1 1 ${c + rim} ${c}`} />
        <path id={botId} d={`M ${c - rim + r * 0.1} ${c} A ${rim - r * 0.1} ${rim - r * 0.1} 0 0 0 ${c + rim - r * 0.1} ${c}`} />
      </defs>
      <polygon points={pts.join(" ")} fill="rgba(255,255,255,0.55)" stroke={SAV.green} strokeWidth="0.7" />
      <circle cx={c} cy={c} r={r * 0.9} fill="none" stroke={SAV.green} strokeWidth="1.3" />
      <circle cx={c} cy={c} r={r * 0.62} fill="none" stroke={SAV.green} strokeWidth="0.7" />
      <circle cx={c} cy={c} r={r * 0.58} fill="none" stroke={SAV.green} strokeWidth="0.35" />
      {petals}
      <text fontFamily="'DV Body', 'DM Sans', system-ui, sans-serif" fontWeight="700" fontSize={Math.max(5.4, Math.min(8, r * 0.15))} fill={SAV.green} letterSpacing="0.6">
        <textPath href={`#${topId}`} startOffset="50%" textAnchor="middle">{top.length > 34 ? `${top.slice(0, 33)}…` : top}</textPath>
      </text>
      <text fontFamily="'DV Body', 'DM Sans', system-ui, sans-serif" fontWeight="700" fontSize={Math.max(5, r * 0.12)} fill={SAV.green} letterSpacing="0.5">
        <textPath href={`#${botId}`} startOffset="50%" textAnchor="middle" dominantBaseline="hanging">{bottom}</textPath>
      </text>
      {logoSrc
        ? <image href={logoSrc} x={c - r * 0.36} y={c - r * 0.36} width={r * 0.72} height={r * 0.72} preserveAspectRatio="xMidYMid meet" opacity="0.85" />
        : <text x={c} y={c + r * 0.13} textAnchor="middle" fontFamily="'DV Head', 'Space Grotesk', system-ui, sans-serif" fontWeight="700" fontSize={r * 0.36} fill={SAV.green}>{initials}</text>}
    </svg>
  );
}

/* ---------------------------------------------------------------- ladder */
export function Ladder({ steps, on, ratio, width = 150, height = 11 }) {
  const n = Math.max(1, steps);
  const segW = Math.min(12, width / n);
  const gap = Math.min(2.6, segW * 0.22);
  const col = levelColour(ratio);
  return (
    <svg width={n * segW} height={height} aria-hidden="true" style={{ display: "block" }}>
      {Array.from({ length: n }).map((_, k) => (
        <rect key={k} x={k * segW} y={0} width={segW - gap} height={height} rx={2} fill={k < on ? col : SAV.sand} />
      ))}
    </svg>
  );
}

/* faint guilloche waves (decoration + anti-copy texture) */
export function Guilloche({ width, height, lines = 12, waves = 5, color = SAV.green, opacity = 0.09 }) {
  const paths = useMemo(() => {
    const out = [];
    const steps = Math.max(60, Math.round(width / 3));
    for (let k = 0; k < lines; k += 1) {
      const y0 = (height * (k + 0.5)) / lines, amp = (height / lines) * 1.7, ph = (k * Math.PI) / 3.7;
      let d = "";
      for (let s = 0; s <= steps; s += 1) {
        const t = s / steps, px = t * width;
        const py = y0 + amp * Math.sin(t * Math.PI * 2 * waves + ph) + amp * 0.45 * Math.sin(t * Math.PI * 2 * waves * 2.3 - ph);
        d += `${s ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`;
      }
      out.push(d);
    }
    return out;
  }, [width, height, lines, waves]);
  return (
    <svg width={width} height={height} aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {paths.map((d, i) => <path key={i} d={d} fill="none" stroke={color} strokeOpacity={opacity} strokeWidth="0.45" />)}
    </svg>
  );
}

/* Microprint: reads as a plain rule; a scan cannot resolve it. */
export function MicroLine({ text, color = SAV.green }) {
  return (
    <div aria-hidden="true" className="sv-micro" style={{ color }}>
      {Array.from({ length: 10 }).map((_, i) => <span key={i}>{text} · </span>)}
    </div>
  );
}

/* Personalised tiled watermark (school + document number). */
export function Watermark({ text, rows = 14, cols = 3 }) {
  return (
    <div aria-hidden="true" className="sv-wm">
      {Array.from({ length: rows * cols }).map((_, i) => <span key={i}>{text}</span>)}
    </div>
  );
}

/* ---------------------------------------------------------------- shared CSS */
export const SAVANNAH_CSS = `
.sv-sheet { position: relative; width: ${A4W}px; height: ${A4H}px; background: #fff; color: ${SAV.ink}; overflow: hidden; display: flex; flex-direction: column;
  font-family: "DV Body", "DM Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; -webkit-font-smoothing: antialiased; box-sizing: border-box; }
.sv-sheet *, .sv-sheet *::before, .sv-sheet *::after { box-sizing: border-box; }
.sv-sheet, .sv-sheet * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sv-sheet p, .sv-sheet h1, .sv-sheet h2, .sv-sheet h3 { margin: 0; }
.sv-head { font-family: "DV Head", "Space Grotesk", ui-sans-serif, system-ui, sans-serif; }
.sv-lab { font-size: 8.2px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: ${SAV.muted}; }
.sv-body { position: relative; flex: 1; display: flex; min-height: 0; }
.sv-side { position: relative; width: 230px; flex-shrink: 0; background: ${SAV.green}; color: #fff; padding: 30px 22px 18px; display: flex; flex-direction: column; overflow: hidden; }
.sv-side-crest { display: flex; justify-content: center; margin-bottom: 14px; }
.sv-side-school { text-align: center; font-size: 15px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; line-height: 1.3; }
.sv-side-motto { text-align: center; font-size: 10px; color: ${SAV.ochre}; margin-top: 5px; font-style: italic; }
.sv-side-rule { height: 1px; background: rgba(255,255,255,0.16); margin: 16px 0 14px; }
.sv-side .sv-lab { color: ${SAV.greenSoft}; }
.sv-side-name { font-size: 19px; font-weight: 700; line-height: 1.15; margin: 4px 0 10px; letter-spacing: 0.01em; }
.sv-fact { display: flex; justify-content: space-between; gap: 10px; font-size: 10.5px; padding: 3.5px 0; }
.sv-fact span:first-child { color: ${SAV.greenSoft}; }
.sv-fact span:last-child { font-weight: 700; text-align: right; }
.sv-photo { width: 78px; height: 78px; border-radius: 8px; object-fit: cover; border: 2px solid ${SAV.ochre}; display: block; margin: 0 auto 12px; background: ${SAV.green2}; }
.sv-medal { position: relative; width: 132px; height: 132px; margin: 18px auto 6px; border-radius: 50%; background: ${SAV.ochre}; display: flex; flex-direction: column; align-items: center; justify-content: center; color: ${SAV.green}; box-shadow: 0 0 0 4px rgba(217,162,58,0.25); }
.sv-medal::after { content: ""; position: absolute; inset: 9px; border-radius: 50%; border: 1.4px dashed rgba(31,77,58,0.55); }
.sv-medal-g { font-size: 40px; font-weight: 700; line-height: 1; }
.sv-medal-g.is-long { font-size: 24px; }
.sv-medal-m { font-size: 9.5px; font-weight: 700; letter-spacing: 0.1em; margin-top: 6px; }
.sv-result { text-align: center; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; margin: 10px 0 12px; }
.sv-tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.sv-tile { background: ${SAV.green2}; border-radius: 7px; padding: 9px 10px 8px; min-height: 56px; }
.sv-tile-k { font-size: 9px; color: ${SAV.greenSoft}; }
.sv-tile-v { font-size: 22px; font-weight: 700; line-height: 1.15; margin-top: 4px; white-space: nowrap; }
.sv-tile-v small { font-size: 10.5px; font-weight: 500; color: ${SAV.greenSoft}; margin-left: 3px; }
.sv-side-foot { margin-top: auto; padding-top: 14px; border-top: 1px solid rgba(255,255,255,0.16); display: flex; gap: 10px; align-items: flex-start; }
.sv-side-foot > div:last-child { flex: 1; }
.sv-qr { background: #fff; border-radius: 7px; padding: 6px; flex-shrink: 0; width: 82px; height: 82px; display: grid; place-items: center; }
.sv-qr-empty { color: ${SAV.mid}; font-size: 8px; text-align: center; line-height: 1.3; }
.sv-verify-k { font-size: 9px; font-weight: 700; letter-spacing: 0.12em; }
.sv-verify-code { font-size: 11px; font-weight: 500; color: ${SAV.ochre}; margin-top: 7px; letter-spacing: 0.02em; white-space: nowrap; }
.sv-verify-no { font-size: 9.5px; color: ${SAV.greenSoft}; margin-top: 3px; }
.sv-verify-hint { font-size: 8px; color: ${SAV.greenSoft}; margin-top: 5px; line-height: 1.35; }
.sv-main { position: relative; flex: 1; min-width: 0; overflow: hidden; display: flex; flex-direction: column; }
.sv-main-area { position: relative; flex: 1; min-height: 0; overflow: hidden; }
.sv-main-inner { position: relative; padding: 30px 30px 0; transform-origin: top left; }
.sv-title-row { position: relative; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.sv-title { font-size: 34px; font-weight: 700; letter-spacing: -0.01em; line-height: 1.05; color: ${SAV.ink}; }
.sv-sub { font-size: 12.5px; color: ${SAV.terra}; margin-top: 7px; font-weight: 500; }
.sv-docno { text-align: right; font-size: 10.5px; color: ${SAV.mid}; line-height: 1.6; white-space: nowrap; }
.sv-rule { height: 1.6px; background: ${SAV.green}; margin: 13px 0 1px; }
.sv-micro { height: 5px; overflow: hidden; white-space: nowrap; font-size: 3px; line-height: 5px; letter-spacing: 0.05em; opacity: 0.85; }
.sv-chips { display: grid; gap: 9px; margin: 12px 0 14px; }
.sv-chip { background: ${SAV.cream}; border-radius: 7px; padding: 9px 12px 9px; min-width: 0; }
.sv-chip-k { display: flex; align-items: center; gap: 6px; font-size: 9.5px; color: ${SAV.mid}; }
.sv-chip-k i { width: 8px; height: 8px; border-radius: 50%; display: inline-block; flex-shrink: 0; }
.sv-chip-v { font-size: 12.5px; font-weight: 700; margin-top: 5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sv-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.sv-table th { font-size: 8.4px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: ${SAV.muted}; text-align: left; padding: 0 6px 6px; border-bottom: 1px solid ${SAV.line}; }
.sv-table td { padding: 0 6px; vertical-align: middle; }
.sv-table tr.z td { background: ${SAV.cream}; }
.sv-sname { font-size: 12px; font-weight: 700; color: ${SAV.ink}; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sv-scode { font-size: 11px; font-weight: 600; color: ${SAV.mid}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sv-ssub { font-size: 8.6px; color: ${SAV.muted}; margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sv-mark { text-align: right; font-size: 18px; font-weight: 700; }
.sv-mark.is-note { font-size: 11px; color: ${SAV.terra}; letter-spacing: 0.04em; }
.sv-remark { font-size: 9.4px; color: ${SAV.mid}; margin-top: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sv-grade { font-size: 14px; font-weight: 700; }
.sv-totals { border-top: 1.6px solid ${SAV.ink}; padding: 9px 6px 0; font-size: 11px; font-weight: 700; }
.sv-block-wrap { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 18px; margin-top: 12px; }
.sv-block h3 { font-size: 8.4px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: ${SAV.terra}; margin-bottom: 4px; }
.sv-block-item { display: flex; justify-content: space-between; gap: 8px; font-size: 9.6px; padding: 2px 0; border-bottom: 1px dotted ${SAV.line}; }
.sv-block-item b { color: ${SAV.green}; }
.sv-rem { margin-top: 14px; }
.sv-rem-row { display: flex; gap: 16px; align-items: flex-start; margin-top: 12px; position: relative; }
.sv-rem-k { font-size: 8.4px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: ${SAV.terra}; }
.sv-rem-t { font-size: 11px; color: ${SAV.ink}; line-height: 1.45; margin-top: 4px; white-space: pre-wrap; }
.sv-sign { width: 160px; flex-shrink: 0; position: relative; padding-top: 26px; }
.sv-sign-img { position: absolute; left: 6px; bottom: 16px; max-height: 34px; max-width: 120px; object-fit: contain; }
.sv-sign-line { border-top: 0.8px solid ${SAV.muted}; padding-top: 4px; font-size: 9px; color: ${SAV.mid}; line-height: 1.3; }
.sv-seal { position: absolute; left: -96px; top: -22px; pointer-events: none; }
.sv-stamp-img { position: absolute; right: -6px; top: -14px; width: 74px; height: 74px; object-fit: contain; opacity: 0.85; transform: rotate(-6deg); pointer-events: none; }
.sv-foot { position: relative; padding: 6px 30px 8px; background: #fff; z-index: 2; }
.sv-foot-scale { font-size: 8.6px; color: ${SAV.mid}; margin-bottom: 3px; }
.sv-foot-row { display: flex; justify-content: space-between; gap: 12px; font-size: 8.4px; color: ${SAV.muted}; margin-top: 3px; }
.sv-wm { position: absolute; inset: -60px; display: flex; flex-wrap: wrap; align-content: space-around; justify-content: space-around; transform: rotate(-28deg); pointer-events: none; user-select: none; z-index: 0; }
.sv-wm span { font-family: "DV Head", "Space Grotesk", system-ui, sans-serif; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; color: ${SAV.green}; opacity: 0.05; white-space: nowrap; padding: 12px 18px; }
.sv-main-inner > *:not(.sv-wm) { position: relative; z-index: 1; }
.sv-blank { padding: 18px 8px; text-align: center; color: ${SAV.mid}; font-size: 11px; }
`;
export function SavannahStyles() { return <style>{SAVANNAH_CSS}</style>; }

/* ---------------------------------------------------------------- the report form */
/*
  props
    card      the object built for the PDF (StudentReport buildCard / reports.jsx cardFor):
              { title, learner{name, admissionNo, className, details}, exam{name, year}, labels, maxPoints,
                subjects[{name, code, score, note, grade, points, remark, teacher, optional}], summary{…},
                showPositions, positions?, insights, blocks, remarks[{title, name, text}], generalRemark, scale, side }
    school    { schoolName, motto, address, phone, email }
    logoSrc, photoSrc        resolved image URLs (optional)
    issued    { docNo, code, url } after a download (the real registered code), else null
    signers   [{ title, name, signatureSrc, stampSrc }] — shown on the signature lines (optional)
    id        unique per sheet on the page (SVG ids)
*/
export function SavannahCard({ card, school = {}, logoSrc = null, photoSrc = null, issued = null, signers = null, id = "card", innerRef = null }) {
  const c = card || {};
  const subjects = sortByCode(Array.isArray(c.subjects) ? c.subjects : []); // update 22: by code, smallest first
  const hasCodes = subjects.some((s) => String(s.code || "").trim());
  const summary = c.summary || {};
  const labels = { subject: "Subject", grade: "Grade", points: "Points", remark: "Remark", classPosition: "Class position", overallPosition: "Overall position", ...(c.labels || {}) };
  const maxP = Number(c.maxPoints) || 0;
  const schoolName = school.schoolName || "School";
  const initials = initialsOf(schoolName);
  const docNo = issued?.docNo || "";
  const today = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

  // tiles (same order and rules as the PDF)
  const p = c.positions || {};
  const tiles = [];
  if (c.showPositions && has(p.classPosition) && p.classPosition !== "-") tiles.push([labels.classPosition, String(p.classPosition), p.classRankedCount ? `/ ${p.classRankedCount}` : ""]);
  if (c.showPositions && has(p.overallPosition) && p.overallPosition !== "-") tiles.push([labels.overallPosition, String(p.overallPosition), p.overallRankedCount ? `/ ${p.overallRankedCount}` : ""]);
  if (has(summary.totalPoints) && summary.maxPoints) tiles.push([`Total ${String(labels.points).toLowerCase()}`, String(summary.totalPoints), `/ ${summary.maxPoints}`]);
  if (has(summary.totalMarks)) tiles.push(["Total marks", String(floor(summary.totalMarks)), summary.maxMarks ? `/ ${summary.maxMarks}` : ""]);
  if (!tiles.length && has(summary.assessed)) tiles.push(["Assessed", String(summary.assessed), ""]);

  const grade = summary.grade || summary.result || "—";
  const compact = subjects.length > 10;
  const rowH = compact ? Math.max(26, Math.min(34, 520 / Math.max(1, subjects.length))) : 44;
  const insights = (Array.isArray(c.insights) ? c.insights : []).slice(0, 3);
  const chipCols = [SAV.green, SAV.terra, SAV.ochre];

  // remarks + signature lines: the official's own signature image is used when on file
  const remarks = Array.isArray(c.remarks) ? c.remarks : [];
  const signBy = (m, i) => (Array.isArray(signers) ? signers.find((s) => s && s.title && m.title && String(m.title).toLowerCase().startsWith(String(s.title).toLowerCase())) || signers[i - (remarks.length - signers.length)] : null) || null;

  // one-page fit: if the main column runs past the page it is scaled down as a whole (never cut)
  const mainRef = useRef(null);
  const innerColRef = useRef(null);
  const [fit, setFit] = useState(1);
  useLayoutEffect(() => {
    const box = mainRef.current, col = innerColRef.current;
    if (!box || !col) return undefined;
    const measure = () => {
      const avail = box.clientHeight, h = col.offsetHeight; // layout height, unaffected by the transform
      const next = h > avail + 1 ? Math.max(0.6, avail / h) : 1;
      setFit((prev) => (Math.abs(prev - next) > 0.004 ? next : prev));
    };
    const raf = requestAnimationFrame(measure);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro) { ro.observe(col); ro.observe(box); }
    return () => { cancelAnimationFrame(raf); if (ro) ro.disconnect(); };
  }, []);

  const blocks = (Array.isArray(c.blocks) ? c.blocks : []).slice(0, 4).filter((b) => b && Array.isArray(b.items) && b.items.length);

  return (
    <div className="sv-sheet" ref={innerRef} data-no-export>
      <SavannahFonts />
      <SavannahStyles />
      <BeadStrip height={11} id={`${id}-t`} />
      <div className="sv-body">
        {/* ── sidebar ── */}
        <aside className="sv-side">
          <Guilloche width={230} height={240} lines={10} color="#FFFFFF" opacity={0.05} />
          <div className="sv-side-crest"><Crest size={62} initials={initials} logoSrc={logoSrc} /></div>
          <p className="sv-side-school sv-head">{schoolName}</p>
          {school.motto && <p className="sv-side-motto">“{school.motto}”</p>}
          <div className="sv-side-rule" />
          {photoSrc && <img className="sv-photo" src={photoSrc} alt={c.learner?.name ? `${c.learner.name} — photo` : "Learner photo"} crossOrigin="anonymous" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
          <p className="sv-lab">Learner</p>
          <p className="sv-side-name sv-head">{c.learner?.name || "—"}</p>
          {c.learner?.admissionNo && <div className="sv-fact"><span>Admission</span><span>{c.learner.admissionNo}</span></div>}
          {c.learner?.className && <div className="sv-fact"><span>Class</span><span>{c.learner.className}</span></div>}
          {(c.learner?.details || []).map(([k, v]) => <div className="sv-fact" key={k}><span>{k}</span><span>{v}</span></div>)}

          <div className="sv-medal sv-head" aria-label={`Mean grade ${grade}`}>
            <span className={`sv-medal-g${String(grade).length > 2 ? " is-long" : ""}`}>{grade}</span>
            {has(summary.mean) && <span className="sv-medal-m">MEAN {floor(summary.mean)}%</span>}
          </div>
          {summary.result && <p className="sv-result">{summary.result}</p>}

          <div className="sv-tiles">
            {tiles.slice(0, 4).map(([k, v, o]) => (
              <div className="sv-tile" key={k}>
                <p className="sv-tile-k">{k}</p>
                <p className="sv-tile-v sv-head">{v}{o && <small>{o}</small>}</p>
              </div>
            ))}
          </div>
          {(c.side || []).length > 0 && (
            <div style={{ marginTop: 14 }}>
              {c.side.map(([k, v]) => <div className="sv-fact" key={k}><span>{k}</span><span>{v}</span></div>)}
            </div>
          )}

          <div className="sv-side-foot">
            <div className="sv-qr">
              {issued?.url ? <QRCode value={issued.url} size={70} fgColor={SAV.green} /> : <span className="sv-qr-empty">QR code on the downloaded PDF</span>}
            </div>
            <div style={{ minWidth: 0 }}>
              <p className="sv-verify-k">SCAN TO VERIFY</p>
              {issued?.code ? <p className="sv-verify-code sv-head">{issued.code}</p> : <p className="sv-verify-hint" style={{ marginTop: 6 }}>Download the PDF to get the registered verification code.</p>}
              {docNo && <p className="sv-verify-no">{docNo}</p>}
              <p className="sv-verify-hint">Compare the bead border with the online check.</p>
            </div>
          </div>
        </aside>

        {/* ── main column ── */}
        <main className="sv-main">
          <div className="sv-main-area" ref={mainRef}>
          <div className="sv-main-inner" ref={innerColRef} style={{ width: `${100 / fit}%`, transform: fit < 1 ? `scale(${fit})` : undefined }}>
            <Watermark text={`${schoolName.toUpperCase()} · ${docNo || "OFFICIAL COPY"}`} />
            <div className="sv-title-row">
              <div style={{ minWidth: 0 }}>
                <h1 className="sv-title sv-head">{c.title || "Report Form"}</h1>
                <p className="sv-sub">{[c.exam?.name, c.exam?.year].filter(Boolean).join("  ·  ")}</p>
              </div>
              <div className="sv-docno">
                {docNo ? <div style={{ fontWeight: 500, color: SAV.ink }}>{docNo}</div> : null}
                <div>Generated {today}</div>
              </div>
            </div>
            <div className="sv-rule" />
            <MicroLine text={`${schoolName} · ${docNo || "report form"} · ${c.learner?.name || ""} · genuine`} />

            {insights.length > 0 && (
              <div className="sv-chips" style={{ gridTemplateColumns: `repeat(${insights.length}, minmax(0, 1fr))` }}>
                {insights.map(([k, v], i) => (
                  <div className="sv-chip" key={k}>
                    <p className="sv-chip-k"><i style={{ background: chipCols[i % 3] }} />{k}</p>
                    <p className="sv-chip-v sv-head">{v}</p>
                  </div>
                ))}
              </div>
            )}

            <table className="sv-table" style={{ marginTop: insights.length ? 0 : 14 }}>
              <colgroup>
                {hasCodes && <col style={{ width: "8%" }} />}<col style={{ width: hasCodes ? "28%" : "34%" }} /><col style={{ width: "11%" }} /><col /><col style={{ width: "10%" }} />
              </colgroup>
              <thead>
                <tr>
                  {hasCodes && <th>Code</th>}
                  <th>{labels.subject}</th>
                  <th style={{ textAlign: "right" }}>Mark</th>
                  <th>{maxP >= 4 ? `${labels.points} ladder · ${labels.remark}` : `Out of 100 · ${labels.remark}`}</th>
                  <th style={{ textAlign: "center" }}>{labels.grade}</th>
                </tr>
              </thead>
              <tbody>
                {subjects.length === 0 && <tr><td colSpan={hasCodes ? 5 : 4} className="sv-blank">No assessment or examination has been selected for the report card yet.</td></tr>}
                {subjects.map((s, i) => {
                  const scored = has(s.score) && !Number.isNaN(Number(s.score));
                  const ld = ladderOf({ ...s, score: scored ? Number(s.score) : null }, maxP);
                  const sub2 = [s.teacher, s.optional ? "optional" : ""].filter(Boolean).join(" · ");
                  return (
                    <tr key={`${s.name}-${i}`} className={i % 2 === 0 ? "z" : undefined} style={{ height: rowH }}>
                      {hasCodes && <td className="sv-scode sv-head">{s.code || ""}</td>}
                      <td>
                        <p className="sv-sname">{s.name}</p>
                        {!compact && sub2 && <p className="sv-ssub">{sub2}</p>}
                      </td>
                      <td className={`sv-mark sv-head${scored ? "" : " is-note"}`}>{scored ? floor(s.score) : (s.note || "—")}</td>
                      <td>
                        <div style={{ display: "flex", alignItems: compact ? "center" : "flex-start", flexDirection: compact ? "row" : "column", gap: compact ? 8 : 0, minWidth: 0 }}>
                          <Ladder steps={ld.steps} on={ld.on} ratio={ld.ratio} width={compact ? 110 : 150} height={compact ? 9 : 11} />
                          {(s.remark || (!scored && s.note === "AB")) && <p className="sv-remark" style={compact ? { marginTop: 0 } : undefined}>{s.remark || "Absent"}</p>}
                        </div>
                      </td>
                      <td className="sv-grade sv-head" style={{ textAlign: "center", color: scored ? levelText(ld.ratio) : SAV.muted }}>{s.grade || (scored ? "—" : "")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="sv-totals">
              {[
                has(summary.totalMarks) ? `Total ${floor(summary.totalMarks)}${summary.maxMarks ? ` / ${summary.maxMarks}` : ""}` : null,
                has(summary.totalPoints) && summary.maxPoints ? `${summary.totalPoints} / ${summary.maxPoints} ${String(labels.points).toLowerCase()}` : null,
                has(summary.mean) ? `mean ${floor(summary.mean)}%${summary.grade ? ` ${summary.grade}` : ""}` : null,
                summary.result || null,
              ].filter(Boolean).join("  ·  ") || "—"}
            </p>

            {blocks.length > 0 && (
              <div className="sv-block-wrap">
                {blocks.map((b) => (
                  <div className="sv-block" key={b.heading}>
                    <h3>{b.heading}</h3>
                    {b.items.map(([k, v], j) => <div className="sv-block-item" key={`${k}-${j}`}><span>{k}</span><b>{v}</b></div>)}
                  </div>
                ))}
              </div>
            )}

            <div className="sv-rem">
              {c.generalRemark && (
                <div style={{ marginTop: 4 }}>
                  <p className="sv-rem-k">Summary</p>
                  <p className="sv-rem-t">{c.generalRemark}</p>
                </div>
              )}
              {remarks.map((m, i) => {
                const last = i === remarks.length - 1;
                const sg = signBy(m, i);
                return (
                  <div className="sv-rem-row" key={`${m.title}-${i}`}>
                    <div style={{ flex: 1, minWidth: 0, paddingRight: last ? 100 : 0 }}>
                      <p className="sv-rem-k">{m.title || "Remarks"}</p>
                      <p className="sv-rem-t">{m.text || "\u00a0"}</p>
                    </div>
                    <div className="sv-sign">
                      {last && <div className="sv-seal"><Seal size={84} name={schoolName} initials={initials} logoSrc={logoSrc} id={`${id}-seal`} /></div>}
                      {sg?.signatureSrc && <img className="sv-sign-img" src={sg.signatureSrc} alt="" crossOrigin="anonymous" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
                      {sg?.stampSrc && <img className="sv-stamp-img" src={sg.stampSrc} alt="" crossOrigin="anonymous" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
                      <p className="sv-sign-line">{m.name || "Signature / date"}</p>
                    </div>
                  </div>
                );
              })}
              {remarks.length === 0 && <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}><Seal size={84} name={schoolName} initials={initials} logoSrc={logoSrc} id={`${id}-seal`} /></div>}
            </div>
            <div style={{ height: 18 }} />
          </div>
          </div>

          {/* ── footer (under the main column, like the PDF) ── */}
          <div className="sv-foot">
        {c.scale && <p className="sv-foot-scale">{c.scale}</p>}
        <MicroLine text={`${schoolName} · ${docNo || "report form"} · ${c.learner?.name || ""} · genuine`} color={SAV.mid} />
        <div className="sv-foot-row">
          <span>{[school.address, school.phone && `Tel ${school.phone}`, school.email].filter(Boolean).join("  ·  ") || schoolName}</span>
          <span>{docNo ? `${docNo}  ·  Page 1 of 1` : "Page 1 of 1"}</span>
        </div>
          </div>
        </main>
      </div>
      <BeadStrip height={11} id={`${id}-b`} />
    </div>
  );
}

/* Scales an A4 sheet to the space available (phones get a smaller copy, never a sideways scroll of a giant page). */
export function ScaledA4({ scale = 1, height = A4H, children, className = "" }) {
  return (
    <div className={className} style={{ width: A4W * scale, height: height * scale, position: "relative", flexShrink: 0 }}>
      <div style={{ position: "absolute", top: 0, left: 0, transform: `scale(${scale})`, transformOrigin: "top left", boxShadow: "0 1px 2px rgba(16,24,40,0.06), 0 12px 32px rgba(16,24,40,0.12)" }}>
        {children}
      </div>
    </div>
  );
}
