/* CBET unit marks (TVET CDACC) — the same rules as backend/utils/cbetMarks.js, for the live
   preview on the mark sheet and the report card. The server recomputes on save.
     theory    = formative theory x 60% + summative theory x 40%
     practical = formative practical x 60% + summative practical x 40%
     overall   = theory x w% + practical x (100 - w)%
     Competent = theory >= 40 AND practical >= 50 AND overall >= 50 */
import { CBET_CONFIG } from "./institutionProfile";

const r2 = (n) => Math.round(n * 100) / 100;
const num = (v) => (v === null || v === undefined || v === "" ? null : (Number.isFinite(Number(v)) ? Number(v) : null));

export const cleanTheoryWeight = (v) => {
  const n = Number.parseInt(v, 10);
  return Number.isInteger(n) && n >= 0 && n <= 100 ? n : CBET_CONFIG.defaultTheoryWeight;
};

const blend = (f, s, cfg) => (f == null || s == null ? null : r2((f * cfg.formativeWeight + s * cfg.summativeWeight) / (cfg.formativeWeight + cfg.summativeWeight)));

export function computeUnit(row, cfg = CBET_CONFIG) {
  const w = cleanTheoryWeight(row?.theoryWeight);
  const needT = w > 0, needP = w < 100;
  const theory = needT ? blend(num(row.formativeTheory), num(row.summativeTheory), cfg) : null;
  const practical = needP ? blend(num(row.formativePractical), num(row.summativePractical), cfg) : null;
  const complete = (!needT || theory != null) && (!needP || practical != null);
  if (!complete) return { theory, practical, overall: null, complete: false, competent: false, reasons: [], status: "INCOMPLETE" };
  const overall = r2(((needT ? theory : 0) * w + (needP ? practical : 0) * (100 - w)) / 100);
  const reasons = [];
  if (needT && theory < cfg.theoryPass) reasons.push(`theory below ${cfg.theoryPass}`);
  if (needP && practical < cfg.practicalPass) reasons.push(`practical below ${cfg.practicalPass}`);
  if (overall < cfg.overallPass) reasons.push(`overall below ${cfg.overallPass}`);
  return { theory, practical, overall, complete: true, competent: !reasons.length, reasons, status: reasons.length ? "NYC" : "C" };
}

export const floorMark = (n) => (n == null ? "—" : String(Math.floor(Number(n) + 1e-9)));
