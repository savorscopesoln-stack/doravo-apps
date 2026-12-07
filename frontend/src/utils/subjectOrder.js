// Subjects are always listed by subject code, lowest to highest
// ("9811" < "9812" < "9822E" < "9824A"; numbers compare as numbers).
// Subjects without a code go last, alphabetically by name.
export function compareSubjectsByCode(a, b) {
  const ca = String(a?.code ?? a?.subjectCode ?? "").trim();
  const cb = String(b?.code ?? b?.subjectCode ?? "").trim();
  if (ca && !cb) return -1;
  if (!ca && cb) return 1;
  if (ca && cb) {
    const c = ca.localeCompare(cb, undefined, { numeric: true, sensitivity: "base" });
    if (c !== 0) return c;
  }
  return String(a?.name ?? a?.subject ?? a?.subjectName ?? "").localeCompare(
    String(b?.name ?? b?.subject ?? b?.subjectName ?? ""), undefined, { numeric: true, sensitivity: "base" });
}
export const sortSubjectsByCode = (list) => [...(list || [])].sort(compareSubjectsByCode);

/* Update 22: the same rule for lists whose fields have other names. Stable: the original order breaks
   a tie. `code` / `name` read the fields (defaults: code|subjectCode / name|subject|subjectName).
   Mirrors backend/utils/subjectOrder.js. */
const clean = (c) => String(c == null ? "" : c).trim();
export function compareSubjectCodes(a, b) {
  const x = clean(a), y = clean(b);
  if (x && !y) return -1;
  if (!x && y) return 1;
  if (!x && !y) return 0;
  return x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" });
}
export function sortByCode(list, { code = (s) => s?.code ?? s?.subjectCode, name = (s) => s?.name ?? s?.subject ?? s?.subjectName } = {}) {
  return (Array.isArray(list) ? list : [])
    .map((s, i) => ({ s, i }))
    .sort((a, b) => compareSubjectCodes(code(a.s), code(b.s))
      || String(name(a.s) || "").localeCompare(String(name(b.s) || ""), undefined, { numeric: true, sensitivity: "base" })
      || a.i - b.i)
    .map((x) => x.s);
}
