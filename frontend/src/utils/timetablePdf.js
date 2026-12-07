import { jsPDF } from "jspdf";
import { pdfText } from "./pdfText";
import { getSchoolInfo } from "./schoolInfo";
import { slotMap, lookups, gridFor, entityList, departmentSubjects, dayMasterModel } from "./timetableView";

/* =========================================================================
   timetablePdf — the printed timetables (design A, "classic grid", modelled
   on aSc Timetables printouts). A4 landscape, one sheet per page.

     Class / teacher / room sheet
       header   school logo + name (left), the class / teacher name large in
                the centre with "CLASS TIMETABLE" under it, a small details
                block (periods a week, colour key, version) on the right
       grid     days down the side, lesson periods across with their times;
                breaks and lunch are narrow grey columns with vertical text.
                Every lesson is a soft-coloured card: the big code in the
                middle, teacher (or subject) bottom-left, room top-right.
                A double lesson is one wide card. Free periods are dashed.
       legend   every colour on the sheet with its full name, who teaches it
                and how many periods a week
     Master timetable (all classes / all teachers / all rooms), update 15
       page 1 (more for long lists): contents — every class (teacher, room)
       with its page number and periods a week, and the colour key of the
       whole school. Then ONE FULL PAGE PER CLASS (teacher, room): the same
       large grid as a single sheet, so nothing is squeezed or cut off.
       (It used to fit every class into one page as tiny cells.)
     Department timetable
       one row per teacher of the department; the week runs across as days x
       lesson periods (few rows, so they fit one page with room to spare).

   Colours (like aSc): each subject, class and teacher has its own colour from
   a 20-colour palette, the same on every sheet. "Automatic" colours a class
   sheet by subject, a teacher sheet by class, a room sheet by subject, the
   class master by subject and the teacher master by class; the admin can pick
   Subject / Teacher / Class instead. Soft tints, dark text of the same hue;
   no bands or one-sided stripes (UI_RULES §1).

   API
     downloadTimetablePdf({ project, placements, sheets: [{ kind, id }], versionName, colourBy, filename })
     downloadMasterPdf({ project, placements, rows: "class"|"teacher"|"room", versionName, colourBy, filename })
       -> contents page(s) + one page per class / teacher / room
     downloadMasterPdf({ project, placements, department: { id, name }, ... }) -> the department sheet
   Pure helpers (sheetModel, masterModel, colourMap, resolveColourBy) are
   exported for the tests.
========================================================================= */

export const COLOUR_BY = [
  { value: "auto", label: "Automatic" },
  { value: "subject", label: "Subject" },
  { value: "teacher", label: "Teacher" },
  { value: "class", label: "Class" },
];

const PALETTE = ["#2563eb", "#16a34a", "#dc2626", "#9333ea", "#ea580c", "#0891b2", "#ca8a04", "#db2777", "#4f46e5", "#65a30d",
  "#0d9488", "#b45309", "#7c3aed", "#e11d48", "#0284c7", "#059669", "#a16207", "#c026d3", "#475569", "#be123c"];

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const tint = (rgb, w) => rgb.map((v) => Math.round(255 - (255 - v) * w));
const shade = (rgb, k) => rgb.map((v) => Math.round(v * k));

/* key "subject:eng" -> { fill, ink }. Index order = the order in the project, so a colour never changes between sheets. */
export function colourMap(project) {
  const out = new Map();
  const add = (kind, list, offset) => (list || []).forEach((x, i) => {
    const n = i * (kind === "class" ? 3 : 1) + offset;
    const base = hex(PALETTE[n % PALETTE.length]);
    const round = Math.floor(i / PALETTE.length) % 2; // a second, deeper set after 20 entries
    out.set(`${kind}:${x.id}`, { fill: tint(base, round ? 0.36 : 0.2), ink: shade(base, round ? 0.42 : 0.55) });
  });
  add("subject", project?.subjects, 0);
  add("class", project?.classes, 1);
  add("teacher", project?.teachers, 0);
  return out;
}

export function resolveColourBy(colourBy, kind) {
  if (colourBy && colourBy !== "auto") return colourBy;
  if (kind === "teacher") return "class";
  return "subject"; // class and room sheets, class and room masters
}

const GREY = { fill: [243, 244, 246], ink: [75, 85, 99] };
const colourKey = (card, by) => (by === "class" ? `class:${card.classIds[0]}` : by === "teacher" ? `teacher:${card.teacherIds[0]}` : `subject:${card.subjectId}`);

const nameOf = (map, id) => (map.get(String(id)) || {}).name || String(id);
const namesOf = (map, ids) => (ids || []).map((i) => nameOf(map, i)).join(", ");
/* Teachers on a card: their code (staff number / initials set on the Teachers tab) when there is one; the legend keeps full names. */
const teacherCodes = (L, ids) => (ids || []).map((i) => (L.teachers.get(String(i)) || {}).code || nameOf(L.teachers, i)).join(", ");
const subShort = (L, card) => { const s = L.subjects.get(String(card.subjectId)) || {}; return s.short || s.name || String(card.subjectId); };
/* A short code for a class in small cells: "Form 1W" -> "F1W", "Grade 7 East" -> "G7E", "PP2" -> "PP2". */
export const classCode = (name) => {
  const words = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return words[0] || "";
  return words.map((w) => (/\d/.test(w) ? w : w[0].toUpperCase())).join("");
};
const initials = (name) => String(name || "").split(/[\s.]+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 3).toUpperCase();

/* What a card says on a sheet of this kind. */
function cardText(L, card, kind) {
  const room = card.roomId ? nameOf(L.rooms, card.roomId) : "";
  const sub = L.subjects.get(String(card.subjectId)) || {};
  const g = String(card.group || "").trim();
  const tl = g && ![sub.name, sub.short].some((x) => String(x || "").toLowerCase() === g.toLowerCase()) ? g : ""; // split class: the group, top-left
  if (kind === "teacher") return { main: namesOf(L.classes, card.classIds), bl: subShort(L, card), tr: room, tl };
  if (kind === "room") return { main: subShort(L, card), bl: namesOf(L.classes, card.classIds), tr: teacherCodes(L, card.teacherIds), tl };
  return { main: subShort(L, card), bl: teacherCodes(L, card.teacherIds), tr: room, tl };
}

/* ---------------------------------------------------------------- sheet model
   { title, periodsPerWeek, colourBy, head: [{label,start,end,kind}],
     rows: [{ day, cells: [{ type: "lesson"|"empty"|"break", span, entries: [{ main, bl, tr, colour, double }] }] }],
     legend: [{ code, name, extra, periods, colour }] }                                                 */
