/* Fees ▸ Bank statements — import a CSV/Excel statement from ANY Kenyan bank or the M-Pesa
   org portal. Works for banks with no API: credits are read, matched to students by admission
   number, and lines already received through a live channel are skipped (same reference). */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, RotateCcw, Link2, X } from "lucide-react";
import API from "../../api";
import { Panel, Button, Badge, EmptyState } from "../../components/dashboard/DashboardKit";
import StudentPicker from "../../components/fees/StudentPicker";
import { FEES_BASE, kes, fmtDate, errMsg } from "../../utils/studentFees";

const CSS = `
.fi-grid { display: grid; grid-template-columns: 260px minmax(0, 1fr) auto; gap: 10px; align-items: end; }
@media (max-width: 860px) { .fi-grid { grid-template-columns: minmax(0, 1fr); } }
.fi-drop { display: flex; align-items: center; gap: 10px; min-height: 38px; padding: 0 12px; border: 1px dashed var(--border-strong); border-radius: var(--radius-sm); cursor: pointer; font-size: 13.5px; color: var(--text-secondary); background: var(--card); }
.fi-drop:hover, .fi-drop[data-drag='true'] { border-color: var(--primary); color: var(--text); background: var(--primary-tint); }
.fi-drop input { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.fi-sum { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; align-items: center; }
.fi-amt { text-align: right; font-variant-numeric: tabular-nums; }
.fi-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; }
.fi-sub { font-size: 12px; color: var(--text-muted); white-space: normal; width: 300px; }
.fi-row-off td { color: var(--text-muted); }
.fi-cb { accent-color: var(--primary); width: 15px; height: 15px; margin: 0; }
.fi-help { margin: 0; padding-left: 18px; font-size: 13px; color: var(--text-secondary); line-height: 1.65; }
.fi-pick { min-width: 260px; }
.fi-foot { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-top: 14px; }
`;

