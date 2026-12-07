import React, { useCallback, useEffect, useRef } from "react";

/* Shared whiteboard / annotation layer (update 35).
   Strokes are stored with coordinates from 0 to 1, so every screen size draws the same picture.
   `strokes` = [{ id, c, w, e, p: [x0, y0, x1, y1, ...] }] — the parent owns them (and sends them to everyone).
   When `canDraw` is true the pointer draws; points are flushed through onDraw every ~50 ms so others see
   the line appear while it is drawn, not only when the pen lifts. */
export default function Whiteboard({ strokes, canDraw, color = "#111111", width = 3, eraser = false, onDraw, background = "transparent", aspect = null, label }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const drawing = useRef(null); // { id, pts: [], sent: 0 }
  const flushTimer = useRef(null);

  const paint = useCallback(() => {
    const cv = canvasRef.current, wrap = wrapRef.current;
    if (!cv || !wrap) return;
    const dpr = window.devicePixelRatio || 1;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const all = drawing.current ? [...(strokes || []), { ...drawing.current.meta, p: drawing.current.pts }] : (strokes || []);
    for (const s of all) {
      const p = s.p || [];
      if (p.length < 2) continue;
      ctx.save();
      ctx.globalCompositeOperation = s.e ? "destination-out" : "source-over";
      ctx.strokeStyle = s.c || "#111";
      ctx.lineWidth = Math.max(1, (s.w || 3) * (s.e ? 4 : 1) * Math.max(0.6, w / 1000));
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(p[0] * w, p[1] * h);
      if (p.length === 2) ctx.lineTo(p[0] * w + 0.1, p[1] * h + 0.1);
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i] * w, p[i + 1] * h);
      ctx.stroke();
      ctx.restore();
    }
  }, [strokes]);

  useEffect(() => { paint(); }, [paint]);
  useEffect(() => {
    const ro = new ResizeObserver(() => paint());
    if (wrapRef.current) ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [paint]);

  const pos = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    return [Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000];
  };
  const flush = (final) => {
    const d = drawing.current;
    if (!d || !onDraw) return;
    const fresh = d.pts.slice(d.sent);
    if (fresh.length || final) { onDraw({ ...d.meta, p: fresh, from: d.sent, final: !!final }); d.sent = d.pts.length; }
  };
  const down = (e) => {
    if (!canDraw) return;
    e.preventDefault();
    try { canvasRef.current.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    drawing.current = { meta: { id, c: color, w: width, e: !!eraser }, pts: pos(e), sent: 0 };
    flushTimer.current = setInterval(() => flush(false), 50);
    paint();
  };
  const move = (e) => {
    if (!drawing.current) return;
    const [x, y] = pos(e);
    const p = drawing.current.pts;
    if (Math.abs(p[p.length - 2] - x) + Math.abs(p[p.length - 1] - y) < 0.0015) return;
    p.push(x, y);
    paint();
  };
  const up = () => {
    if (!drawing.current) return;
    clearInterval(flushTimer.current);
    flush(true);
    drawing.current = null;
  };
  useEffect(() => () => clearInterval(flushTimer.current), []);

  return (
    <div ref={wrapRef} className="lv-board" aria-label={label || "Whiteboard"}
      style={{ background, aspectRatio: aspect || undefined, cursor: canDraw ? (eraser ? "cell" : "crosshair") : "default", touchAction: canDraw ? "none" : "auto" }}>
      <canvas ref={canvasRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} />
    </div>
  );
}