/* The same cards in two periods (a double, or a split double run together)? */
const sameSet = (a, b) => a.length > 0 && a.length === b.length && a.every((x) => b.some((y) => y.card.id === x.card.id));
const canSpan = (here) => here.every((x) => x.part === 0 && x.card.len > 1);

export function sheetModel(project, placements, kind, id, colourBy = "auto") {
  const by = resolveColourBy(colourBy, kind);
  const L = lookups(project);
  const colours = colourMap(project);
  const { slotOfPeriod } = slotMap(project.periods);
  const grid = gridFor(project, placements, kind, id);
  const periods = project.periods || [];
  const ent = entityList(project, kind).find((x) => String(x.id) === String(id));

  const rows = (project.days || []).map((day, di) => {
    const cells = [];
    for (let pi = 0; pi < periods.length; pi++) {
      const p = periods[pi];
      if (p.kind !== "lesson") { cells.push({ type: "break", span: 1, label: p.kind === "lunch" ? "LUNCH" : p.kind === "games" ? "GAMES" : String(p.label || "BREAK").toUpperCase() }); continue; }
      const here = grid[di]?.[slotOfPeriod.get(pi)] || [];
      if (!here.length) { cells.push({ type: "empty", span: 1 }); continue; }
      // one card alone in this period: stretch it over the next periods it also fills (a double = one wide card)
      let span = 1;
      if (canSpan(here)) {
        while (pi + span < periods.length && periods[pi + span].kind === "lesson") {
          const next = grid[di]?.[slotOfPeriod.get(pi + span)] || [];
          if (sameSet(here, next)) span++; else break;
        }
      }
      const entries = here.map(({ card }) => ({ ...cardText(L, card, kind), colour: colours.get(colourKey(card, by)) || GREY, double: span > 1 }));
      cells.push({ type: "lesson", span, entries });
      pi += span - 1;
    }
    return { day, cells };
  });

  // legend + periods a week (a period counts once, even when two groups share it)
  const seen = new Map();
  let periodsPerWeek = 0;
  grid.forEach((day) => day.forEach((cell) => {
    if (cell.length) periodsPerWeek += 1;
    cell.forEach(({ card }) => {
      const key = colourKey(card, by);
      if (!seen.has(key)) seen.set(key, { periods: 0, others: new Set() });
      const s = seen.get(key);
      s.periods += 1;
      const other = by === "subject"
        ? (kind === "class" ? (card.teacherIds || []).map((i) => { const t = L.teachers.get(String(i)) || {}; return t.code ? `${t.name || i} (${t.code})` : nameOf(L.teachers, i); }).join(", ") : namesOf(L.classes, card.classIds))
        : (L.subjects.get(String(card.subjectId)) || {}).name || subShort(L, card);
      if (other) s.others.add(other);
    });
  }));
  const legend = [...seen.entries()].map(([key, s]) => {
    const [k, kid] = key.split(":");
    const c = colours.get(key) || GREY;
    if (k === "subject") { const sub = L.subjects.get(String(kid)) || {}; return { code: sub.short || sub.name || kid, name: sub.name || kid, extra: [...s.others].join(", "), periods: s.periods, colour: c }; }
    if (k === "class") return { code: classCode(nameOf(L.classes, kid)), name: nameOf(L.classes, kid), extra: [...s.others].join(", "), periods: s.periods, colour: c };
    return { code: (L.teachers.get(String(kid)) || {}).code || initials(nameOf(L.teachers, kid)), name: nameOf(L.teachers, kid), extra: [...s.others].join(", "), periods: s.periods, colour: c };
  }).sort((a, b) => String(a.name).localeCompare(String(b.name)));

  return {
    title: ent ? ent.name : "",
    kind,
    colourBy: by,
    periodsPerWeek,
    head: periods.map((p) => ({ label: p.label, start: p.start || "", end: p.end || "", kind: p.kind })),
    rows,
    legend,
  };
}

/* ---------------------------------------------------------------- master model
   { rows: [{ name, cells: [[{ span, entries }] per day] }], days, slotLabels, legend }          */
export function masterModel(project, placements, rowsKind = "class", colourBy = "auto") {
  const by = resolveColourBy(colourBy, rowsKind);
  const L = lookups(project);
  const colours = colourMap(project);
  const { lessonIdx, S } = slotMap(project.periods);
  const ents = entityList(project, rowsKind);
  const used = new Map();
  const rows = ents.map((e) => {
    const grid = gridFor(project, placements, rowsKind, e.id);
    const days = grid.map((day) => {
      const out = [];
      for (let s = 0; s < S; s++) {
        const here = day[s] || [];
        if (!here.length) { out.push({ span: 1, entries: [] }); continue; }
        let span = 1;
        if (canSpan(here)) {
          while (s + span < S && lessonIdx[s + span] === lessonIdx[s + span - 1] + 1) {
            const next = day[s + span] || [];
            if (sameSet(here, next)) span++; else break;
          }
        }
        out.push({
          span,
          entries: here.map(({ card }) => {
            const key = colourKey(card, by);
            used.set(key, true);
            const code = rowsKind === "class" ? subShort(L, card) : rowsKind === "teacher" ? namesOf(L.classes, card.classIds) : subShort(L, card);
            const sub = rowsKind === "class" ? teacherCodes(L, card.teacherIds) : rowsKind === "teacher" ? subShort(L, card) : namesOf(L.classes, card.classIds);
            const short = rowsKind === "teacher" ? card.classIds.map((c) => classCode(nameOf(L.classes, c))).join(",") : code;
            if (card.group && rowsKind === "class" && cardText(L, card, "class").tl) return { code: `${code} ${card.group}`, short: code, sub, colour: colours.get(key) || GREY };
            return { code, short, sub, colour: colours.get(key) || GREY };
          }),
        });
        s += span - 1;
      }
      return out;
    });
    return { name: e.name, days };
  });
  const legend = [...used.keys()].map((key) => {
    const [k, kid] = key.split(":");
    const c = colours.get(key) || GREY;
    if (k === "subject") { const sub = L.subjects.get(String(kid)) || {}; return { code: sub.short || sub.name || kid, name: sub.name || kid, colour: c }; }
    if (k === "class") return { code: classCode(nameOf(L.classes, kid)), name: nameOf(L.classes, kid), colour: c };
    return { code: (L.teachers.get(String(kid)) || {}).code || initials(nameOf(L.teachers, kid)), name: nameOf(L.teachers, kid), colour: c };
  }).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const periodsTotal = (placements || []).reduce((n, p) => n + (Number(p.len) || 1), 0);
  return { rowsKind, colourBy: by, rows, days: project.days || [], slotLabels: lessonIdx.map((pi) => project.periods[pi].label), legend, periodsTotal };
}

