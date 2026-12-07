import { dayMasterModel, dayMasterTable } from "./timetableView";

/* =========================================================================
   Master timetable per day as an Excel workbook (update 22): one sheet per
   school day ("Monday", "Tuesday", …), every class down the side and the
   day's periods (with their times) across; breaks and lunch keep their own
   columns. A double lesson fills both of its period cells and the two are
   merged, so the sheet reads like the printed page.
     dayMasterWorkbook(XLSX, { project, placements, rows, days, versionName, schoolName }) -> workbook (tests)
     downloadDayMasterXlsx({ ... , filename })
========================================================================= */

const sheetName = (s, used) => {
  let base = String(s || "Day").replace(/[\\/?*[\]:]/g, " ").slice(0, 31).trim() || "Day";
  let name = base, n = 2;
  while (used.has(name)) name = `${base.slice(0, 28)} ${n++}`;
  used.add(name);
  return name;
};

export function dayMasterWorkbook(XLSX, { project, placements, rows = "class", days, versionName = "", schoolName = "" }) {
  const model = dayMasterModel(project, placements, rows, days);
  if (!model.days.length) throw new Error("This timetable has no school days.");
  const wb = XLSX.utils.book_new();
  const used = new Set();
  model.days.forEach((day) => {
    const { head, body } = dayMasterTable(day, model.periods, rows);
    // a double lesson: the second cell repeats the lesson, then the two cells are merged
    const clean = body.map((r) => r.map((v) => String(v).replace(/ \(cont\.\)$/, "")));
    const title = [schoolName, `${day.name} · master timetable`, versionName].filter(Boolean).join(" · ");
    const aoa = [[title], [], head, ...clean];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const merges = [{ s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(0, head.length - 1) } }];
    day.rows.forEach((r, ri) => {
      let c = 1;
      r.cells.forEach((cell) => {
        if (cell.span > 1) merges.push({ s: { r: 3 + ri, c }, e: { r: 3 + ri, c: c + cell.span - 1 } });
        c += cell.span;
      });
    });
    ws["!merges"] = merges;
    ws["!cols"] = head.map((h, i) => ({ wch: i === 0 ? 18 : model.periods[i - 1] && model.periods[i - 1].kind !== "lesson" ? 8 : 22 }));
    XLSX.utils.book_append_sheet(wb, ws, sheetName(day.name, used));
  });
  return wb;
}

export async function downloadDayMasterXlsx({ filename, ...opts }) {
  const XLSX = await import("xlsx");
  const wb = dayMasterWorkbook(XLSX, opts);
  XLSX.writeFile(wb, filename || "master-timetable-by-day.xlsx");
}
