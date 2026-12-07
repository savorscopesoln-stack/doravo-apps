import React, { useCallback, useEffect, useState, useRef } from "react";
import API from "../../api";
import * as XLSX from "xlsx";
import { PenSquare, ClipboardList, BookOpen, Upload, Download, Save, FileSpreadsheet, CheckCircle2, Lock, Users, ListChecks } from "lucide-react";
import { Screen, PageHeader, Panel, Badge, Button, EmptyState, Toast, Tabs } from "../../components/dashboard/DashboardKit";
import PaperMarksEntry from "./PaperMarksEntry";

/* ================= GRADE ================= */
const getGrade = (p) => {
  if (p >= 75) return { g: "Distinction", tone: "success" };
  if (p >= 60) return { g: "Credit", tone: "info" };
  if (p >= 40) return { g: "Pass", tone: "warning" };
  return { g: "Fail", tone: "danger" };
};

const ME_CSS = `
.me-steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin-bottom: 20px; }
.me-step-n { width: 22px; height: 22px; border-radius: 50%; display: inline-grid; place-items: center; font-size: 11.5px; font-weight: 600; background: var(--hover); color: var(--text-secondary); border: 1px solid var(--border); flex: none; }
.me-step-n[data-done="true"] { background: var(--success-tint); color: var(--success); border-color: color-mix(in srgb, var(--success) 40%, transparent); }
.me-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.me-chip { height: 32px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--border); background: var(--card); color: var(--text); font-size: 13px; font-weight: 500; font-family: inherit; cursor: pointer; transition: border-color .15s ease, background-color .15s ease; }
.me-chip:hover { border-color: var(--border-strong); background: var(--hover); }
.me-chip[aria-pressed="true"] { border-color: var(--primary); background: var(--primary-tint); color: var(--primary); }
.me-table th.dc-num, .me-table td.dc-num { text-align: right; }
.me-score { width: 96px; height: 32px; text-align: right; font-variant-numeric: tabular-nums; }
.me-tools { display: flex; gap: 8px; flex-wrap: wrap; }
@media (max-width: 960px) { .me-steps { grid-template-columns: minmax(0, 1fr); } }
`;

function StepTitle({ n, done, children }) {
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><span className="me-step-n" data-done={done ? "true" : undefined}>{done ? <CheckCircle2 size={13} /> : n}</span>{children}</span>;
}

/* ================= TIME LOGIC ================= */
const isExpired = (a) =>
  a?.endDate && new Date(a.endDate).getTime() < Date.now();

const isNotStarted = (a) =>
  a?.startDate && new Date(a.startDate).getTime() > Date.now();

const isLocked = (a) => {
  if (!a) return true;
  if (a.status !== "Active") return true;
  if (isExpired(a)) return true;
  if (isNotStarted(a)) return true;
  return false;
};