/* ======================================================================== drawing */
// Update 19: the Savannah house tones (same as every server document). Subject colours unchanged.
const INK = [28, 25, 23];      // #1C1917
const MUTED = [87, 83, 78];    // #57534E
const FAINT = [168, 162, 158]; // #A8A29E
const LINE = [231, 220, 198];  // #E7DCC6
const SOFT = [241, 231, 211];  // #F1E7D3 sand
const GREEN = [31, 77, 58];    // #1F4D3A
const OCHRE = [217, 162, 58];  // #D9A23A
const M = 28; // page margin (pt)

const stampNow = () => new Date().toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const slug = (s) => String(s || "timetable").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "timetable";
const KIND_LABEL = { class: "Class timetable", teacher: "Teacher timetable", room: "Room timetable" };
const MASTER_LABEL = { class: "All classes", teacher: "All teachers", room: "All rooms" };

function clip(doc, text, width) {
  const s = pdfText(text);
  if (width <= 0) return "";
  if (doc.getTextWidth(s) <= width) return s;
  let t = s;
  while (t.length > 1 && doc.getTextWidth(`${t}…`) > width) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}
/* Largest font size (from max down to min) at which `text` fits `width`. */
function fit(doc, text, width, max, min) {
  for (let s = max; s > min; s -= 0.5) { doc.setFontSize(s); if (doc.getTextWidth(pdfText(text)) <= width) return s; }
  doc.setFontSize(min);
  return min;
}

/* Header shared by every sheet. Returns the y where content can start.
   Update 22: the three blocks are MEASURED, not placed at fixed x — a long school name (next to a logo) used to
   run under the centred title, and a long subtitle / meta line could touch either side. Now the school name
   shrinks, then wraps to two lines; the meta block is as wide as its longest line; the title and subtitle are
   centred in whatever room is left between the two (on the page centre when that is possible) and shrink, then
   clip with "…", to fit it. */
const spacedW = (doc, text, cs) => doc.getTextWidth(text) + cs * Math.max(0, text.length - 1);
function clipSpaced(doc, text, width, cs) {
  let t = pdfText(text);
  if (spacedW(doc, t, cs) <= width) return t;
  while (t.length > 1 && spacedW(doc, `${t}…`, cs) > width) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}
export function headerLayout(doc, school, { title, subtitle, meta, versionName }) {
  const W = doc.internal.pageSize.getWidth();
  const hasLogo = !!school.logoDataUrl;
  const x = hasLogo ? M + 38 : M;
  const second = versionName ? `${versionName} timetable` : "Timetable";
  const LEFT_MAX = 210;
  // school name: 10.5pt down to 8.5pt on one line, else two lines at 8.5pt (the second clipped)
  const nameTxt = pdfText(school.name || second);
  doc.setFont("helvetica", "bold");
  let nameSize = fit(doc, nameTxt, LEFT_MAX, 10.5, 8.5);
  let nameLines = [nameTxt];
  if (doc.getTextWidth(nameTxt) > LEFT_MAX) {
    nameSize = 8.5; doc.setFontSize(nameSize);
    const parts = doc.splitTextToSize(nameTxt, LEFT_MAX);
    nameLines = parts.length > 2 ? [parts[0], clip(doc, parts.slice(1).join(" "), LEFT_MAX)] : parts;
  }
  doc.setFontSize(nameSize);
  let leftW = Math.max(...nameLines.map((l) => doc.getTextWidth(l)));
  doc.setFont("helvetica", "normal"); doc.setFontSize(8);
  const secondLine = school.name ? clip(doc, second, LEFT_MAX) : "";
  if (secondLine) leftW = Math.max(leftW, doc.getTextWidth(secondLine));
  const leftEnd = (hasLogo ? x : M) + Math.min(LEFT_MAX, leftW);
  // meta block on the right: as wide as its longest line (max 190pt), rows closer together when there are more than three
  doc.setFontSize(8);
  const metaLines = (meta || []).map((l) => clip(doc, l, 190));
  const metaW = metaLines.length ? Math.max(...metaLines.map((l) => doc.getTextWidth(l))) : 0;
  const metaStart = W - M - metaW;
  const metaStep = metaLines.length > 3 ? 32 / (metaLines.length - 1) : 11;
  // the centre block: on the page centre if the room allows, else centred in the gap
  const GAP = 14;
  let half = Math.min(W / 2 - (leftEnd + GAP), metaStart - GAP - W / 2);
  let cx = W / 2, tw = 2 * half;
  if (tw < 240) { cx = (leftEnd + metaStart) / 2; tw = Math.max(60, metaStart - leftEnd - 2 * GAP); }
  doc.setFont("helvetica", "bold");
  const titleSize = fit(doc, title, tw, 22, 10);
  const titleTxt = clip(doc, title, tw);
  doc.setFont("helvetica", "normal");
  const subTxtRaw = pdfText(String(subtitle || "").toUpperCase());
  let subSize = 7.5;
  doc.setFontSize(subSize);
  while (subSize > 6 && spacedW(doc, subTxtRaw, 1.2) > tw) { subSize -= 0.5; doc.setFontSize(subSize); }
  const subTxt = clipSpaced(doc, subTxtRaw, tw, 1.2);
  return { W, x, hasLogo, nameLines, nameSize, secondLine, leftEnd, metaLines, metaStart, metaStep, cx, tw, titleSize, titleTxt, subSize, subTxt };
}
function drawHeader(doc, school, opts) {
  const lay = headerLayout(doc, school, opts);
  const { W, x } = lay;
  if (lay.hasLogo) {
    try { doc.addImage(school.logoDataUrl, /^data:image\/jpe?g/i.test(school.logoDataUrl) ? "JPEG" : "PNG", M, 24, 30, 30, "school-logo", "FAST"); } catch { /* skip a logo jsPDF cannot read */ }
  }
  doc.setFont("helvetica", "bold"); doc.setFontSize(lay.nameSize); doc.setTextColor(...GREEN);
  const two = lay.nameLines.length > 1;
  lay.nameLines.forEach((l, i) => doc.text(l, x, (two ? 31 : 36) + i * 9.5));
  if (lay.secondLine) {
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...MUTED);
    doc.text(lay.secondLine, x, two ? 52 : 48);
  }

  doc.setFont("helvetica", "bold"); doc.setTextColor(...INK); doc.setFontSize(lay.titleSize);
  doc.text(lay.titleTxt, lay.cx, 40, { align: "center" });
  if (lay.subTxt) {
    doc.setFont("helvetica", "normal"); doc.setFontSize(lay.subSize); doc.setTextColor(...MUTED);
    doc.text(lay.subTxt, lay.cx, 53, { align: "center", charSpace: 1.2 });
  }

  doc.setFont("helvetica", "normal"); doc.setFontSize(8);
  lay.metaLines.forEach((line, i) => { doc.setTextColor(...(i === 0 ? INK : MUTED)); doc.text(line, W - M, 28 + i * lay.metaStep, { align: "right" }); });

  // house rules: green, then a thin ochre line under it
  doc.setDrawColor(...GREEN); doc.setLineWidth(1.6); doc.line(M, 63, W - M, 63);
  doc.setDrawColor(...OCHRE); doc.setLineWidth(0.6); doc.line(M, 66, W - M, 66);
  return 76;
}

