import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  NotebookPen, AlertTriangle, Plus, FileText, Download, Send, CheckCircle2, Undo2, MessageSquare, Trash2, Save,
  BookOpen, ClipboardList, Settings, ArrowLeft, ListChecks, Library, FileSpreadsheet, FileType2,
} from "lucide-react";
import API from "../../api";
import { Screen, PageHeader, Panel, EmptyState, Skeleton, Button, Badge, Tabs, MetricStrip, ConfirmProvider, useConfirm } from "../dashboard/DashboardKit";
import { downloadServerGet } from "../../utils/serverPdf";
import LessonApproaches from "./LessonApproaches";
import { plural, STATUS_TONE, STATUS_LABEL, listToText, textToList, parseOutline, toOutline, capacityNote, docTitle, fmtDate } from "./profDocsUtil";

/* =========================================================================
   PROFESSIONAL DOCUMENTS (update 27)  /teacher/professional-documents and /professional-documents
   Schemes of work, lesson plans and records of work in the format of the school type (GET /prof-docs/meta):
   KICD CBE, DTE, CDACC CBET (learning + session plans), KNEC, Cambridge, Edexcel, IB MYP, American.
   Teachers: My documents, New scheme of work (from the curriculum library), the editor, submit.
   Reviewers (office page "Professional Documents", or teachers named in Settings): Review queue (comment,
   return, approve), Submission report (who has not submitted), Curriculum library (school designs).
   Office: Settings (reviewers, term weeks, half-term weeks).
========================================================================= */

const errMsg = (e, fallback) => e?.response?.data?.message || e?.message || fallback;
const CSS = `
.pd-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); }
.pd-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.pd-table th { text-align: left; font-weight: 600; font-size: 12px; color: var(--text-secondary); padding: 8px 6px; border-bottom: 1px solid var(--border); position: sticky; top: 0; background: var(--card); z-index: 1; }
.pd-table td { vertical-align: top; padding: 6px; border-bottom: 1px solid var(--border); }
.pd-table textarea, .pd-table input { width: 100%; font: inherit; font-size: 12.5px; color: var(--text); background: var(--card); border: 1px solid var(--border); border-radius: 7px; padding: 5px 7px; resize: vertical; min-width: 70px; }
.pd-table textarea:focus, .pd-table input:focus { outline: none; border-color: var(--primary); box-shadow: 0 0 0 3px var(--ring); }
.pd-table .pd-num { width: 52px; min-width: 52px; }
.pd-table tr.pd-break td { background: var(--warning-tint); font-weight: 600; }
.pd-scroll { overflow: auto; max-height: 70vh; border: 1px solid var(--border); border-radius: 10px; }
.pd-subs { display: grid; gap: 6px; }
.pd-sub { display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--border); }
.pd-sub input[type=number] { width: 64px; }
.pd-strand { font-weight: 600; margin: 12px 0 6px; font-size: 13.5px; }
.pd-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.pd-comment { padding: 10px 12px; border-radius: 10px; border: 1px solid var(--border); margin-bottom: 8px; font-size: 13px; }
.pd-comment b { font-weight: 600; }
.pd-muted { color: var(--text-muted); font-size: 12.5px; }
.pd-steps td:first-child { width: 150px; }
.pd-row-actions { white-space: nowrap; }
`;

