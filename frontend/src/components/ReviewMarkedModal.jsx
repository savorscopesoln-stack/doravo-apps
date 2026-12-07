import React, { useEffect, useState, useCallback, useRef } from "react";
import { ChevronLeft, ChevronRight, RotateCcw, ArrowLeft, Flag, CheckCheck, User } from "lucide-react";
import { answerToSafeHtml, sanitizeHtml } from "../utils/safeHtml";
import { withMusicOverlays } from "../utils/musicAnswer";
import { useDashboardStyles, Button, Badge, EmptyState } from "./dashboard/DashboardKit";

/* ═══════════════════════════════════════════════════════════
   ReviewMarkedModal — flip through everything already marked.

   Shows each marked answer exactly as it was marked (green ✓ points, red ✗
   points, score, the teacher's remarks) with three buttons:
     Back   – previous marked answer
     Next   – next marked answer
     Remark – reopen THIS answer in the marking panel to mark it again
   ← / → keys flip, Esc closes. Read-only: nothing here changes a mark.

   Was: a fixed full-viewport layer that also covered the global NavBar (UI_RULES §3),
   closed on any click on the page background, had no focus handling, and
   coloured a zero score with a hard-coded red.
   Now (name kept so callers don't change):
     • an opaque full-screen PAGE under the NavBar (top: var(--navbar-h)), the
       same as the kit's PageOverlay — allowed by §2;
     • dashboard header: title, "Answer 3 of 12", student and flagged badges,
       the score as a toned chip, and a "Back to marking" button;
     • a thin progress bar showing how far through the marked answers you are;
     • Question / Answer as marked / Your remarks as outlined sections;
     • a sticky footer with Back · Remark · Next (Remark is the primary action);
     • focus moves to the page title on open and returns to whatever opened it
       on close; the page behind does not scroll; background clicks no longer
       close it (it is a page, not a popup);
     • arrow keys are ignored while typing in a field.

   Props (unchanged): items, startIndex, getHtml, getScore, getRemark,
   getAnnotations, isFlagged, onRemark, onClose.
═══════════════════════════════════════════════════════════ */

const CSS = `
.rmm { position: fixed; top: var(--navbar-h, 0px); left: 0; right: 0; bottom: 0; z-index: 1200; display: flex; flex-direction: column;
  background: var(--bg); color: var(--text); font-family: 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; animation: dcRise .25s var(--ease, ease) backwards; }
.rmm-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; padding: 20px 32px 16px; background: var(--bg); }
.rmm-title { margin: 0; font-size: 20px; font-weight: 600; letter-spacing: -0.015em; outline: none; }
.rmm-sub { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 6px; font-size: 13.5px; color: var(--text-secondary); }
.rmm-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.rmm-score { display: inline-flex; align-items: center; gap: 4px; height: 38px; box-sizing: border-box; line-height: 1; padding: 0 14px; border-radius: 10px; border: 1px solid var(--border);
  background: var(--card); font-size: 18px; font-weight: 700; font-variant-numeric: tabular-nums; }
.rmm-score small { font-size: 13px; font-weight: 500; color: var(--text-muted); }
.rmm-score[data-tone="success"] { color: var(--success); background: var(--success-tint); border-color: color-mix(in srgb, var(--success) 35%, transparent); }
.rmm-score[data-tone="primary"] { color: var(--primary); background: var(--primary-tint); border-color: color-mix(in srgb, var(--primary) 30%, transparent); }
.rmm-score[data-tone="danger"]  { color: var(--destructive); background: var(--destructive-tint); border-color: color-mix(in srgb, var(--destructive) 35%, transparent); }
.rmm-progress { height: 3px; background: var(--border); margin: 0 32px; border-radius: 3px; overflow: hidden; }
.rmm-progress > span { display: block; height: 100%; background: var(--primary); border-radius: 3px; transition: width .3s var(--ease, ease); }
.rmm-body { flex: 1; overflow-y: auto; padding: 20px 32px 28px; }
.rmm-sec { border: 1px solid var(--border); border-radius: var(--radius); background: var(--card); box-shadow: var(--shadow-sm); padding: 14px 16px; margin-bottom: 16px; }
.rmm-label { margin: 0 0 8px; font-size: 11.5px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--text-muted); }
.rmm-q { font-size: 14.5px; line-height: 1.6; overflow-wrap: anywhere; }
.rmm-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 32px; border-top: 1px solid var(--border); background: var(--card); }
.rmm-foot .dc-btn { min-width: 110px; justify-content: center; }
.rmm-keys { font-size: 12px; color: var(--text-muted); }
@media (max-width: 720px) {
  .rmm-head, .rmm-body { padding-left: 16px; padding-right: 16px; }
  .rmm-progress { margin: 0 16px; }
  .rmm-foot { padding: 10px 16px; }
  .rmm-foot .dc-btn { min-width: 0; flex: 1; }
  .rmm-keys { display: none; }
}
`;