function drawFooters(doc) {
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const n = doc.getNumberOfPages();
  const stamp = pdfText(`Generated ${stampNow()} with Doravo Core`);
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LINE); doc.setLineWidth(0.5); doc.line(M, H - 26, W - M, H - 26);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(...MUTED);
    doc.text(stamp, M, H - 16);
    doc.text(`Page ${i} of ${n}`, W - M, H - 16, { align: "right" });
  }
}

function drawLegend(doc, items, y, { cols = 5, withCount = true } = {}) {
  const W = doc.internal.pageSize.getWidth();
  const colW = (W - 2 * M) / cols;
  items.forEach((it, i) => {
    const cx = M + (i % cols) * colW, cy = y + Math.floor(i / cols) * 15;
    doc.setFillColor(...it.colour.fill); doc.roundedRect(cx, cy, 26, 11, 2.5, 2.5, "F");
    doc.setFont("helvetica", "bold"); doc.setTextColor(...it.colour.ink);
    fit(doc, it.code, 23, 6.2, 4.2);
    doc.text(clip(doc, it.code, 23), cx + 13, cy + 7.6, { align: "center" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.2); doc.setTextColor(55, 65, 81);
    const tail = withCount && it.periods ? `  ${it.periods}/wk` : "";
    const label = [it.name, it.extra].filter(Boolean).join(" · ");
    const txt = clip(doc, label, colW - 34 - (tail ? 24 : 0) - 6);
    doc.text(txt, cx + 31, cy + 7.8);
    if (tail) { const tw = doc.getTextWidth(txt); doc.setFontSize(6.4); doc.setTextColor(...FAINT); doc.text(tail.trim(), cx + 31 + tw + 4, cy + 7.8); }
  });
  return y + Math.ceil(items.length / cols) * 15;
}

/* One lesson card (or one part of a shared period). */
function drawCard(doc, e, x, y, w, h, { parts }) {
  doc.setFillColor(...e.colour.fill); doc.roundedRect(x, y, w, h, 3.5, 3.5, "F");
  doc.setTextColor(...e.colour.ink);
  const small = h < 44;
  // a small part of a shared period: the group goes with the code ("CHEM · A"); the teacher (and room) follow on the same
  // line when they fit at a readable size, so a shared period never loses who teaches it
  let main = small && e.tl ? `${e.main} · ${e.tl}` : e.main;
  let inlined = false;
  if (small && parts > 1 && e.bl) {
    const full = [main, e.bl, e.tr].filter(Boolean).join(" · ");
    const withBl = `${main} · ${e.bl}`;
    doc.setFont("helvetica", "bold");
    if (fit(doc, full, w - 10, Math.min(13, h * 0.42), 6) > 6 || doc.getTextWidth(pdfText(full)) <= w - 10) { main = full; inlined = "all"; }
    else if (fit(doc, withBl, w - 10, Math.min(13, h * 0.42), 6) > 6 || doc.getTextWidth(pdfText(withBl)) <= w - 10) { main = withBl; inlined = "bl"; }
  }
  doc.setFont("helvetica", "bold");
  const maxSize = parts > 1 ? Math.min(13, h * 0.42) : Math.min(18, h * 0.3);
  const size = fit(doc, main, w - 10, maxSize, 6);
  const mainW = doc.getTextWidth(main);
  // corners
  doc.setFont("helvetica", "bold"); doc.setFontSize(small ? 5.6 : 6.6);
  if (e.tl && !small) doc.text(clip(doc, e.tl, e.tr ? w * 0.45 : w - 10), x + 5, y + 9);
  if (e.tr && inlined !== "all" && (!small || parts === 1 || doc.getTextWidth(e.tr) * 2 + mainW + 14 < w)) doc.text(clip(doc, e.tr, e.tl && !small ? w * 0.45 : w - 10), x + w - 5, y + (small ? 7 : 9), { align: "right" });
  if (e.bl && !inlined && (!small || parts === 1)) doc.text(clip(doc, e.bl, e.tr && small ? w * 0.55 : w - 10), x + 5, y + h - (small ? 4 : 5.5));
  // main code
  doc.setFont("helvetica", "bold");
  doc.setFontSize(size);
  const cy = y + h / 2 + size * 0.33 - (e.double && !small ? 3 : 0) - (small && e.bl && !inlined && parts === 1 ? 2 : 0);
  doc.text(clip(doc, main, w - 10), x + w / 2, cy, { align: "center" });
  if (e.double && !small) {
    doc.setFont("helvetica", "normal"); doc.setFontSize(5.8);
    doc.text("DOUBLE", x + w / 2, cy + 9, { align: "center", charSpace: 0.9 });
  }
}

function drawSheet(doc, school, model, versionName) {
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const meta = [`${model.periodsPerWeek} periods a week`, `Colour by ${model.colourBy}`];
  if (versionName) meta.push(`Version: ${versionName}`);
  let y = drawHeader(doc, school, { title: model.title, subtitle: KIND_LABEL[model.kind] || "Timetable", meta, versionName });

  const head = model.head;
  const dayW = 66, breakW = 14, gap = 2.4;
  const lessons = head.filter((p) => p.kind === "lesson").length;
  const breaks = head.length - lessons;
  const gridW = W - 2 * M - dayW - gap * head.length;
  const lessonW = Math.max(18, (gridW - breaks * breakW) / Math.max(1, lessons));
  const colX = [];
  let cx = M + dayW + gap;
  head.forEach((p) => { colX.push(cx); cx += (p.kind === "lesson" ? lessonW : breakW) + gap; });
  const colW = (i) => (head[i].kind === "lesson" ? lessonW : breakW);

  // period header
  head.forEach((p, i) => {
    if (p.kind !== "lesson") return;
    const mid = colX[i] + lessonW / 2;
    doc.setFont("helvetica", "bold"); doc.setTextColor(...INK);
    fit(doc, p.label, lessonW - 4, 11, 6);
    doc.text(clip(doc, p.label, lessonW - 4), mid, y + 10, { align: "center" });
    if (p.start) {
      doc.setFont("helvetica", "normal"); doc.setTextColor(...MUTED);
      fit(doc, `${p.start} – ${p.end}`, lessonW - 4, 6.4, 4.5);
      doc.text(pdfText(`${p.start} – ${p.end}`), mid, y + 19, { align: "center" });
    }
  });
  y += 25;

  // rows fill the space left above the legend
  const legendRows = Math.ceil(model.legend.length / 5);
  const legendH = legendRows * 15 + 10;
  const nDays = Math.max(1, model.rows.length);
  const rowH = Math.max(26, Math.min(96, (H - 34 - legendH - y - gap * nDays) / nDays));
  const gridTop = y;

  model.rows.forEach((row, ri) => {
    const ry = gridTop + ri * (rowH + gap);
    doc.setFillColor(249, 250, 251); doc.setDrawColor(...LINE); doc.setLineWidth(0.6);
    doc.roundedRect(M, ry, dayW, rowH, 3.5, 3.5, "FD");
    doc.setFont("helvetica", "bold"); doc.setTextColor(...INK);
    fit(doc, row.day, dayW - 10, 10, 6);
    doc.text(clip(doc, row.day, dayW - 10), M + 6, ry + rowH / 2 + 3.4);
    let pi = 0;
    row.cells.forEach((cell) => {
      const x = colX[pi];
      let w = 0;
      for (let k = 0; k < cell.span; k++) w += colW(pi + k) + (k ? gap : 0);
      if (cell.type === "lesson") {
        const n = cell.entries.length;
        const ph = (rowH - (n - 1) * gap) / n;
        cell.entries.forEach((e, k) => drawCard(doc, e, x, ry + k * (ph + gap), w, ph, { parts: n }));
      } else if (cell.type === "empty") {
        doc.setDrawColor(...LINE); doc.setLineWidth(0.7); doc.setLineDashPattern([2, 2], 0);
        doc.roundedRect(x + 0.4, ry + 0.4, w - 0.8, rowH - 0.8, 3.5, 3.5, "S");
        doc.setLineDashPattern([], 0);
      }
      pi += cell.span;
    });
  });
  // break / lunch columns over all rows
  const gridH = nDays * rowH + (nDays - 1) * gap;
  head.forEach((p, i) => {
    if (p.kind === "lesson") return;
    doc.setFillColor(...SOFT); doc.roundedRect(colX[i], gridTop, breakW, gridH, 3.5, 3.5, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(6.4); doc.setTextColor(...FAINT);
    const label = p.kind === "lunch" ? "LUNCH" : p.kind === "games" ? "GAMES" : String(p.label || "BREAK").toUpperCase();
    const tw = doc.getTextWidth(label) + label.length * 1.6;
    doc.text(pdfText(label), colX[i] + breakW / 2 + 2.2, gridTop + gridH / 2 + tw / 2, { angle: 90, charSpace: 1.6 });
  });

  drawLegend(doc, model.legend, gridTop + gridH + 10);
}

function drawMasterPages(doc, school, model, versionName) {
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const nameW = model.rowsKind === "class" ? 72 : 86;
  const D = Math.max(1, model.days.length), S = Math.max(1, model.slotLabels.length);
  const dayGap = 5, gap = 1.4;
  const cellW = (W - 2 * M - nameW - D * dayGap - D * S * gap) / (D * S);
  const dayX = (d) => M + nameW + dayGap + d * (S * (cellW + gap) + dayGap);
  const legendH = Math.ceil(model.legend.length / 8) * 15 + 10;

  // rows per page: tall rows for a few classes, compact rows for long teacher lists
  const top = 74 + 30;
  const avail = H - 34 - legendH - top;
  const ideal = model.rowsKind === "class" || model.subtitle ? 74 : 22; // a department has few rows: give them room
  let rowH = Math.min(ideal, Math.max(14, (avail - model.rows.length * gap) / Math.max(1, model.rows.length)));
  const fits = Math.max(1, Math.floor((avail + gap) / (rowH + gap)));
  const pages = Math.max(1, Math.ceil(model.rows.length / fits));
  const perPage = Math.ceil(model.rows.length / pages) || 1; // spread rows evenly (15 + 15, not 27 + 3)
  if (model.rows.length > fits || pages > 1) rowH = Math.min(ideal, (avail - perPage * gap) / perPage);
  const kindWord = model.rowsKind === "class" ? "classes" : model.rowsKind === "teacher" ? "teachers" : "rooms";

  for (let pg = 0; pg < pages; pg++) {
    if (pg > 0) doc.addPage();
    const meta = [`${model.rows.length} ${kindWord} · ${model.periodsTotal} periods a week`, `Colour by ${model.colourBy}`];
    if (versionName) meta.push(`Version: ${versionName}`);
    const sub = model.subtitle || "Week overview";
    let y = drawHeader(doc, school, { title: model.title || `Master timetable · ${MASTER_LABEL[model.rowsKind]}`, subtitle: pages > 1 ? `${sub} · part ${pg + 1} of ${pages}` : sub, meta, versionName });
    // day + period heads
    model.days.forEach((d, di) => {
      const x = dayX(di), w = S * (cellW + gap) - gap;
      doc.setFillColor(...SOFT); doc.roundedRect(x, y, w, 14, 3, 3, "F");
      doc.setFont("helvetica", "bold"); doc.setTextColor(...INK);
      fit(doc, d, w - 6, 8.5, 5);
      doc.text(clip(doc, d, w - 6), x + w / 2, y + 9.6, { align: "center" });
      model.slotLabels.forEach((lab, s) => {
        doc.setFont("helvetica", "bold"); doc.setFontSize(Math.min(6.4, cellW * 0.5)); doc.setTextColor(...MUTED);
        doc.text(clip(doc, lab, cellW), x + s * (cellW + gap) + cellW / 2, y + 23, { align: "center" });
      });
    });
    y += 28;

    const slice = model.rows.slice(pg * perPage, (pg + 1) * perPage);
    slice.forEach((row, ri) => {
      const ry = y + ri * (rowH + gap);
      if (ri % 2 === 1) { doc.setFillColor(250, 250, 251); doc.rect(M, ry - gap / 2, W - 2 * M, rowH + gap, "F"); }
      doc.setFont("helvetica", "bold"); doc.setTextColor(...INK);
      fit(doc, row.name, nameW - 6, model.rowsKind === "class" ? 9 : 7.6, 5.5);
      doc.text(clip(doc, row.name, nameW - 6), M + 2, ry + rowH / 2 + 2.8);
      row.days.forEach((cells, di) => {
        let s = 0;
        cells.forEach((cell) => {
          const x = dayX(di) + s * (cellW + gap);
          const w = cell.span * (cellW + gap) - gap;
          const n = cell.entries.length;
          const ph = n ? (rowH - (n - 1) * gap) / n : rowH;
          cell.entries.forEach((e, k) => {
            const cy = ry + k * (ph + gap);
            doc.setFillColor(...e.colour.fill); doc.roundedRect(x, cy, w, ph, 2, 2, "F");
            doc.setTextColor(...e.colour.ink); doc.setFont("helvetica", "bold");
            const vertical = ph >= 34 && w < 30;
            if (vertical) {
              const size = Math.min(8.5, w * 0.62);
              doc.setFontSize(size);
              const code = clip(doc, e.code, ph - 8);
              const codeW = doc.getTextWidth(code);
              let subTxt = "", subW = 0;
              if (e.sub && ph - 8 - codeW > 16) { doc.setFont("helvetica", "normal"); doc.setFontSize(size * 0.78); subTxt = clip(doc, String(e.sub).split(/[\s,]/)[0], ph - 12 - codeW); subW = doc.getTextWidth(subTxt) + 3; doc.setFont("helvetica", "bold"); doc.setFontSize(size); }
              const total = codeW + subW;
              const baseX = x + w / 2 + size * 0.34;
              const startY = cy + ph / 2 + total / 2;
              doc.text(code, baseX, startY, { angle: 90 });
              if (subTxt) { doc.setFont("helvetica", "normal"); doc.setFontSize(size * 0.78); doc.text(subTxt, baseX, startY - codeW - 3, { angle: 90 }); }
            } else {
              const maxS = Math.min(8, ph * 0.55);
              const label = fit(doc, e.code, w - 2, maxS, 5) > 5 || doc.getTextWidth(pdfText(e.code)) <= w - 2 ? e.code : (e.short || e.code);
              const size = fit(doc, label, w - 2, maxS, 3.6);
              doc.text(clip(doc, label, w - 1.5), x + w / 2, cy + ph / 2 + size * 0.34, { align: "center" });
            }
          });
          s += cell.span;
        });
      });
    });
    const used = slice.length * (rowH + gap);
    drawLegend(doc, model.legend, y + used + 8, { cols: 8, withCount: false });
  }
}

/* ---------------------------------------------------------------- master timetable per day (update 22)
   One page per school day (more when a long list of classes needs it): every class down the side, that day's
   periods across with their times, breaks and lunch as narrow shaded columns. Each lesson is a soft card with
   the subject large and the teacher (and room) under it; a double lesson is one wide card; a shared period
   (option groups) stacks its lessons. The colour key under the grid lists the subjects of THAT day. */
function drawDayPages(doc, school, model, day, { versionName, colourBy, project, first }) {
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const by = resolveColourBy(colourBy, model.rowsKind === "teacher" ? "teacher" : "class");
  const colours = colourMap(project);
  const keyOf = (card) => (by === "class" ? `class:${card.classIds[0]}` : by === "teacher" ? `teacher:${card.teacherIds[0]}` : `subject:${card.subjectId}`);
  const L = lookups(project);
  const periods = model.periods;
  const nameW = 84, breakW = 14, gap = 2;
  const lessons = periods.filter((p) => p.kind === "lesson").length;
  const breaks = periods.length - lessons;
  const lessonW = Math.max(16, (W - 2 * M - nameW - gap * periods.length - breaks * breakW) / Math.max(1, lessons));
  const colX = [];
  let cx = M + nameW + gap;
  periods.forEach((p) => { colX.push(cx); cx += (p.kind === "lesson" ? lessonW : breakW) + gap; });
  const colW = (i) => (periods[i].kind === "lesson" ? lessonW : breakW);

  // the colour key of this day
  const used = new Map();
  day.rows.forEach((r) => r.cells.forEach((c) => c.entries.forEach((e) => used.set(keyOf(e.card), e.card))));
  const legend = [...used.entries()].map(([key, card]) => {
    const c = colours.get(key) || GREY;
    if (by === "class") { const n = (L.classes.get(String(card.classIds[0])) || {}).name || card.classIds[0]; return { code: classCode(n), name: n, colour: c }; }
    if (by === "teacher") { const t = L.teachers.get(String(card.teacherIds[0])) || {}; return { code: t.code || initials(t.name), name: t.name || card.teacherIds[0] || "No teacher", colour: c }; }
    const sub = L.subjects.get(String(card.subjectId)) || {};
    return { code: sub.short || sub.name || card.subjectId, name: sub.name || card.subjectId, colour: c };
  }).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const legendH = legend.length ? Math.ceil(legend.length / 8) * 15 + 10 : 0;

  const top = 76 + 25;
  const avail = H - 34 - legendH - top;
  const ideal = 46;
  const n = Math.max(1, day.rows.length);
  let rowH = Math.min(ideal, (avail - n * gap) / n);
  let pages = 1, perPage = n;
  if (rowH < 20) { // too many rows for one page: spread them evenly over as few pages as keep rows readable
    const fits = Math.max(1, Math.floor((avail + gap) / (22 + gap)));
    pages = Math.ceil(n / fits);
    perPage = Math.ceil(n / pages);
    rowH = Math.min(ideal, (avail - perPage * gap) / perPage);
  }
  const word = model.rowsKind === "teacher" ? "teachers" : model.rowsKind === "room" ? "rooms" : "classes";
  const label = model.rowsKind === "teacher" ? "All teachers" : model.rowsKind === "room" ? "All rooms" : "All classes";

  for (let pg = 0; pg < pages; pg++) {
    if (!(first && pg === 0)) doc.addPage();
    const meta = [`${day.rows.length} ${word} · ${day.lessonCount} lesson periods`, `Colour by ${by}`];
    if (versionName) meta.push(`Version: ${versionName}`);
    const sub = `Master timetable · ${label}${pages > 1 ? ` · part ${pg + 1} of ${pages}` : ""}`;
    let y = drawHeader(doc, school, { title: day.name, subtitle: sub, meta, versionName });

    // period header
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.4); doc.setTextColor(...MUTED);
    doc.text(model.rowsKind === "teacher" ? "TEACHER" : model.rowsKind === "room" ? "ROOM" : "CLASS", M + 4, y + 12, { charSpace: 0.8 });
    periods.forEach((p, i) => {
      if (p.kind !== "lesson") return;
      const mid = colX[i] + lessonW / 2;
      doc.setFont("helvetica", "bold"); doc.setTextColor(...INK);
      fit(doc, p.label, lessonW - 4, 10, 5.5);
      doc.text(clip(doc, p.label, lessonW - 4), mid, y + 9, { align: "center" });
      if (p.start) {
        doc.setFont("helvetica", "normal"); doc.setTextColor(...MUTED);
        fit(doc, `${p.start} – ${p.end}`, lessonW - 4, 6.4, 4.2);
        doc.text(pdfText(`${p.start} – ${p.end}`), mid, y + 18, { align: "center" });
      }
    });
    y += 24;
    const gridTop = y;
    const slice = day.rows.slice(pg * perPage, (pg + 1) * perPage);
    slice.forEach((row, ri) => {
      const ry = gridTop + ri * (rowH + gap);
      doc.setFillColor(249, 250, 251); doc.setDrawColor(...LINE); doc.setLineWidth(0.6);
      doc.roundedRect(M, ry, nameW, rowH, 3, 3, "FD");
      doc.setFont("helvetica", "bold"); doc.setTextColor(...INK);
      fit(doc, row.name, nameW - 10, 9, 5.5);
      doc.text(clip(doc, row.name, nameW - 10), M + 5, ry + rowH / 2 + 3);
      row.cells.forEach((cell) => {
        const pi = cell.period;
        if (cell.kind === "break") return;
        const x = colX[pi];
        let w = 0;
        for (let k = 0; k < cell.span; k++) w += colW(pi + k) + (k ? gap : 0);
        if (!cell.entries.length) {
          doc.setDrawColor(...LINE); doc.setLineWidth(0.6); doc.setLineDashPattern([2, 2], 0);
          doc.roundedRect(x + 0.4, ry + 0.4, w - 0.8, rowH - 0.8, 3, 3, "S");
          doc.setLineDashPattern([], 0);
          return;
        }
        const parts = cell.entries.length;
        const ph = (rowH - (parts - 1) * gap) / parts;
        cell.entries.forEach((e, k) => {
          const cy = ry + k * (ph + gap);
          const col = colours.get(keyOf(e.card)) || GREY;
          doc.setFillColor(...col.fill); doc.roundedRect(x, cy, w, ph, 2.5, 2.5, "F");
          doc.setTextColor(...col.ink);
          const main = e.subject;
          const second = [model.rowsKind === "teacher" ? ((e.detail || "").split(" · ")[0]) : e.teacher, model.rowsKind === "room" ? "" : e.room].filter(Boolean).join(" · ") || (model.rowsKind === "room" ? e.detail : "");
          const twoLines = ph >= 19 && second;
          doc.setFont("helvetica", "bold");
          const size = fit(doc, main, w - 4, Math.min(9, ph * (twoLines ? 0.36 : 0.55)), 4.2);
          const mainY = twoLines ? cy + ph / 2 - 1 : cy + ph / 2 + size * 0.34;
          doc.text(clip(doc, main, w - 3), x + w / 2, mainY, { align: "center" });
          if (twoLines) {
            doc.setFont("helvetica", "normal");
            const s2 = fit(doc, second, w - 4, Math.min(7, ph * 0.28), 4);
            doc.text(clip(doc, second, w - 3), x + w / 2, mainY + s2 + 2.2, { align: "center" });
          }
        });
      });
    });
    // break / lunch columns over the rows of this page
    const gridH = slice.length * rowH + Math.max(0, slice.length - 1) * gap;
    periods.forEach((p, i) => {
      if (p.kind === "lesson" || gridH <= 0) return;
      doc.setFillColor(...SOFT); doc.roundedRect(colX[i], gridTop, breakW, gridH, 3, 3, "F");
      doc.setFont("helvetica", "bold"); doc.setFontSize(6.2); doc.setTextColor(...FAINT);
      const lab = p.kind === "lunch" ? "LUNCH" : p.kind === "games" ? "GAMES" : String(p.label || "BREAK").toUpperCase();
      const tw = doc.getTextWidth(lab) + lab.length * 1.6;
      if (tw < gridH - 4) doc.text(pdfText(lab), colX[i] + breakW / 2 + 2.2, gridTop + gridH / 2 + tw / 2, { angle: 90, charSpace: 1.6 });
    });
    if (legend.length) drawLegend(doc, legend, gridTop + gridH + 10, { cols: 8, withCount: false });
  }
  return pages;
}

/* The master timetable per day: Monday (all classes), then Tuesday … to the last school day.
   `days` = day indexes to print (default: the whole week). rows = "class" | "teacher" | "room". */
export async function buildDayMasterDoc({ project, placements, rows = "class", days, versionName = "", colourBy = "auto", school }) {
  const info = school || (await getSchoolInfo().catch(() => ({}))) || {};
  if (!entityList(project, rows).length) throw new Error("Nothing to print.");
  const model = dayMasterModel(project, placements, rows, days);
  if (!model.days.length) throw new Error("This timetable has no school days.");
  const doc = await newDoc();
  const pagesPerDay = [];
  model.days.forEach((day, i) => { pagesPerDay.push(drawDayPages(doc, info, model, day, { versionName, colourBy, project, first: i === 0 })); });
  drawFooters(doc);
  return { doc, model, pagesPerDay };
}

export async function downloadDayMasterPdf({ filename, ...opts }) {
  const { doc, model } = await buildDayMasterDoc(opts);
  const one = model.days.length === 1 ? `-${model.days[0].name}` : "";
  doc.save(filename || `${slug(`master-timetable-by-day${one}`)}.pdf`);
}

/* ---------------------------------------------------------------- master contents
   The rows of the contents list: [{ name, periods, page }] laid out in columns, then the school's colour key.
   Returns how many pages the contents take, so the class pages can be numbered before anything is drawn. */
const CONTENTS = { top: 104, rowH: 17, cols: 3 };
export function contentsLayout(doc, entries, legend) {
  const H = doc.internal.pageSize.getHeight();
  const bottom = H - 40;
  const perCol = Math.max(1, Math.floor((bottom - CONTENTS.top - 18) / CONTENTS.rowH));
  const perPage = perCol * CONTENTS.cols;
  const listPages = Math.max(1, Math.ceil(entries.length / perPage));
  const lastRows = Math.min(perCol, Math.ceil((entries.length - (listPages - 1) * perPage) / CONTENTS.cols));
  const legendH = 26 + Math.ceil(legend.length / 4) * 15;
  const lastY = CONTENTS.top + 18 + lastRows * CONTENTS.rowH + 14;
  const legendOwnPage = legend.length > 0 && lastY + legendH > bottom;
  return { perCol, perPage, listPages, pages: listPages + (legendOwnPage ? 1 : 0), legendOwnPage, lastY };
}

function drawContents(doc, school, { title, kindWord, entries, legend, periodsTotal, colourBy, versionName, layout }) {
  const W = doc.internal.pageSize.getWidth();
  const colW = (W - 2 * M) / CONTENTS.cols;
  const meta = [`${entries.length} ${kindWord} · ${periodsTotal} periods a week`, `Colour by ${colourBy}`];
  if (versionName) meta.push(`Version: ${versionName}`);
  const head = (sub) => drawHeader(doc, school, { title, subtitle: sub, meta, versionName });
  for (let pg = 0; pg < layout.listPages; pg++) {
    if (pg > 0) doc.addPage();
    head(layout.listPages > 1 ? `Contents · part ${pg + 1} of ${layout.listPages}` : "Contents · one page each");
    const y0 = CONTENTS.top;
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...MUTED);
    doc.text(pdfText(`Each ${kindWord.replace(/es$|s$/, "")} has its own full page after this one, so no lesson is squeezed or cut off.`), M, y0);
    const slice = entries.slice(pg * layout.perPage, (pg + 1) * layout.perPage);
    const rows = Math.min(layout.perCol, Math.ceil(slice.length / CONTENTS.cols)); // balanced columns, as contentsLayout counts them
    slice.forEach((en, i) => {
      const c = Math.floor(i / rows), r = i % rows;
      const x = M + c * colW, y = y0 + 18 + r * CONTENTS.rowH;
      if (r % 2 === 0) { doc.setFillColor(249, 250, 251); doc.rect(x, y - 11, colW - 12, CONTENTS.rowH, "F"); }
      doc.setFont("helvetica", "bold"); doc.setFontSize(8.6); doc.setTextColor(...INK);
      const pageTxt = `page ${en.page}`;
      const pw = doc.getTextWidth(pageTxt);
      doc.setFont("helvetica", "normal"); doc.setFontSize(7.4); doc.setTextColor(...MUTED);
      const perTxt = `${en.periods} periods`;
      const perW = doc.getTextWidth(perTxt);
      doc.text(perTxt, x + colW - 12 - pw - 14 - perW, y);
      doc.setFont("helvetica", "bold"); doc.setFontSize(8.6); doc.setTextColor(...INK);
      doc.text(pageTxt, x + colW - 16, y, { align: "right" });
      doc.text(clip(doc, en.name, colW - 12 - pw - perW - 40), x + 4, y);
    });
  }
  if (!legend.length) return;
  let y = layout.lastY;
  if (layout.legendOwnPage) { doc.addPage(); head("Colour key"); y = CONTENTS.top; }
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...INK);
  doc.text("Colour key", M, y);
  drawLegend(doc, legend, y + 10, { cols: 4, withCount: false });
}

