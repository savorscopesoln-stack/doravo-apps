import React, { useCallback, useEffect, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { ClipboardList, BookOpen, Upload, Download, Save, FileSpreadsheet, CheckCircle2, Lock, Users, ListChecks, CalendarClock } from "lucide-react";
import API from "../../api";
import { Panel, Badge, Button, EmptyState } from "../../components/dashboard/DashboardKit";

/* Marks for paper-and-pen main exams (backend: routes/paperMarks.js).
   Teachers see only the papers of the subjects they teach, in the classes they teach them.
   A saved mark can be changed until the office releases it or the paper's last day for marks passes. */

const fmtDay = (v) => {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};
const blank = (v) => v === undefined || v === null || String(v).trim() === "";

function StepTitle({ n, done, children }) {
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><span className="me-step-n" data-done={done ? "true" : undefined}>{done ? <CheckCircle2 size={13} /> : n}</span>{children}</span>;
}

export default function PaperMarksEntry({ exams, onReload, notify }) {
  const [examId, setExamId] = useState(exams[0]?.id ?? null);
  const [sessionId, setSessionId] = useState(null);
  const [classId, setClassId] = useState(null);
  const [sheet, setSheet] = useState(null); // GET /papers/:sid/classes/:cid
  const [draft, setDraft] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importPreview, setImportPreview] = useState([]);
  const inputRefs = useRef({});

  const exam = exams.find((e) => e.id === examId) || null;
  const paper = exam?.papers.find((p) => p.sessionId === sessionId) || null;

  useEffect(() => { if (!exam && exams.length) setExamId(exams[0].id); }, [exams, exam]);

  const loadSheet = useCallback(async (sid, cid) => {
    setLoading(true); setSheet(null); setDraft({}); setErrors({}); setImportPreview([]);
    try {
      const r = await API.get(`/paper-marks/papers/${sid}/classes/${cid}`);
      setSheet(r.data);
      const d = {};
      (r.data.students || []).forEach((s) => { d[s.id] = s.score == null ? "" : String(s.score); });
      setDraft(d);
    } catch (e) {
      notify(e?.response?.data?.message || "Could not load the class list.", "error");
    } finally { setLoading(false); }
  }, [notify]);

  const pickExam = (id) => { setExamId(id); setSessionId(null); setClassId(null); setSheet(null); setImportPreview([]); };
  const pickPaper = (sid) => { setSessionId(sid); setClassId(null); setSheet(null); setImportPreview([]); };
  const pickClass = (cid) => { setClassId(cid); loadSheet(sessionId, cid); };

  const max = sheet?.paper?.maxMarks || paper?.maxMarks || 100;
  const students = sheet?.students || [];
  const canSave = !!sheet?.canSave;
  const releasedAll = students.length > 0 && students.every((s) => s.released);

  const changeMark = (id, value) => {
    const v = value.replace(/[^\d.]/g, "");
    setDraft((p) => ({ ...p, [id]: v }));
    setErrors((p) => {
      const n = { ...p };
      if (!blank(v) && (!Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > max)) n[id] = `0 to ${max}`;
      else delete n[id];
      return n;
    });
  };

  const handleKeyNav = (e, index) => {
    const ids = students.filter((s) => !s.released).map((s) => s.id);
    const pos = ids.indexOf(students[index].id);
    const go = (id) => { if (id != null && inputRefs.current[id]) inputRefs.current[id].focus(); };
    if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); go(ids[pos + 1]); }
    if (e.key === "ArrowUp") { e.preventDefault(); go(ids[pos - 1]); }
  };

  const changed = students.filter((s) => !s.released && String(draft[s.id] ?? "") !== (s.score == null ? "" : String(s.score)));
  const entered = students.filter((s) => !blank(draft[s.id])).length;

  const save = async () => {
    if (Object.keys(errors).length) { notify(`Some marks are out of range. Each must be from 0 to ${max}.`, "error"); return; }
    if (!changed.length) { notify("Nothing has changed."); return; }
    setSaving(true);
    try {
      const r = await API.put(`/paper-marks/papers/${sessionId}/classes/${classId}`, {
        marks: changed.map((s) => ({ studentId: s.id, score: blank(draft[s.id]) ? null : Number(draft[s.id]) })),
      });
      notify(r.data?.message || "Marks saved.");
      await loadSheet(sessionId, classId);
      onReload();
    } catch (e) {
      const data = e?.response?.data;
      if (Array.isArray(data?.errors)) {
        const n = {};
        data.errors.forEach((x) => { if (x.studentId) n[x.studentId] = x.message; });
        setErrors(n);
      }
      notify(data?.message || "Marks could not be saved. Try again.", "error");
    } finally { setSaving(false); }
  };

  /* ---- Excel ---- */
  const downloadTemplate = () => {
    if (!students.length) return;
    const ws = XLSX.utils.json_to_sheet(students.map((s) => ({ "Student ID": s.id, "Admission No": s.admissionNo, "Student Name": s.name, Marks: s.score ?? "" })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Marks");
    const safe = `${paper?.name || "paper"}-${sheet?.className || "class"}`.replace(/[^\w-]+/g, "_");
    XLSX.writeFile(wb, `marks_${safe}.xlsx`);
  };
  const handleExcelUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const wb = XLSX.read(new Uint8Array(ev.target.result), { type: "array" });
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
      setImportPreview(rows.map((row) => {
        const id = row["Student ID"];
        const adm = String(row["Admission No"] ?? "").trim().toLowerCase();
        const name = String(row["Student Name"] || row.Name || "").toLowerCase().trim();
        const raw = row.Marks ?? row.Score;
        const st = students.find((s) => String(s.id) === String(id))
          || (adm && students.find((s) => String(s.admissionNo || "").toLowerCase() === adm))
          || students.find((s) => String(s.name || "").toLowerCase().trim() === name);
        const score = blank(raw) ? "" : String(raw).trim();
        const bad = !blank(score) && (!Number.isFinite(Number(score)) || Number(score) < 0 || Number(score) > max);
        return { studentId: st?.id ?? null, name: st?.name || name, score, matched: !!st && !st.released && !bad, note: !st ? "Not in this class" : st.released ? "Already released" : bad ? `Must be 0 to ${max}` : "Matched" };
      }));
    };
    reader.readAsArrayBuffer(file);
  };
  const applyImport = () => {
    const map = {};
    importPreview.forEach((r) => { if (r.matched) map[r.studentId] = r.score; });
    setDraft((p) => ({ ...p, ...map }));
    setImportPreview([]);
    notify(`Applied ${Object.keys(map).length} imported marks. Review them, then save.`);
  };
  const matchedCount = importPreview.filter((r) => r.matched).length;

  return (
    <>
      <div className="me-steps">
        <Panel title={<StepTitle n={1} done={!!exam}>Main exam</StepTitle>} style={{ alignSelf: "start" }}>
          <div className="me-chips">
            {exams.map((e) => (
              <button key={e.id} type="button" className="me-chip" aria-pressed={e.id === examId} onClick={() => pickExam(e.id)}>{e.name}</button>
            ))}
          </div>
          {exam && <p className="dc-muted" style={{ margin: "10px 0 0", fontSize: 12.5 }}>{[exam.term, exam.academicYear].filter(Boolean).join(" · ") || "Paper and pen"}</p>}
        </Panel>
        <Panel title={<StepTitle n={2} done={!!paper}>Paper</StepTitle>} style={{ alignSelf: "start" }}>
          {!exam ? <p className="dc-muted" style={{ margin: 0, fontSize: 13 }}>Choose a main exam first.</p> : exam.papers.length ? (
            <div className="me-chips">
              {exam.papers.map((p) => (
                <button key={p.sessionId} type="button" className="me-chip" aria-pressed={p.sessionId === sessionId} onClick={() => pickPaper(p.sessionId)}>{p.name}</button>
              ))}
            </div>
          ) : <EmptyState Icon={BookOpen} title="No papers for you" hint="Papers of the subjects you teach appear here. Ask the office if a subject or class is missing from your teaching assignments." />}
          {paper && (
            <p className="dc-muted" style={{ margin: "10px 0 0", fontSize: 12.5, display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
              <CalendarClock size={13} />
              {paper.examDate ? `Written ${fmtDay(paper.examDate)}` : "Date not set"} · Out of {paper.maxMarks}
              {paper.marksDue && <Badge tone={paper.duePassed ? "danger" : "info"}>{paper.duePassed ? "Marks closed" : `Marks by ${fmtDay(paper.marksDue)}`}</Badge>}
            </p>
          )}
        </Panel>
        <Panel title={<StepTitle n={3} done={!!classId}>Class</StepTitle>} style={{ alignSelf: "start" }}>
          {!paper ? <p className="dc-muted" style={{ margin: 0, fontSize: 13 }}>Choose a paper first.</p> : (
            <div className="me-chips">
              {paper.classes.map((c) => (
                <button key={c.classId} type="button" className="me-chip" aria-pressed={c.classId === classId} onClick={() => pickClass(c.classId)}>
                  {c.className}<span className="dc-muted dc-num" style={{ marginLeft: 6, fontSize: 11.5 }}>{c.released ? `${c.released} released` : c.entered ? `${c.entered} entered` : ""}</span>
                </button>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {sheet && !canSave && (
        <div className="dc-inline" data-tone="warning" style={{ marginTop: 0, marginBottom: 20 }}>
          <Lock size={15} style={{ color: "var(--warning)", flexShrink: 0 }} />
          <span className="dc-inline-text">The last day for entering marks for this paper has passed. Marks can be viewed but not changed; ask the office to move the date if you still need to.</span>
        </div>
      )}
      {sheet && canSave && releasedAll && (
        <div className="dc-inline" data-tone="info" style={{ marginTop: 0, marginBottom: 20 }}>
          <Lock size={15} style={{ color: "var(--primary)", flexShrink: 0 }} />
          <span className="dc-inline-text">These marks have been released to students. To change one, ask the office to return it (Marks table, Recall).</span>
        </div>
      )}

      {importPreview.length > 0 && (
        <Panel title="Import preview" desc={`${matchedCount} of ${importPreview.length} rows can be applied to ${sheet?.className || "this class"}.`} Icon={FileSpreadsheet}
          actions={<div className="me-tools"><Button onClick={() => setImportPreview([])}>Discard</Button><Button variant="primary" Icon={CheckCircle2} disabled={!matchedCount || !canSave} onClick={applyImport}>Apply {matchedCount} marks</Button></div>}
          style={{ marginBottom: 20 }}>
          <div className="dc-table-wrap">
            <table className="dc-table" aria-label="Import preview">
              <thead><tr><th>Name</th><th className="dc-num">Marks</th><th>Status</th></tr></thead>
              <tbody>
                {importPreview.map((r, i) => (
                  <tr key={i}><td>{r.name || "—"}</td><td className="dc-num">{r.score === "" ? "—" : r.score}</td><td><Badge tone={r.matched ? "success" : "danger"}>{r.note}</Badge></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {loading ? (
        <Panel><p className="dc-muted" role="status" style={{ margin: 0, fontSize: 13 }}>Loading the class list…</p></Panel>
      ) : sheet && students.length ? (
        <Panel
          title={`Marks · ${sheet.paper?.name || ""}`}
          desc={`${sheet.className} · ${entered} of ${students.length} entered · out of ${max}. Leave a box empty for a student with no mark. Press Enter or the arrow keys to move between boxes.`}
          Icon={Users}
          actions={
            <div className="me-tools">
              <input id="pme-file" type="file" accept=".xlsx,.xls" hidden onChange={(e) => { handleExcelUpload(e); e.target.value = ""; }} />
              <Button Icon={Download} onClick={downloadTemplate}>Template</Button>
              <Button Icon={Upload} disabled={!canSave || releasedAll} onClick={() => document.getElementById("pme-file")?.click()}>Import Excel</Button>
              <Button variant="primary" Icon={Save} loading={saving} disabled={saving || !canSave || !changed.length} onClick={save}>{saving ? "Saving…" : changed.length ? `Save ${changed.length} change${changed.length === 1 ? "" : "s"}` : "Saved"}</Button>
            </div>
          }
        >
          <div className="dc-table-wrap">
            <table className="dc-table me-table" data-no-export aria-label={`Marks for ${sheet.paper?.name || ""}, ${sheet.className}`}>
              <thead><tr><th>Student</th><th>Admission no.</th><th className="dc-num">Marks</th><th className="dc-num">%</th><th>Status</th></tr></thead>
              <tbody>
                {students.map((s, i) => {
                  const v = draft[s.id];
                  const has = !blank(v) && Number.isFinite(Number(v));
                  const pct = has ? Math.round((Number(v) / max) * 1000) / 10 : null;
                  const dirty = !s.released && String(v ?? "") !== (s.score == null ? "" : String(s.score));
                  return (
                    <tr key={s.id}>
                      <td>{s.name}</td>
                      <td className="dc-muted">{s.admissionNo || "—"}</td>
                      <td className="dc-num">
                        <input
                          ref={(el) => { inputRefs.current[s.id] = el; }}
                          className="dc-input me-score"
                          inputMode="decimal"
                          aria-label={`Marks for ${s.name}`}
                          aria-invalid={errors[s.id] ? "true" : undefined}
                          style={errors[s.id] ? { borderColor: "var(--destructive)" } : undefined}
                          value={v ?? ""}
                          onChange={(e) => changeMark(s.id, e.target.value)}
                          onKeyDown={(e) => handleKeyNav(e, i)}
                          disabled={!canSave || s.released}
                        />
                        {errors[s.id] && <span style={{ display: "block", fontSize: 11, color: "var(--destructive)", marginTop: 2 }}>{errors[s.id]}</span>}
                      </td>
                      <td className="dc-num">{pct == null ? "—" : `${pct}%`}</td>
                      <td>{s.released ? <Badge tone="success">Released</Badge> : dirty ? <Badge tone="warning">Not saved</Badge> : s.score != null ? <Badge tone="info">Saved</Badge> : <span className="dc-muted">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : sheet ? (
        <Panel><EmptyState Icon={ClipboardList} title="No students" hint={`No active students are in ${sheet.className} for this exam.`} /></Panel>
      ) : (
        <Panel><EmptyState Icon={ListChecks} title="Pick a paper and class" hint="The class list with mark boxes appears here." /></Panel>
      )}
    </>
  );
}