const isTyping = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export default function ReviewMarkedModal({
  items, startIndex = 0, getHtml, getScore, getRemark, getAnnotations, isFlagged, onRemark, onClose,
}) {
  useDashboardStyles();
  const [idx, setIdx] = useState(Math.min(Math.max(startIndex, 0), Math.max(items.length - 1, 0)));
  const total = items.length;
  const item = items[idx] || null;
  const titleRef = useRef(null);
  const bodyRef = useRef(null);

  const back = useCallback(() => setIdx((i) => Math.max(i - 1, 0)), []);
  const next = useCallback(() => setIdx((i) => Math.min(i + 1, Math.max(total - 1, 0))), [total]);

  // keyboard: ← / → flip, Esc closes
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
      if (isTyping(e.target)) return;
      if (e.key === "ArrowRight") { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, back, onClose]);

  // focus in on open, back to the opener on close; the page behind stays still
  useEffect(() => {
    const opener = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    titleRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = prevOverflow;
      if (opener && typeof opener.focus === "function" && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, []);

  // each new answer starts at the top
  useEffect(() => { bodyRef.current?.scrollTo?.(0, 0); }, [idx]);

  if (!item) {
    return (
      <div className="rmm" role="region" aria-label="Review marked answers">
        <style>{CSS}</style>
        <div className="rmm-head">
          <h1 className="rmm-title" tabIndex={-1} ref={titleRef}>Review marked</h1>
          <Button Icon={ArrowLeft} onClick={onClose}>Back to marking</Button>
        </div>
        <div className="rmm-body">
          <div className="rmm-sec"><EmptyState Icon={CheckCheck} title="Nothing has been marked yet" hint="Answers appear here once you have given them a score." /></div>
        </div>
      </div>
    );
  }

  const score = getScore(item);
  const max = item.max_marks ?? "–";
  const html = withMusicOverlays(sanitizeHtml(getHtml(item) || "", { stripTitles: true }), getAnnotations ? getAnnotations(item) : null);
  const remark = getRemark ? getRemark(item) : "";
  const remarkHtml = remark ? answerToSafeHtml(remark) : "";
  const hasRemark = !!String(remarkHtml).replace(/<[^>]*>/g, "").trim();
  const questionHtml = item.question_text ? answerToSafeHtml(item.question_text) : "";
  const full = Number(score) >= Number(item.max_marks);
  const tone = full ? "success" : Number(score) > 0 ? "primary" : "danger";
  const flagged = isFlagged && isFlagged(item);

  return (
    <div className="rmm" role="region" aria-label="Review marked answers">
      <style>{CSS}</style>

      <div className="rmm-head">
        <div style={{ minWidth: 0 }}>
          <h1 className="rmm-title" tabIndex={-1} ref={titleRef}>Review marked answers</h1>
          <div className="rmm-sub">
            <span aria-live="polite">Answer {idx + 1} of {total}</span>
            <Badge><User size={11} style={{ marginRight: 4 }} />Student {item._student_id ?? "?"}</Badge>
            {flagged && <Badge tone="warning"><Flag size={11} style={{ marginRight: 4 }} />Flagged</Badge>}
            <span className="rmm-keys">← → to move · Esc to close</span>
          </div>
        </div>
        <div className="rmm-actions">
          <span className="rmm-score" data-tone={tone} aria-label={`Score ${score} out of ${max}`}>
            {score}<small>/ {max}</small>
          </span>
          <Button Icon={ArrowLeft} onClick={onClose}>Back to marking</Button>
        </div>
      </div>
      <div className="rmm-progress" aria-hidden="true"><span style={{ width: `${total ? ((idx + 1) / total) * 100 : 0}%` }} /></div>

      <div className="rmm-body" ref={bodyRef}>
        {questionHtml && (
          <section className="rmm-sec" aria-label="Question">
            <p className="rmm-label">Question</p>
            <div className="rmm-q" dangerouslySetInnerHTML={{ __html: questionHtml }} />
          </section>
        )}
        <section className="rmm-sec" aria-label="Answer as marked">
          <p className="rmm-label">Answer as marked</p>
          <div className="ruled-paper" style={{ borderRadius: 8 }} dangerouslySetInnerHTML={{ __html: html }} />
        </section>
        {hasRemark && (
          <section className="rmm-sec" aria-label="Your remarks">
            <p className="rmm-label">Your remarks</p>
            <div className="rmm-q" dangerouslySetInnerHTML={{ __html: remarkHtml }} />
          </section>
        )}
      </div>

      <div className="rmm-foot">
        <Button Icon={ChevronLeft} onClick={back} disabled={idx === 0}>Back</Button>
        <Button variant="primary" Icon={RotateCcw} onClick={() => onRemark(item)} title="Reopen this answer to mark it again">Remark</Button>
        <button type="button" className="dc-btn dc-btn-secondary" onClick={next} disabled={idx >= total - 1}>
          Next <ChevronRight size={15} strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
