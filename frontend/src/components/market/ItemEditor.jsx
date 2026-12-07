import React, { useMemo, useRef, useState } from "react";
import { FileText, Plus, Trash2, ArrowUp, ArrowDown, Upload, Save, Send, Undo2, FileDown, ImagePlus, X } from "lucide-react";
import { PageOverlay, Button, Panel, useConfirm } from "../dashboard/DashboardKit";
import { Field, StatusBadge } from "./marketShared";
import { errText, blobError, downloadFrom, imgUrl, money } from "./marketUtil";

/* =========================================================================
   Item editor (update 33): write or import an exam paper / assignment / question set,
   with the marking scheme, then submit it for Doravo's review. Used by school teachers
   (teacher portal) and independent contributors (/contribute) — `api` carries the login.
========================================================================= */

const LETTERS = "ABCDEFGH".split("");
const blankQuestion = (type = "structured") => ({ type, section: "", text: "", marks: type === "mcq" ? 1 : 4, guide: "", images: [], options: type === "mcq" ? [{ text: "" }, { text: "" }, { text: "" }, { text: "" }] : undefined, answer: "" });
const blankMeta = (meta) => ({ type: "exam", curriculum: "cbe", level: "", subject: "", category: "end_term", term: "", year: new Date().getFullYear(), title: "", description: "", durationMin: 120, price: meta?.settings?.minPrice ? Math.max(meta.settings.minPrice, 150) : 150 });

