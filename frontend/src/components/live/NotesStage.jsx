import React, { useEffect, useRef, useState } from "react";
import { FileText, Download, Loader2 } from "lucide-react";
import Whiteboard from "./Whiteboard";

/* Shows one page of a note (PDF page or image) with the shared annotation layer on top (update 35).
   Everyone renders the page on their own device from the note file (fetched once), so a page change
   costs a few bytes instead of a video frame — this is why notes stay sharp on a slow connection. */
const cache = new Map(); // noteId -> Promise<{ kind, url?, pdf? }>

async function loadNote(api, note) {
  if (cache.has(note.id)) return cache.get(note.id);
  const p = (async () => {
    const r = await api.get(`/live/notes/${note.id}`, { responseType: "arraybuffer" });
    if (note.kind === "pdf") {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      const pdf = await pdfjs.getDocument({ data: new Uint8Array(r.data) }).promise;
      return { kind: "pdf", pdf, pages: pdf.numPages };
    }
    if (note.kind === "image") return { kind: "image", url: URL.createObjectURL(new Blob([r.data], { type: note.mime })), pages: 1 };
    return { kind: "file", pages: 1 };
  })();
  cache.set(note.id, p);
  p.catch(() => cache.delete(note.id));
  return p;
}

export default function NotesStage({ api, note, page = 1, strokes, canDraw, pen, onDraw, onPages, onDownload }) {
  const [loaded, setLoaded] = useState({ id: null, doc: null, error: "" });
  const doc = note && loaded.id === note.id ? loaded.doc : null;
  const error = note && loaded.id === note.id ? loaded.error : "";
  const [box, setBox] = useState({ w: 0, h: 0, ratio: 1.414 });
  const outer = useRef(null);
  const canvas = useRef(null);

  useEffect(() => {
    let alive = true;
    if (!note) return undefined;
    loadNote(api, note).then((d) => { if (alive) { setLoaded({ id: note.id, doc: d, error: "" }); if (onPages) onPages(d.pages || 1); } }).catch(() => { if (alive) setLoaded({ id: note.id, doc: null, error: "Could not open this note." }); });
    return () => { alive = false; };
  }, [api, note]); // eslint-disable-line react-hooks/exhaustive-deps

  // fit the page inside the stage
  useEffect(() => {
    const el = outer.current;
    if (!el) return undefined;
    const fit = () => {
      const W = el.clientWidth - 8, H = el.clientHeight - 8;
      const ratio = box.ratio || 1.414; // height / width
      let w = W, h = W * ratio;
      if (h > H) { h = H; w = H / ratio; }
      setBox((b) => (Math.abs(b.w - w) < 1 && Math.abs(b.h - h) < 1 ? b : { ...b, w: Math.max(50, w), h: Math.max(50, h) }));
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, [box.ratio]);

  // render the PDF page
  useEffect(() => {
    let cancelled = false; let task = null;
    if (!doc || doc.kind !== "pdf" || !canvas.current) return undefined;
    (async () => {
      const pg = await doc.pdf.getPage(Math.min(Math.max(1, page), doc.pages));
      const v1 = pg.getViewport({ scale: 1 });
      const ratio = v1.height / v1.width;
      if (Math.abs(ratio - box.ratio) > 0.001) { setBox((b) => ({ ...b, ratio })); return; }
      if (!box.w || cancelled) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const vp = pg.getViewport({ scale: (box.w / v1.width) * dpr });
      const cv = canvas.current;
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      task = pg.render({ canvasContext: cv.getContext("2d"), viewport: vp });
      try { await task.promise; } catch { /* a newer render replaced this one */ }
    })();
    return () => { cancelled = true; try { if (task) task.cancel(); } catch { /* ignore */ } };
  }, [doc, page, box.w, box.ratio]);

  if (!note) return <div className="lv-empty-stage"><FileText size={36} /><p>Choose a note to present.</p></div>;
  if (error) return <div className="lv-empty-stage"><FileText size={36} /><p>{error}</p></div>;
  if (!doc) return <div className="lv-empty-stage"><Loader2 className="lv-spin" size={30} /><p>Opening {note.name}…</p></div>;
  if (doc.kind === "file") {
    return (
      <div className="lv-empty-stage">
        <FileText size={40} />
        <p><b>{note.name}</b></p>
        <p className="lv-muted">Word, PowerPoint and Excel files cannot be shown live. Save them as PDF to present them page by page.</p>
        {onDownload && <button type="button" className="lv-btn" onClick={onDownload}><Download size={16} /> Download</button>}
      </div>
    );
  }
  return (
    <div ref={outer} className="lv-note-outer">
      <div className="lv-note-page" style={{ width: box.w, height: box.h }}>
        {doc.kind === "pdf"
          ? <canvas ref={canvas} style={{ width: "100%", height: "100%" }} />
          : <img src={doc.url} alt={note.name} draggable={false} onLoad={(e) => { const r = e.currentTarget.naturalHeight / Math.max(1, e.currentTarget.naturalWidth); if (Math.abs(r - box.ratio) > 0.001) setBox((b) => ({ ...b, ratio: r })); }} />}
        <div className="lv-note-ink">
          <Whiteboard strokes={strokes} canDraw={canDraw} color={pen?.color} width={pen?.width} eraser={pen?.eraser} onDraw={onDraw} label={`Notes on ${note.name}, page ${page}`} />
        </div>
      </div>
    </div>
  );
}