export default function FeesImport({ notify, go }) {
  const [sources, setSources] = useState([]);
  const [source, setSource] = useState("");
  const [file, setFile] = useState(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const [sel, setSel] = useState({}); // index → { on, student }
  const [picking, setPicking] = useState(null);
  const [result, setResult] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => {
    API.get(`${FEES_BASE}/admin/channels`).then((r) => {
      const banks = r.data?.banks || [];
      const enabled = banks.filter((b) => b.enabled);
      const rest = banks.filter((b) => !b.enabled);
      setSources([{ key: "mpesa", name: "M-Pesa (school paybill / till)" }, ...enabled, ...rest]);
      setSource((s) => s || (enabled[0] ? enabled[0].key : "mpesa"));
    }).catch(() => setSources([{ key: "mpesa", name: "M-Pesa (school paybill / till)" }]));
  }, []);

  async function upload() {
    setError(""); setResult(null);
    if (!source) return setError("Pick the bank or M-Pesa account the statement is from.");
    if (!file) return setError("Choose the statement file (CSV or Excel).");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("source", source);
      fd.append("file", file);
      const r = await API.post(`${FEES_BASE}/admin/statement/preview`, fd);
      setPreview(r.data);
      const s = {};
      (r.data.rows || []).forEach((row, i) => { s[i] = { on: !row.alreadyImported, student: row.student }; });
      setSel(s);
    } catch (e) {
      setError(errMsg(e, "Couldn't read that statement."));
    } finally {
      setBusy(false);
    }
    return undefined;
  }

  const chosen = useMemo(() => (preview ? preview.rows.map((r, i) => ({ r, i, s: sel[i] })).filter((x) => x.s?.on && !x.r.alreadyImported) : []), [preview, sel]);
  const chosenTotal = chosen.reduce((a, x) => a + x.r.amount, 0);
  const chosenUnmatched = chosen.filter((x) => !x.s.student).length;

  async function commit() {
    if (!chosen.length) return;
    setBusy(true);
    try {
      const r = await API.post(`${FEES_BASE}/admin/statement/commit`, {
        source: preview.source,
        rows: chosen.map(({ r: row, s }) => ({ reference: row.reference, amount: row.amount, date: row.date, narration: row.narration, payer: row.payer, accountRef: row.accountRef, student_id: s.student ? s.student.id : null })),
      });
      setResult(r.data);
      setPreview(null); setFile(null); setSel({});
      notify(`Imported ${r.data.imported} payment${r.data.imported === 1 ? "" : "s"}${r.data.unmatched ? `, ${r.data.unmatched} to match` : ""}.`);
    } catch (e) {
      notify(errMsg(e, "Import failed. Nothing was saved twice; you can try again."), "error");
    } finally {
      setBusy(false);
    }
  }

  const onFile = (f) => { if (f) { setFile(f); setPreview(null); setResult(null); setError(""); } };

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <style>{CSS}</style>
      <Panel title="Import a statement" Icon={Upload} desc="For any bank, including those without a live connection. Download the account statement as CSV or Excel from internet banking and upload it here.">
        <div className="fi-grid">
          <label className="dc-field">
            <span className="dc-field-label">Statement from</span>
            <select className="dc-select" value={source} onChange={(e) => { setSource(e.target.value); setPreview(null); }}>
              {sources.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
            </select>
          </label>
          <div className="dc-field">
            <span className="dc-field-label">File</span>
            <label
              className="fi-drop"
              data-drag={String(drag)}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files?.[0]); }}
            >
              <FileSpreadsheet size={16} />
              <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{file ? `${file.name} · ${(file.size / 1024).toFixed(0)} KB` : "Choose or drop a .csv / .xlsx file"}</span>
              <input ref={inputRef} type="file" accept=".csv,.xlsx,.xls,.txt" onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
          </div>
          <Button variant="primary" Icon={Upload} loading={busy && !preview} disabled={busy} onClick={upload}>Read statement</Button>
        </div>
        {error && <div className="dc-field-hint" data-tone="danger" role="alert" style={{ marginTop: 10 }}>{error}</div>}
        {!preview && !result && (
          <ol className="fi-help" style={{ marginTop: 16 }}>
            <li>Only money in (credits) is read; charges and withdrawals are skipped.</li>
            <li>Students are found by the admission number in the account or narration column.</li>
            <li>Lines already received through M-Pesa or a bank's live connection are recognised by their reference and skipped, so overlapping statements are safe.</li>
            <li>Nothing is saved until you review the lines and press Import.</li>
          </ol>
        )}
      </Panel>

      {result && (
        <div className="dc-inline" data-tone="success" style={{ marginTop: 0 }}>
          <CheckCircle2 size={15} />
          <span className="dc-inline-text">Imported {result.imported} payment{result.imported === 1 ? "" : "s"}. {result.unmatched ? `${result.unmatched} went to “To match”. ` : ""}{result.duplicates ? `${result.duplicates} were already recorded.` : ""}</span>
          {result.unmatched > 0 && <Button size="sm" onClick={() => go("payments", { status: "unmatched" })}>Match payments</Button>}
        </div>
      )}

      {preview && (
        <Panel
          title="Review lines"
          Icon={FileSpreadsheet}
          desc={`${preview.filename} · columns found: ${Object.entries(preview.columns || {}).filter(([, v]) => v).map(([k, v]) => `${k} = “${v}”`).join(", ")}`}
          actions={<Button size="sm" variant="ghost" Icon={RotateCcw} onClick={() => { setPreview(null); setFile(null); }}>Start over</Button>}
        >
          <div className="fi-sum">
            <Badge>{preview.summary.lines} credit lines</Badge>
            <Badge tone="success">{preview.summary.matched} matched</Badge>
            <Badge tone="warning">{preview.summary.unmatched} no student found</Badge>
            <Badge tone="info">{preview.summary.alreadyImported} already recorded</Badge>
            {preview.skipped > 0 && <Badge>{preview.skipped} debit / other lines skipped</Badge>}
          </div>
          {preview.rows.length === 0 ? <EmptyState Icon={FileSpreadsheet} title="No money-in lines in this file" /> : (
            <div className="dc-table-wrap" style={{ maxHeight: 560 }}>
              <table className="dc-table" aria-label="Statement lines to import" data-no-export>
                <thead><tr><th aria-label="Include" /><th>Date</th><th>Reference</th><th>Details</th><th className="fi-amt">Amount</th><th>Student</th></tr></thead>
                <tbody>
                  {preview.rows.map((row, i) => {
                    const s = sel[i] || {};
                    const off = row.alreadyImported || !s.on;
                    return (
                      <tr key={`${row.reference}-${i}`} className={off ? "fi-row-off" : undefined}>
                        <td><input className="fi-cb" type="checkbox" aria-label={`Include ${row.reference}`} disabled={row.alreadyImported} checked={!!s.on && !row.alreadyImported} onChange={() => setSel((m) => ({ ...m, [i]: { ...m[i], on: !m[i]?.on } }))} /></td>
                        <td>{fmtDate(row.date)}</td>
                        <td className="fi-mono">{row.reference}</td>
                        <td><div className="fi-sub" style={{ color: "var(--text)" }}>{row.narration || "—"}</div>{(row.payer || row.accountRef) && <div className="fi-sub">{[row.accountRef && `A/C ${row.accountRef}`, row.payer].filter(Boolean).join(" · ")}</div>}</td>
                        <td className="fi-amt">{kes(row.amount)}</td>
                        <td>
                          {row.alreadyImported ? <Badge tone="info">Already recorded</Badge> : picking === i ? (
                            <div className="fi-pick" style={{ display: "flex", gap: 6, alignItems: "flex-start" }}>
                              <div style={{ flex: 1 }}><StudentPicker value={null} autoFocus onChange={(st) => { setSel((m) => ({ ...m, [i]: { ...m[i], on: true, student: st } })); setPicking(null); }} /></div>
                              <Button size="sm" variant="ghost" Icon={X} aria-label="Cancel" onClick={() => setPicking(null)} />
                            </div>
                          ) : s.student ? (
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <div><div style={{ fontWeight: 500 }}>{s.student.name}</div><div className="fi-sub">{s.student.admissionNo}{row.student && row.student.id === s.student.id && row.matchedBy ? ` · by ${row.matchedBy}` : " · picked"}</div></div>
                              <Button size="sm" variant="ghost" onClick={() => setPicking(i)}>Change</Button>
                            </div>
                          ) : (
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <Badge tone="warning">No match</Badge>
                              <Button size="sm" variant="ghost" Icon={Link2} onClick={() => setPicking(i)}>Pick student</Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="fi-foot">
            <Button variant="primary" Icon={CheckCircle2} loading={busy} disabled={busy || chosen.length === 0} onClick={commit}>Import {chosen.length} line{chosen.length === 1 ? "" : "s"} · {kes(chosenTotal)}</Button>
            {chosenUnmatched > 0 && <span className="dc-field-hint"><AlertTriangle size={13} style={{ verticalAlign: "-2px" }} /> {chosenUnmatched} without a student will wait under “To match”.</span>}
          </div>
        </Panel>
      )}
    </div>
  );
}
