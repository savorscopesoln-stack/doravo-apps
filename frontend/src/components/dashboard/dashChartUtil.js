/* Shared constants and formatters for components/dashboard/DashCharts.jsx (update 34). */
export const TONE = {
  primary: "var(--primary)", success: "var(--success)", warning: "var(--warning)",
  danger: "var(--destructive)", info: "var(--info)", muted: "var(--text-muted)",
};
export const SERIES = ["var(--primary)", "var(--info)", "var(--success)", "var(--warning)", "#7C5CBF", "#2A9D8F", "#E76F51", "#6C757D"];
export const scoreTone = (v) => (v == null ? "muted" : v >= 70 ? "success" : v >= 50 ? "warning" : "danger");
export const BAND_COLOURS = { "0-39": TONE.danger, "40-49": "#E9A23B", "50-59": TONE.warning, "60-69": TONE.info, "70-79": "#2A9D8F", "80-100": TONE.success };

export const ksh = (n) => `KSh ${Math.round(Number(n) || 0).toLocaleString("en-KE")}`;
export const kshShort = (n) => {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)}M`;
  if (Math.abs(v) >= 1e3) return `${(v / 1e3).toFixed(v >= 1e4 ? 0 : 1)}K`;
  return String(Math.round(v));
};
export const shortDay = (iso) => new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString("en-KE", { day: "numeric", month: "short" });
export const weekday = (iso) => new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString("en-KE", { weekday: "short" });
export const monthLabel = (ym) => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-KE", { month: "short" });

export const DASH_CHART_CSS = `
.dch-tip { background: var(--card-elevated, var(--card)); border: 1px solid var(--border); border-radius: 10px; padding: 8px 12px; font-size: 12.5px; box-shadow: var(--shadow); color: var(--text); min-width: 130px; }
.dch-tip-title { font-weight: 600; margin-bottom: 4px; }
.dch-tip-row { display: flex; align-items: center; gap: 7px; color: var(--text-secondary); line-height: 1.6; }
.dch-tip-row i { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.dch-tip-row b { margin-left: auto; color: var(--text); font-variant-numeric: tabular-nums; }
.dch-donut { display: flex; align-items: center; gap: 22px; flex-wrap: wrap; }
.dch-donut-centre { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; text-align: center; }
.dch-donut-centre b { font-size: 22px; font-weight: 650; letter-spacing: -0.03em; color: var(--text); line-height: 1.1; }
.dch-donut-centre span { font-size: 11.5px; color: var(--text-muted); margin-top: 2px; }
.dch-legend { list-style: none; margin: 0; padding: 0; display: grid; gap: 9px; flex: 1; min-width: 170px; }
.dch-legend li { display: flex; align-items: center; gap: 9px; font-size: 13px; }
.dch-legend i { width: 10px; height: 10px; border-radius: 3px; flex-shrink: 0; }
.dch-legend-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-transform: capitalize; color: var(--text); }
.dch-legend b { font-weight: 600; color: var(--text); }
.dch-legend .dc-muted { width: 36px; text-align: right; font-size: 12px; }
.dch-ring { position: relative; flex-shrink: 0; }
.dch-ring-arc { transition: stroke-dashoffset 1s var(--ease, ease); }
.dch-ring-centre { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
.dch-ring-centre b { font-size: 22px; font-weight: 650; letter-spacing: -0.03em; color: var(--text); line-height: 1; }
.dch-ring-centre span { font-size: 11px; color: var(--text-muted); margin-top: 4px; max-width: 80%; }
.dch-delta { display: inline-flex; align-items: center; gap: 3px; font-size: 12px; font-weight: 600; padding: 2px 7px; border-radius: 999px; white-space: nowrap; }
.dch-delta[data-tone='success'] { color: var(--success); background: var(--success-tint); }
.dch-delta[data-tone='danger'] { color: var(--destructive); background: var(--destructive-tint, var(--warning-tint)); }
.dch-delta[data-tone='muted'] { color: var(--text-muted); background: var(--hover); }
.dch-actions { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin-bottom: 20px; }
.dch-action { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-radius: var(--radius); border: 1px solid var(--border); background: var(--card); color: var(--text); text-align: left; font: inherit; cursor: pointer; transition: transform .15s ease, box-shadow .15s ease, border-color .15s ease; box-shadow: var(--shadow-sm); }
.dch-action:hover { transform: translateY(-1px); box-shadow: var(--shadow); border-color: color-mix(in srgb, var(--primary) 35%, var(--border)); }
.dch-action:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.dch-action-icon { width: 38px; height: 38px; border-radius: 11px; display: grid; place-items: center; flex-shrink: 0; background: var(--primary-tint); color: var(--primary); }
.dch-action[data-tone='warning'] .dch-action-icon { background: var(--warning-tint); color: var(--warning); }
.dch-action[data-tone='danger'] .dch-action-icon { background: var(--destructive-tint, var(--warning-tint)); color: var(--destructive); }
.dch-action[data-tone='success'] .dch-action-icon { background: var(--success-tint); color: var(--success); }
.dch-action[data-tone='muted'] .dch-action-icon { background: var(--hover); color: var(--text-muted); }
.dch-action-text { display: flex; flex-direction: column; min-width: 0; }
.dch-action-text b { font-size: 20px; font-weight: 650; letter-spacing: -0.02em; line-height: 1.1; }
.dch-action-text span { font-size: 12.5px; color: var(--text-secondary); }
.dch-action-text small { font-size: 11.5px; color: var(--text-muted); }
.dch-split { display: flex; gap: 20px; align-items: center; flex-wrap: wrap; }
.dch-split > .dch-grow { flex: 1; min-width: 220px; }
.dch-kv { display: grid; gap: 8px; margin: 0; }
.dch-kv div { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; padding-bottom: 8px; border-bottom: 1px dashed var(--border); }
.dch-kv div:last-child { border-bottom: 0; padding-bottom: 0; }
.dch-kv dt { color: var(--text-muted); }
.dch-kv dd { margin: 0; font-weight: 600; color: var(--text); font-variant-numeric: tabular-nums; }
.dch-section-title { font-size: 13px; font-weight: 600; letter-spacing: .02em; color: var(--text-secondary); text-transform: uppercase; margin: 6px 0 12px; display: flex; align-items: center; gap: 8px; }
.dch-feed { list-style: none; margin: 0; padding: 0; display: grid; }
.dch-feed li { display: flex; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--border); align-items: flex-start; }
.dch-feed li:last-child { border-bottom: 0; }
.dch-feed-icon { width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; flex-shrink: 0; background: var(--primary-tint); color: var(--primary); }
.dch-feed-icon[data-kind='payment'] { background: var(--success-tint); color: var(--success); }
.dch-feed-icon[data-kind='leave'] { background: var(--warning-tint); color: var(--warning); }
.dch-feed-icon[data-kind='document'] { background: var(--info-tint, var(--primary-tint)); color: var(--info); }
.dch-feed-title { font-size: 13.5px; font-weight: 500; color: var(--text); }
.dch-feed-sub { font-size: 12.5px; color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dch-feed-time { margin-left: auto; font-size: 11.5px; color: var(--text-muted); white-space: nowrap; padding-left: 8px; }
.dch-feed-btn { all: unset; display: flex; gap: 12px; width: 100%; cursor: pointer; align-items: flex-start; }
.dch-feed-btn:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; border-radius: 8px; }
.dch-people { display: grid; gap: 2px; }
.dch-person { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--border); font-size: 13.5px; }
.dch-person:last-child { border-bottom: 0; }
.dch-person-rank { width: 22px; height: 22px; border-radius: 7px; display: grid; place-items: center; font-size: 11.5px; font-weight: 600; background: var(--hover); color: var(--text-secondary); flex-shrink: 0; }
.dch-person-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text); font-weight: 500; }
.dch-person-sub { font-size: 12px; color: var(--text-muted); }
.dch-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.dch-note { font-size: 12.5px; color: var(--text-muted); margin-top: 10px; }
@media (prefers-reduced-motion: reduce) { .dch-ring-arc { transition: none; } .dch-action { transition: none; } }
`;