export default function MarksEntry() {
  const [assessments, setAssessments] = useState([]);
  const [selected, setSelected] = useState(null);

  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);

  const [selectedClass, setSelectedClass] = useState("");
  const [selectedSubject, setSelectedSubject] = useState(null);

  const [students, setStudents] = useState([]);

  const [draftMarks, setDraftMarks] = useState({});

  const [importPreview, setImportPreview] = useState([]);

  const [saving, setSaving] = useState(false);
  const [loadingMarks, setLoadingMarks] = useState(false);
  const [toast, setToast] = useState(null);
  const notify = useCallback((msg, type = "success") => { setToast({ msg, type, id: Date.now() }); setTimeout(() => setToast(null), 3200); }, []);

  const inputRefs = useRef({});

  // Paper-and-pen main exams (routes/paperMarks.js): only shown when there is one with papers for this teacher.
  const [paperExams, setPaperExams] = useState([]);
  const [mode, setMode] = useState("assessments");
  const loadPaperExams = useCallback(async (first = false) => {
    try {
      const r = await API.get("/paper-marks/exams");
      const list = (r.data?.exams || []).filter((e) => e.papers.length || r.data?.admin);
      setPaperExams(list);
      if (first && list.length) setMode("paper");
    } catch { setPaperExams([]); }
  }, []);

  /* ================= LOAD ================= */
  useEffect(() => {
    fetchAssessments();
    loadPaperExams(true);
  }, [loadPaperExams]);

  const fetchAssessments = async () => {
    try {
      const res = await API.get("/assessments");
      setAssessments(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error(err);
    }
  };
  /* ================= LOAD EXISTING MARKS ================= */
const loadExistingMarks = async (studentList, subjectId) => {
  try {
    setLoadingMarks(true);

    const res = await API.get(`/marks/${selected.id}`, {
      params: { subjectId },
    });

    const marksList =
      res.data?.data ||
      res.data?.marks ||
      res.data ||
      [];

    const map = {};

    studentList.forEach((s) => {
      const found = marksList.find(
        (m) => String(m.studentId) === String(s.id)
      );

      map[s.id] = found ? found.rawScore || found.score : "";
    });

    setDraftMarks(map);
  } catch (err) {
    console.error("LOAD MARKS ERROR:", err);
  } finally {
    setLoadingMarks(false);
  }
};
  /* ================= TEMPLATE DOWNLOAD ================= */
  const downloadTemplate = () => {
    if (!students.length) {
      notify("Select a class first.", "error");
      return;
    }

    const template = students.map((s) => ({
      "Student ID": s.id,
      "Student Name": s.name,
      Marks: "",
    }));

    const ws = XLSX.utils.json_to_sheet(template);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Marks_Template");

    XLSX.writeFile(wb, "marks_template.xlsx");
  };

  /* ================= SELECT ASSESSMENT ================= */
  const selectAssessment = async (a) => {
    setSelected(a);
    setSelectedClass("");
    setSelectedSubject(null);
    setStudents([]);
    setDraftMarks({});
    setImportPreview([]);

    try {
      const id = a.id;

      const [classRes, subjectRes, allSubjectsRes] = await Promise.all([
        API.get(`/assessment-students/${id}`),
        API.get(`/assessments/${id}/subjects`),
        API.get(`/subjects`),
      ]);

      const assessmentSubjects = Array.isArray(subjectRes.data)
        ? subjectRes.data
        : [];

      const allSubjects = Array.isArray(allSubjectsRes.data)
        ? allSubjectsRes.data
        : [];

      setSubjects(
        assessmentSubjects.length > 0 ? assessmentSubjects : allSubjects
      );

      const studentList = Array.isArray(classRes.data) ? classRes.data : [];

      const uniqueClasses = [
        ...new Set(studentList.map((s) => s.studentClass)),
      ].map((c) => ({ studentClass: c }));

      setClasses(uniqueClasses);
    } catch (err) {
      console.error(err);
    }
  };

  /* ================= SUBJECT ================= */
  const selectSubject = (subject) => {
    setSelectedSubject(subject);
    setSelectedClass("");
    setStudents([]);
    setDraftMarks({});
    setImportPreview([]);
  };

 /* ================= CLASS ================= */
const selectClass = async (cls) => {
  if (!selectedSubject) {
    notify("Select a subject first.", "error");
    return;
  }

  setSelectedClass(cls);

  try {
    const id = selected.id;

    const studentsRes = await API.get(`/assessment-students/${id}`, {
      params: { classLevel: cls },
    });

    const list = Array.isArray(studentsRes.data) ? studentsRes.data : [];

    setStudents(list);
    setImportPreview([]);

    // Keep marks already saved: load them once the class list arrives.
    if (selectedSubject?.id) {
      loadExistingMarks(list, selectedSubject.id);
    }
  } catch (err) {
    console.error(err);
  }
};
  /* ================= CHANGE MARK ================= */
  const changeMark = (studentId, value) => {
    const max = selected?.totalMarks || 100;
    const safe = Math.min(Number(value || 0), max);

    setDraftMarks((prev) => ({
      ...prev,
      [studentId]: safe,
    }));
  };

  /* ================= KEY NAV ================= */
  const handleKeyNav = (e, index) => {
    const ids = students.map((s) => s.id);

    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      const nextId = ids[index + 1];
      if (nextId && inputRefs.current[nextId]) {
        inputRefs.current[nextId].focus();
      }
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      const prevId = ids[index - 1];
      if (prevId && inputRefs.current[prevId]) {
        inputRefs.current[prevId].focus();
      }
    }
  };

  /* ================= EXCEL UPLOAD ================= */
  const handleExcelUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();

    reader.onload = (event) => {
      const data = new Uint8Array(event.target.result);
      const workbook = XLSX.read(data, { type: "array" });

      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(sheet);

      const preview = [];

      json.forEach((row) => {
        const id = row["Student ID"];
        const name = (row["Student Name"] || row["Name"] || "").toLowerCase().trim();
        const score = Number(row["Marks"] || row["Score"] || 0);

        let matchedStudent =
          students.find((s) => String(s.id) === String(id)) ||
          students.find((s) => s.name?.toLowerCase().trim() === name);

        if (matchedStudent) {
          preview.push({
            studentId: matchedStudent.id,
            name: matchedStudent.name,
            score,
            matched: true,
          });
        } else {
          preview.push({
            studentId: null,
            name,
            score,
            matched: false,
          });
        }
      });

      setImportPreview(preview);
    };

    reader.readAsArrayBuffer(file);
  };

  /* ================= APPLY IMPORT ================= */
  const applyImportedMarks = () => {
    const map = {};

    importPreview.forEach((row) => {
      if (row.matched && row.studentId) {
        map[row.studentId] = row.score;
      }
    });

    setDraftMarks((prev) => ({ ...prev, ...map }));
    notify(`Applied ${Object.keys(map).length} imported marks. Review them, then save.`);
  };

  /* ================= SAVE ================= */
  const saveAll = async () => {
  if (!selected?.id || !selectedSubject?.id) {
    notify("Select an assessment and a subject first.", "error");
    return;
  }

  setSaving(true);

  try {
    const payload = {
      assessmentId: Number(selected.id),
      subjectId: Number(selectedSubject.id),
      data: students
        .map((s) => ({
          studentId: Number(s.id),
          rawScore: Number(draftMarks[s.id] ?? 0),
        }))
        .filter((m) => !isNaN(m.studentId)),
    };

    const res = await API.post("/marks/save", payload);

    if (res.status === 200 || res.status === 201) {
      notify("Marks saved.");
    } else {
      notify("Save failed: unexpected response from the server.", "error");
    }
  } catch (err) {
    console.error("SAVE ERROR:", err?.response?.data || err.message);
    notify("Marks could not be saved. Try again.", "error");
  } finally {
    setSaving(false);
  }
};

  const locked = isLocked(selected);
  const max = selected?.totalMarks || 100;
  const lockReason = !selected ? "" : selected.status !== "Active" ? "This assessment is not active." : isExpired(selected) ? "This assessment has closed." : isNotStarted(selected) ? "This assessment has not opened yet." : "";
  const matchedCount = importPreview.filter((r) => r.matched).length;
  const entered = students.filter((s) => draftMarks[s.id] !== "" && draftMarks[s.id] != null).length;

  return (
    <Screen>
      <style>{ME_CSS}</style>
      <Toast toast={toast} />
      <PageHeader title="Marks entry" desc={mode === "paper" ? "Pick a main exam, paper and class, then type the marks or import them from Excel. The office releases them to students." : "Pick an assessment, subject and class, then type the marks or import them from Excel."} Icon={PenSquare} />

      {paperExams.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <Tabs value={mode} onChange={setMode} tabs={[{ key: "paper", label: "Main exams (paper and pen)" }, { key: "assessments", label: "Assessments" }]} />
        </div>
      )}

      {mode === "paper" && paperExams.length > 0 ? (
        <PaperMarksEntry exams={paperExams} onReload={() => loadPaperExams(false)} notify={notify} />
      ) : (<>
      <div className="me-steps">
        <Panel title={<StepTitle n={1} done={!!selected}>Assessment</StepTitle>} style={{ alignSelf: "start" }}>
          {assessments.length ? (
            <div className="me-chips">
              {assessments.map((a) => (
                <button key={a.id} type="button" className="me-chip" aria-pressed={selected?.id === a.id} onClick={() => selectAssessment(a)}>{a.name}</button>
              ))}
            </div>
          ) : <EmptyState Icon={ClipboardList} title="No assessments" hint="Assessments created by the admin appear here." />}
        </Panel>
        <Panel title={<StepTitle n={2} done={!!selectedSubject}>Subject</StepTitle>} style={{ alignSelf: "start" }}>
          {!selected ? <p className="dc-muted" style={{ margin: 0, fontSize: 13 }}>Choose an assessment first.</p> : subjects.length ? (
            <div className="me-chips">
              {subjects.map((s) => (
                <button key={s.id} type="button" className="me-chip" aria-pressed={Number(selectedSubject?.id) === Number(s.id)} onClick={() => selectSubject(s)}>{s.name}</button>
              ))}
            </div>
          ) : <EmptyState Icon={BookOpen} title="No subjects" />}
        </Panel>
        <Panel title={<StepTitle n={3} done={!!selectedClass}>Class</StepTitle>} style={{ alignSelf: "start" }}>
          {!selected ? <p className="dc-muted" style={{ margin: 0, fontSize: 13 }}>Choose an assessment first.</p> : (
            <div className="me-chips">
              {classes.map((c, i) => (
                <button key={i} type="button" className="me-chip" aria-pressed={selectedClass === c.studentClass} onClick={() => selectClass(c.studentClass)}>{c.studentClass}</button>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {selected && locked && (
        <div className="dc-inline" data-tone="warning" style={{ marginTop: 0, marginBottom: 20 }}>
          <Lock size={15} style={{ color: "var(--warning)", flexShrink: 0 }} />
          <span className="dc-inline-text">{lockReason} Marks can be viewed but not changed.</span>
        </div>
      )}

      {importPreview.length > 0 && (
        <Panel
          title="Import preview"
          desc={`${matchedCount} of ${importPreview.length} rows matched a student in ${selectedClass || "this class"}.`}
          Icon={FileSpreadsheet}
          actions={<Button variant="primary" Icon={CheckCircle2} disabled={!matchedCount || locked} onClick={applyImportedMarks}>Apply {matchedCount} marks</Button>}
          style={{ marginBottom: 20 }}
        >
          <div className="dc-table-wrap">
            <table className="dc-table" aria-label="Import preview">
              <thead><tr><th>Name</th><th className="dc-num">Score</th><th>Status</th></tr></thead>
              <tbody>
                {importPreview.map((r, i) => (
                  <tr key={i}>
                    <td>{r.name || "—"}</td>
                    <td className="dc-num">{r.score}</td>
                    <td><Badge tone={r.matched ? "success" : "danger"}>{r.matched ? "Matched" : "Not found"}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {students.length > 0 ? (
        <Panel
          title={`Marks · ${selectedSubject?.name || ""}`}
          desc={`${selectedClass} · ${entered} of ${students.length} entered · out of ${max}. Press Enter or the arrow keys to move between boxes.`}
          Icon={Users}
          actions={
            <div className="me-tools">
              <input id="me-file" type="file" accept=".xlsx,.xls" hidden onChange={(e) => { handleExcelUpload(e); e.target.value = ""; }} />
              <Button Icon={Download} onClick={downloadTemplate}>Template</Button>
              <Button Icon={Upload} disabled={locked} onClick={() => document.getElementById("me-file")?.click()}>Import Excel</Button>
              <Button variant="primary" Icon={Save} loading={saving} disabled={saving || locked} onClick={saveAll}>{saving ? "Saving…" : "Save all"}</Button>
            </div>
          }
        >
          {loadingMarks && <p className="dc-muted" role="status" style={{ margin: "0 0 10px", fontSize: 12.5 }}>Loading saved marks…</p>}
          <div className="dc-table-wrap">
            <table className="dc-table me-table" aria-label={`Marks for ${selectedSubject?.name || ""}, ${selectedClass}`}>
              <thead><tr><th>Student</th><th className="dc-num">Marks</th><th className="dc-num">%</th><th>Grade</th></tr></thead>
              <tbody>
                {students.map((s, i) => {
                  const v = draftMarks[s.id];
                  const has = v !== "" && v != null;
                  const pct = has ? Math.round((Number(v) / max) * 1000) / 10 : null;
                  const grade = pct == null ? null : getGrade(pct);
                  return (
                    <tr key={s.id}>
                      <td>{s.name}</td>
                      <td className="dc-num">
                        <input
                          ref={(el) => { inputRefs.current[s.id] = el; }}
                          className="dc-input me-score"
                          inputMode="decimal"
                          aria-label={`Marks for ${s.name}`}
                          value={draftMarks[s.id] || ""}
                          onChange={(e) => changeMark(s.id, e.target.value)}
                          onKeyDown={(e) => handleKeyNav(e, i)}
                          disabled={locked}
                        />
                      </td>
                      <td className="dc-num">{pct == null ? "—" : `${pct}%`}</td>
                      <td>{grade ? <Badge tone={grade.tone}>{grade.g}</Badge> : <span className="dc-muted">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : selected ? (
        <Panel><EmptyState Icon={ListChecks} title="Pick a subject and class" hint="The class list with mark boxes appears here." /></Panel>
      ) : null}
      </>)}
    </Screen>
  );
}
