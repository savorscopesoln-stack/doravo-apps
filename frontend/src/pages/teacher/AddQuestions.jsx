import React, { useState, useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import {
  CircleDot, PenLine, Star, Clock, FileText, Paperclip, Plus, Pencil, Trash2, Check, X,
  ClipboardList, AlertTriangle, Download, ListChecks, Music, Palette, CalendarClock, Upload, GraduationCap,
} from "lucide-react";
import API, { resolveFileUrl } from "../../api";
import useModules from "../../hooks/useModules";
import { LmsSharePanel } from "../../components/eassessment/LmsShare";
import ModelAnswerPad from "../../components/music/ModelAnswerPad";
import { splitAnswer } from "../../utils/musicAnswer";
import { Screen, PageHeader, Panel, Badge, Button, EmptyState, Toast, Switch, ConfirmProvider, useConfirm } from "../../components/dashboard/DashboardKit";

const AQ_CSS = `
.aq-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: start; }
.aq-form { min-width: 0; }
.aq-stack { display: grid; gap: 16px; }
.aq-settings { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-bottom: 20px; }
.aq-setting { display: flex; gap: 14px; align-items: flex-start; padding: 16px; background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); }
.aq-setting[data-on="true"] { border-color: color-mix(in srgb, var(--primary) 40%, var(--border)); background: color-mix(in srgb, var(--primary-tint) 50%, var(--card)); }
.aq-setting-icon { width: 34px; height: 34px; border-radius: 9px; display: grid; place-items: center; background: var(--hover); color: var(--text-secondary); flex: none; }
.aq-setting[data-on="true"] .aq-setting-icon { background: var(--primary-tint); color: var(--primary); }
.aq-setting h4 { margin: 0; font-size: 13.5px; font-weight: 600; color: var(--text); }
.aq-setting p { margin: 3px 0 0; font-size: 12.5px; line-height: 1.5; color: var(--text-secondary); }
.aq-setting em { display: block; margin-top: 4px; font-style: normal; font-size: 12px; color: var(--text-muted); }
.aq-seg { display: inline-grid; grid-template-columns: 1fr 1fr; padding: 3px; gap: 3px; background: var(--hover); border: 1px solid var(--border); border-radius: 10px; width: 100%; }
.aq-seg button { height: 34px; border: 0; border-radius: 7px; background: transparent; color: var(--text-secondary); font: inherit; font-size: 13px; font-weight: 500; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; }
.aq-seg button[aria-pressed="true"] { background: var(--card); color: var(--text); box-shadow: var(--shadow-sm); }
.aq-opts { display: grid; gap: 8px; }
.aq-opt { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; gap: 8px; align-items: center; }
.aq-bubble { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 600; border: 1px solid var(--border); background: var(--card); color: var(--text-secondary); }
.aq-bubble[data-correct="true"] { background: var(--success-tint); border-color: color-mix(in srgb, var(--success) 45%, transparent); color: var(--success); }
button.aq-bubble { cursor: pointer; font-family: inherit; }
.aq-opt .dc-input[data-correct="true"] { border-color: color-mix(in srgb, var(--success) 45%, var(--border)); }
.aq-section-head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
.aq-section-head b { font-size: 13px; font-weight: 600; color: var(--text); display: inline-flex; align-items: center; gap: 6px; }
.aq-section-head span { font-size: 12px; color: var(--text-muted); }
.aq-thumbs { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }
.aq-thumb { position: relative; }
.aq-thumb img { width: 84px; height: 84px; object-fit: cover; border-radius: 8px; border: 1px solid var(--border); display: block; background: var(--hover); }
.aq-thumb[data-pending="true"] img { border-style: dashed; border-color: var(--primary); }
.aq-thumb button { position: absolute; top: -6px; right: -6px; width: 22px; height: 22px; border-radius: 50%; border: 1px solid var(--border); background: var(--card); color: var(--text-secondary); display: grid; place-items: center; cursor: pointer; box-shadow: var(--shadow-sm); }
.aq-thumb button:hover { color: var(--destructive); border-color: var(--destructive); }
.aq-code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; padding: 1px 5px; border-radius: 5px; background: var(--hover); border: 1px solid var(--border); color: var(--text); }
.aq-q { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 14px 16px; background: var(--card); }
.aq-q[data-editing="true"] { border-color: var(--warning); box-shadow: 0 0 0 3px var(--warning-tint); }
.aq-q[data-review="true"] { border-color: color-mix(in srgb, var(--warning) 50%, var(--border)); }
.aq-q-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
.aq-q-head > div { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.aq-q-n { font-size: 12.5px; font-weight: 600; color: var(--text); font-variant-numeric: tabular-nums; }
.aq-q-text { margin: 0 0 12px; font-size: 14px; line-height: 1.55; color: var(--text); white-space: pre-wrap; }
.aq-q-opts { display: grid; gap: 6px; margin-bottom: 12px; }
.aq-q-opt { display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 8px; border: 1px solid var(--border); font-size: 13px; color: var(--text); }
.aq-q-opt[data-correct="true"] { background: var(--success-tint); border-color: color-mix(in srgb, var(--success) 35%, transparent); }
.aq-q-opt .aq-bubble { width: 24px; height: 24px; font-size: 11px; flex: none; }
.aq-q-opt small { margin-left: auto; color: var(--success); font-size: 12px; font-weight: 500; display: inline-flex; align-items: center; gap: 4px; flex: none; }
.aq-guide { border: 1px solid var(--border); background: var(--hover); border-radius: 8px; padding: 10px 12px; margin-bottom: 12px; }
.aq-guide b { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: var(--text-secondary); margin-bottom: 4px; }
.aq-guide p { margin: 0; font-size: 13px; line-height: 1.55; color: var(--text); white-space: pre-wrap; }
.aq-q-actions { display: flex; gap: 8px; justify-content: flex-end; border-top: 1px solid var(--border); padding-top: 10px; }
.aq-row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
@media (max-width: 1100px) { .aq-layout { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 760px) { .aq-settings { grid-template-columns: minmax(0, 1fr); } }
`;

/* ── Field wrapper ── */
function Field({ label, hint, required, htmlFor, children }) {
  return (
    <div className="dc-field">
      <label className="dc-field-label" htmlFor={htmlFor}>
        {label}{required && <span style={{ color: "var(--destructive)", marginLeft: 3 }} aria-hidden="true">*</span>}
      </label>
      {children}
      {hint && <span className="dc-field-hint">{hint}</span>}
    </div>
  );
}

function PaperSetting({ on, Icon, title, desc, note, busy, onToggle, label }) {
  return (
    <div className="aq-setting" data-on={on ? "true" : undefined}>
      <span className="aq-setting-icon"><Icon size={17} /></span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <h4>{title}</h4>
        <p>{desc}</p>
        {note && <em role="status">{note}</em>}
      </div>
      <Switch checked={on} onChange={onToggle} label={label} disabled={busy} />
    </div>
  );
}

export default function AddQuestions() {
  return (
    <ConfirmProvider>
      <AddQuestionsPage />
    </ConfirmProvider>
  );
}

function AddQuestionsPage() {
  const { id } = useParams();
  const askConfirm = useConfirm();
  const [toast, setToast] = useState(null);
  const { has: hasModule } = useModules();
  const notify = (msg, type = "success") => { setToast({ msg, type, id: Date.now() }); setTimeout(() => setToast(null), 3200); };

  /* ── State ── */
  const [question, setQuestion] = useState("");
  const [marks, setMarks] = useState(1);
  const [timeLimit, setTimeLimit] = useState(60);
  const [questionType, setQuestionType] = useState("mcq");
  const [options, setOptions] = useState([
    { label: "A", text: "" },
    { label: "B", text: "" },
    { label: "C", text: "" },
    { label: "D", text: "" },
  ]);
  const [correctAnswer, setCorrectAnswer] = useState("");
  const [essayAnswer, setEssayAnswer] = useState("");
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [assessment, setAssessment] = useState(null);
  // music paper: the setter's model-answer drawing for the question being added/edited
  const [modelSheets, setModelSheets] = useState([]);   // [{png,tpl}]
  const [modelTouched, setModelTouched] = useState(false); // only saved when the setter changed it
  const [modelKey, setModelKey] = useState(0);            // remounts the pad when switching question
  const [musicBusy, setMusicBusy] = useState(false);
  const [musicNote, setMusicNote] = useState("");
  const [artBusy, setArtBusy] = useState(false);
  const [artNote, setArtNote] = useState("");

  /* ── Images attached to the question currently being drafted ── */
  const [pendingImageFiles, setPendingImageFiles] = useState([]); // File[] not yet uploaded
  const [existingImages, setExistingImages] = useState([]); // [{id, image_url}] already saved (when editing)
  const [uploadingImages, setUploadingImages] = useState(false);
  const imageInputRef = useRef(null);

  /* ── Word document import ── */
  const [docFile, setDocFile] = useState(null);
  const [docImporting, setDocImporting] = useState(false);
  const [docError, setDocError] = useState("");
  const [parsedQuestions, setParsedQuestions] = useState(null); // null = no preview open
  const [savingImport, setSavingImport] = useState(false);
  const docInputRef = useRef(null);

  /* ── Deadline ── */
  // "Music paper" switch: marks this paper as one whose answers need drawing
  // (staves, notes, rests). Students then get a button that unlocks the pad.
  const toggleMusicPaper = async () => {
    if (!assessment || musicBusy) return;
    const next = !assessment.music_paper;
    setMusicBusy(true);
    setMusicNote("");
    try {
      await API.put(`/e-assessments/${id}/music-paper`, { enabled: next });
      setAssessment((a) => ({ ...a, music_paper: next }));
      setMusicNote(next ? "Drawing tools are on for students." : "Drawing tools are off.");
    } catch (err) {
      setMusicNote(err?.response?.data?.message || "Couldn't change the music paper setting.");
    } finally {
      setMusicBusy(false);
    }
  };

  // "Art & Craft paper" switch: same idea for Art & Craft — students get a
  // drawing / colouring pad on the essay questions.
  const toggleArtPaper = async () => {
    if (!assessment || artBusy) return;
    const next = !assessment.art_paper;
    setArtBusy(true);
    setArtNote("");
    try {
      await API.put(`/e-assessments/${id}/art-paper`, { enabled: next });
      setAssessment((a) => ({ ...a, art_paper: next }));
      setArtNote(next ? "Drawing tools are on for students." : "Drawing tools are off.");
    } catch (err) {
      setArtNote(err?.response?.data?.message || "Couldn't change the art & craft paper setting.");
    } finally {
      setArtBusy(false);
    }
  };

  const deadline = assessment?.questions_deadline ? new Date(assessment.questions_deadline) : null;
  const deadlinePassed = !!deadline && deadline.getTime() < Date.now();

  const fetchAssessment = async () => {
    try {
      const res = await API.get(`/e-assessments/${id}`);
      setAssessment(res.data?.assessment || res.data || null);
    } catch (err) {
      console.error("FETCH ASSESSMENT ERROR:", err);
    }
  };

  /* ── Fetch ── */
  const fetchQuestions = async () => {
  try {
    const res = await API.get(`/e-assessments/${id}/questions`);

    const questionsData = Array.isArray(res.data)
      ? res.data
      : res.data.questions || [];

    setQuestions(questionsData);

  } catch (err) {
    console.error("FETCH QUESTIONS ERROR:", err);

    setQuestions([]);

    notify(err?.response?.data?.message || "Questions could not be loaded.", "error");
  }
};

  useEffect(() => { if (id) { fetchQuestions(); fetchAssessment(); } }, [id]);

  /* ── Helpers ── */
  const updateOption = (index, value) => {
    const updated = [...options];
    updated[index].text = value;
    setOptions(updated);
  };

  const resetForm = () => {
    setQuestion(""); setMarks(1); setTimeLimit(60);
    setQuestionType("mcq");
    setOptions([
      { label: "A", text: "" }, { label: "B", text: "" },
      { label: "C", text: "" }, { label: "D", text: "" },
    ]);
    setCorrectAnswer(""); setEssayAnswer(""); setEditingId(null);
    setModelSheets([]); setModelTouched(false); setModelKey((k) => k + 1);
    setPendingImageFiles([]); setExistingImages([]);
    if (imageInputRef.current) imageInputRef.current.value = "";
  };

  /* ── Images ── */
  const handleImageFilesChosen = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length) setPendingImageFiles((prev) => [...prev, ...files]);
    e.target.value = ""; // allow re-selecting the same file later
  };

  const removePendingImage = (index) => {
    setPendingImageFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const uploadImagesFor = async (questionId, files) => {
    if (!files.length) return;
    const formData = new FormData();
    files.forEach((f) => formData.append("images", f));
    setUploadingImages(true);
    try {
      await API.post(`/e-assessments/questions/${questionId}/images`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
    } catch (err) {
      notify(err?.response?.data?.message || "The question was saved, but the images could not be attached.", "error");
    } finally {
      setUploadingImages(false);
    }
  };

  const deleteExistingImage = async (imageId) => {
    if (!editingId) return;
    if (!(await askConfirm("Remove this image from the question?", { confirmLabel: "Remove", danger: true }))) return;
    try {
      await API.delete(`/e-assessments/questions/${editingId}/images/${imageId}`);
      setExistingImages((prev) => prev.filter((img) => img.id !== imageId));
      fetchQuestions();
    } catch {
      notify("The image could not be removed.", "error");
    }
  };

  /* ── Save ── */
const submitQuestion = async () => {
  if (deadlinePassed && !editingId) {
    return notify(`The deadline to add questions passed on ${deadline.toLocaleString()}.`, "error");
  }

  if (!question.trim()) {
    return notify("Enter the question text.", "error");
  }

  if (questionType === "mcq" && !correctAnswer) {
    return notify("Mark the correct option.", "error");
  }

  try {
    setLoading(true);

    const payload = {
      question_text: question,
      marks: Number(marks),
      time_limit: Number(timeLimit),
      question_type: questionType,

      // MCQ only
      options: questionType === "mcq" ? options : [],
      correct_answer:
        questionType === "mcq"
          ? correctAnswer
          : null,

      // Essay only
      marking_guide:
        questionType === "essay"
          ? essayAnswer
          : null,
    };

    if (editingId) {
      await API.put(
        `/e-assessments/questions/${editingId}`,
        payload
      );
      if (pendingImageFiles.length) {
        await uploadImagesFor(editingId, pendingImageFiles);
      }

      if (modelTouched && questionType === "essay") {
        await API.put(`/e-assessments/questions/${editingId}/model-sheet`, { sheets: modelSheets });
      }

      notify("Question updated.");
    } else {
      const createRes = await API.post(
        `/e-assessments/${id}/questions`,
        payload
      );
      const newQuestionId = createRes?.data?.question_id;
      if (newQuestionId && pendingImageFiles.length) {
        await uploadImagesFor(newQuestionId, pendingImageFiles);
      }

      if (modelTouched && questionType === "essay" && newQuestionId) {
        await API.put(`/e-assessments/questions/${newQuestionId}/model-sheet`, { sheets: modelSheets });
      }

      notify("Question added.");
    }

    resetForm();
    fetchQuestions();

  } catch (err) {
    console.error(err);

    notify(err?.response?.data?.message || "The question could not be saved.", "error");
  } finally {
    setLoading(false);
  }
};

  /* ── Edit ── */
  const editQuestion = (q) => {
  setEditingId(q.id);
  setQuestion(q.question_text || "");
  setMarks(q.marks || 1);
  setTimeLimit(q.time_limit || 60);
  setQuestionType(q.question_type || "mcq");

  setOptions(
    q.options?.length
      // Options come back from the API as {option_label, option_text} —
      // normalize to {label, text}, which is what the option-editing form
      // (and the "mark as correct" comparison against correctAnswer) uses.
      ? q.options.map((o) => ({
          label: o.label ?? o.option_label ?? "",
          text: o.text ?? o.option_text ?? "",
        }))
      : [
          { label: "A", text: "" },
          { label: "B", text: "" },
          { label: "C", text: "" },
          { label: "D", text: "" },
        ]
  );

  setCorrectAnswer(q.correct_answer || "");

  // Essay marking guide
  setEssayAnswer(q.marking_guide || "");
  setModelSheets(splitAnswer(q.model_answer_sheet).sheets);
  setModelTouched(false);
  setModelKey((k) => k + 1);

  setPendingImageFiles([]);
  setExistingImages(Array.isArray(q.images) ? q.images : []);
  if (imageInputRef.current) imageInputRef.current.value = "";

  window.scrollTo({
    top: 0,
    behavior: "smooth",
  });
};

  /* ── Delete ── */
  const deleteQuestion = async (qid) => {
    if (!(await askConfirm("Delete this question? This cannot be undone.", { confirmLabel: "Delete", danger: true }))) return;
    try {
      await API.delete(`/e-assessments/questions/${qid}`);
      fetchQuestions();
    } catch (err) {
      notify(err?.response?.data?.message || "The question could not be deleted.", "error");
    }
  };

  /* ── Word document import ── */
  const handleDocFileChosen = (e) => {
    const file = e.target.files?.[0] || null;
    setDocFile(file);
    setDocError("");
    e.target.value = "";
  };

  const runDocImport = async () => {
    if (!docFile) return;
    if (deadlinePassed) {
      return notify(`The deadline to add questions passed on ${deadline.toLocaleString()}.`, "error");
    }
    setDocImporting(true);
    setDocError("");
    try {
      const formData = new FormData();
      formData.append("file", docFile);
      const res = await API.post(`/e-assessments/${id}/questions/import-docx`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const parsed = res?.data?.questions || [];
      if (!parsed.length) {
        setDocError(res?.data?.warning || "No questions were recognised in this document.");
        return;
      }
      setParsedQuestions(parsed);
      setDocFile(null);
      if (docInputRef.current) docInputRef.current.value = "";
    } catch (err) {
      setDocError(err?.response?.data?.message || "That document could not be read.");
    } finally {
      setDocImporting(false);
    }
  };

  const updateParsedQuestion = (index, patch) => {
    setParsedQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  };

  const updateParsedOption = (qIndex, optIndex, text) => {
    setParsedQuestions((prev) => prev.map((q, i) => {
      if (i !== qIndex) return q;
      const options = q.options.map((o, oi) => (oi === optIndex ? { ...o, text } : o));
      return { ...q, options };
    }));
  };

  const removeParsedImage = (qIndex, imgIndex) => {
    setParsedQuestions((prev) => prev.map((q, i) => {
      if (i !== qIndex) return q;
      return { ...q, images: q.images.filter((_, ii) => ii !== imgIndex) };
    }));
  };

  const removeParsedQuestion = (index) => {
    setParsedQuestions((prev) => prev.filter((_, i) => i !== index));
  };

  const confirmImport = async () => {
    if (!parsedQuestions || !parsedQuestions.length) return;
    setSavingImport(true);
    try {
      const res = await API.post(`/e-assessments/${id}/questions/bulk`, { questions: parsedQuestions });
      notify(`Imported ${res?.data?.imported ?? parsedQuestions.length} question${(res?.data?.imported ?? parsedQuestions.length) === 1 ? "" : "s"}.`);
      setParsedQuestions(null);
      fetchQuestions();
    } catch (err) {
      notify(err?.response?.data?.message || "The import failed.", "error");
    } finally {
      setSavingImport(false);
    }
  };

  const mcqCount = questions.filter(q => (q.question_type || "mcq") === "mcq").length;
  const essayCount = questions.filter(q => q.question_type === "essay").length;
  const totalMarks = questions.reduce((sum, q) => sum + Number(q.marks || 0), 0);

  const blockedNew = deadlinePassed && !editingId;
  const correctText = options.find((o) => o.label === correctAnswer)?.text;

  return (
    <Screen>
      <style>{AQ_CSS}</style>
      <Toast toast={toast} />
      <PageHeader
        title="Questions"
        desc={assessment ? [assessment.title, assessment.subject].filter(Boolean).join(" · ") : "Build the question paper for this assessment."}
        Icon={ListChecks}
        actions={
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <Badge><CircleDot size={12} />{mcqCount} MCQ</Badge>
            <Badge><PenLine size={12} />{essayCount} essay</Badge>
            <Badge><Star size={12} />{totalMarks} marks</Badge>
          </div>
        }
      />

      {deadline && (
        <div className="dc-inline" data-tone={deadlinePassed ? "danger" : "info"} style={{ marginTop: 0, marginBottom: 20 }}>
          {deadlinePassed
            ? <AlertTriangle size={15} style={{ color: "var(--destructive)", flexShrink: 0 }} />
            : <CalendarClock size={15} style={{ color: "var(--info)", flexShrink: 0 }} />}
          <span className="dc-inline-text">
            {deadlinePassed
              ? `The deadline to add questions passed on ${deadline.toLocaleString()}. You can still view and edit existing questions.`
              : `Questions can be added until ${deadline.toLocaleString()}.`}
          </span>
        </div>
      )}

      {assessment && (
        <div className="aq-settings">
          <PaperSetting
            on={!!assessment.music_paper}
            Icon={Music}
            title="Music paper"
            label="Music paper: unlock drawing tools for students"
            busy={musicBusy}
            onToggle={toggleMusicPaper}
            note={musicNote}
            desc={assessment.music_paper
              ? "On. Essay questions give students a drawing pad for staves, notes and rests."
              : /music/i.test(assessment.subject || "")
                ? "This looks like a Music subject. Turn it on so students can draw staves and notes."
                : "Off. Turn it on if students must draw or write music notation."}
          />
          <PaperSetting
            on={!!assessment.art_paper}
            Icon={Palette}
            title="Art & Craft paper"
            label="Art and Craft paper: unlock drawing tools for students"
            busy={artBusy}
            onToggle={toggleArtPaper}
            note={artNote}
            desc={assessment.art_paper
              ? "On. Essay questions give students a drawing pad with brushes, colours, shapes and fill."
              : /\b(art|arts|craft|crafts|creative arts?)\b/i.test(assessment.subject || "")
                ? "This looks like an Art & Craft subject. Turn it on so students can draw and colour."
                : "Off. Turn it on if students must sketch, design or colour their answers."}
          />
        </div>
      )}

      {assessment && hasModule("lms") && (
        <Panel title="LMS coursework" Icon={GraduationCap} desc="Take part of this assessment's final mark from the students' LMS course total.">
          <LmsSharePanel bare eAssessmentId={id} showToast={notify} />
        </Panel>
      )}

      <Panel
        title="Import from a Word document"
        Icon={FileText}
        desc="Upload a .docx instead of typing. You review every question before it is saved."
        actions={
          <a className="dc-btn dc-btn-secondary dc-btn-sm" href="/templates/question-import-template.docx" download="question-import-template.docx" style={{ textDecoration: "none" }}>
            <Download size={14} /> Template
          </a>
        }
        style={{ marginBottom: 20 }}
      >
        <p style={{ margin: "0 0 14px", fontSize: 13, lineHeight: 1.65, color: "var(--text-secondary)" }}>
          Start each question with <code className="aq-code">Q1:</code>, list options as <code className="aq-code">A) …</code> <code className="aq-code">B) …</code>,
          and mark the right one with <code className="aq-code">Answer: A</code>. Write <code className="aq-code">[Essay]</code> for an essay question,
          with an optional <code className="aq-code">Marking guide: …</code> line. Diagrams in the document are picked up automatically.
        </p>
        <div className="aq-row">
          <input ref={docInputRef} id="aq-doc" type="file" accept=".docx" onChange={handleDocFileChosen} hidden />
          <Button Icon={Upload} onClick={() => docInputRef.current?.click()} disabled={deadlinePassed}>
            {docFile ? "Choose another file" : "Choose .docx"}
          </Button>
          {docFile && <span style={{ fontSize: 13, color: "var(--text)" }}>{docFile.name}</span>}
          <Button variant="primary" loading={docImporting} disabled={!docFile || docImporting || deadlinePassed} onClick={runDocImport}>
            {docImporting ? "Reading document…" : "Read document"}
          </Button>
        </div>
        {docError && (
          <div className="dc-inline" data-tone="danger" role="alert">
            <AlertTriangle size={15} style={{ color: "var(--destructive)", flexShrink: 0 }} />
            <span className="dc-inline-text">{docError}</span>
          </div>
        )}
      </Panel>

      {Array.isArray(parsedQuestions) && (
        <Panel
          title={`Review imported questions (${parsedQuestions.length})`}
          Icon={ClipboardList}
          desc="Fix anything the reader got wrong, then import."
          actions={
            <div style={{ display: "flex", gap: 8 }}>
              <Button onClick={() => setParsedQuestions(null)}>Discard</Button>
              <Button variant="primary" loading={savingImport} disabled={savingImport || !parsedQuestions.length} onClick={confirmImport}>
                {savingImport ? "Importing…" : `Import ${parsedQuestions.length} question${parsedQuestions.length !== 1 ? "s" : ""}`}
              </Button>
            </div>
          }
          style={{ marginBottom: 20 }}
        >
          <div className="aq-stack">
            {parsedQuestions.map((q, i) => (
              <div key={i} className="aq-q" data-review={q.needs_review ? "true" : undefined}>
                <div className="aq-q-head">
                  <div>
                    <span className="aq-q-n">Q{i + 1}</span>
                    <Badge>{q.question_type === "mcq" ? "MCQ" : "Essay"}</Badge>
                    {q.needs_review && !q.correct_answer && <Badge tone="warning"><AlertTriangle size={12} />No answer found. Set one.</Badge>}
                  </div>
                  <Button size="sm" Icon={Trash2} onClick={() => removeParsedQuestion(i)}>Remove</Button>
                </div>
                <div className="aq-stack" style={{ gap: 10 }}>
                  <textarea className="dc-input dc-textarea" aria-label={`Question ${i + 1} text`} value={q.question_text} onChange={(e) => updateParsedQuestion(i, { question_text: e.target.value })} rows={2} />
                  <label className="aq-row" style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                    Marks
                    <input className="dc-input" type="number" min={1} value={q.marks} onChange={(e) => updateParsedQuestion(i, { marks: Number(e.target.value) })} style={{ width: 80 }} />
                  </label>
                  {q.question_type === "mcq" ? (
                    <div className="aq-opts">
                      {q.options.map((opt, oi) => (
                        <div key={opt.label} className="aq-opt" style={{ gridTemplateColumns: "30px minmax(0, 1fr)" }}>
                          <button type="button" className="aq-bubble" data-correct={q.correct_answer === opt.label ? "true" : undefined} onClick={() => updateParsedQuestion(i, { correct_answer: opt.label })} title="Mark as correct" aria-pressed={q.correct_answer === opt.label} aria-label={`Mark option ${opt.label} as correct`}>
                            {opt.label}
                          </button>
                          <input className="dc-input" aria-label={`Option ${opt.label}`} value={opt.text} onChange={(e) => updateParsedOption(i, oi, e.target.value)} />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <textarea className="dc-input dc-textarea" aria-label="Marking guide" value={q.marking_guide || ""} onChange={(e) => updateParsedQuestion(i, { marking_guide: e.target.value })} rows={2} placeholder="Marking guide (optional)" />
                  )}
                  {Array.isArray(q.images) && q.images.length > 0 && (
                    <div className="aq-thumbs" style={{ marginTop: 0 }}>
                      {q.images.map((imgUrl, ii) => (
                        <div key={ii} className="aq-thumb">
                          <img src={resolveFileUrl(imgUrl)} alt="Detected diagram" />
                          <button type="button" onClick={() => removeParsedImage(i, ii)} aria-label="Remove image"><X size={11} /></button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <div className="aq-layout">
        <Panel
          className="aq-form"
          title={editingId ? "Edit question" : "New question"}
          Icon={editingId ? Pencil : Plus}
          desc={editingId ? "Update the details, then save." : "Fill in the details to add a question."}
          actions={editingId ? <Badge tone="warning">Editing</Badge> : null}
          aria-label="Question form"
        >
          <div className="aq-stack">
            <div className="aq-seg" role="group" aria-label="Question type">
              <button type="button" aria-pressed={questionType === "mcq"} onClick={() => setQuestionType("mcq")}><CircleDot size={15} />Multiple choice</button>
              <button type="button" aria-pressed={questionType === "essay"} onClick={() => setQuestionType("essay")}><PenLine size={15} />Essay or written</button>
            </div>

            <Field label="Question text" required htmlFor="aq-text">
              <textarea id="aq-text" className="dc-input dc-textarea" placeholder="Type the question" value={question} onChange={(e) => setQuestion(e.target.value)} rows={4} />
            </Field>

            <div className="dc-form-2">
              <Field label="Marks" hint="Points for this question" htmlFor="aq-marks">
                <input id="aq-marks" className="dc-input" type="number" min={1} value={marks} onChange={(e) => setMarks(e.target.value)} />
              </Field>
              <Field label="Time limit" hint="Seconds for this question" htmlFor="aq-time">
                <input id="aq-time" className="dc-input" type="number" min={10} placeholder="60" value={timeLimit} onChange={(e) => setTimeLimit(e.target.value)} />
              </Field>
            </div>

            {questionType === "mcq" && (
              <div>
                <div className="aq-section-head"><b>Answer options</b><span>Fill all four, then mark the correct one</span></div>
                <div className="aq-opts">
                  {options.map((opt, i) => {
                    const on = correctAnswer === opt.label;
                    return (
                      <div key={opt.label} className="aq-opt">
                        <span className="aq-bubble" data-correct={on ? "true" : undefined}>{opt.label}</span>
                        <input className="dc-input" type="text" value={opt.text} placeholder={`Option ${opt.label}`} aria-label={`Option ${opt.label}`} data-correct={on ? "true" : undefined} onChange={(e) => updateOption(i, e.target.value)} />
                        <Button size="sm" variant={on ? "primary" : "secondary"} Icon={on ? Check : undefined} aria-pressed={on} onClick={() => setCorrectAnswer(opt.label)}>
                          {on ? "Correct" : "Mark correct"}
                        </Button>
                      </div>
                    );
                  })}
                </div>
                {correctAnswer && (
                  <div className="dc-inline" data-tone="success">
                    <Check size={15} style={{ color: "var(--success)", flexShrink: 0 }} />
                    <span className="dc-inline-text">Correct answer: option {correctAnswer}{correctText ? `, “${correctText}”` : ""}</span>
                  </div>
                )}
              </div>
            )}

            {questionType === "essay" && (
              <div>
                <div className="aq-section-head"><b>Marking guide</b><span>Optional. Helps markers grade consistently.</span></div>
                <textarea className="dc-input dc-textarea" aria-label="Marking guide" placeholder="Describe the expected answer or the key points to look for" value={essayAnswer} onChange={(e) => setEssayAnswer(e.target.value)} rows={5} style={{ minHeight: 120 }} />
                {(assessment?.music_paper || assessment?.art_paper) && (
                  <div style={{ marginTop: 12 }}>
                    <ModelAnswerPad
                      key={modelKey}
                      kind={assessment?.art_paper && !assessment?.music_paper ? "art" : "music"}
                      initialSheets={modelSheets}
                      onChange={(sheets) => { setModelSheets(sheets); setModelTouched(true); }}
                    />
                  </div>
                )}
              </div>
            )}

            <div>
              <div className="aq-section-head"><b><Paperclip size={14} />Diagrams and images</b><span>Optional</span></div>
              <input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple onChange={handleImageFilesChosen} style={{ display: "none" }} />
              <Button size="sm" Icon={Plus} onClick={() => imageInputRef.current?.click()}>Add image</Button>
              {(existingImages.length > 0 || pendingImageFiles.length > 0) && (
                <div className="aq-thumbs">
                  {existingImages.map((img) => (
                    <div key={`existing-${img.id}`} className="aq-thumb">
                      <img src={resolveFileUrl(img.image_url)} alt="Question diagram" />
                      <button type="button" onClick={() => deleteExistingImage(img.id)} aria-label="Remove image" title="Remove image"><X size={11} /></button>
                    </div>
                  ))}
                  {pendingImageFiles.map((file, i) => (
                    <div key={`pending-${i}`} className="aq-thumb" data-pending="true">
                      <img src={URL.createObjectURL(file)} alt="Not uploaded yet" />
                      <button type="button" onClick={() => removePendingImage(i)} aria-label="Remove image" title="Remove"><X size={11} /></button>
                    </div>
                  ))}
                </div>
              )}
              {uploadingImages && <p className="dc-muted" role="status" style={{ fontSize: 12.5, margin: "8px 0 0" }}>Uploading images…</p>}
            </div>

            <div className="aq-row" style={{ borderTop: "1px solid var(--border)", paddingTop: 16 }}>
              <Button variant="primary" Icon={editingId ? Check : Plus} loading={loading} disabled={loading || blockedNew} onClick={submitQuestion}>
                {loading ? "Saving…" : blockedNew ? "Deadline passed" : editingId ? "Save changes" : "Add question"}
              </Button>
              {editingId && <Button onClick={resetForm}>Cancel</Button>}
            </div>
          </div>
        </Panel>

        <Panel title="Question bank" Icon={ClipboardList} desc={`${questions.length} question${questions.length !== 1 ? "s" : ""} · ${totalMarks} marks`}>
          {questions.length === 0 ? (
            <EmptyState Icon={ClipboardList} title="No questions yet" hint="Add your first question with the form, or import a Word document." />
          ) : (
            <div className="aq-stack" style={{ gap: 12 }}>
              {questions.map((q, index) => {
                const isMcq = (q.question_type || "mcq") === "mcq";
                return (
                  <article key={q.id} className="aq-q" data-editing={editingId === q.id ? "true" : undefined}>
                    <div className="aq-q-head">
                      <div>
                        <span className="aq-q-n">Q{index + 1}</span>
                        <Badge tone={isMcq ? undefined : "info"}>{isMcq ? <CircleDot size={12} /> : <PenLine size={12} />}{isMcq ? "MCQ" : "Essay"}</Badge>
                      </div>
                      <div>
                        <Badge><Star size={12} />{q.marks} {Number(q.marks) === 1 ? "mark" : "marks"}</Badge>
                        <Badge><Clock size={12} />{q.time_limit || 60}s</Badge>
                      </div>
                    </div>

                    <p className="aq-q-text">{q.question_text}</p>

                    {Array.isArray(q.images) && q.images.length > 0 && (
                      <div className="aq-thumbs" style={{ margin: "0 0 12px" }}>
                        {q.images.map((img) => (
                          <div key={img.id} className="aq-thumb"><img src={resolveFileUrl(img.image_url)} alt="Question diagram" style={{ width: 72, height: 72 }} /></div>
                        ))}
                      </div>
                    )}

                    {isMcq && q.options && q.options.length > 0 && (
                      <div className="aq-q-opts">
                        {q.options.map((opt) => {
                          const isCorrect = opt.label === q.correct_answer || opt.option_label === q.correct_answer;
                          return (
                            <div key={opt.label || opt.option_label} className="aq-q-opt" data-correct={isCorrect ? "true" : undefined}>
                              <span className="aq-bubble" data-correct={isCorrect ? "true" : undefined}>{opt.label || opt.option_label}</span>
                              <span>{opt.text || opt.option_text || "—"}</span>
                              {isCorrect && <small><Check size={12} />Correct</small>}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {!isMcq && (
                      <div className="aq-guide">
                        <b><PenLine size={13} />Marking guide</b>
                        <p>{q.marking_guide?.trim() ? q.marking_guide : "No marking guide for this question."}</p>
                      </div>
                    )}

                    <div className="aq-q-actions">
                      <Button size="sm" Icon={Pencil} onClick={() => editQuestion(q)}>Edit</Button>
                      <Button size="sm" Icon={Trash2} onClick={() => deleteQuestion(q.id)}>Delete</Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </Panel>
      </div>
    </Screen>
  );
}
