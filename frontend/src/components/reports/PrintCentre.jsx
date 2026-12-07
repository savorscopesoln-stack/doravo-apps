/* =========================================================================
   PRINT CENTRE (update 22) — Academics → Results and reports → Print centre.
   Every printable document for the chosen assessment / examination, for all
   classes or one class:
     Official documents  report cards, result slips, transcripts, merit / results list
     Analysis reports    examination analysis, broadsheet, subject analysis, class
                         analysis, grade distribution, top 5 per subject, most improved,
                         needs support, gender analysis, individual analyses
   Every PDF is drawn by the server with the letterhead, seal, QR code and its
   own verification code, and is listed in Issued documents.
========================================================================= */
import React, { useMemo, useState } from "react";
import {
  Printer, FileText, Trophy, ScrollText, ReceiptText, BarChart3, Table2, BookOpen, School, PieChart, Medal,
  TrendingUp, LifeBuoy, Users, UserRound, Download, ShieldCheck,
} from "lucide-react";
import { Panel, Button } from "../dashboard/DashboardKit";
import { renderDocument } from "../../utils/serverPdf";
import { ANALYSIS_REPORTS } from "../../utils/resultsPrint";

const CSS = `
.pc { display: grid; gap: 20px; }
.pc-scope { display: flex; gap: 12px; align-items: flex-end; flex-wrap: wrap; justify-content: space-between; padding: 14px 18px; border: 1px solid var(--border); border-radius: var(--radius, 14px); background: linear-gradient(135deg, color-mix(in srgb, #D9A23A 10%, var(--card)), var(--card) 60%); }
.pc-scope .dc-field { display: grid; gap: 4px; font-size: 12.5px; min-width: 200px; }
.pc-scope-note { font-size: 13px; color: var(--text-muted); display: flex; align-items: center; gap: 6px; }
.pc-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
.pc-tile { display: grid; grid-template-rows: auto 1fr auto; gap: 8px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--card); transition: border-color .15s ease, box-shadow .15s ease; }
.pc-tile:hover { border-color: color-mix(in srgb, #1F4D3A 45%, var(--border)); box-shadow: 0 4px 16px rgba(0,0,0,.05); }
.pc-tile-h { display: flex; align-items: center; gap: 10px; }
.pc-ico { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; flex: none; }
.pc-ico.official { background: color-mix(in srgb, #1F4D3A 12%, transparent); color: #1F4D3A; }
.pc-ico.analysis { background: color-mix(in srgb, #D9A23A 18%, transparent); color: #7A5413; }
.pc-tile-t { font-size: 14px; font-weight: 700; color: var(--text); }
.pc-tile-d { font-size: 12.5px; line-height: 1.5; color: var(--text-muted); margin: 0; }
.pc-tile-f { display: flex; gap: 8px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
.pc-tile-f .dc-btn { justify-content: center; }
.pc-hint { font-size: 11.5px; color: var(--text-muted); }
`;

const ICONS = { analysis: BarChart3, broadsheet: Table2, subjects: BookOpen, classes: School, grades: PieChart, top: Medal, improved: TrendingUp, support: LifeBuoy, gender: Users, individual: UserRound };