/* ---------------- small pieces ---------------- */
function StatusBadge({ status }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status] || status}</Badge>;
}
function Field({ label, children, full }) {
  return <label className={`dc-field${full ? " is-full" : ""}`}><span className="dc-field-label">{label}</span>{children}</label>;
}
function TermPicker({ meta, term, year, onTerm, onYear }) {
  const y0 = new Date().getFullYear();
  return (
    <>
      <Field label={meta.termWord}>
        <select className="dc-select" value={term} onChange={(e) => onTerm(Number(e.target.value))}>
          {meta.terms.map((t) => <option key={t} value={t}>{meta.termWord} {t}</option>)}
        </select>
      </Field>
      <Field label="Year">
        <select className="dc-select" value={year} onChange={(e) => onYear(Number(e.target.value))}>
          {[y0 - 1, y0, y0 + 1].map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </Field>
    </>
  );
}
async function saveFile(path, name, setError) {
  try { await downloadServerGet(path, name); } catch (e) { setError(errMsg(e, "Could not create the file.")); }
}

/* ---------------- document list ---------------- */
function DocList({ meta, scope, onOpen, onNew, onNewPlan }) {
  const [term, setTerm] = useState(meta.defaultTerm.term);
  const [year, setYear] = useState(meta.defaultTerm.year);
  const [kind, setKind] = useState("");
  const [all, setAll] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    // update 34: load every kind once and filter here, so each tab shows its count (lesson plans were easy to miss)
    API.get("/prof-docs/docs", { params: { scope, term, year } })
      .then((r) => { if (live) { setAll(r.data.docs); setError(""); } })
      .catch((e) => { if (live) setError(errMsg(e, "Could not load the documents.")); });
    return () => { live = false; };
  }, [scope, term, year]);
  const review = scope === "review";
  const docs = useMemo(() => (all ? all.filter((d) => !kind || d.kind === kind) : null), [all, kind]);
  const counts = useMemo(() => {
    const c = { draft: 0, submitted: 0, returned: 0, approved: 0 };
    for (const d of docs || []) c[d.status] = (c[d.status] || 0) + 1;
    return c;
  }, [docs]);
  const kindTabs = useMemo(() => [
    { key: "", label: "All", count: (all || []).length },
    ...Object.entries(meta.kinds).map(([k, v]) => ({ key: k, label: plural(v), count: (all || []).filter((d) => d.kind === k).length, Icon: k === "lesson_plan" ? NotebookPen : k === "record" ? ClipboardList : FileText })),
  ], [all, meta.kinds]);
  const planWord = meta.kinds.lesson_plan.toLowerCase();
  return (
    <Panel title={review ? "Review queue" : "My documents"} Icon={review ? ListChecks : FileText}
      desc={review ? "Documents teachers have submitted to you. Open one to comment, return it for changes or approve it." : `Your ${plural(meta.kinds.scheme).toLowerCase()}, ${plural(meta.kinds.lesson_plan).toLowerCase()} and ${plural(meta.kinds.record).toLowerCase()}.`}
      actions={!review && meta.isTeacher ? (
        <div className="pd-actions">
          <Button size="sm" Icon={NotebookPen} onClick={onNewPlan}>New {planWord}</Button>
          <Button variant="primary" size="sm" Icon={Plus} onClick={onNew}>New {meta.kinds.scheme.toLowerCase()}</Button>
        </div>
      ) : null}>
      <div className="dc-form-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", marginBottom: 14 }}>
        <TermPicker meta={meta} term={term} year={year} onTerm={setTerm} onYear={setYear} />
      </div>
      <Tabs tabs={kindTabs} value={kind} onChange={setKind} />
      <div style={{ height: 12 }} />
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
      {!docs && !error && <Skeleton h={160} />}
      {docs && (
        <>
          <MetricStrip items={review
            ? [{ label: "Waiting for you", value: counts.submitted }, { label: "Returned", value: counts.returned }, { label: "Approved", value: counts.approved }]
            : [{ label: "Drafts", value: counts.draft }, { label: "Submitted", value: counts.submitted }, { label: "Returned", value: counts.returned }, { label: "Approved", value: counts.approved }]} />
          {docs.length === 0 ? (
            kind === "lesson_plan" && !review ? (
              <EmptyState Icon={NotebookPen} title={`No ${plural(planWord)} yet`} hint={`Start a ${planWord} on its own (pick a topic from the curriculum design, or start blank), or open a ${meta.kinds.scheme.toLowerCase()} and press Plan on any ${meta.format.words.lesson.toLowerCase()}.`}>
                <Button variant="primary" Icon={NotebookPen} onClick={onNewPlan}>New {planWord}</Button>
              </EmptyState>
            ) : (
              <EmptyState Icon={NotebookPen} title={review ? "Nothing to review" : "No documents yet"} hint={review ? "Submitted documents for your subjects appear here." : `Start with a ${meta.kinds.scheme.toLowerCase()}: pick your subject and class, choose the sub strands and the weeks fill themselves. ${meta.kinds.lesson_plan}s can be started from a scheme or on their own.`} />
            )
          ) : (
            <div className="dc-table-wrap" style={{ overflowX: "auto", marginTop: 12 }}>
              <table className="dc-table" aria-label="Professional documents">
                <thead><tr>{review && <th>{meta.format.words.teacher}</th>}<th>Document</th><th>{meta.format.words.subject}</th><th>{meta.format.words.className}</th><th>{meta.termWord}</th><th>Status</th><th>Updated</th><th /></tr></thead>
                <tbody>
                  {docs.map((d) => (
                    <tr key={d.id}>
                      {review && <td>{d.teacher_name}</td>}
                      <td>{meta.kinds[d.kind]}{d.kind === "lesson_plan" && d.title ? <div className="pd-muted">{d.title.replace(/^[^:]*:\s*/, "")}</div> : null}</td>
                      <td>{d.subject}</td><td>{d.class_name}</td><td>{d.term}, {d.year}</td>
                      <td><StatusBadge status={d.status} /></td><td className="pd-muted">{fmtDate(d.updated_at)}</td>
                      <td><Button size="sm" onClick={() => onOpen(d.id)}>Open</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

/* ---------------- new lesson plan (update 34) ----------------
   Three ways in, all ending in the normal editor:
     1. from a topic (sub strand) of the curriculum design: outcomes, inquiry questions, experiences filled in
     2. from a lesson of one of my schemes of work (same as the Plan button in the scheme)
     3. blank, in the school's lesson plan format, with just a topic */
function NewLessonPlan({ meta, onCreated, onCancel }) {
  const [assignments, setAssignments] = useState(null);
  const [pick, setPick] = useState("");
  const [subject, setSubject] = useState("");
  const [className, setClassName] = useState("");
  const [term, setTerm] = useState(meta.defaultTerm.term);
  const [year, setYear] = useState(meta.defaultTerm.year);
  const [mode, setMode] = useState("design");
  const [designKey, setDesignKey] = useState("");
  const [library, setLibrary] = useState([]);
  const [design, setDesign] = useState(null);
  const [subNo, setSubNo] = useState("");
  const [schemes, setSchemes] = useState(null);
  const [schemeId, setSchemeId] = useState("");
  const [scheme, setScheme] = useState(null);
  const [rowIndex, setRowIndex] = useState("");
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const w = meta.format.words;
  const planWord = meta.kinds.lesson_plan.toLowerCase();

  useEffect(() => {
    Promise.all([API.get("/prof-docs/my/assignments"), API.get("/prof-docs/library").catch(() => ({ data: { designs: [] } }))])
      .then(([a, l]) => { setAssignments(a.data.assignments || []); setLibrary(l.data.designs || []); })
      .catch((e) => setError(errMsg(e, "Could not load your subjects.")));
  }, []);
  useEffect(() => {
    let live = true;
    API.get("/prof-docs/docs", { params: { scope: "mine", kind: "scheme" } })
      .then((r) => { if (live) setSchemes(r.data.docs || []); })
      .catch(() => { if (live) setSchemes([]); });
    return () => { live = false; };
  }, []);
  const loadDesign = useCallback((key) => {
    setDesignKey(key); setDesign(null); setSubNo("");
    if (!key) return;
    API.get(`/prof-docs/library/${encodeURIComponent(key)}`).then((r) => setDesign(r.data.design)).catch((e) => setError(errMsg(e, "Could not load the curriculum design.")));
  }, []);
  const choose = (value) => {
    setPick(value);
    const a = (assignments || [])[Number(value)];
    if (!a) return;
    setSubject(a.subject); setClassName(a.className);
    if (a.designKey) loadDesign(a.designKey); else { setDesign(null); setDesignKey(""); }
    setSchemeId(""); setScheme(null); setRowIndex("");
  };
  const mySchemes = (schemes || []).filter((d) => !subject || (String(d.subject).toLowerCase() === subject.toLowerCase() && String(d.class_name).toLowerCase() === className.toLowerCase()));
  const loadScheme = (id) => {
    setSchemeId(id); setScheme(null); setRowIndex("");
    if (!id) return;
    API.get(`/prof-docs/docs/${id}`).then((r) => setScheme(r.data.doc)).catch((e) => setError(errMsg(e, "Could not open the scheme.")));
  };
  const lessons = (Array.isArray(scheme?.rows) ? scheme.rows : []).map((r, i) => ({ r, i })).filter(({ r }) => !r.break && (r.subStrand || r.workDone));
  const canGo = subject && className && (mode === "blank" ? true : mode === "design" ? designKey && subNo : schemeId && rowIndex !== "");

  const create = async () => {
    setBusy(true); setError("");
    try {
      if (mode === "scheme") {
        const r = await API.post(`/prof-docs/docs/${schemeId}/lesson-plan`, { rowIndex: Number(rowIndex) });
        onCreated(r.data.id);
        return;
      }
      const a = (assignments || [])[Number(pick)] || {};
      const r = await API.post("/prof-docs/docs", {
        kind: "lesson_plan", subject, className, subjectId: a.subjectId, classId: a.classId, term, year,
        ...(mode === "design" ? { designKey, subNo } : { topic: topic.trim() || undefined }),
        header: { date: new Date().toISOString().slice(0, 10) },
      });
      onCreated(r.data.id);
    } catch (e) { setError(errMsg(e, `Could not start the ${planWord}.`)); setBusy(false); }
  };

  return (
    <Panel title={`New ${planWord}`} Icon={NotebookPen} desc={`${meta.format.label} · you can edit every part before you submit it to ${meta.reviewerTitle.toLowerCase()}.`}
      actions={<Button size="sm" Icon={ArrowLeft} onClick={onCancel}>Back</Button>}>
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
      {!assignments && !error && <Skeleton h={120} />}
      {assignments && (
        <>
          <div className="dc-form-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", marginBottom: 14 }}>
            {assignments.length > 0 ? (
              <Field label={`${w.subject} and ${w.className.toLowerCase()}`}>
                <select className="dc-select" value={pick} onChange={(e) => choose(e.target.value)}>
                  <option value="">Choose…</option>
                  {assignments.map((a, i) => <option key={`${a.subjectId}-${a.classId}-${i}`} value={i}>{a.subject} · {a.className}</option>)}
                </select>
              </Field>
            ) : (
              <>
                <Field label={w.subject}><input className="dc-input" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={160} /></Field>
                <Field label={w.className}><input className="dc-input" value={className} onChange={(e) => setClassName(e.target.value)} maxLength={120} /></Field>
              </>
            )}
            <TermPicker meta={meta} term={term} year={year} onTerm={setTerm} onYear={setYear} />
          </div>

          <Tabs value={mode} onChange={setMode} tabs={[
            { key: "design", label: "From the curriculum", Icon: Library },
            { key: "scheme", label: `From my ${meta.kinds.scheme.toLowerCase()}`, Icon: FileText, count: mySchemes.length },
            { key: "blank", label: "Blank", Icon: NotebookPen },
          ]} />
          <div style={{ marginTop: 14 }}>
            {mode === "design" && (
              <div className="dc-form-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))" }}>
                <Field label="Curriculum design">
                  <select className="dc-select" value={designKey} onChange={(e) => loadDesign(e.target.value)}>
                    <option value="">Choose a design…</option>
                    {library.map((d) => <option key={d.key} value={d.key}>{d.subject}{d.grade != null ? ` · Grade ${d.grade}` : d.level ? ` · ${d.level}` : ""}{d.origin === "school" ? " (school)" : ""}</option>)}
                  </select>
                </Field>
                <Field label={`Topic (${w.subStrand ? w.subStrand.toLowerCase() : "sub strand"})`}>
                  <select className="dc-select" value={subNo} onChange={(e) => setSubNo(e.target.value)} disabled={!design}>
                    <option value="">{design ? "Choose a topic…" : "Pick a design first"}</option>
                    {(design?.strands || []).map((st) => (
                      <optgroup key={st.no} label={`${st.no} ${st.name}`}>
                        {st.subs.map((sb) => <option key={sb.no} value={sb.no}>{sb.no} {sb.name}</option>)}
                      </optgroup>
                    ))}
                  </select>
                </Field>
                {!library.length && <p className="pd-muted" style={{ gridColumn: "1 / -1" }}>No curriculum designs yet for this school. Use “Blank”, or ask the office / head of department to add a design in Curriculum library.</p>}
              </div>
            )}
            {mode === "scheme" && (
              schemes === null ? <Skeleton h={60} /> : mySchemes.length === 0 ? (
                <p className="pd-muted">No {meta.kinds.scheme.toLowerCase()} {subject ? `for ${subject}, ${className}` : "yet"}. Prepare one first, or use another option.</p>
              ) : (
                <div className="dc-form-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))" }}>
                  <Field label={meta.kinds.scheme}>
                    <select className="dc-select" value={schemeId} onChange={(e) => loadScheme(e.target.value)}>
                      <option value="">Choose…</option>
                      {mySchemes.map((d) => <option key={d.id} value={d.id}>{d.subject} · {d.class_name} · {meta.termWord} {d.term}, {d.year}</option>)}
                    </select>
                  </Field>
                  <Field label={w.lesson}>
                    <select className="dc-select" value={rowIndex} onChange={(e) => setRowIndex(e.target.value)} disabled={!scheme}>
                      <option value="">{scheme ? `Choose a ${w.lesson.toLowerCase()}…` : `Pick a ${meta.kinds.scheme.toLowerCase()} first`}</option>
                      {lessons.map(({ r, i }) => <option key={i} value={i}>Week {r.week}, {w.lesson.toLowerCase()} {r.lesson}: {r.subStrand || r.workDone}</option>)}
                    </select>
                  </Field>
                </div>
              )
            )}
            {mode === "blank" && (
              <Field label="Topic (optional)" full>
                <input className="dc-input" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={200} placeholder="e.g. Fractions: adding unlike denominators" />
              </Field>
            )}
          </div>
          <div className="pd-actions" style={{ marginTop: 16 }}>
            <Button variant="primary" Icon={NotebookPen} loading={busy} disabled={!canGo} onClick={create}>Start the {planWord}</Button>
            <span className="pd-muted">It opens in the editor as a draft. Add the outcomes and steps, then submit.</span>
          </div>
        </>
      )}
    </Panel>
  );
}

/* ---------------- new scheme wizard ---------------- */
function NewScheme({ meta, onCreated, onCancel }) {
  const [assignments, setAssignments] = useState(null);
  const [library, setLibrary] = useState([]);
  const [pick, setPick] = useState("");
  const [subject, setSubject] = useState("");
  const [className, setClassName] = useState("");
  const [designKey, setDesignKey] = useState("");
  const [design, setDesign] = useState(null);
  const [chosen, setChosen] = useState(() => new Set());
  const [override, setOverride] = useState({});
  const [term, setTerm] = useState(meta.defaultTerm.term);
  const [year, setYear] = useState(meta.defaultTerm.year);
  const [weeks, setWeeks] = useState(meta.termWeeks[meta.defaultTerm.term] || 13);
  const [perWeek, setPerWeek] = useState(5);
  const [startWeek, setStartWeek] = useState(1);
  const [breaks, setBreaks] = useState(() => (meta.breaks || []).filter((b) => b.term === meta.defaultTerm.term));
  const [extra, setExtra] = useState({});
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([API.get("/prof-docs/my/assignments"), API.get("/prof-docs/library")])
      .then(([a, l]) => { setAssignments(a.data.assignments); setLibrary(l.data.designs); })
      .catch((e) => setError(errMsg(e, "Could not load your subjects.")));
  }, []);
  const loadDesign = useCallback((key) => {
    setDesignKey(key); setDesign(null); setPreview(null);
    if (!key) return;
    API.get(`/prof-docs/library/${encodeURIComponent(key)}`).then((r) => {
      const d = r.data.design;
      setDesign(d);
      setChosen(new Set());
      setOverride({});
      if (d.lessonsPerWeek) setPerWeek(d.lessonsPerWeek);
    }).catch((e) => setError(errMsg(e, "Could not load the curriculum design.")));
  }, []);
  const choose = (value) => {
    setPick(value);
    const a = (assignments || [])[Number(value)];
    if (!a) return;
    setSubject(a.subject); setClassName(a.className);
    if (a.designKey) loadDesign(a.designKey);
  };
  const changeTerm = (t) => { setTerm(t); setWeeks(meta.termWeeks[t] || 13); setBreaks((meta.breaks || []).filter((b) => b.term === t)); setPreview(null); };
  const toggle = (no) => { setPreview(null); setChosen((prev) => { const n = new Set(prev); if (n.has(no)) n.delete(no); else n.add(no); return n; }); };
  const allSubs = useMemo(() => (design ? design.strands.flatMap((s) => s.subs.map((sb) => String(sb.no))) : []), [design]);
  const cap = capacityNote({ design, chosen, override, weeks, perWeek, breaks });
  const headerKeys = meta.format.scheme.header || [];

  const run = async () => {
    setBusy(true); setError("");
    try {
      const order = allSubs.filter((n) => chosen.has(n));
      const r = await API.post("/prof-docs/generate/scheme", { designKey, subNos: order, lessonsOverride: override, term, weeks, lessonsPerWeek: perWeek, startWeek, breaks });
      setPreview(r.data);
    } catch (e) { setError(errMsg(e, "Could not prepare the scheme.")); }
    setBusy(false);
  };
  const save = async () => {
    setBusy(true); setError("");
    try {
      const a = (assignments || [])[Number(pick)] || {};
      const r = await API.post("/prof-docs/docs", {
        kind: "scheme", subject, className, subjectId: a.subjectId, classId: a.classId, term, year, designKey,
        header: { ...extra, lessonsPerWeek: perWeek, weeks, startWeek, edition: preview.design.edition }, rows: preview.rows,
      });
      onCreated(r.data.id);
    } catch (e) { setError(errMsg(e, "Could not save the scheme.")); setBusy(false); }
  };
  const w = meta.format.words;

  return (
    <Panel title={`New ${meta.kinds.scheme.toLowerCase()}`} Icon={Plus} desc={meta.format.label}
      actions={<Button size="sm" Icon={ArrowLeft} onClick={onCancel}>Back</Button>}>
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
      {!assignments && !error && <Skeleton h={120} />}
      {assignments && (
        <>
          <h3 className="pd-strand">1. {w.subject} and {w.className.toLowerCase()}</h3>
          <div className="dc-form-2">
            {assignments.length > 0 && (
              <Field label="My teaching assignments" full>
                <select className="dc-select" value={pick} onChange={(e) => choose(e.target.value)}>
                  <option value="">Choose…</option>
                  {assignments.map((a, i) => <option key={i} value={i}>{a.subject} · {a.className}{a.designKey ? "" : " (no library design yet)"}</option>)}
                </select>
              </Field>
            )}
            <Field label={w.subject}><input className="dc-input" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={160} /></Field>
            <Field label={w.className}><input className="dc-input" value={className} onChange={(e) => setClassName(e.target.value)} maxLength={120} /></Field>
            <TermPicker meta={meta} term={term} year={year} onTerm={changeTerm} onYear={setYear} />
            {headerKeys.map((h) => (
              <Field key={h.key} label={h.label} full={["statementOfInquiry", "references", "benchmark", "understandings"].includes(h.key)}>
                <input className="dc-input" value={extra[h.key] || ""} onChange={(e) => setExtra((x) => ({ ...x, [h.key]: e.target.value }))} maxLength={600} />
              </Field>
            ))}
          </div>

          <h3 className="pd-strand">2. Curriculum design</h3>
          <Field label={meta.library ? "Design (KICD library or your school's own)" : "Your school's syllabus design"}>
            <select className="dc-select" value={designKey} onChange={(e) => loadDesign(e.target.value)}>
              <option value="">Choose…</option>
              {library.map((d) => <option key={d.key} value={d.key}>{d.grade ? `Grade ${d.grade} · ` : d.system === "dte" ? `DTE ${d.category ? `${d.category.toLowerCase()} · ` : "· "}` : d.level ? `${d.level} · ` : ""}{d.subject} ({d.origin === "school" ? "school" : "KICD"}, {d.lessons} {d.system === "dte" ? "hours" : "lessons"})</option>)}
            </select>
          </Field>
          {library.length === 0 && <p className="pd-muted">No designs yet. {meta.library ? "" : "International and TVET institutions add their own syllabus under Curriculum library; "}ask your head of department to add the design.</p>}
          {design && (
            <>
              <p className="pd-muted" style={{ marginTop: 8 }}>{design.edition}{design.lessonsPerWeek ? ` · ${design.lessonsPerWeek} ${design.system === "dte" ? "hours" : "lessons"} a week` : ""}. Tick the {w.subStrand.toLowerCase()}s for this {meta.termWord.toLowerCase()} in teaching order; change the lessons if your plan differs.</p>
              <div className="pd-actions" style={{ margin: "6px 0" }}>
                <Button size="sm" onClick={() => { setChosen(new Set(allSubs)); setPreview(null); }}>Tick all</Button>
                <Button size="sm" onClick={() => { setChosen(new Set()); setPreview(null); }}>Clear</Button>
              </div>
              {design.strands.map((s) => (
                <div key={s.no}>
                  <div className="pd-strand">{s.no} {s.name}</div>
                  <div className="pd-subs">
                    {s.subs.map((sb) => (
                      <div className="pd-sub" key={sb.no}>
                        <input type="checkbox" checked={chosen.has(String(sb.no))} onChange={() => toggle(String(sb.no))} aria-label={`${sb.no} ${sb.name}`} />
                        <span style={{ flex: 1 }}>{sb.no} {sb.name} <span className="pd-muted">· {sb.slo.length} outcomes</span></span>
                        <input type="number" className="dc-input" min={1} max={60} value={override[sb.no] ?? sb.lessons} onChange={(e) => { setPreview(null); setOverride((o) => ({ ...o, [sb.no]: Number(e.target.value) || 1 })); }} aria-label={`Lessons for ${sb.name}`} />
                        <span className="pd-muted">{design.system === "dte" ? "hours" : "lessons"}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              <h3 className="pd-strand">3. Weeks</h3>
              <div className="dc-form-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}>
                <Field label={`Weeks in ${meta.termWord.toLowerCase()} ${term}`}><input className="dc-input" type="number" min={1} max={20} value={weeks} onChange={(e) => { setWeeks(Number(e.target.value) || 1); setPreview(null); }} /></Field>
                <Field label={`${w.lesson}s per week`}><input className="dc-input" type="number" min={1} max={15} value={perWeek} onChange={(e) => { setPerWeek(Number(e.target.value) || 1); setPreview(null); }} /></Field>
                <Field label="Start in week"><input className="dc-input" type="number" min={1} max={weeks} value={startWeek} onChange={(e) => { setStartWeek(Number(e.target.value) || 1); setPreview(null); }} /></Field>
                <Field label="No-teaching weeks (e.g. 7 or 7, 13)">
                  <input className="dc-input" value={breaks.map((b) => b.week).join(", ")} onChange={(e) => { setPreview(null); setBreaks(e.target.value.split(/[,\s]+/).map(Number).filter((n) => n >= 1 && n <= 20).map((n) => ({ week: n, label: (breaks.find((b) => b.week === n) || {}).label || "Half-term break" }))); }} />
                </Field>
              </div>
              {cap && chosen.size > 0 && (
                <p className="pd-muted" style={{ color: cap.over ? "var(--warning)" : undefined }}>
                  The ticked {w.subStrand.toLowerCase()}s need {cap.need} {w.lesson.toLowerCase()}s; this {meta.termWord.toLowerCase()} has about {cap.have}. {cap.over ? "Those that do not fit are listed after you prepare it, for next term." : "Spare lessons become revision."}
                </p>
              )}
              <div className="pd-actions" style={{ marginTop: 10 }}>
                <Button variant="primary" Icon={ListChecks} loading={busy && !preview} disabled={!chosen.size || !subject || !className} onClick={run}>Prepare the {meta.kinds.scheme.toLowerCase()}</Button>
              </div>
            </>
          )}
          {preview && (
            <>
              <h3 className="pd-strand">4. Check and save</h3>
              <p className="pd-muted">{preview.placedLessons} of {preview.totalLessons} {w.lesson.toLowerCase()}s placed in {preview.capacity} slots.{preview.unplaced.length ? ` Not placed: ${preview.unplaced.map((u) => `${u.no} ${u.name} (${u.lessons})`).join(", ")}.` : ""} You can edit every cell after saving.</p>
              <SchemeTable meta={meta} kind="scheme" rows={preview.rows.slice(0, 12)} editable={false} />
              {preview.rows.length > 12 && <p className="pd-muted">…and {preview.rows.length - 12} more rows.</p>}
              <div className="pd-actions" style={{ marginTop: 10 }}>
                <Button variant="primary" Icon={Save} loading={busy} onClick={save}>Save as draft</Button>
              </div>
            </>
          )}
        </>
      )}
    </Panel>
  );
}

/* ---------------- scheme / record table ---------------- */
function SchemeTable({ meta, kind, rows, editable, onChange, onLessonPlan }) {
  const cols = kind === "record" ? meta.format.record.columns : meta.format.scheme.columns;
  const set = (i, key, value) => onChange(rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
  const cell = (r, i, c) => {
    const v = r[c.key];
    if (c.key === "sign") return <input type="checkbox" checked={!!r.covered} disabled={!editable} onChange={(e) => set(i, "covered", e.target.checked)} aria-label="Covered" />;
    if (!editable) return Array.isArray(v) ? <ul style={{ margin: 0, paddingLeft: 16 }}>{v.map((x, k) => <li key={k}>{x}</li>)}</ul> : <span>{c.key === "subStrand" && r.part ? `${r.subNo || ""} ${v || ""} (${r.part})` : v}</span>;
    if (c.key === "week" || c.key === "lesson") return <input className="pd-num" value={v ?? ""} onChange={(e) => set(i, c.key, e.target.value)} aria-label={c.label} />;
    if (c.key === "date") return <input type="date" value={v || ""} onChange={(e) => set(i, "date", e.target.value)} aria-label="Date" />;
    if (Array.isArray(v) || c.list) return <textarea rows={Math.min(8, Math.max(3, Math.floor(listToText(v).length / 34) + 1))} value={listToText(v)} onChange={(e) => set(i, c.key, textToList(e.target.value))} aria-label={c.label} />;
    return <textarea rows={Math.min(6, Math.max(2, Math.floor(String(v ?? "").length / 28) + 1))} value={v ?? ""} onChange={(e) => set(i, c.key, e.target.value)} aria-label={c.label} />;
  };
  return (
    <div className="pd-scroll">
      <table className="pd-table">
        <thead><tr>{cols.map((c) => <th key={c.key} style={{ minWidth: c.key === "week" || c.key === "lesson" ? 56 : c.key === "sign" ? 60 : c.key === "date" ? 140 : editable ? Math.max(150, (c.width || 10) * 14) : Math.max(100, (c.width || 10) * 10) }}>{c.label}</th>)}{onLessonPlan && <th />}</tr></thead>
        <tbody>
          {rows.map((r, i) => (r.break ? (
            <tr key={i} className="pd-break"><td>{r.week}</td><td colSpan={cols.length - 1 + (onLessonPlan ? 1 : 0)}>{editable ? <input value={r.break} onChange={(e) => set(i, "break", e.target.value)} aria-label="No-teaching week" /> : r.break}</td></tr>
          ) : (
            <tr key={i}>
              {cols.map((c) => <td key={c.key}>{cell(r, i, c)}</td>)}
              {onLessonPlan && <td className="pd-row-actions"><Button size="sm" Icon={NotebookPen} onClick={() => onLessonPlan(i)} title={`${meta.kinds.lesson_plan} for this ${meta.format.words.lesson.toLowerCase()}`}>Plan</Button></td>}
            </tr>
          )))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------- lesson plan form ---------------- */
function LessonPlanForm({ meta, plan, editable, onChange }) {
  const L = meta.format.lesson;
  const p = { fields: {}, sections: {}, steps: [], ...(plan || {}) };
  const setField = (k, v) => onChange({ ...p, fields: { ...p.fields, [k]: v } });
  const setSection = (k, v) => onChange({ ...p, sections: { ...p.sections, [k]: v } });
  const setStep = (i, k, v) => onChange({ ...p, steps: p.steps.map((s, j) => (j === i ? { ...s, [k]: v } : s)) });
  const ro = !editable;
  return (
    <>
      <div className="dc-form-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))" }}>
        {L.fields.map((f) => (
          <Field key={f.key} label={f.label}>
            <input className="dc-input" type={f.date ? "date" : "text"} readOnly={ro} value={p.fields[f.key] || ""} onChange={(e) => setField(f.key, e.target.value)} />
          </Field>
        ))}
      </div>
      {L.sections.map((s) => (
        <Field key={s.key} label={s.label} full>
          {s.hint && <span className="pd-muted">{s.hint}</span>}
          <textarea className="dc-input dc-textarea" readOnly={ro} rows={s.list ? 3 : 2} value={s.list ? listToText(p.sections[s.key]) : p.sections[s.key] || ""}
            onChange={(e) => setSection(s.key, s.list ? textToList(e.target.value) : e.target.value)} />
        </Field>
      ))}
      <h3 className="pd-strand">{L.steps.label}</h3>
      <div className="pd-scroll" style={{ maxHeight: "none" }}>
        <table className="pd-table pd-steps">
          <thead><tr>{L.steps.columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
          <tbody>
            {p.steps.map((s, i) => (
              <tr key={i}>{L.steps.columns.map((c) => <td key={c.key}>{ro ? s[c.key] : <textarea rows={c.key === "time" ? 1 : 3} value={s[c.key] || ""} onChange={(e) => setStep(i, c.key, e.target.value)} aria-label={c.label} />}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {editable && <div className="pd-actions" style={{ marginTop: 8 }}><Button size="sm" Icon={Plus} onClick={() => onChange({ ...p, steps: [...p.steps, { stage: "Step", time: "" }] })}>Add a step</Button></div>}
      {(L.closing || []).map((s) => (
        <Field key={s.key} label={s.label} full>
          {s.hint && <span className="pd-muted">{s.hint}</span>}
          <textarea className="dc-input dc-textarea" readOnly={ro} rows={2} value={p.sections[s.key] || ""} onChange={(e) => setSection(s.key, e.target.value)} />
        </Field>
      ))}
    </>
  );
}

/* ---------------- editor / viewer ---------------- */
function DocEditor({ meta, id, onClose, onOpen }) {
  const askConfirm = useConfirm();
  const [data, setData] = useState(null);
  const [body, setBody] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [comment, setComment] = useState("");
  const load = useCallback(() => {
    API.get(`/prof-docs/docs/${id}`).then((r) => { setData(r.data); setBody(r.data.doc.rows); setDirty(false); }).catch((e) => setError(errMsg(e, "Could not load the document.")));
  }, [id]);
  useEffect(() => { load(); }, [load]);
  if (!data) return <Panel>{error ? <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div> : <Skeleton h={240} />}</Panel>;
  const { doc, comments, canEdit, canReview } = data;
  const change = (v) => { setBody(v); setDirty(true); };
  const act = async (label, fn, okNote) => {
    setBusy(label); setError(""); setNote("");
    try { await fn(); if (okNote) setNote(okNote); load(); } catch (e) { setError(errMsg(e, "That did not work.")); }
    setBusy("");
  };
  const save = () => act("save", () => API.put(`/prof-docs/docs/${id}`, { rows: body }), "Saved.");
  const submit = async () => {
    if (!(await askConfirm(`Submit this ${meta.kinds[doc.kind].toLowerCase()} to ${meta.reviewerTitle.toLowerCase()} for approval? You cannot edit it while it is with the reviewer.`, { confirmLabel: "Submit" }))) return;
    await act("submit", async () => { if (dirty) await API.put(`/prof-docs/docs/${id}`, { rows: body }); await API.post(`/prof-docs/docs/${id}/submit`); }, "Submitted for approval.");
  };
  const del = async () => {
    if (!(await askConfirm("Delete this document?", { confirmLabel: "Delete", danger: true }))) return;
    try { await API.delete(`/prof-docs/docs/${id}`); onClose(); } catch (e) { setError(errMsg(e, "Could not delete it.")); }
  };
  const makeRecord = () => act("record", async () => { const r = await API.post(`/prof-docs/docs/${id}/record`); onOpen(r.data.id); });
  const makePlan = (rowIndex) => act("plan", async () => { if (dirty) await API.put(`/prof-docs/docs/${id}`, { rows: body }); const r = await API.post(`/prof-docs/docs/${id}/lesson-plan`, { rowIndex }); onOpen(r.data.id); });
  const review = (what) => act(what, () => API.post(`/prof-docs/docs/${id}/${what}`, { comment }).then(() => setComment("")), what === "approve" ? "Approved. The PDF now carries the approval stamp." : "Returned to the teacher with your comment.");
  const addComment = () => act("comment", () => API.post(`/prof-docs/docs/${id}/comment`, { text: comment }).then(() => setComment("")));
  const base = `${meta.kinds[doc.kind]}-${doc.subject}-${doc.class_name}`.replace(/[^\w.-]+/g, "_");
  const files = (
    <div className="pd-actions">
      <Button size="sm" Icon={Download} onClick={() => saveFile(`/prof-docs/docs/${id}/export/pdf`, `${base}.pdf`, setError)}>PDF</Button>
      <Button size="sm" Icon={FileType2} onClick={() => saveFile(`/prof-docs/docs/${id}/export/docx`, `${base}.docx`, setError)}>Word</Button>
      <Button size="sm" Icon={FileSpreadsheet} onClick={() => saveFile(`/prof-docs/docs/${id}/export/excel`, `${base}.xlsx`, setError)}>Excel</Button>
    </div>
  );
  return (
    <>
      <Panel title={docTitle(doc, meta.kinds)} Icon={doc.kind === "lesson_plan" ? NotebookPen : FileText}
        desc={<>{meta.termWord} {doc.term}, {doc.year} · {doc.teacher_name} · <StatusBadge status={doc.status} />{doc.approved_at ? ` · approved ${fmtDate(doc.approved_at)} by ${doc.reviewed_by_name}` : ""}</>}
        actions={<Button size="sm" Icon={ArrowLeft} onClick={onClose}>Back</Button>}>
        {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
        {note && <div className="dc-alert" data-tone="success" role="status"><CheckCircle2 size={16} /><span>{note}</span></div>}
        <div className="pd-actions" style={{ marginBottom: 12, justifyContent: "space-between" }}>
          <div className="pd-actions">
            {canEdit && <Button variant="primary" size="sm" Icon={Save} loading={busy === "save"} disabled={!dirty} onClick={save}>Save</Button>}
            {canEdit && <Button size="sm" Icon={Send} loading={busy === "submit"} onClick={submit}>Submit for approval</Button>}
            {doc.kind === "scheme" && meta.isTeacher && !canReview && <Button size="sm" Icon={ClipboardList} loading={busy === "record"} onClick={makeRecord}>{meta.kinds.record}</Button>}
            {canEdit && <Button size="sm" variant="ghost" Icon={Trash2} onClick={del}>Delete</Button>}
          </div>
          {files}
        </div>
        {!canEdit && doc.status !== "draft" && meta.isTeacher && !canReview && <p className="pd-muted">{doc.status === "approved" ? "Approved documents are locked. Ask the reviewer to return it if it needs changes." : "With the reviewer. You can edit it again if it is returned."}</p>}
        {doc.kind === "scheme" && meta.isTeacher && !canReview && <div className="dc-inline" data-tone="info" style={{ marginBottom: 10 }}><NotebookPen size={15} /><span className="dc-inline-text">Press <b>Plan</b> on any {meta.format.words.lesson.toLowerCase()} to prepare its {meta.kinds.lesson_plan.toLowerCase()} — the outcomes, inquiry question and activities are filled in from this row.</span></div>}
        {doc.kind === "lesson_plan"
          ? <>
            {canEdit && <LessonApproaches meta={meta} doc={doc} plan={body} onApply={change} confirm={askConfirm} />}
            <LessonPlanForm meta={meta} plan={body} editable={canEdit} onChange={change} />
          </>
          : <SchemeTable meta={meta} kind={doc.kind} rows={Array.isArray(body) ? body : []} editable={canEdit} onChange={change} onLessonPlan={doc.kind === "scheme" && meta.isTeacher && !canReview ? makePlan : null} />}
      </Panel>
      <Panel title="Comments and review" Icon={MessageSquare}>
        {comments.length === 0 && <p className="pd-muted">No comments yet.</p>}
        {comments.map((c) => (
          <div className="pd-comment" key={c.id}>
            <b>{c.author_name}</b> <span className="pd-muted">· {c.action === "comment" ? "commented" : c.action} · {fmtDate(c.created_at)}</span>
            {c.body && <div style={{ marginTop: 4, whiteSpace: "pre-wrap" }}>{c.body}</div>}
          </div>
        ))}
        {(canReview || doc.status !== "draft") && (
          <>
            <textarea className="dc-input dc-textarea" rows={3} placeholder={canReview ? "Comment for the teacher (needed when you return it)" : "Reply to the reviewer"} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} />
            <div className="pd-actions" style={{ marginTop: 8 }}>
              <Button size="sm" Icon={MessageSquare} loading={busy === "comment"} disabled={!comment.trim()} onClick={addComment}>Comment</Button>
              {canReview && doc.status !== "approved" && <Button size="sm" variant="danger" Icon={Undo2} loading={busy === "return"} disabled={!comment.trim()} onClick={() => review("return")}>Return for changes</Button>}
              {canReview && doc.status !== "approved" && <Button size="sm" variant="primary" Icon={CheckCircle2} loading={busy === "approve"} onClick={() => review("approve")}>Approve</Button>}
              {canReview && doc.status === "approved" && <Button size="sm" Icon={Undo2} loading={busy === "return"} disabled={!comment.trim()} onClick={() => review("return")}>Reopen (return to teacher)</Button>}
            </div>
          </>
        )}
      </Panel>
    </>
  );
}

/* ---------------- submission report ---------------- */
function Compliance({ meta }) {
  const [term, setTerm] = useState(meta.defaultTerm.term);
  const [year, setYear] = useState(meta.defaultTerm.year);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [all, setAll] = useState(false);
  useEffect(() => {
    let live = true;
    API.get("/prof-docs/compliance", { params: { term, year } }).then((r) => { if (live) { setData(r.data); setError(""); } }).catch((e) => { if (live) setError(errMsg(e, "Could not load the report.")); });
    return () => { live = false; };
  }, [term, year]);
  const w = meta.format.words;
  const rows = data ? (all ? data.rows : data.notSubmitted) : [];
  return (
    <Panel title="Submission report" Icon={ListChecks} desc={`Every teaching assignment and whether its ${meta.kinds.scheme.toLowerCase()} and ${meta.kinds.record.toLowerCase()} are in.`}
      actions={<div className="pd-actions">
        <Button size="sm" Icon={Download} onClick={() => saveFile(`/prof-docs/compliance/pdf?term=${term}&year=${year}`, "submission-report.pdf", setError)}>PDF</Button>
        <Button size="sm" Icon={FileSpreadsheet} onClick={() => saveFile(`/prof-docs/compliance/excel?term=${term}&year=${year}`, "submission-report.xlsx", setError)}>Excel</Button>
      </div>}>
      <div className="dc-form-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", marginBottom: 14 }}>
        <TermPicker meta={meta} term={term} year={year} onTerm={setTerm} onYear={setYear} />
      </div>
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
      {!data && !error && <Skeleton h={160} />}
      {data && (
        <>
          <MetricStrip items={[
            { label: "Teaching assignments", value: data.summary.assignments },
            { label: `${plural(meta.kinds.scheme)} submitted`, value: data.summary.schemesSubmitted },
            { label: "Approved", value: data.summary.schemesApproved },
            { label: `${w.teacher}s outstanding`, value: data.summary.teachersMissing },
          ]} />
          <Tabs value={all ? "all" : "missing"} onChange={(k) => setAll(k === "all")} tabs={[{ key: "missing", label: "Not submitted", count: data.notSubmitted.length }, { key: "all", label: "All", count: data.rows.length }]} />
          {data.summary.assignments === 0 ? <EmptyState Icon={ListChecks} title="No teaching assignments" hint="Assign teachers to subjects and classes (Teachers page) to track their documents." />
            : rows.length === 0 ? <EmptyState Icon={CheckCircle2} title="Everything is in" hint={`Every ${meta.kinds.scheme.toLowerCase()} for this ${meta.termWord.toLowerCase()} has been submitted.`} />
              : (
                <div className="dc-table-wrap" style={{ overflowX: "auto", marginTop: 12 }}>
                  <table className="dc-table" aria-label="Submission report">
                    <thead><tr><th>{w.teacher}</th><th>{w.subject}</th><th>{w.className}</th><th>{meta.kinds.scheme}</th><th>{meta.kinds.record}</th><th>{plural(meta.kinds.lesson_plan)}</th></tr></thead>
                    <tbody>{rows.map((r, i) => <tr key={i}><td>{r.teacher}</td><td>{r.subject}</td><td>{r.className}</td><td><StatusBadge status={r.scheme} /></td><td><StatusBadge status={r.record} /></td><td>{r.lessonPlans}</td></tr>)}</tbody>
                  </table>
                </div>
              )}
        </>
      )}
    </Panel>
  );
}

/* ---------------- curriculum library ---------------- */
const OUTLINE_HELP = "## Strand name\n- Sub strand name (6)\n  * specific learning outcome\n  + learning experience\n  ? key inquiry question";
function DesignEditor({ meta, initial, onDone, onCancel }) {
  const [subject, setSubject] = useState(initial.subject || "");
  const [grade, setGrade] = useState(initial.grade ?? "");
  const [level, setLevel] = useState(initial.level || "");
  const [lpw, setLpw] = useState(initial.lessonsPerWeek || 5);
  const [edition, setEdition] = useState(initial.edition || "");
  const [text, setText] = useState(initial.strands ? toOutline(initial) : OUTLINE_HELP);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const parsed = parseOutline(text);
  const lessons = parsed.strands.reduce((n, s) => n + s.subs.reduce((m, x) => m + x.lessons, 0), 0);
  const save = async () => {
    if (parsed.errors.length) { setError(parsed.errors[0]); return; }
    setBusy(true); setError("");
    const body = { subject, grade: grade === "" ? null : Number(grade), level, lessonsPerWeek: lpw, edition, strands: parsed.strands, baseKey: initial.baseKey || null };
    try {
      if (initial.id) await API.put(`/prof-docs/library/school/${initial.id}`, body); else await API.post("/prof-docs/library", body);
      onDone();
    } catch (e) { setError(errMsg(e, "Could not save the design.")); setBusy(false); }
  };
  return (
    <Panel title={initial.id ? "Edit school design" : initial.baseKey ? "Copy and edit a KICD design" : "Add a school design"} Icon={Library} actions={<Button size="sm" Icon={ArrowLeft} onClick={onCancel}>Back</Button>}>
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
      <div className="dc-form-2">
        <Field label={meta.format.words.subject}><input className="dc-input" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={160} /></Field>
        <Field label="Grade (number, if any)"><input className="dc-input" type="number" min={1} max={13} value={grade} onChange={(e) => setGrade(e.target.value)} /></Field>
        <Field label="Level / year / qualification"><input className="dc-input" value={level} onChange={(e) => setLevel(e.target.value)} maxLength={80} placeholder="e.g. Level 5, Year 9, IGCSE, MYP 3" /></Field>
        <Field label={`${meta.format.words.lesson}s per week`}><input className="dc-input" type="number" min={1} max={15} value={lpw} onChange={(e) => setLpw(Number(e.target.value) || 1)} /></Field>
        <Field label="Source / edition" full><input className="dc-input" value={edition} onChange={(e) => setEdition(e.target.value)} maxLength={160} placeholder="e.g. CDACC occupational standard 2023, Cambridge syllabus 0580 (2025-2027)" /></Field>
        <Field label={`Outline: ## ${meta.format.words.strand.toLowerCase()}, - ${meta.format.words.subStrand.toLowerCase()} (lessons), * outcome, + experience, ? question`} full>
          <textarea className="dc-input dc-textarea" rows={16} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} style={{ fontFamily: "ui-monospace, monospace", fontSize: 12.5 }} />
        </Field>
      </div>
      <p className="pd-muted">{parsed.strands.length} {meta.format.words.strand.toLowerCase()}s · {parsed.strands.reduce((n, s) => n + s.subs.length, 0)} {meta.format.words.subStrand.toLowerCase()}s · {lessons} lessons{parsed.errors.length ? ` · ${parsed.errors.length} line(s) to fix` : ""}</p>
      <div className="pd-actions"><Button variant="primary" Icon={Save} loading={busy} disabled={!subject.trim()} onClick={save}>Save design</Button></div>
    </Panel>
  );
}
function LibraryView({ meta }) {
  const askConfirm = useConfirm();
  const [list, setList] = useState(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    API.get("/prof-docs/library").then((r) => { if (live) setList(r.data.designs); }).catch((e) => { if (live) setError(errMsg(e, "Could not load the library.")); });
    return () => { live = false; };
  }, [tick]);
  const canEdit = meta.office || meta.reviewer;
  const view = (key) => API.get(`/prof-docs/library/${encodeURIComponent(key)}`).then((r) => setOpen(r.data.design)).catch((e) => setError(errMsg(e, "Could not open the design.")));
  if (edit) return <DesignEditor meta={meta} initial={edit} onCancel={() => setEdit(null)} onDone={() => { setEdit(null); setOpen(null); setTick((t) => t + 1); }} />;
  if (open) {
    return (
      <Panel title={`${open.grade ? `Grade ${open.grade} · ` : ""}${open.subject}`} Icon={BookOpen} desc={open.edition}
        actions={<div className="pd-actions">
          {canEdit && open.origin === "kicd" && <Button size="sm" onClick={() => setEdit({ ...open, baseKey: open.key, edition: `${open.edition} (school copy)` })}>Copy and edit</Button>}
          {canEdit && open.origin === "school" && <Button size="sm" onClick={() => setEdit(open)}>Edit</Button>}
          {canEdit && open.origin === "school" && <Button size="sm" variant="ghost" Icon={Trash2} onClick={async () => { if (await askConfirm("Delete this school design? Saved documents keep their content.", { confirmLabel: "Delete", danger: true })) { await API.delete(`/prof-docs/library/school/${open.id}`); setOpen(null); setTick((t) => t + 1); } }}>Delete</Button>}
          <Button size="sm" Icon={ArrowLeft} onClick={() => setOpen(null)}>Back</Button>
        </div>}>
        {open.strands.map((s) => (
          <div key={s.no}>
            <div className="pd-strand">{s.no} {s.name}</div>
            {s.subs.map((sb) => (
              <details key={sb.no} className="pd-comment">
                <summary><b>{sb.no} {sb.name}</b> <span className="pd-muted">· {sb.lessons} {open.system === "dte" ? "hours" : "lessons"}</span></summary>
                {sb.slo?.length > 0 && <><div className="pd-muted" style={{ marginTop: 6 }}>Specific learning outcomes</div><ul>{sb.slo.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
                {sb.exp?.length > 0 && <><div className="pd-muted">Learning experiences</div><ul>{sb.exp.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
                {sb.kiq?.length > 0 && <><div className="pd-muted">Key inquiry questions</div><ul>{sb.kiq.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
              </details>
            ))}
          </div>
        ))}
      </Panel>
    );
  }
  const shown = (list || []).filter((d) => !q || `${d.subject} ${d.grade || ""} ${d.level || ""} ${d.category || ""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Panel title="Curriculum library" Icon={Library}
      desc={meta.library && meta.formatKey === "dte" ? "KICD Diploma in Teacher Education (Pre-Primary and Primary) curriculum designs: professional courses and content-and-pedagogy subjects, Years 1 to 3, time in hours (one lesson is one hour). Your college's own designs sit alongside; a college copy replaces the KICD design for your tutors." : meta.library ? "KICD curriculum designs (rationalised 2024, Grades 1 to 9; Senior School Grade 10) and your school's own designs. A school copy replaces the KICD design for your teachers." : "Your school's syllabus designs. Add each subject's units and topics once; teachers then build schemes from them."}
      actions={canEdit ? <Button size="sm" variant="primary" Icon={Plus} onClick={() => setEdit({})}>Add a design</Button> : null}>
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
      <input className="dc-input" placeholder={meta.formatKey === "dte" ? "Search course or category" : "Search subject or grade"} value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 12 }} />
      {!list && !error && <Skeleton h={160} />}
      {list && shown.length === 0 && <EmptyState Icon={Library} title="No designs" hint={canEdit ? "Add your first design." : "Your head of department adds the designs."} />}
      <div className="pd-grid">
        {shown.map((d) => (
          <button key={d.key} type="button" className="pd-comment" style={{ textAlign: "left", cursor: "pointer", background: "var(--card)", color: "var(--text)" }} onClick={() => view(d.key)}>
            <div className="pd-muted">{d.grade ? `Grade ${d.grade}` : d.system === "dte" ? `DTE · ${d.category || "Course"}` : d.level || "School"} · {d.origin === "school" ? "School design" : "KICD"}</div>
            <b>{d.subject}</b>
            <div className="pd-muted">{d.strands} strands · {d.subStrands} sub strands · {d.system === "dte" ? `${d.programmeHours || d.lessons} hours` : `${d.lessons} lessons`}</div>
          </button>
        ))}
      </div>
    </Panel>
  );
}

/* ---------------- settings (office) ---------------- */
function SettingsView({ meta, onSaved }) {
  const [s, setS] = useState(null);
  const [teachers, setTeachers] = useState([]);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    API.get("/prof-docs/settings").then((r) => { setS(r.data.settings); setTeachers(r.data.teachers || []); }).catch((e) => setError(errMsg(e, "Could not load the settings.")));
  }, []);
  if (!s) return <Panel>{error ? <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div> : <Skeleton h={160} />}</Panel>;
  const setRev = (i, patch) => setS({ ...s, reviewers: s.reviewers.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const save = async () => {
    setBusy(true); setError(""); setNote("");
    try { const r = await API.put("/prof-docs/settings", s); setS(r.data.settings); setNote("Saved."); onSaved(); } catch (e) { setError(errMsg(e, "Could not save.")); }
    setBusy(false);
  };
  return (
    <Panel title="Settings" Icon={Settings} desc="Who reviews documents, and the weeks in each term.">
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
      {note && <div className="dc-alert" data-tone="success" role="status"><CheckCircle2 size={16} /><span>{note}</span></div>}
      <div className="dc-form-2">
        <Field label="Reviewer title on documents"><input className="dc-input" value={s.reviewerTitle} onChange={(e) => setS({ ...s, reviewerTitle: e.target.value })} maxLength={60} /></Field>
      </div>
      <h3 className="pd-strand">Heads of department (reviewer teachers)</h3>
      <p className="pd-muted">Office accounts with the Professional Documents page review every subject. Teachers listed here review the subjects you name (leave empty for all), but never their own documents.</p>
      {s.reviewers.map((r, i) => (
        <div className="pd-actions" key={i} style={{ marginBottom: 8 }}>
          <select className="dc-select" style={{ maxWidth: 260 }} value={r.teacherId || ""} onChange={(e) => setRev(i, { teacherId: Number(e.target.value) })} aria-label="Teacher">
            <option value="">Teacher…</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <input className="dc-input" style={{ flex: 1, minWidth: 200 }} placeholder={`${meta.format.words.subject}s, separated by commas (empty = all)`} value={(r.subjects || []).join(", ")} onChange={(e) => setRev(i, { subjects: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} />
          <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => setS({ ...s, reviewers: s.reviewers.filter((_, j) => j !== i) })}>Remove</Button>
        </div>
      ))}
      <Button size="sm" Icon={Plus} onClick={() => setS({ ...s, reviewers: [...s.reviewers, { teacherId: null, subjects: [] }] })}>Add a reviewer</Button>
      <h3 className="pd-strand">Weeks per {meta.termWord.toLowerCase()}</h3>
      <div className="dc-form-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))" }}>
        {Object.keys(s.termWeeks).map((t) => (
          <Field key={t} label={`${meta.termWord} ${t}`}><input className="dc-input" type="number" min={1} max={20} value={s.termWeeks[t]} onChange={(e) => setS({ ...s, termWeeks: { ...s.termWeeks, [t]: Number(e.target.value) || 1 } })} /></Field>
        ))}
      </div>
      <h3 className="pd-strand">No-teaching weeks (half-term, assessments)</h3>
      {s.breaks.map((b, i) => (
        <div className="pd-actions" key={i} style={{ marginBottom: 8 }}>
          <select className="dc-select" style={{ maxWidth: 140 }} value={b.term} onChange={(e) => setS({ ...s, breaks: s.breaks.map((x, j) => (j === i ? { ...x, term: Number(e.target.value) } : x)) })} aria-label={meta.termWord}>
            {Object.keys(s.termWeeks).map((t) => <option key={t} value={t}>{meta.termWord} {t}</option>)}
          </select>
          <input className="dc-input" type="number" min={1} max={20} style={{ maxWidth: 100 }} value={b.week} onChange={(e) => setS({ ...s, breaks: s.breaks.map((x, j) => (j === i ? { ...x, week: Number(e.target.value) || 1 } : x)) })} aria-label="Week" />
          <input className="dc-input" style={{ flex: 1 }} value={b.label} onChange={(e) => setS({ ...s, breaks: s.breaks.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} aria-label="Label" maxLength={80} />
          <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => setS({ ...s, breaks: s.breaks.filter((_, j) => j !== i) })}>Remove</Button>
        </div>
      ))}
      <Button size="sm" Icon={Plus} onClick={() => setS({ ...s, breaks: [...s.breaks, { term: 1, week: 7, label: "Half-term break" }] })}>Add a week</Button>
      <div className="pd-actions" style={{ marginTop: 16 }}><Button variant="primary" Icon={Save} loading={busy} onClick={save}>Save settings</Button></div>
    </Panel>
  );
}

/* ---------------- page ---------------- */
function Workspace({ portal }) {
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState(portal === "teacher" ? "mine" : "review");
  // update 34: /teacher/professional-documents?new=lesson_plan (dashboard button) opens the new lesson plan screen
  const [view, setView] = useState(() => {
    try { return new URLSearchParams(window.location.search).get("new") === "lesson_plan" && portal === "teacher" ? { name: "newPlan" } : { name: "list" }; } catch { return { name: "list" }; }
  });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    API.get("/prof-docs/meta").then((r) => setMeta(r.data)).catch((e) => setError(errMsg(e, "Could not load professional documents.")));
  }, [tick]);
  const tabs = useMemo(() => {
    if (!meta) return [];
    const t = [];
    if (meta.isTeacher) t.push({ key: "mine", label: "My documents", Icon: FileText });
    if (meta.canReview) t.push({ key: "review", label: "Review queue", Icon: ListChecks }, { key: "compliance", label: "Submission report", Icon: ClipboardList });
    t.push({ key: "library", label: "Curriculum library", Icon: Library });
    if (meta.office) t.push({ key: "settings", label: "Settings", Icon: Settings });
    return t;
  }, [meta]);
  useEffect(() => {
    // drop ?new=lesson_plan once used, so Back / refresh return to the list
    try { const u = new URL(window.location.href); if (u.searchParams.has("new")) { u.searchParams.delete("new"); window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash); } } catch { /* ignore */ }
  }, []);
  const open = (id) => setView({ name: "doc", id });
  const back = () => setView({ name: "list" });
  return (
    <Screen>
      <style>{CSS}</style>
      <PageHeader title="Professional documents" Icon={NotebookPen}
        desc={meta ? `${plural(meta.kinds.scheme)}, ${plural(meta.kinds.lesson_plan).toLowerCase()} and ${plural(meta.kinds.record).toLowerCase()} · ${meta.format.label}` : "Schemes of work, lesson plans and records of work."} />
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
      {!meta && !error && <Panel><Skeleton h={200} /></Panel>}
      {meta && view.name === "list" && (
        <>
          <Tabs tabs={tabs} value={tab} onChange={setTab} />
          <div style={{ marginTop: 16 }}>
            {tab === "mine" && meta.isTeacher && <DocList meta={meta} scope="mine" onOpen={open} onNew={() => setView({ name: "new" })} onNewPlan={() => setView({ name: "newPlan" })} />}
            {tab === "review" && meta.canReview && <DocList meta={meta} scope="review" onOpen={open} />}
            {tab === "compliance" && meta.canReview && <Compliance meta={meta} />}
            {tab === "library" && <LibraryView meta={meta} />}
            {tab === "settings" && meta.office && <SettingsView meta={meta} onSaved={() => setTick((x) => x + 1)} />}
            {!tabs.some((t) => t.key === tab) && <EmptyState Icon={NotebookPen} title="Nothing here" hint="Choose a tab above." />}
          </div>
        </>
      )}
      {meta && view.name === "new" && <NewScheme meta={meta} onCancel={back} onCreated={open} />}
      {meta && view.name === "newPlan" && (meta.isTeacher ? <NewLessonPlan meta={meta} onCancel={back} onCreated={open} /> : <EmptyState Icon={NotebookPen} title="Teachers prepare lesson plans" />)}
      {meta && view.name === "doc" && <DocEditor key={view.id} meta={meta} id={view.id} onClose={back} onOpen={open} />}
    </Screen>
  );
}

export default function ProfDocsWorkspace({ portal = "teacher" }) {
  return <ConfirmProvider><Workspace portal={portal} /></ConfirmProvider>;
}
