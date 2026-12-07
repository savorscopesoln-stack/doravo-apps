/* A fee structure drawn as a document: facts, vote heads x terms with totals, due dates, how to pay and
   notes. Used by Fees ▸ Fee structure (preview), the student Fees page and the public link page (/f/...).
   Printable document, so it carries data-no-export (no table toolbar, UI_RULES §4). */
import React from "react";
import { money, computeTotals } from "../../utils/feeStructure";

const CSS = `
.fsx { display: grid; gap: 16px; color: var(--text); }
.fsx-facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); gap: 12px 20px; padding: 14px 16px; border: 1px solid var(--border); border-radius: var(--radius-sm); }
.fsx-fact span { display: block; font-size: 11.5px; font-weight: 500; color: var(--text-muted); text-transform: uppercase; letter-spacing: .04em; margin-bottom: 3px; }
.fsx-fact b { font-size: 14px; font-weight: 600; }
.fsx-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: var(--radius-sm); }
.fsx-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
.fsx-table th { text-align: left; font-size: 12px; font-weight: 600; color: var(--text-secondary); text-transform: uppercase; letter-spacing: .04em; padding: 10px 12px; background: var(--hover); border-bottom: 1px solid var(--border); white-space: nowrap; }
.fsx-table td { padding: 9px 12px; border-bottom: 1px solid var(--border); }
.fsx-table tbody tr:nth-child(even) td { background: color-mix(in srgb, var(--hover) 45%, transparent); }
.fsx-table .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.fsx-table .z { color: var(--text-muted); }
.fsx-table tfoot td { font-weight: 700; background: var(--hover); border-top: 1px solid var(--border-strong); }
.fsx-table tfoot tr.due td { font-weight: 400; background: transparent; color: var(--text-secondary); border-top: 0; }
.fsx-table tfoot .grand { color: var(--primary); }
.fsx-sec { font-size: 12.5px; font-weight: 600; color: var(--text-secondary); text-transform: uppercase; letter-spacing: .05em; margin: 0 0 8px; }
.fsx-pay { display: grid; gap: 6px; }
.fsx-pay-row { display: grid; grid-template-columns: minmax(120px, 180px) minmax(0, 1fr); gap: 4px 14px; font-size: 13.5px; padding: 8px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); }
.fsx-pay-row b { font-weight: 600; }
.fsx-pay-row code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; background: var(--hover); padding: 1px 6px; border-radius: 5px; }
@media (max-width: 560px) { .fsx-pay-row { grid-template-columns: minmax(0, 1fr); } }
.fsx-notes { font-size: 13.5px; line-height: 1.6; white-space: pre-wrap; color: var(--text-secondary); }
.fsx-hint { font-size: 12.5px; color: var(--text-muted); margin-top: 6px; }
@media (max-width: 560px) {
  .fsx-facts { grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 12px; }
  .fsx-table { font-size: 12.5px; }
  .fsx-table th { font-size: 10.5px; letter-spacing: .02em; padding: 8px 6px; }
  .fsx-table td { padding: 8px 6px; }
  .fsx-table th:first-child, .fsx-table td:first-child { padding-left: 10px; }
  .fsx-table th:last-child, .fsx-table td:last-child { padding-right: 10px; }
}
`;