async function newDoc() {
  return new jsPDF({ orientation: "landscape", unit: "pt", format: "a4", compress: true });
}

/* Build the PDF (also used by the tests). */
export async function buildTimetableDoc({ project, placements, sheets, versionName = "", colourBy = "auto", school }) {
  const info = school || (await getSchoolInfo().catch(() => ({}))) || {};
  const doc = await newDoc();
  const list = (sheets || []).filter((s) => entityList(project, s.kind).some((x) => String(x.id) === String(s.id)));
  if (!list.length) throw new Error("Nothing to print.");
  const models = list.map((s) => sheetModel(project, placements, s.kind, s.id, colourBy));
  models.forEach((m, i) => { if (i > 0) doc.addPage(); drawSheet(doc, info, m, versionName); });
  drawFooters(doc);
  return { doc, models };
}

/* Only one department (or subject): its lessons, the teachers who teach them, and their placements. */
export function departmentSlice(project, placements, departmentId) {
  const subs = departmentSubjects(project, departmentId);
  const lessons = (project.lessons || []).filter((l) => subs.has(String(l.subjectId)));
  const lessonIds = new Set(lessons.map((l) => String(l.id)));
  const teacherIds = new Set(lessons.flatMap((l) => (l.teacherIds || []).map(String)));
  return {
    project: { ...project, lessons, teachers: (project.teachers || []).filter((t) => teacherIds.has(String(t.id))) },
    placements: (placements || []).filter((p) => lessonIds.has(String(p.lessonId || String(p.cardId).replace(/-\d+$/, "")))),
  };
}

