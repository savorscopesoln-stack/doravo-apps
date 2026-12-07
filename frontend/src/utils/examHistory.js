/* Earlier results for Academics → Results (shared by the Overview, Learners and Analysis tabs).
   Moved out of components/reports/ExamAnalysis.jsx in update 22 so every tab reads the same history. */
import API from "../api";

export const HISTORY_LIMIT = 4; // earlier results used for comparisons and predictions

/** Earlier results, oldest → newest, as maps of student → average and subject → mean. */
export async function loadHistory({ view, currentId, assessments, exams, subjectsById }) {
  const list = view === "exam" ? exams : assessments; // both arrive newest first
  const idx = list.findIndex((x) => String(x.id) === String(currentId));
  if (idx < 0) return [];
  const earlier = list.slice(idx + 1, idx + 1 + HISTORY_LIMIT).reverse();
  const out = [];
  for (const item of earlier) {
    try {
      if (view === "exam") {
        const { data } = await API.get(`/combined-results/exams/${item.id}`);
        const byStudent = new Map(); const sums = new Map();
        const cols = new Map((data?.columns || []).map((c) => [c.key, c.subject]));
        (data?.rows || []).forEach((r) => {
          if (r.average != null) byStudent.set(String(r.student_id), Number(r.average));
          (r.cells || []).forEach((c) => {
            if (!c.counted || c.percentage == null) return;
            const s = cols.get(c.key); if (!s) return;
            const a = sums.get(s) || [0, 0]; a[0] += Number(c.percentage); a[1] += 1; sums.set(s, a);
          });
        });
        if (byStudent.size) out.push({ label: item.name, byStudent, bySubject: new Map([...sums].map(([k, [t, n]]) => [k, t / n])) });
      } else {
        const { data } = await API.get(`/marks/${item.id}`);
        const per = new Map(); const sums = new Map();
        (data || []).forEach((m) => {
          const v = Number(m.score); if (!Number.isFinite(v)) return;
          const p = per.get(String(m.studentId)) || [0, 0]; p[0] += v; p[1] += 1; per.set(String(m.studentId), p);
          const name = subjectsById.get(String(m.subjectId)); if (!name) return;
          const a = sums.get(name) || [0, 0]; a[0] += v; a[1] += 1; sums.set(name, a);
        });
        if (per.size) out.push({ label: item.name, byStudent: new Map([...per].map(([k, [t, n]]) => [k, t / n])), bySubject: new Map([...sums].map(([k, [t, n]]) => [k, t / n])) });
      }
    } catch { /* an earlier result that cannot be read is simply left out */ }
  }
  return out;
}