const dateText = (d) => {
  if (!d) return "";
  const x = new Date(`${String(d).slice(0, 10)}T00:00:00`);
  return Number.isNaN(x.getTime()) ? String(d) : x.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
const RESIDENCE = { all: "All students", boarder: "Boarders only", day: "Day scholars only" };

const fill = (format, admNo) => String(format || "").split("{admNo}").join(admNo);

function payRows(channels, admNo) {
  const adm = admNo || "admission no.";
  const out = [];
  for (const c of channels || []) {
    if (c.kind === "mpesa") {
      if (c.till) out.push([c.name || "M-Pesa", <>Buy Goods till <code>{c.till}</code></>]);
      else if (c.paybill) out.push([c.name || "M-Pesa", <>Paybill <code>{c.paybill}</code> · Account <code>{fill(c.accountFormat || "{admNo}", adm)}</code></>]);
      else if (c.stk) out.push([c.name || "M-Pesa", "Pay from the student portal (Fees, Pay now)."]);
    } else if (c.kind === "bank") {
      const fmt = c.accountFormat || "{account}";
      const acc = fmt.split("{account}").join(c.accountNumber).split("{admNo}").join(adm);
      out.push([c.name, <>A/C <code>{c.accountNumber}</code>{c.accountName ? `, ${c.accountName}` : ""}{c.branch ? `, ${c.branch} branch` : ""} · {fmt.includes("{admNo}") ? <>Account <code>{acc}</code></> : <>Reference <code>{adm}</code></>}</>]);
      if (c.paybill) out.push([`${c.name} via M-Pesa`, <>Paybill <code>{c.paybill}</code> · Account <code>{acc}</code></>]);
    } else if (c.kind === "card") {
      out.push(["Card", "Visa or Mastercard from the student portal (Fees, Pay now)."]);
    }
  }
  return out;
}

export default function FeeStructureSheet({ structure: s, channels, admissionNo, showFacts = true }) {
  if (!s) return null;
  const terms = s.terms || [];
  const items = s.items || [];
  const totals = s.totals && s.totals.rows && s.totals.rows.length === items.length ? s.totals : computeTotals(terms, items);
  const due = s.due_dates || {};
  const pay = channels ? payRows(channels, admissionNo) : [];
  return (
    <div className="fsx" data-no-export>
      <style>{CSS}</style>
      {showFacts && (
        <div className="fsx-facts">
          <div className="fsx-fact"><span>Classes</span><b>{(s.classes || []).join(", ") || "—"}</b></div>
          <div className="fsx-fact"><span>Applies to</span><b>{s.residence_label || RESIDENCE[s.residence] || RESIDENCE.all}</b></div>
          <div className="fsx-fact"><span>Academic year</span><b>{s.academic_year || "—"}</b></div>
          <div className="fsx-fact"><span>Total for the year</span><b>KES {money(totals.year)}</b></div>
        </div>
      )}
      <div className="fsx-wrap">
        <table className="fsx-table" aria-label="Fee structure">
          <thead>
            <tr>
              <th>Vote head</th>
              {terms.map((t) => <th key={t} className="n">{t}</th>)}
              <th className="n">Total</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr><td colSpan={terms.length + 2} className="z">No vote heads yet.</td></tr>
            ) : items.map((it, i) => (
              <tr key={i}>
                <td>{it.vote_head || <span className="z">Unnamed</span>}</td>
                {terms.map((t) => {
                  const v = Number(String((it.amounts || {})[t] ?? "").replace(/,/g, "")) || 0;
                  return <td key={t} className={`n${v ? "" : " z"}`}>{v ? money(v) : "–"}</td>;
                })}
                <td className="n"><b>{money(totals.rows[i])}</b></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Total (KES)</td>
              {terms.map((t) => <td key={t} className="n">{money(totals.byTerm[t])}</td>)}
              <td className="n grand">{money(totals.year)}</td>
            </tr>
            {terms.some((t) => due[t]) && (
              <tr className="due">
                <td>Due by</td>
                {terms.map((t) => <td key={t} className="n">{due[t] ? dateText(due[t]) : "–"}</td>)}
                <td />
              </tr>
            )}
          </tfoot>
        </table>
      </div>
      {pay.length > 0 && (
        <div>
          <p className="fsx-sec">How to pay</p>
          <div className="fsx-pay">
            {pay.map(([name, detail], i) => <div className="fsx-pay-row" key={i}><b>{name}</b><span>{detail}</span></div>)}
          </div>
          <div className="fsx-hint">Use the student's admission number as the account or reference so the payment is matched automatically.</div>
        </div>
      )}
      {s.notes ? (
        <div>
          <p className="fsx-sec">Notes</p>
          <div className="fsx-notes">{s.notes}</div>
        </div>
      ) : null}
    </div>
  );
}
