/* Update 22: an exam's heading on the transcript, "End of Term 1 — 2026", without repeating the term
   when the exam's name already says it (it used to read "End of Term 1 — Term 1 — 2026").
   Mirrors backend utils/transcriptPdf.js examHeading. */
const words = (v) => String(v == null ? "" : v).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export function examHeading(exam = {}) {
  const name = String(exam.examName || "").trim();
  let term = String(exam.term || "").trim();
  if (term) {
    if (/^\d+$/.test(term)) term = `Term ${term}`;
    const t = words(term);
    if (t && ` ${words(name)} `.includes(` ${t} `)) term = "";
  }
  const year = String(exam.academic_year || "").trim();
  return [name, term, year && !words(name).split(" ").includes(words(year)) ? year : ""].filter(Boolean).join(" — ");
}