export default function PrintCentre({
  rows, printClass, setPrintClass, classOptions, classLabel, ctxBase, prev, historyLoading, busy, setBusy, notify,
  meritTitle, onMerit, onSlips, onTranscripts, onCards, onViewCards,
}) {
  const [last, setLast] = useState("");
  const scoped = useMemo(() => (printClass === "ALL" ? rows : rows.filter((r) => r.student?.studentClass === printClass)), [rows, printClass]);
  const n = scoped.length;
  const scope = classLabel(printClass);

  const run = async (rep) => {
    if (!n) { notify("There are no results for this selection.", "error"); return; }
    if (rep.needsPrev && !prev) { notify("This report needs an earlier result for the same learners.", "error"); return; }
    if (rep.key === "individual" && n > 140) { notify("Choose a class first: one PDF can hold about 140 individual analyses.", "error"); return; }
    setBusy(`A-${rep.key}`);
    try {
      const spec = rep.build({ ...ctxBase, rows: scoped, allRows: rows, scope });
      const out = await renderDocument(spec);
      if (out.ok) { setLast(rep.title); notify(`${rep.title} saved as PDF, with its own verification code.`); }
      else notify(out.message, "error");
    } catch (e) {
      notify(e?.message || "The report could not be created.", "error");
    } finally { setBusy(""); }
  };

  const official = [
    { key: "cards", title: "Report cards", desc: "The official report card for every learner, one per page, each with its own verification code.", Icon: FileText, action: onCards, busyKey: "REPORTS", primary: true, extra: onViewCards ? <Button size="sm" variant="ghost" onClick={onViewCards}>View on screen</Button> : null },
    { key: "slips", title: "Result slips", desc: "Compact slips, several to a page, for handing out or sending home.", Icon: ReceiptText, action: onSlips, busyKey: "SLIPS" },
    { key: "transcripts", title: "Transcripts", desc: "A transcript of this result for every learner.", Icon: ScrollText, action: onTranscripts, busyKey: "TRANSCRIPTS" },
    { key: "merit", title: meritTitle, desc: "Every learner with each subject (by code), total, mean, grade and result, with the top three.", Icon: Trophy, action: onMerit, busyKey: "MERIT", allClasses: true },
  ];

  return (
    <div className="pc">
      <style>{CSS}</style>
      <div className="pc-scope">
        <label className="dc-field"><span>Print for</span>
          <select className="dc-select" value={printClass} onChange={(e) => setPrintClass(e.target.value)} aria-label="Print for">
            {classOptions.map((c) => <option key={c} value={c}>{classLabel(c)}</option>)}
          </select>
        </label>
        <div className="pc-scope-note"><Printer size={15} />{n} {String(ctxBase.terms?.learners || "learners").toLowerCase()} · {ctxBase.title}{prev ? ` · compared with ${prev.label}` : historyLoading ? " · reading earlier results…" : ""}</div>
        <div className="pc-scope-note"><ShieldCheck size={15} />Each PDF is registered in Issued documents{last ? ` · last: ${last}` : ""}</div>
      </div>

      <Panel title="Official documents" Icon={ShieldCheck} desc="The documents that go to learners and parents.">
        <div className="pc-grid">
          {official.map((d) => (
            <div key={d.key} className="pc-tile">
              <div className="pc-tile-h"><span className="pc-ico official"><d.Icon size={17} /></span><span className="pc-tile-t">{d.title}</span></div>
              <p className="pc-tile-d">{d.desc}{d.allClasses && printClass !== "ALL" ? " (always all classes)" : ""}</p>
              <div className="pc-tile-f">
                <Button size="sm" variant={d.primary ? "primary" : "secondary"} Icon={Download} onClick={d.action} loading={busy === d.busyKey} disabled={!n || !!busy}>Download PDF</Button>
                {d.extra}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Analysis reports" Icon={BarChart3} desc={`For staff meetings, heads of department and the board. ${scope}.`}>
        <div className="pc-grid">
          {ANALYSIS_REPORTS.map((rep) => {
            const Icon = ICONS[rep.key] || FileText;
            const blocked = rep.needsPrev && !prev;
            return (
              <div key={rep.key} className="pc-tile">
                <div className="pc-tile-h"><span className="pc-ico analysis"><Icon size={17} /></span><span className="pc-tile-t">{rep.title}</span></div>
                <p className="pc-tile-d">{rep.desc}</p>
                <div className="pc-tile-f">
                  <Button size="sm" Icon={Download} onClick={() => run(rep)} loading={busy === `A-${rep.key}`} disabled={!n || !!busy || blocked}>Download PDF</Button>
                  {blocked && <span className="pc-hint">{historyLoading ? "Reading earlier results…" : "Needs an earlier result"}</span>}
                  {rep.key === "individual" && n > 140 && <span className="pc-hint">Choose a class</span>}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}