export default function ItemEditor({ api, meta, initial, onClose, onSaved, notify }) {
  const askConfirm = useConfirm();
  const working = initial?.working;
  const [itemId, setItemId] = useState(initial?.item?.id || null);
  const [status, setStatus] = useState(initial?.item?.status || "draft");
  const [revStatus, setRevStatus] = useState(working?.status || "draft");
  const [notes, setNotes] = useState(working?.notes || "");
  const [m, setM] = useState(() => ({ ...blankMeta(meta), ...(working?.meta || {}) }));
  const [instructions, setInstructions] = useState(working?.content?.instructions || "");
  const [questions, setQuestions] = useState(() => (working?.content?.questions?.length ? working.content.questions : [blankQuestion()]));
  const [busy, setBusy] = useState("");
  const [problems, setProblems] = useState([]);
  const [error, setError] = useState("");
  const fileRef = useRef(null);
  const locked = revStatus === "submitted";
  const live = !!initial?.live;

  const levels = meta?.curricula?.[m.curriculum]?.levels || [];
  const cats = meta?.categories?.[m.type] || {};
  const settings = meta?.settings || { commissionPct: 30, minPrice: 50, maxPrice: 5000 };
  const total = useMemo(() => questions.reduce((s, q) => s + (Number(q.marks) || 0), 0), [questions]);
  const net = Math.round((Number(m.price) || 0) * (100 - settings.commissionPct)) / 100;

  const setMeta = (k, v) => setM((p) => {
    const next = { ...p, [k]: v };
    if (k === "type") { const c = meta?.categories?.[v] || {}; if (!c[next.category]) next.category = Object.keys(c)[0] || ""; }
    return next;
  });
  const setQ = (i, patch) => setQuestions((qs) => qs.map((q, k) => (k === i ? { ...q, ...patch } : q)));
  const setType = (i, type) => setQuestions((qs) => qs.map((q, k) => (k !== i ? q : { ...q, type, options: type === "mcq" ? (q.options?.length ? q.options : [{ text: "" }, { text: "" }, { text: "" }, { text: "" }]) : undefined, answer: type === "mcq" ? q.answer : "" })));
  const move = (i, d) => setQuestions((qs) => { const a = [...qs]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; });
  const removeQ = async (i) => { if (await askConfirm(`Remove question ${i + 1}?`, { confirmLabel: "Remove", danger: true })) setQuestions((qs) => qs.filter((_, k) => k !== i)); };

  const body = () => ({ meta: { ...m, term: m.term || null, price: Number(m.price) || 0, durationMin: m.durationMin === "" ? null : Number(m.durationMin) }, content: { instructions, questions } });
  const apply = (d) => {
    setItemId(d.item.id); setStatus(d.item.status); setRevStatus(d.working?.status || "draft"); setNotes(d.working?.notes || "");
    onSaved && onSaved(d);
  };

  async function save(quiet) {
    setBusy("save"); setError(""); setProblems([]);
    try {
      const r = itemId ? await api.put(`/market/studio/items/${itemId}`, body()) : await api.post("/market/studio/items", body());
      apply(r.data);
      if (!quiet) notify && notify("Draft saved.");
      return r.data.item.id;
    } catch (e) { setError(errText(e)); return null; } finally { setBusy(""); }
  }
  async function submit() {
    const id = await save(true);
    if (!id) return;
    if (!(await askConfirm(live ? "Send these changes to Doravo for review? The version on sale stays on sale until the changes are approved." : "Send this item to Doravo for review? You cannot change it while it is being reviewed (you can withdraw it).", { confirmLabel: "Submit for review" }))) return;
    setBusy("submit");
    try {
      const r = await api.post(`/market/studio/items/${id}/submit`);
      apply(r.data);
      notify && notify("Submitted. Doravo reviews items within 2 working days; you will get a notice.");
    } catch (e) {
      const d = e.response?.data;
      setProblems(Array.isArray(d?.problems) ? d.problems : []);
      setError(errText(e));
    } finally { setBusy(""); }
  }
  async function withdraw() {
    setBusy("withdraw");
    try { const r = await api.post(`/market/studio/items/${itemId}/withdraw`); apply(r.data); notify && notify("Withdrawn from review. You can edit it again."); } catch (e) { setError(errText(e)); } finally { setBusy(""); }
  }
  async function preview(scheme) {
    const id = locked ? itemId : await save(true);
    if (!id) return;
    setBusy(scheme ? "scheme" : "paper");
    try { await downloadFrom(api, `/market/studio/items/${id}/paper${scheme ? "?scheme=1" : ""}`, scheme ? "marking-scheme.pdf" : "paper.pdf"); } catch (e) { setError(await blobError(e)); } finally { setBusy(""); }
  }
  async function importDocx(file) {
    if (!file) return;
    setBusy("import"); setError("");
    try {
      const fd = new FormData(); fd.append("file", file);
      const r = await api.post("/market/studio/import", fd, { headers: { "Content-Type": "multipart/form-data" } });
      const replace = questions.length <= 1 && !questions[0]?.text;
      const ok = replace || await askConfirm(`Found ${r.data.content.questions.length} question(s). Add them after your current questions?`, { confirmLabel: "Add them" });
      if (ok) {
        setQuestions((qs) => (replace ? r.data.content.questions : [...qs, ...r.data.content.questions]));
        if (!instructions && r.data.content.instructions) setInstructions(r.data.content.instructions);
        notify && notify(`Imported ${r.data.content.questions.length} question(s). Check each one, especially the answers and marks.`);
      }
    } catch (e) { setError(errText(e)); } finally { setBusy(""); if (fileRef.current) fileRef.current.value = ""; }
  }
  async function addImages(i, files) {
    if (!files || !files.length) return;
    setBusy(`img${i}`);
    try {
      const fd = new FormData(); [...files].slice(0, 6).forEach((f) => fd.append("images", f));
      const r = await api.post("/market/studio/images", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setQuestions((qs) => qs.map((q, k) => (k === i ? { ...q, images: [...(q.images || []), ...r.data.names].slice(0, 6) } : q)));
    } catch (e) { setError(errText(e)); } finally { setBusy(""); }
  }

  const title = itemId ? (m.title || "Untitled item") : "New item";
  return (
    <PageOverlay title={title} Icon={FileText} onClose={onClose} backLabel="Back to my items"
      desc={<span className="mk-row"><StatusBadge status={status} />{revStatus !== "draft" && revStatus !== status && <StatusBadge status={revStatus} />}<span>Total {total} marks · {questions.length} question(s)</span></span>}
      actions={<>
        {!locked && <Button Icon={Save} loading={busy === "save"} onClick={() => save(false)}>Save draft</Button>}
        <Button Icon={FileDown} loading={busy === "paper"} onClick={() => preview(false)}>Preview paper</Button>
        <Button Icon={FileDown} loading={busy === "scheme"} onClick={() => preview(true)}>Preview scheme</Button>
        {locked ? <Button Icon={Undo2} loading={busy === "withdraw"} onClick={withdraw}>Withdraw from review</Button>
          : <Button variant="primary" Icon={Send} loading={busy === "submit"} onClick={submit}>Submit for review</Button>}
      </>}>
      {locked && <div className="mk-note" data-tone="warn">This version is waiting for Doravo's review, so it cannot be changed. Withdraw it from review to edit.</div>}
      {revStatus === "returned" && notes && <div className="mk-note" data-tone="warn"><strong>Doravo asked for changes:</strong> {notes}</div>}
      {status === "rejected" && notes && <div className="mk-note" data-tone="bad"><strong>Not accepted:</strong> {notes}</div>}
      {live && !locked && <div className="mk-note">This item is on sale. Changes you save here are a new version: schools keep getting the version on sale until Doravo approves the new one, then every school that bought it gets the update free.</div>}
      {error && <div className="dc-alert" role="alert"><span style={{ flex: 1 }}>{error}</span></div>}
      {problems.length > 1 && <div className="mk-note" data-tone="bad"><strong>Fix these before submitting:</strong><ul className="mk-steps">{problems.map((p) => <li key={p}>{p}</li>)}</ul></div>}

      <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0 }}>
        <Panel title="1. About this item" desc="What schools see when they browse. Be specific: class, subject, term and what is covered.">
          <div className="dc-form-2">
            <Field label="Type">
              <select className="dc-select" value={m.type} onChange={(e) => setMeta("type", e.target.value)} disabled={live}>
                {Object.entries(meta?.types || {}).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </Field>
            <Field label="Kind">
              <select className="dc-select" value={m.category} onChange={(e) => setMeta("category", e.target.value)}>
                {Object.entries(cats).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="Curriculum">
              <select className="dc-select" value={m.curriculum} onChange={(e) => setMeta("curriculum", e.target.value)}>
                {Object.entries(meta?.curricula || {}).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </Field>
            <Field label="Class / level" hint={levels.length ? "" : "Type the level, e.g. Year 2"}>
              {levels.length ? (
                <select className="dc-select" value={m.level} onChange={(e) => setMeta("level", e.target.value)}>
                  <option value="">Choose…</option>
                  {levels.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              ) : <input className="dc-input" value={m.level} maxLength={40} onChange={(e) => setMeta("level", e.target.value)} />}
            </Field>
            <Field label="Subject / learning area"><input className="dc-input" value={m.subject} maxLength={80} placeholder="e.g. Integrated Science" onChange={(e) => setMeta("subject", e.target.value)} /></Field>
            <div className="dc-form-2">
              <Field label="Term">
                <select className="dc-select" value={m.term || ""} onChange={(e) => setMeta("term", e.target.value ? Number(e.target.value) : "")}>
                  <option value="">Any term</option><option value="1">Term 1</option><option value="2">Term 2</option><option value="3">Term 3</option>
                </select>
              </Field>
              <Field label="Year"><input className="dc-input" type="number" min="2000" max="2100" value={m.year || ""} onChange={(e) => setMeta("year", e.target.value)} /></Field>
            </div>
            <Field label="Title" full hint="e.g. Grade 9 Integrated Science End-Term 1 Exam 2027 with marking scheme">
              <input className="dc-input" value={m.title} maxLength={160} onChange={(e) => setMeta("title", e.target.value)} />
            </Field>
            <Field label="Description" full hint="Topics covered, number of sections, anything a school should know (at least 20 characters).">
              <textarea className="dc-input dc-textarea" value={m.description} maxLength={3000} onChange={(e) => setMeta("description", e.target.value)} />
            </Field>
            <Field label="Time allowed (minutes)" hint="Leave blank for assignments without a time limit.">
              <input className="dc-input" type="number" min="5" max="600" value={m.durationMin ?? ""} onChange={(e) => setMeta("durationMin", e.target.value)} />
            </Field>
            <Field label={`Price (KSh ${settings.minPrice}–${settings.maxPrice})`} hint={`You get ${money(net)} per school that buys it (${100 - settings.commissionPct}%). Doravo keeps ${settings.commissionPct}% for payments, hosting and review.`}>
              <input className="dc-input" type="number" min={settings.minPrice} max={settings.maxPrice} step="10" value={m.price} onChange={(e) => setMeta("price", e.target.value)} />
            </Field>
          </div>
        </Panel>

        <Panel title="2. Instructions to candidates" style={{ marginTop: 16 }}>
          <textarea className="dc-input dc-textarea" value={instructions} maxLength={3000} placeholder="e.g. Answer ALL questions in the spaces provided." onChange={(e) => setInstructions(e.target.value)} />
        </Panel>

        <Panel title={`3. Questions and marking scheme (${questions.length})`} style={{ marginTop: 16 }}
          desc="Every question needs its marks and an answer (multiple choice) or a marking guide. The first questions are shown to schools as a free sample — without answers."
          actions={<>
            <input ref={fileRef} type="file" accept=".docx" hidden onChange={(e) => importDocx(e.target.files?.[0])} />
            <Button Icon={Upload} loading={busy === "import"} onClick={() => fileRef.current?.click()} title="Q1. … / A) … / Answer: B / Marking guide: … — the same layout as the E-Assessments Word import">Import from Word</Button>
          </>}>
          {questions.map((q, i) => (
            <div className="mk-q" key={i}>
              <div className="mk-q-head">
                <span>Question {i + 1}</span>
                <span className="mk-row">
                  <Button size="sm" variant="ghost" Icon={ArrowUp} aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0} />
                  <Button size="sm" variant="ghost" Icon={ArrowDown} aria-label="Move down" onClick={() => move(i, 1)} disabled={i === questions.length - 1} />
                  <Button size="sm" variant="ghost" Icon={Trash2} aria-label="Remove question" onClick={() => removeQ(i)} disabled={questions.length === 1} />
                </span>
              </div>
              <div className="dc-form-2">
                <Field label="Question type">
                  <select className="dc-select" value={q.type} onChange={(e) => setType(i, e.target.value)}>
                    {Object.entries(meta?.questionTypes || {}).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
                <div className="dc-form-2">
                  <Field label="Marks"><input className="dc-input" type="number" min="1" max="100" value={q.marks} onChange={(e) => setQ(i, { marks: e.target.value })} /></Field>
                  <Field label="Section (optional)"><input className="dc-input" value={q.section || ""} maxLength={60} placeholder="Section A" onChange={(e) => setQ(i, { section: e.target.value })} /></Field>
                </div>
                <Field label="Question" full>
                  <textarea className="dc-input dc-textarea" value={q.text} maxLength={6000} onChange={(e) => setQ(i, { text: e.target.value })} />
                </Field>
                {q.type === "mcq" && (
                  <div className="dc-field is-full">
                    <span className="dc-field-label">Choices — tick the correct one</span>
                    {(q.options || []).map((o, k) => (
                      <div className="mk-row" key={k} style={{ marginBottom: 6, flexWrap: "nowrap" }}>
                        <input type="radio" name={`ans-${i}`} aria-label={`Correct answer ${LETTERS[k]}`} checked={q.answer === LETTERS[k]} onChange={() => setQ(i, { answer: LETTERS[k] })} />
                        <strong style={{ width: 18 }}>{LETTERS[k]}</strong>
                        <input className="dc-input" value={o.text} maxLength={600} onChange={(e) => setQ(i, { options: q.options.map((x, z) => (z === k ? { text: e.target.value } : x)) })} />
                        <Button size="sm" variant="ghost" Icon={X} aria-label="Remove choice" disabled={q.options.length <= 2}
                          onClick={() => setQ(i, { options: q.options.filter((_, z) => z !== k), answer: q.answer === LETTERS[k] ? "" : q.answer })} />
                      </div>
                    ))}
                    {(q.options || []).length < 8 && <Button size="sm" Icon={Plus} onClick={() => setQ(i, { options: [...(q.options || []), { text: "" }] })}>Add choice</Button>}
                  </div>
                )}
                <Field label={q.type === "mcq" ? "Explanation (optional, in the marking scheme)" : "Marking guide / expected answer"} full
                  hint={q.type === "mcq" ? "" : "What earns the marks, e.g. 'Any three points × 2 marks'."}>
                  <textarea className="dc-input dc-textarea" value={q.guide || ""} maxLength={6000} onChange={(e) => setQ(i, { guide: e.target.value })} />
                </Field>
                <div className="dc-field is-full">
                  <span className="dc-field-label">Diagrams (optional, up to 6)</span>
                  <div className="mk-imgs">
                    {(q.images || []).map((n) => (
                      <span className="mk-img-chip" key={n}>
                        <img src={imgUrl(n)} alt="Question diagram" />
                        <Button size="sm" variant="secondary" Icon={X} aria-label="Remove diagram" onClick={() => setQ(i, { images: q.images.filter((x) => x !== n) })} />
                      </span>
                    ))}
                    {(q.images || []).length < 6 && (
                      <label className="dc-btn dc-btn-secondary dc-btn-sm" style={{ cursor: "pointer" }}>
                        <ImagePlus size={14} /> {busy === `img${i}` ? "Uploading…" : "Add diagram"}
                        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(e) => { addImages(i, e.target.files); e.target.value = ""; }} />
                      </label>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
          <div className="mk-row">
            <Button Icon={Plus} onClick={() => setQuestions((qs) => [...qs, blankQuestion("structured")])}>Add written question</Button>
            <Button Icon={Plus} onClick={() => setQuestions((qs) => [...qs, blankQuestion("mcq")])}>Add multiple choice</Button>
          </div>
        </Panel>
      </fieldset>
    </PageOverlay>
  );
}
