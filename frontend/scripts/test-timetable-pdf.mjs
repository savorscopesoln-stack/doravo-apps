// Master timetable PDF: a contents page, then one full page per class / teacher / room (never squeezed).
// Run: npm run -s test:timetable-pdf
import { createServer } from "vite";
import { fileURLToPath } from "url";
import path from "path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const server = await createServer({ configFile: false, root, logLevel: "error", server: { middlewareMode: true, hmr: false },
  plugins: [{ name: "no-api", enforce: "pre", resolveId(id) { if (/schoolInfo$/.test(id)) return "\0school"; }, load(id) { if (id === "\0school") return "export const getSchoolInfo = async () => ({});"; } }] });
const M = await server.ssrLoadModule("/src/utils/timetablePdf.js");

let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log("  ✓", name); } catch (e) { fail++; console.log("  ✗", name, "-", e.message); } };
const ok = (c, m) => { if (!c) throw new Error(m || "assertion failed"); };

const periods = ["1", "2", "B", "3", "4", "L", "5", "6"].map((l, i) => ({ label: l === "B" ? "Break" : l === "L" ? "Lunch" : l, start: `0${8 + Math.floor(i / 2)}:00`.slice(-5), end: `0${8 + Math.floor(i / 2)}:40`.slice(-5), kind: l === "B" ? "break" : l === "L" ? "lunch" : "lesson" }));
function school(nClasses) {
  const classes = Array.from({ length: nClasses }, (_, i) => ({ id: `C${i}`, name: `Form ${1 + (i % 4)} Stream ${i}` }));
  const teachers = Array.from({ length: 6 }, (_, i) => ({ id: `T${i}`, name: `Teacher ${i}`, code: `T${i}` }));
  const subjects = ["ENG", "MAT", "BIO", "CHE", "IRE", "CRE"].map((s) => ({ id: s, name: s, short: s }));
  const lessons = [], placements = [];
  classes.forEach((c, ci) => ["ENG", "MAT", "BIO", "CHE"].forEach((s, si) => {
    const id = `L${ci}-${s}`; lessons.push({ id, subjectId: s, classIds: [c.id], teacherIds: [`T${(ci + si) % 6}`], roomId: "", perWeek: 2, doubles: 0 });
    for (let k = 0; k < 2; k++) placements.push({ cardId: `${id}-${k + 1}`, lessonId: id, day: k * 2 + (si % 2), slot: si + (ci % 2), len: 1, locked: false });
  }));
  // a shared period in the first class: CRE and IRE side by side
  ["CRE", "IRE"].forEach((s, k) => { const id = `LS${k}`; lessons.push({ id, subjectId: s, classIds: ["C0"], teacherIds: [`T${k + 4}`], roomId: "", perWeek: 1, doubles: 0 }); placements.push({ cardId: `${id}-1`, lessonId: id, day: 4, slot: 5, len: 1, locked: false }); });
  return { project: { days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], periods, rooms: [], classes, teachers, subjects, lessons, departments: [{ id: "SCI", name: "Sciences", subjectIds: ["BIO", "CHE"] }] }, placements };
}
const info = { name: "Test School" };
const pageText = (doc, p) => (doc.internal.pages[p] || []).join("\n"); // raw page content, before compression