export async function buildMasterDoc({ project, placements, rows = "class", versionName = "", colourBy = "auto", school, department }) {
  const info = school || (await getSchoolInfo().catch(() => ({}))) || {};
  const doc = await newDoc();
  if (department) { // department: one row per teacher of it, coloured by class, only its lessons
    const slice = departmentSlice(project, placements, department.id);
    const model = masterModel(slice.project, slice.placements, "teacher", colourBy === "auto" ? "class" : colourBy);
    model.title = department.name;
    model.subtitle = "Department timetable · who is where";
    drawMasterPages(doc, info, model, versionName);
    drawFooters(doc);
    return { doc, model };
  }
  // master: contents, then one full page per class / teacher / room (never squeezed into one page)
  const ents = entityList(project, rows);
  if (!ents.length) throw new Error("Nothing to print.");
  const overview = masterModel(project, placements, rows, colourBy);
  const sheets = ents.map((e) => sheetModel(project, placements, rows, e.id, colourBy));
  const layout = contentsLayout(doc, sheets, overview.legend);
  const entries = sheets.map((m, i) => ({ name: m.title, periods: m.periodsPerWeek, page: layout.pages + i + 1 }));
  const kindWord = rows === "class" ? "classes" : rows === "teacher" ? "teachers" : "rooms";
  drawContents(doc, info, { title: `Master timetable · ${MASTER_LABEL[rows] || rows}`, kindWord, entries, legend: overview.legend,
    periodsTotal: overview.periodsTotal, colourBy: overview.colourBy, versionName, layout });
  sheets.forEach((m) => { doc.addPage(); drawSheet(doc, info, m, versionName); });
  drawFooters(doc);
  return { doc, model: { ...overview, sheets, entries, contentsPages: layout.pages } };
}

export async function downloadTimetablePdf({ filename, ...opts }) {
  const { doc, models } = await buildTimetableDoc(opts);
  doc.save(filename || `${slug(models.length > 1 ? `timetables-${models[0].kind}` : `timetable-${models[0].title}`)}.pdf`);
}

export async function downloadMasterPdf({ filename, ...opts }) {
  const { doc } = await buildMasterDoc(opts);
  doc.save(filename || `${slug(opts.department ? `timetable-${opts.department.name}` : `master-timetable-${MASTER_LABEL[opts.rows || "class"] || opts.rows}`)}.pdf`);
}
