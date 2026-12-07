import React, { useEffect, useState } from "react";
import { begin } from "../utils/navProgress";

/* =========================================================================
   <PageFallback delay /> — shown while a page's code chunk is still arriving.

   Appears only after a short delay, so a chunk that was already prefetched
   (the normal case) never causes a flash.

   Was: the word "Loading…" at 70 % opacity in the top-left corner.
   Now: a quiet page skeleton in the dashboard's shapes (header line, metric
   row, a panel) with a small spinner and label, so the switch to the real
   page feels like the same screen filling in. Self-contained CSS with
   fallbacks: it can render before the dashboard kit's styles have loaded.

   Props (unchanged): delay (ms, default 150).
========================================================================= */

const CSS = `
.pf { font-family: Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; padding: 28px 32px; color: var(--text-muted, #64748b); animation: pfIn .25s ease both; }
@media (max-width: 960px) { .pf { padding: 20px 16px; } }
.pf-status { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 500; margin-bottom: 20px; }
.pf-spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--border, #e2e8f0); border-top-color: var(--primary, #8B1E2D); animation: pfSpin .7s linear infinite; }
.pf-skel { border-radius: 6px; background: linear-gradient(90deg, var(--hover, #f1f5f9) 25%, var(--border, #e2e8f0) 37%, var(--hover, #f1f5f9) 63%); background-size: 400% 100%; animation: pfShimmer 1.4s ease infinite; }
.pf-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 22px 0; }
@media (max-width: 720px) { .pf-row { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.pf-card { height: 84px; border-radius: var(--radius, 12px); border: 1px solid var(--border, #e2e8f0); background: var(--card, #fff); padding: 16px; }
.pf-panel { height: 240px; border-radius: var(--radius, 12px); border: 1px solid var(--border, #e2e8f0); background: var(--card, #fff); padding: 18px; }
@keyframes pfSpin { to { transform: rotate(360deg); } }
@keyframes pfShimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes pfIn { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .pf-spin, .pf-skel, .pf { animation: none; } }
`;

export default function PageFallback({ delay = 150 }) {
  const [show, setShow] = useState(false);
  useEffect(() => begin(), []); // keeps the top bar running while the page's code arrives (update 28)
  useEffect(() => {
    const t = setTimeout(() => setShow(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  if (!show) return null;
  return (
    <div className="pf" role="status" aria-live="polite">
      <style>{CSS}</style>
      <div className="pf-status"><span className="pf-spin" aria-hidden="true" />Loading page…</div>
      <div aria-hidden="true">
        <div className="pf-skel" style={{ width: 220, maxWidth: "60%", height: 22 }} />
        <div className="pf-skel" style={{ width: 340, maxWidth: "80%", height: 12, marginTop: 10 }} />
        <div className="pf-row">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="pf-card">
              <div className="pf-skel" style={{ width: "50%", height: 10 }} />
              <div className="pf-skel" style={{ width: "35%", height: 22, marginTop: 14 }} />
            </div>
          ))}
        </div>
        <div className="pf-panel">
          <div className="pf-skel" style={{ width: 160, height: 14 }} />
          {[92, 78, 85, 64].map((w, i) => (
            <div key={i} className="pf-skel" style={{ width: `${w}%`, height: 12, marginTop: i ? 14 : 22 }} />
          ))}
        </div>
      </div>
    </div>
  );
}
