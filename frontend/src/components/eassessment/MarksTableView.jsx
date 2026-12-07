import React, { useCallback, useEffect, useMemo, useState } from "react";
import API from "../../api";
import { downloadTablesPdf } from "../../utils/pdfExport";
import { downloadCsv as lhDownloadCsv } from "../../utils/tableExport";
import { Download, RefreshCw, RotateCcw, Search } from "lucide-react";

/* Released marks recalled straight from the Marks table, one row per STUDENT and one column per SUBJECT.
   Raw scores only (no percentages). Searchable, filterable by exam / class / subject, and downloadable as
   a PDF (or CSV) with every subject's marks for each student. */

const css = {
  card: { background: "var(--card, #fff)", border: "1px solid var(--border, #E2E5EA)", borderRadius: 12, overflow: "hidden" },
  muted: { color: "var(--text-muted, #64748B)", fontSize: 12 },
  select: { padding: "9px 12px", borderRadius: 8, border: "1px solid var(--border, #E2E5EA)", background: "var(--card, #fff)", color: "var(--text-secondary, #475569)", fontSize: 13, outline: "none", cursor: "pointer", maxWidth: 220 },
  search: { width: "100%", padding: "9px 12px 9px 34px", borderRadius: 8, border: "1px solid var(--border, #E2E5EA)", background: "var(--card, #fff)", color: "var(--text, #0B0F19)", fontSize: 14, outline: "none", boxSizing: "border-box" },
  btn: { display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 14px", borderRadius: 8, border: "1px solid var(--border, #E2E5EA)", background: "var(--card, #fff)", color: "var(--text, #0B0F19)", fontSize: 13, fontWeight: 600, cursor: "pointer" },
  th: { textAlign: "center", fontSize: 11, textTransform: "uppercase", letterSpacing: ".04em", color: "var(--text-muted, #64748B)", padding: "10px", whiteSpace: "nowrap", background: "var(--card, #fff)", position: "sticky", top: 0, borderBottom: "1px solid var(--border, #E2E5EA)" },
  td: { padding: "9px 10px", fontSize: 13.5, color: "var(--text, #0B0F19)", borderTop: "1px solid var(--border, #E2E5EA)", whiteSpace: "nowrap", textAlign: "center" },
};


export default function MarksTableView() {
  const [data, setData] = useState({ columns: [], students: [], exams: [], subjects: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [examId, setExamId] = useState("");
  const [className, setClassName] = useState("");
  const [subject, setSubject] = useState("");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(new Set());
  const [recalling, setRecalling] = useState(false);
  const [notice, setNotice] = useState("");
  // dropdown options come from the unfiltered load so picking a subject doesn't hide the other subjects
  const [subjectOptions, setSubjectOptions] = useState([]);
  const [classOptions, setClassOptions] = useState([]);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const params = {};
      if (examId) params.examId = examId;
      if (className) params.className = className;
      if (subject) params.subject = subject;
      const res = await API.get("/e-assessments/admin/marks-table", { params });
      const d = res?.data || {};
      setData({ columns: d.columns || [], students: d.students || [], exams: d.exams || [], subjects: d.subjects || [] });
      if (!subject) setSubjectOptions(d.subjects || []);
      if (!className) setClassOptions([...new Set((d.students || []).map((s) => s.studentClass).filter(Boolean))].sort());
    } catch (e) {
      setError(e?.response?.data?.message || "Could not load marks from the Marks table");
    } finally { setLoading(false); }
  }, [examId, className, subject]);

  useEffect(() => { setSel(new Set()); load(); }, [load]);

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return data.students;
    return data.students.filter((s) =>
      [s.name, s.admissionNo, s.studentClass].some((v) => String(v || "").toLowerCase().includes(t)));
  }, [data.students, q]);

  const allShownSelected = rows.length > 0 && rows.every((s) => sel.has(s.id));
  const toggleAll = () => setSel(allShownSelected ? new Set() : new Set(rows.map((s) => s.id)));
  const toggleOne = (id) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });

  // every mark that is actually shown for the ticked students (respects the subject / exam filters)
  const recallItems = () => rows.filter((s) => sel.has(s.id)).flatMap((s) =>
    data.columns.filter((c) => s.marks[c.key] != null).map((c) => ({ studentId: s.id, assessmentId: Number(c.key) })));

  const runRecall = async (items, what) => {
    if (!items.length) return;
    const ok = window.confirm(
      `Recall ${items.length} released mark(s) — ${what} (${scopeText})?\n\n` +
      "They are removed from the Marks table, so they disappear from report cards and transcripts, " +
      "and the submissions return to 'Marked' so you can correct and release them again.");
    if (!ok) return;
    setRecalling(true); setError(""); setNotice("");
    try {
      // sent in batches so a big class × many subjects never hits the server's per-request limit
      let recalled = 0, skipped = 0;
      const BATCH = 400;
      for (let i = 0; i < items.length; i += BATCH) {
        setNotice(`Recalling… ${Math.min(i + BATCH, items.length)} / ${items.length}`);
        const res = await API.put("/e-assessments/admin/recall-marks", { items: items.slice(i, i + BATCH) });
        recalled += res?.data?.recalled_count ?? 0; skipped += res?.data?.skipped_count ?? 0;
      }
      setNotice(`${recalled} mark(s) recalled` + (skipped ? `, ${skipped} skipped` : "") + ". You can release them again from Submissions.");
      setSel(new Set());
      await load();
    } catch (e) {
      setError(e?.response?.data?.message || "Recall failed");
    } finally { setRecalling(false); }
  };

  const recall = () => runRecall(recallItems(), `${sel.size} ticked student(s)`);

  // Whole subject (e.g. Maths): every student's mark for the subject picked in the Subject filter,
  // within the chosen exam / class. Ignores the search box and ticks.
  const subjectItems = () => data.students.flatMap((s) =>
    data.columns.filter((c) => s.marks[c.key] != null).map((c) => ({ studentId: s.id, assessmentId: Number(c.key) })));
  const recallSubject = () => runRecall(subjectItems(), `ALL ${subject} marks for ${data.students.length} student(s)`);

  const colHead = (c) => (c.total ? `${c.label} /${c.total}` : c.label);
  const cell = (s, c) => (s.marks[c.key] != null ? String(s.marks[c.key]) : "—");
  const showTotal = data.columns.length > 1;

  const scopeText = [
    examId ? data.exams.find((e) => String(e.id) === String(examId))?.name : "All exams",
    className || "All classes",
    subject || "All subjects",
  ].join(" · ");

  const downloadPdf = () => downloadTablesPdf({
    title: "Released Marks — All Subjects per Student",
    subtitle: `${scopeText}  ·  ${rows.length} student(s)  ·  raw marks`,
    filename: "released-marks-by-student",
    sections: [{
      head: ["Student", "Admission", "Class", ...data.columns.map(colHead), ...(showTotal ? ["Total"] : [])],
      body: rows.map((s) => [s.name || "", s.admissionNo || "", s.studentClass || "",
        ...data.columns.map((c) => cell(s, c)), ...(showTotal ? [s.total] : [])]),
    }],
  });

  const downloadCsv = () => {
    const head = ["Student", "Admission", "Class", ...data.columns.map(colHead), ...(showTotal ? ["Total"] : [])];
    const body = rows.map((s) => [s.name, s.admissionNo, s.studentClass,
      ...data.columns.map((c) => (s.marks[c.key] != null ? s.marks[c.key] : "")), ...(showTotal ? [s.total] : [])]);
    lhDownloadCsv({ title: "Released Marks — All Subjects per Student", subtitle: `${scopeText}  ·  ${rows.length} student(s)  ·  raw marks`, head, body, filename: "released-marks-by-student" });
  };

  return (
    <div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
        <div style={{ position: "relative", flex: "1 1 260px", minWidth: 220 }}>
          <Search size={15} style={{ position: "absolute", left: 11, top: 11, color: "var(--text-muted, #64748B)" }} />
          <input style={css.search} type="search" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Search student name, admission no. or class…" aria-label="Search students" />
        </div>
        <select style={css.select} value={examId} onChange={(e) => setExamId(e.target.value)} aria-label="Filter by exam">
          <option value="">All exams</option>
          {data.exams.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
        <select style={css.select} value={className} onChange={(e) => setClassName(e.target.value)} aria-label="Filter by class">
          <option value="">All classes</option>
          {classOptions.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select style={css.select} value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Filter by subject">
          <option value="">All subjects</option>
          {subjectOptions.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <button type="button" style={css.btn} onClick={load} title="Reload from the Marks table"><RefreshCw size={14} /> Refresh</button>
        <button type="button" style={{ ...css.btn, color: "var(--destructive, #DC2626)" }} onClick={recall}
          disabled={!sel.size || recalling} title="Remove the ticked students' marks (for the columns shown) from the Marks table">
          <RotateCcw size={14} /> {recalling ? "Recalling…" : `Recall${sel.size ? ` (${sel.size})` : ""}`}
        </button>
        <button type="button" style={{ ...css.btn, color: "var(--destructive, #DC2626)" }} onClick={recallSubject}
          disabled={!subject || !data.students.length || recalling}
          title={subject ? `Remove every student's ${subject} mark (for the chosen exam/class) from the Marks table` : "Pick a subject in the Subject filter first"}>
          <RotateCcw size={14} /> {subject ? `Recall all ${subject}` : "Recall a subject"}
        </button>
        <button type="button" style={css.btn} onClick={downloadCsv} disabled={!rows.length}><Download size={14} /> CSV</button>
        <button type="button" style={{ ...css.btn, background: "var(--primary)", color: "#fff", borderColor: "transparent" }}
          onClick={downloadPdf} disabled={!rows.length}><Download size={14} /> Download PDF</button>
      </div>

      <div style={{ ...css.muted, marginBottom: 10 }}>
        {loading ? "Loading…" : `${rows.length} student(s) · ${data.columns.length} subject column(s) · raw marks from the Marks table`}
      </div>

      {notice && <div style={{ color: "var(--success, #16A34A)", fontSize: 13, marginBottom: 10 }}>{notice}</div>}
      {error && <div style={{ color: "var(--destructive, #DC2626)", fontSize: 13, marginBottom: 10 }}>{error}</div>}

      {!loading && !error && rows.length === 0 ? (
        <div style={{ ...css.card, padding: 28, textAlign: "center", ...css.muted }}>
          {data.students.length ? "No students match your search." : "No released marks found in the Marks table for this selection."}
        </div>
      ) : (
        <div style={{ ...css.card, overflowX: "auto", maxHeight: "70vh", overflowY: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={css.th}><input type="checkbox" aria-label="Select all shown" checked={allShownSelected} onChange={toggleAll} /></th>
                <th style={{ ...css.th, textAlign: "left" }}>Student</th>
                <th style={css.th}>Admission</th>
                <th style={css.th}>Class</th>
                {data.columns.map((c) => <th key={c.key} style={css.th} title={c.assessment}>{colHead(c)}</th>)}
                {showTotal && <th style={css.th}>Total</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <td style={css.td}><input type="checkbox" aria-label={`Select ${s.name}`} checked={sel.has(s.id)} onChange={() => toggleOne(s.id)} /></td>
                  <td style={{ ...css.td, textAlign: "left", fontWeight: 600 }}>{s.name}</td>
                  <td style={css.td}>{s.admissionNo || "—"}</td>
                  <td style={css.td}>{s.studentClass || "—"}</td>
                  {data.columns.map((c) => <td key={c.key} style={css.td}>{cell(s, c)}</td>)}
                  {showTotal && <td style={{ ...css.td, fontWeight: 700 }}>{s.total}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
