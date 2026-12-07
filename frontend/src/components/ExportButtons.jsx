import React, { useEffect, useRef, useState } from "react";
import { FileText, FileSpreadsheet, Loader2 } from "lucide-react";
import { downloadCsv, downloadPdf, objectsToTable } from "../utils/tableExport";

/* =========================================================================
   <ExportButtons /> — the standard "PDF | CSV" pair for any admin table or log.
   Both files carry the school letterhead (see utils/tableExport.js).

   Give it the data one of three ways:
     <ExportButtons title="Fee payments" head={["Student","Amount"]} rows={[["A", 100]]} />
     <ExportButtons title="Users" data={users} columns={[{label:"Name", value:u=>u.name}]} />
     <ExportButtons title="Activity log" getData={async () => ({ head, body })} />   // fetch ALL rows, not just this page

   Mark a table you export yourself with data-no-export so the automatic exporter
   (components/AutoTableExport.jsx) does not add a second toolbar to it.

   Looks like the dashboard's small secondary buttons on any page (its own styles,
   so it also works on screens that do not load the dashboard kit).
========================================================================= */

const CSS = `
.xb { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.xb-btn { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 8px;
  border: 1px solid var(--border, #E2E5EA); background: var(--card, #fff); color: var(--text, #0B0F19);
  font-family: inherit; font-size: 12.5px; font-weight: 500; line-height: 1; cursor: pointer; white-space: nowrap;
  box-shadow: 0 1px 2px rgba(16,24,40,.04); transition: background-color .15s ease, border-color .15s ease; }
.xb-btn.is-lg { height: 36px; padding: 0 14px; font-size: 13px; }
.xb-btn svg { color: var(--text-muted, #64748B); flex-shrink: 0; }
.xb-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--card, #fff) 94%, var(--text, #0B0F19)); border-color: var(--border-strong, #CBD2DB); }
.xb-btn:focus-visible { outline: 2px solid var(--primary, #8B1E2D); outline-offset: 2px; }
.xb-btn:disabled { opacity: .5; cursor: not-allowed; }
.xb-msg { font-size: 12px; color: var(--destructive, #B42318); }
.xb-spin { animation: xbSpin 1s linear infinite; }
@keyframes xbSpin { to { transform: rotate(360deg); } }
`;

export default function ExportButtons({
  title, subtitle, filename, head, rows, data, columns, getData, orientation, disabled, style, compact = true,
}) {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  useEffect(() => { if (!err) return undefined; const t = setTimeout(() => setErr(""), 4000); return () => clearTimeout(t); }, [err]);

  const resolve = async () => {
    if (getData) return await getData();
    if (data) return objectsToTable(data, columns);
    return { head: head || [], body: rows || [] };
  };

  const run = async (kind) => {
    if (busy) return;
    setBusy(kind); setErr("");
    try {
      const { head: h, body } = await resolve();
      if (!body || !body.length) { if (alive.current) setErr("Nothing to export"); return; }
      const spec = { title, subtitle, head: h, body, filename, orientation };
      if (kind === "pdf") await downloadPdf(spec); else await downloadCsv(spec);
    } catch (e) {
      console.error("Export failed:", e);
      if (alive.current) setErr("Export failed");
    } finally { if (alive.current) setBusy(""); }
  };

  const cls = `xb-btn${compact ? "" : " is-lg"}`;
  const label = title ? `“${title}”` : "this table";
  return (
    <span data-export-toolbar className="xb" style={style}>
      <style>{CSS}</style>
      <button type="button" className={cls} disabled={disabled || !!busy} onClick={() => run("pdf")}
        title="Download as PDF with the school letterhead" aria-label={`Download ${label} as PDF`}>
        {busy === "pdf" ? <Loader2 size={14} className="xb-spin" /> : <FileText size={14} />} {busy === "pdf" ? "Preparing…" : "PDF"}
      </button>
      <button type="button" className={cls} disabled={disabled || !!busy} onClick={() => run("csv")}
        title="Download as CSV with the school letterhead" aria-label={`Download ${label} as CSV`}>
        {busy === "csv" ? <Loader2 size={14} className="xb-spin" /> : <FileSpreadsheet size={14} />} {busy === "csv" ? "Preparing…" : "CSV"}
      </button>
      {err && <span role="status" className="xb-msg">{err}</span>}
    </span>
  );
}
