/* Fee structure helpers shared by the admin editor, the student panel and the public page. */

export const money = (n) => Number(n || 0).toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
/** Totals computed in the browser (the editor preview has no saved totals yet). */
export function computeTotals(terms = [], items = []) {
  const byTerm = Object.fromEntries(terms.map((t) => [t, 0]));
  const rows = items.map((it) => terms.reduce((a, t) => {
    const v = Number(String((it.amounts || {})[t] ?? "").replace(/,/g, "")) || 0;
    byTerm[t] += v;
    return a + v;
  }, 0));
  return { byTerm, rows, year: rows.reduce((a, b) => a + b, 0) };
}

