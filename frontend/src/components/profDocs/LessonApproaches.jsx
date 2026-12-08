import React, { useState } from "react";
import { Lightbulb, Wand2, ExternalLink, AlertTriangle, RefreshCw, CheckCircle2 } from "lucide-react";
import API from "../../api";
import { Button, Skeleton } from "../dashboard/DashboardKit";

/* =========================================================================
   BETTER APPROACHES (update 36)  inside the lesson plan editor
   POST /prof-docs/approaches with the plan's topic, outcomes, experiences and inquiry question returns up to
   four research-backed ways to teach this lesson (EEF Toolkit, Rosenshine, the 5E meta-analysis, Teaching at
   the Right Level, Tusome, KICD's framework, the DTE microteaching cycle), each with why it fits, the
   evidence, organisation, a check for understanding, differentiation and a procedure timed to the lesson.
   "Use this approach" replaces the procedure (after a confirmation) and fills the organisation /
   assessment / differentiation parts the format has. Nothing is saved until the teacher presses Save.
========================================================================= */

const errMsg = (e, fallback) => e?.response?.data?.message || e?.message || fallback;

export default function LessonApproaches({ meta, doc, plan, onApply, confirm }) {
  const [state, setState] = useState({ list: null, minutes: null, error: "", busy: false });
  const [open, setOpen] = useState(null);
  const [applied, setApplied] = useState("");
  const p = { fields: {}, sections: {}, steps: [], ...(plan || {}) };
  const sec = p.sections || {};
  const hasContent = (sec.slo || []).length || p.fields.subStrand || p.fields.strand;

  const load = async () => {
    setState((s) => ({ ...s, busy: true, error: "" }));
    try {
      const r = await API.post("/prof-docs/approaches", {
        subject: doc.subject, className: doc.class_name, designKey: doc.design_key || undefined, subNo: p.fields.subNo || undefined,
        strand: p.fields.strand, subStrand: p.fields.subStrand || (doc.title || "").replace(/^[^:]*:\s*/, "").replace(/\s*\(.*$/, ""),
        slo: sec.slo || [], exp: [], kiq: sec.kiq || [], resources: sec.resources || "",
        // experiences live in the steps of a generated plan; send them so the suggestions reuse the design's activities
        // update 38: a CBE / DTE plan lists its ASK experiences in their own section; use those first
        ...((sec.exp || []).length ? { exp: sec.exp } : Array.isArray(p.steps) ? { exp: p.steps.map((s) => s.activity || s.learner || s.trainee || "").filter((t) => t && t.length > 12).slice(1, -1).flatMap((t) => t.split(/;\s+/)) } : {}),
      });
      setState({ list: r.data.approaches || [], minutes: r.data.minutes, error: "", busy: false });
      setOpen((r.data.approaches || [])[0]?.key || null);
    } catch (e) {
      setState((s) => ({ ...s, busy: false, error: errMsg(e, "Could not load suggestions.") }));
    }
  };

  const apply = async (a) => {
    if (!(await confirm(`Replace the ${meta.format.lesson.steps.label.toLowerCase()} with "${a.name}"? Your outcomes and the rest of the plan stay; you can still edit every step.`, { confirmLabel: "Use this approach" }))) return;
    const t = a.targets || {};
    const sections = { ...sec };
    const extras = [];
    if (t.organisation) sections[t.organisation] = a.organisation; else extras.push(`Organisation: ${a.organisation}`);
    if (t.assessment) sections[t.assessment] = a.assessment; else extras.push(`Check for understanding: ${a.assessment}`);
    if (t.differentiation) sections[t.differentiation] = a.differentiation; else extras.push(`Differentiation: ${a.differentiation}`);
    // every format has a reflection box: guidance the format has no section for goes there, labelled
    if (extras.length) sections.reflection = [String(sec.reflection || "").trim(), `Approach: ${a.name}.`, ...extras].filter(Boolean).join("\n");
    onApply({ ...p, sections, steps: a.steps });
    setApplied(a.key);
  };

  return (
    <div className="pd-comment" style={{ marginTop: 16, background: "var(--primary-tint)" }} data-testid="lesson-approaches">
      <div className="pd-actions" style={{ justifyContent: "space-between" }}>
        <div className="pd-actions">
          <Lightbulb size={18} aria-hidden />
          <b>Better approaches for this lesson</b>
          {state.minutes && <span className="pd-muted">· timed for {state.minutes} minutes</span>}
        </div>
        <Button size="sm" Icon={state.list ? RefreshCw : Wand2} loading={state.busy} disabled={!hasContent && !doc.design_key} onClick={load}>
          {state.list ? "Refresh" : "Suggest approaches"}
        </Button>
      </div>
      {!state.list && !state.busy && (
        <p className="pd-muted" style={{ margin: "6px 0 0" }}>
          {hasContent ? "Research-backed ways to teach this topic, chosen for the subject, what the outcomes ask and the class level, with a ready, timed procedure."
            : "Add the topic or the learning outcomes first, then ask for suggestions."}
        </p>
      )}
      {state.error && <div className="dc-alert" role="alert" style={{ marginTop: 8 }}><AlertTriangle size={16} /><span>{state.error}</span></div>}
      {state.busy && !state.list && <Skeleton h={120} />}
      {state.list && state.list.map((a, i) => (
        <details key={a.key} open={open === a.key} onToggle={(e) => { if (e.currentTarget.open) setOpen(a.key); }} className="pd-comment" style={{ marginTop: 10, background: "var(--card)" }}>
          <summary style={{ cursor: "pointer" }}>
            <b>{i + 1}. {a.name}</b>{applied === a.key && <span className="pd-muted"> · <CheckCircle2 size={13} aria-hidden /> in your plan (press Save)</span>}
            <div className="pd-muted" style={{ marginTop: 2 }}>{a.summary}</div>
          </summary>
          {a.why?.length > 0 && <p style={{ margin: "8px 0 4px" }}><b>Why here:</b> {a.why.join("; ")}.</p>}
          <div className="dc-form-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 8, marginTop: 6 }}>
            <div><div className="pd-muted">Organisation</div>{a.organisation}</div>
            <div><div className="pd-muted">Check for understanding</div>{a.assessment}</div>
            <div><div className="pd-muted">Differentiation</div>{a.differentiation}</div>
          </div>
          <div className="pd-muted" style={{ marginTop: 10 }}>Procedure</div>
          <ol style={{ margin: "4px 0 8px", paddingLeft: 20 }}>
            {a.steps.map((s, j) => (
              <li key={j}><b>{s.stage}</b> ({s.time}): {s.activity || [s.teacher || s.trainer, s.learner || s.trainee].filter(Boolean).join(" / ")}</li>
            ))}
          </ol>
          <div className="pd-muted">Evidence</div>
          <ul style={{ margin: "4px 0 10px", paddingLeft: 20 }}>
            {a.evidence.map((ev, j) => (
              <li key={j}>{ev.text} <span className="pd-muted">({ev.url ? <a href={ev.url} target="_blank" rel="noreferrer noopener">{ev.source} <ExternalLink size={11} aria-hidden /></a> : ev.source})</span></li>
            ))}
          </ul>
          <Button size="sm" variant="primary" Icon={Wand2} onClick={() => apply(a)}>Use this approach</Button>
        </details>
      ))}
    </div>
  );
}
