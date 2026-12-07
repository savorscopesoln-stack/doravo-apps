/* Run: node scripts/test-results-analytics.mjs   (update 22: Results and reports analytics + Print centre)
   Checks the pure maths behind the Overview / Learners screens and the ten analysis PDFs:
   AB (registered, did not sit) counts as 0 in the learner's own mean but is never a subject entry,
   subjects are in code order (smallest first), and every print spec stays inside the server's limits. */
import assert from "node:assert/strict";
import { createServer } from "vite";
import { fileURLToPath } from "url";
import path from "path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const server = await createServer({ configFile: false, root, logLevel: "error", server: { middlewareMode: true, hmr: false } });
const I = await server.ssrLoadModule("/src/utils/resultsInsights.js");
const P = await server.ssrLoadModule("/src/utils/resultsPrint.js");
const G = await server.ssrLoadModule("/src/utils/grading.js");

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed += 1; console.log(`  ok   ${name}`); }
  catch (e) { failed += 1; console.log(`  FAIL ${name}\n       ${e.message}`); }
}

// Subjects deliberately out of code order; learner 3 missed Mathematics (AB).
const subj = (subject, code, score, ab = false) => ({ subject, code, score: ab ? 0 : score, marked: !ab, counted: true, status: ab ? "absent" : "sat", display: ab ? "AB" : `${score}%` });
const row = (id, cls, gender, list) => {
  const avg = Math.round((list.reduce((a, s) => a + s.score, 0) / list.length) * 100) / 100;
  return { studentId: String(id), student: { id, name: `Learner ${id}`, studentClass: cls, gender, admissionNo: `A/${id}` }, avg, total: list.reduce((a, s) => a + s.score, 0), subjects: list, grade: G.getGradeForScore(avg, G.DEFAULT_GRADING_SYSTEM), failedCount: list.filter((s) => s.score < 50).length };
};
const rows = [
  row(1, "Form 1 East", "Female", [subj("Mathematics", "121", 80), subj("English", "101", 70), subj("Biology", "231", 60)]),
  row(2, "Form 1 East", "Male", [subj("Mathematics", "121", 40), subj("English", "101", 50), subj("Biology", "231", 30)]),
  row(3, "Form 1 West", "Female", [subj("Mathematics", "121", 0, true), subj("English", "101", 90), subj("Biology", "231", 72)]),
].sort((a, b) => b.avg - a.avg);
const opts = { passMark: 50, gradingSystem: G.DEFAULT_GRADING_SYSTEM, prev: null };
const prev = { label: "Opener", byStudent: new Map([["1", 60], ["2", 52], ["3", 50]]), bySubject: new Map([["Mathematics", 55]]) };
const ctx = { rows, allRows: rows, passMark: 50, gradingSystem: G.DEFAULT_GRADING_SYSTEM, prev, title: "End of Term 1", year: "2026", terms: { learners: "Students", learner: "Student" }, showPositions: true, scope: "All classes", gradeHeader: "Grade", refBase: "exam:1", signatories: ["Approved by: Principal"] };

console.log("results analytics (update 22)");

test("scored(): AB is not a real score; sat is", () => {
  assert.equal(I.scored(subj("Maths", "121", 0, true)), false);
  assert.equal(I.scored(subj("Maths", "121", 0)), true);
  assert.equal(I.scored({ score: 40, counted: true }), true); // rows without `marked` fall back to counted
  assert.equal(I.scored(null), false);
});

test("subjectTable(): code order, AB excluded from entries / mean / lowest", () => {
  const t = I.subjectTable(rows, opts);
  assert.deepEqual(t.map((x) => x.code), ["101", "121", "231"]);
  const maths = t.find((x) => x.code === "121");
  assert.equal(maths.n ?? maths.entries, 2);
  assert.equal(maths.mean, 60);
  assert.equal(maths.low ?? maths.lowest, 40);
});

test("learner means keep the school rule (AB counts 0 in the learner's own mean)", () => {
  const r3 = rows.find((r) => r.studentId === "3");
  assert.equal(r3.avg, 54);
  const s = I.overallSummary(rows, opts);
  assert.equal(s.count ?? s.n ?? s.students, 3);
});

test("broadsheet and individual pages print AB, never 0, for a missed paper", () => {
  const b = P.broadsheetSpec(ctx);
  const tbl = b.sections.find((x) => x.columns && x.rows && x.rows.some((r) => r.name === "Learner 3" || Object.values(r).includes("Learner 3")));
  assert.ok(tbl, "learner 3 row found");
  const mathsKey = tbl.columns.find((c) => String(c.header).startsWith("121")).key;
  const r3 = tbl.rows.find((r) => Object.values(r).includes("Learner 3"));
  assert.equal(r3[mathsKey], "AB");
  const ind = P.individualSpec({ ...ctx, rows: rows.filter((r) => r.studentId === "3") });
  const flat = JSON.stringify(ind.sections);
  assert.ok(flat.includes("\"AB\""), "individual page shows AB");
});

test("support list names missed papers as AB, in code order", () => {
  const s = P.supportListSpec({ ...ctx, passMark: 60 });
  const r3 = s.sections.flatMap((x) => x.rows || []).find((r) => r.name === "Learner 3");
  if (r3) assert.match(r3.subs, /121 \(AB\)/);
  const r2 = s.sections.flatMap((x) => x.rows || []).find((r) => r.name === "Learner 2");
  assert.ok(r2, "learner 2 needs support");
  assert.equal(r2.subs, "101 (50), 121 (40), 231 (30)");
});

test("all ten Print centre reports build, with and without a previous exam, inside the server limits", () => {
  const KEY_RE = /^[A-Za-z0-9_.-]{1,40}$/;
  assert.equal(P.ANALYSIS_REPORTS.length, 10);
  for (const c of [ctx, { ...ctx, prev: null }]) {
    for (const rep of P.ANALYSIS_REPORTS) {
      const spec = rep.build(c);
      assert.ok(spec.sections.length > 0 && spec.sections.length <= 600, `${rep.key}: sections`);
      for (const sec of spec.sections) {
        for (const col of sec.columns || []) assert.ok(KEY_RE.test(col.key), `${rep.key}: column key ${col.key}`);
        assert.ok(!sec.columns || sec.columns.length <= 30, `${rep.key}: <= 30 columns`);
        assert.ok(!sec.stats || sec.stats.length <= 12, `${rep.key}: <= 12 stats`);
        assert.ok(!sec.text || sec.text.length <= 2000, `${rep.key}: text <= 2000`);
      }
      assert.ok(String(spec.title).length <= 120, `${rep.key}: title`);
    }
  }
});

test("keyFindings() returns readable sentences", () => {
  const o = { ...opts, prev };
  const k = I.keyFindings({ summary: I.overallSummary(rows, o), subjects: I.subjectTable(rows, o), classes: I.classTable(rows, o), genders: I.genderTable(rows, o), learners: I.learnerTable(rows, 50, prev), passMark: 50 });
  assert.ok(Array.isArray(k) && k.length >= 2);
  k.forEach((line) => assert.equal(typeof line, "string"));
});

await server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