await t("16 classes: 1 contents page + 16 class pages", async () => {
  const { project, placements } = school(16);
  const { doc, model } = await M.buildMasterDoc({ project, placements, rows: "class", school: info });
  ok(model.contentsPages === 1, `contents ${model.contentsPages}`);
  ok(doc.getNumberOfPages() === 17, `pages ${doc.getNumberOfPages()}`);
  ok(model.sheets.length === 16 && model.entries.every((e, i) => e.page === i + 2), "page numbers in the contents");
});
await t("every class has its own page with its full-size title", async () => {
  const { project, placements } = school(5);
  const { doc } = await M.buildMasterDoc({ project, placements, rows: "class", school: info });
  for (let p = 2; p <= doc.getNumberOfPages(); p++) {
    const name = project.classes[p - 2].name;
    ok(pageText(doc, p).includes(`(${name})`), `${name} missing on page ${p}`);
  }
});
await t("teachers master: one page per teacher", async () => {
  const { project, placements } = school(8);
  const { doc, model } = await M.buildMasterDoc({ project, placements, rows: "teacher", school: info });
  ok(doc.getNumberOfPages() === model.contentsPages + project.teachers.length, `pages ${doc.getNumberOfPages()}`);
});
await t("rooms master (the All: Rooms button): contents page + one page per room, each room's lessons on its page", async () => {
  const { project, placements } = school(6);
  const rooms = [{ id: "R0", name: "Lab A" }, { id: "R1", name: "Room 12" }, { id: "R2", name: "Hall" }];
  project.lessons.forEach((l, i) => { l.roomId = rooms[i % 3].id; });
  const { doc, model } = await M.buildMasterDoc({ project: { ...project, rooms }, placements, rows: "room", school: info });
  ok(doc.getNumberOfPages() === model.contentsPages + 3, `pages ${doc.getNumberOfPages()}`);
  rooms.forEach((r, i) => ok(pageText(doc, model.contentsPages + i + 1).includes(`(${r.name})`), `${r.name} missing on its page`));
  ok(model.sheets.every((m) => m.periodsPerWeek > 0), "every room sheet has lessons");
});
await t("70 classes: contents run over more than one page, numbers still match", async () => {
  const { project, placements } = school(70);
  const { doc, model } = await M.buildMasterDoc({ project, placements, rows: "class", school: info });
  ok(model.contentsPages >= 2, `contents ${model.contentsPages}`);
  ok(doc.getNumberOfPages() === model.contentsPages + 70, `pages ${doc.getNumberOfPages()}`);
  ok(model.entries[0].page === model.contentsPages + 1 && model.entries[69].page === doc.getNumberOfPages(), "first/last page numbers");
});
await t("contentsLayout: the colour key never overlaps the list", async () => {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const H = doc.internal.pageSize.getHeight();
  for (const n of [1, 3, 16, 40, 75, 76, 150]) {
    const L = M.contentsLayout(doc, Array.from({ length: n }), Array.from({ length: 12 }));
    ok(L.listPages === Math.ceil(n / L.perPage), `listPages for ${n}`);
    ok(L.legendOwnPage || L.lastY + 26 + 3 * 15 <= H - 40, `legend fits for ${n}`);
  }
});
await t("nothing to print gives a clear message", async () => {
  let msg = "";
  try { await M.buildMasterDoc({ project: { ...school(1).project, classes: [] }, placements: [], rows: "class", school: info }); } catch (e) { msg = e.message; }
  ok(msg === "Nothing to print.", msg || "no error");
});
await t("department sheet is unchanged: one overview page", async () => {
  const { project, placements } = school(6);
  const { doc, model } = await M.buildMasterDoc({ project, placements, school: info, department: { id: "d:SCI", name: "Sciences department" } });
  ok(doc.getNumberOfPages() === 1, `pages ${doc.getNumberOfPages()}`);
  ok(model.rows.length > 0, "no teacher rows");
});
await t("shared period: each part shows its own subject", async () => {
  const { project, placements } = school(2);
  const { doc } = await M.buildMasterDoc({ project, placements, rows: "class", school: info });
  const s = pageText(doc, 2);
  ok(/\(CRE/.test(s) && /\(IRE/.test(s), "CRE / IRE parts missing");
});

/* ---- update 22: master timetable per day, and the header that no longer overlaps ---- */
const V = await server.ssrLoadModule("/src/utils/timetableView.js");
const X = await server.ssrLoadModule("/src/utils/timetableDayExcel.js");
await t("day master: one page per school day, Monday first, every class on it", async () => {
  const { project, placements } = school(6);
  const { doc, model, pagesPerDay } = await M.buildDayMasterDoc({ project, placements, rows: "class", school: info });
  ok(model.days.length === 5 && pagesPerDay.every((n) => n === 1), `days ${model.days.length} / ${pagesPerDay}`);
  ok(doc.getNumberOfPages() === 5, `pages ${doc.getNumberOfPages()}`);
  project.days.forEach((d, i) => {
    const txt = pageText(doc, i + 1);
    ok(txt.includes(`(${d})`), `${d} title missing on page ${i + 1}`);
    project.classes.forEach((c) => ok(txt.includes(`(${c.name})`), `${c.name} missing on ${d}`));
  });
});
await t("day master model: the right lessons in the right periods, breaks kept, totals add up", async () => {
  const { project, placements } = school(4);
  const m = V.dayMasterModel(project, placements, "class");
  ok(m.days.map((d) => d.name).join() === project.days.join(), "day order");
  // C0 ENG (si 0) is on day 0, slot 0 -> period 0; C1 ENG on day 0, slot 1 -> period 1
  const mon = m.days[0];
  const c0 = mon.rows.find((r) => r.id === "C0"), c1 = mon.rows.find((r) => r.id === "C1");
  const at = (row, pi) => row.cells.find((c) => c.period === pi);
  ok(at(c0, 0).entries[0].subject === "ENG", "C0 Mon P1");
  ok(at(c1, 1).entries[0].subject === "ENG", "C1 Mon P2");
  ok(at(c0, 2).kind === "break" && at(c0, 5).kind === "break", "break / lunch columns");
  ok(at(c0, 0).entries[0].teacher === "T0", "teacher shown");
  const total = m.days.reduce((n, d) => n + d.lessonCount, 0);
  // every placement is one class period, except the CRE / IRE shared period of C0, which is one period for the class
  ok(total === placements.reduce((n, p) => n + (p.len || 1), 0) - 1, `total periods ${total}`);
  ok(V.dayMasterModel(project, placements, "class", [2]).days.map((d) => d.name).join() === "Wednesday", "one chosen day");
});
await t("day master: a double lesson is one cell spanning two periods (not across a break)", async () => {
  const { project, placements } = school(2);
  project.lessons.push({ id: "LD", subjectId: "BIO", classIds: ["C1"], teacherIds: ["T2"], roomId: "", perWeek: 2, doubles: 1 });
  placements.push({ cardId: "LD-1", lessonId: "LD", day: 4, slot: 2, len: 2, locked: false }); // slots 2,3 = periods 3,4 (after the break)
  const fri = V.dayMasterModel(project, placements, "class", [4]).days[0];
  const row = fri.rows.find((r) => r.id === "C1");
  const cell = row.cells.find((c) => c.period === 3);
  ok(cell && cell.span === 2 && cell.entries[0].subject === "BIO", `span ${cell && cell.span}`);
  ok(!row.cells.some((c) => c.period === 4), "the second period is covered by the span");
  const { head, body } = V.dayMasterTable(fri, project.periods, "class");
  ok(head.length === project.periods.length + 1 && body.every((r) => r.length === head.length), "table is rectangular");
});
await t("day master: 40 classes spread evenly over pages per day, rows stay readable", async () => {
  const { project, placements } = school(40);
  const { doc, pagesPerDay } = await M.buildDayMasterDoc({ project, placements, rows: "class", days: [0, 1], school: info });
  ok(pagesPerDay.length === 2 && pagesPerDay[0] >= 2, `pages per day ${pagesPerDay}`);
  ok(doc.getNumberOfPages() === pagesPerDay[0] + pagesPerDay[1], "page count");
  const all = Array.from({ length: pagesPerDay[0] }, (_, i) => pageText(doc, i + 1)).join("\n");
  project.classes.forEach((c) => ok(all.includes(`(${c.name})`), `${c.name} missing on Monday`));
});
await t("day master Excel: one sheet per day, a row per class, doubles merged", async () => {
  const XLSX = await import("xlsx");
  const { project, placements } = school(3);
  project.lessons.push({ id: "LD", subjectId: "BIO", classIds: ["C1"], teacherIds: ["T2"], roomId: "", perWeek: 2, doubles: 1 });
  placements.push({ cardId: "LD-1", lessonId: "LD", day: 0, slot: 4, len: 2, locked: false });
  const wb = X.dayMasterWorkbook(XLSX, { project, placements, rows: "class", schoolName: "Test School" });
  ok(wb.SheetNames.join() === project.days.join(), wb.SheetNames.join());
  const rows = XLSX.utils.sheet_to_json(wb.Sheets.Monday, { header: 1 });
  ok(rows[2][0] === "Class" && rows.length === 3 + 3, `rows ${rows.length}`);
  ok((wb.Sheets.Monday["!merges"] || []).some((m) => m.s.r === 4 && m.e.c - m.s.c === 1), "double lesson merged");
});
await t("viewEntities: Day view lists the whole week, then each day", async () => {
  const { project } = school(2);
  const l = V.viewEntities(project, "day");
  ok(l[0].id === "all" && l.length === 6 && l[1].name === "Monday" && l[5].id === "4", JSON.stringify(l.map((x) => x.id)));
  ok(V.viewDays("all") === undefined && V.viewDays("3")[0] === 3, "viewDays");
  ok(V.viewEntities(project, "class").length === 2, "other kinds unchanged");
});
await t("header: a long school name next to the logo never runs under the title or the details", async () => {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const cases = [
    { school: { name: "St. Mary's Kisumu Hills Girls' National Secondary School and Boarding Annex", logoDataUrl: "data:image/png;base64,x" }, title: "Form 4 West Science Stream (Boarding)", meta: ["26 classes · 1040 lesson periods", "Colour by subject", "Version: Term 3 2026 final draft for approval"] },
    { school: { name: "Short" }, title: "Wednesday", meta: ["1 class · 8 lesson periods", "Colour by subject"] },
    { school: { name: "Kisumu Day" }, title: "A very very long class timetable title that would never fit in the middle of the page at all", meta: ["40 periods a week", "Colour by subject", "Version: v1", "Extra line"] },
  ];
  for (const c of cases) {
    const L = M.headerLayout(doc, c.school, { title: c.title, subtitle: "Master timetable · All classes · part 2 of 3", meta: c.meta, versionName: "Term 3 2026 final draft" });
    doc.setFont("helvetica", "bold"); doc.setFontSize(L.titleSize);
    const tw = doc.getTextWidth(L.titleTxt);
    ok(L.cx - tw / 2 >= L.leftEnd + 8, `title starts ${Math.round(L.cx - tw / 2)} before the school name ends ${Math.round(L.leftEnd)} (${c.title})`);
    ok(L.cx + tw / 2 <= L.metaStart - 8, `title ends ${Math.round(L.cx + tw / 2)} after the details start ${Math.round(L.metaStart)}`);
    ok(L.metaStart >= L.leftEnd, "details clear of the school name");
    ok(L.nameLines.length <= 2 && L.cx - L.tw / 2 >= 0 && L.cx + L.tw / 2 <= W, "layout in the page");
    ok(28 + (L.metaLines.length - 1) * L.metaStep <= 60, "details stay above the rule");
  }
});

await server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
