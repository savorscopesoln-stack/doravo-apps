/* Professional documents (update 27): pure helpers shared by the teacher and office screens. */

export const STATUS_TONE = { draft: undefined, submitted: "warning", returned: "danger", approved: "success", missing: "danger" };
export const STATUS_LABEL = { draft: "Draft", submitted: "Submitted", returned: "Returned", approved: "Approved", missing: "Not started" };

/* "Scheme of Work" -> "Schemes of Work", "Record of Work Covered" -> "Records of Work Covered", "Unit Planner" -> "Unit Planners". */
export const plural = (t) => { const s = String(t || ""); return / of /i.test(s) ? s.replace(/^(\S+)/, "$1s") : `${s}s`; };

export const listToText = (v) => (Array.isArray(v) ? v.join("\n") : v == null ? "" : String(v));
export const textToList = (s) => String(s || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);

/* The school-design outline format (Curriculum library -> Add / Copy and edit):
     ## Strand name
     - Sub strand name (6)          6 = lessons
       * specific learning outcome
       + learning experience
       ? key inquiry question
   Returns { strands, errors }. */
export function parseOutline(text) {
  const strands = [];
  const errors = [];
  let strand = null;
  let sub = null;
  String(text || "").split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    if (line.startsWith("##")) {
      strand = { no: `${strands.length + 1}.0`, name: line.replace(/^#+\s*/, ""), subs: [] };
      strands.push(strand);
      sub = null;
      return;
    }
    if (line.startsWith("- ")) {
      if (!strand) { strand = { no: "1.0", name: "Strand 1", subs: [] }; strands.push(strand); }
      const m = line.slice(2).match(/^(.*?)\s*\((\d{1,2})\)\s*$/);
      sub = { no: `${strands.length}.${strand.subs.length + 1}`, name: (m ? m[1] : line.slice(2)).trim(), lessons: m ? Number(m[2]) : 2, slo: [], exp: [], kiq: [] };
      strand.subs.push(sub);
      return;
    }
    const key = { "*": "slo", "+": "exp", "?": "kiq" }[line[0]];
    if (key) {
      if (!sub) { errors.push(`Line ${i + 1}: put outcomes, experiences and questions under a sub strand (a line starting with "- ").`); return; }
      sub[key].push(line.slice(1).trim());
      return;
    }
    errors.push(`Line ${i + 1}: start the line with ##, -, *, + or ?`);
  });
  if (!strands.some((s) => s.subs.length)) errors.push("Add at least one sub strand (a line starting with \"- \").");
  return { strands, errors };
}

export function toOutline(design) {
  const out = [];
  for (const s of (design && design.strands) || []) {
    out.push(`## ${s.name}`);
    for (const sb of s.subs || []) {
      out.push(`- ${sb.name} (${sb.lessons || 2})`);
      for (const x of sb.slo || []) out.push(`  * ${x}`);
      for (const x of sb.exp || []) out.push(`  + ${x}`);
      for (const x of sb.kiq || []) out.push(`  ? ${x}`);
    }
  }
  return out.join("\n");
}

/* Lessons the chosen sub-strands need vs the lessons the term has. */
export function capacityNote({ design, chosen, override, weeks, perWeek, breaks }) {
  if (!design) return null;
  let need = 0;
  for (const s of design.strands || []) for (const sb of s.subs || []) if (chosen.has(String(sb.no))) need += Number(override[sb.no] ?? sb.lessons) || 0;
  const have = Math.max(0, (Number(weeks) || 0) - (breaks || []).length) * (Number(perWeek) || 0);
  return { need, have, over: need > have };
}

export const docTitle = (d, kinds) => `${(kinds && kinds[d.kind]) || d.kind} · ${d.subject} · ${d.class_name}`;
export const fmtDate = (d) => {
  if (!d) return "";
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? String(d) : x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};
