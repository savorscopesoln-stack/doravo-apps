import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useParams } from "react-router-dom";
import {
  AlertTriangle, Flag, BookOpen, X, Check, PenLine, Highlighter, Bold, Italic, Underline, List,
  Monitor, ChevronLeft, ChevronRight, SkipForward, Save, CheckCircle2, ListChecks, Users, Eye, RotateCcw,
  LayoutDashboard, TrendingUp, ArrowRight, Inbox, Repeat,
} from "lucide-react";
import API, { BASE_URL } from "../../api";
import MusicMarkingPanel from "../../components/music/MusicMarkingPanel";
import { hasDrawing } from "../../utils/musicAnswer";
import { sanitizeHtml } from "../../utils/safeHtml";
import RuledSheetFrame from "../../components/RuledSheetFrame";
import {
  PENDING_FLUSH_MS, isAutoWrongId, readPending, queuePending, clearPendingBefore, flushPending, flushPendingOnExit,
  applyPendingToRow, needsAutoWrong, buildAutoWrong, stripAutoWrongHtml, applyAutoWrong, isBigXId, stripAllMarksHtml, isBlankAnswerHtml,
} from "../../utils/markingSync";
import AiMarkingTools from "../../components/aiMarking/AiMarkingTools";
import WordMatchSuggestions, { WordMatchHint } from "../../components/aiMarking/WordMatchSuggestions";
import ReviewMarkedModal from "../../components/ReviewMarkedModal";
import AllocationStatsPanel from "../../components/eassessment/AllocationStatsPanel";
import { useIsPhone } from "../../utils/deviceType";
import useMarkingOption from "../../hooks/useMarkingOption";
import MarkingDeadlineBanner from "../../components/eassessment/MarkingDeadlineBanner";
import {
  Screen, PageHeader, Panel, MetricStrip, Badge, Button, ProgressBar, StatusCard, EmptyState, Tabs,
} from "../../components/dashboard/DashboardKit";

/* Highlight marks (.hl-mark / .hl-status / .hl-blank-x) are written into the saved answer
   HTML by the marking logic, so those class names must stay as they are. */
const MK_CSS = `
.mk-essay { user-select: text; caret-color: transparent; outline: none; }
.mk-essay img[data-music-sheet] { display: none; }
.mk-essay table { border-collapse: collapse; margin: 8px 0; max-width: 100%; }
.mk-essay th, .mk-essay td { border: 1px solid var(--border); padding: 6px 10px; vertical-align: top; min-width: 48px; }
.mk-essay th { background: var(--hover); font-weight: 600; }
.hl-mark { color: inherit; background: color-mix(in srgb, var(--success) 18%, transparent); text-decoration: underline; text-decoration-color: var(--success); text-decoration-thickness: 2px; text-underline-offset: 3px; border-radius: 3px; padding: 1px 3px; cursor: pointer; position: relative; transition: background .15s ease; }
.hl-mark:hover { background: color-mix(in srgb, var(--success) 30%, transparent); }
.hl-mark[data-status="wrong"] { background: color-mix(in srgb, var(--destructive) 12%, transparent); text-decoration-color: var(--destructive); }
.hl-mark[data-status="wrong"]:hover { background: color-mix(in srgb, var(--destructive) 26%, transparent); }
.hl-mark[data-status="wrong"] .hl-status { text-decoration: none; }
.hl-blank-x { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 140px; color: var(--destructive); font-size: 88px; font-weight: 700; line-height: 1; user-select: none; }
.hl-blank-x::after { content: "No answer given"; font-size: 12px; font-weight: 500; margin-top: 6px; color: var(--text-muted); }
.hl-status { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; margin-left: 3px; border-radius: 50%; font-size: 9px; font-weight: 700; line-height: 1; cursor: pointer; vertical-align: middle; color: #fff; user-select: none; text-decoration: none; }
.hl-status[data-status="correct"] { background: var(--success); }
.hl-status[data-status="wrong"] { background: var(--destructive-solid, var(--destructive)); width: 18px; height: 18px; font-size: 11px; }
.mk-hint { display: flex; gap: 8px; align-items: flex-start; font-size: 12.5px; line-height: 1.5; color: var(--text-secondary); }
.mk-meter { display: flex; align-items: center; gap: 10px; min-width: 160px; }
.mk-meter > span { font-size: 12.5px; font-weight: 600; color: var(--text); font-variant-numeric: tabular-nums; white-space: nowrap; }
.mk-viewer-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; margin-bottom: 10px; }
.mk-editor-row { display: flex; align-items: stretch; }
.mk-gutter { flex: 0 0 64px; border-left: 1px solid var(--border); }
.mk-gutter-inner { position: sticky; top: calc(var(--navbar-h, 0px) + 16px); display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 14px 0; }
.mk-points { margin-top: 14px; border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; }
.mk-points-head { padding: 9px 12px; font-size: 12px; font-weight: 600; color: var(--text-secondary); background: var(--hover); border-bottom: 1px solid var(--border); }
.mk-point { display: grid; grid-template-columns: 10px minmax(0, 1fr) auto auto; gap: 10px; align-items: center; padding: 9px 12px; border-bottom: 1px solid var(--border); }
.mk-point:last-child { border-bottom: 0; }
.mk-point-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--success); }
.mk-point[data-wrong="true"] .mk-point-dot { background: var(--destructive); }
.mk-point-text { font-size: 13px; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mk-point .dc-input { grid-column: 2 / -1; height: 32px; font-size: 12.5px; }
.mk-stepper { display: inline-flex; align-items: center; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
.mk-stepper button { width: 28px; height: 28px; border: 0; background: var(--card); color: var(--text-secondary); cursor: pointer; font: inherit; font-size: 15px; }
.mk-stepper button:hover:not(:disabled) { background: var(--hover); color: var(--text); }
.mk-stepper button:disabled { opacity: .4; cursor: not-allowed; }
.mk-stepper span { min-width: 34px; text-align: center; font-size: 12.5px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--text); border-left: 1px solid var(--border); border-right: 1px solid var(--border); line-height: 28px; }
.mk-linkbtn { border: 0; background: none; padding: 0; font: inherit; font-size: 12.5px; font-weight: 500; color: var(--text-secondary); cursor: pointer; }
.mk-linkbtn:hover { color: var(--destructive); }
.mk-tri { display: grid; grid-template-columns: minmax(0, 1fr) 72px minmax(0, 1fr); gap: 20px; align-items: start; }
.mk-tri[data-opt3="true"] { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.mk-controls { display: flex; flex-direction: column; align-items: center; gap: 10px; padding-top: 34px; position: sticky; top: calc(var(--navbar-h, 0px) + 16px); }
.mk-qm { width: 44px; height: 44px; border-radius: 10px; display: grid; place-items: center; border: 1px solid var(--border); background: var(--card); color: var(--text-secondary); cursor: pointer; font: inherit; font-weight: 600; transition: background .15s var(--ease), border-color .15s var(--ease), color .15s var(--ease); }
.mk-qm:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }
.mk-qm[data-kind="full"] { color: var(--success); }
.mk-qm[data-kind="full"]:hover { background: var(--success-tint); border-color: var(--success); }
.mk-qm[data-kind="zero"] { color: var(--destructive); }
.mk-qm[data-kind="zero"]:hover { background: var(--destructive-tint); border-color: var(--destructive); }
.mk-qm[data-kind="review"] { color: var(--warning); }
.mk-qm[data-kind="review"]:hover, .mk-qm[data-kind="review"][aria-pressed="true"] { background: var(--warning-tint); border-color: var(--warning); }
.mk-frac { width: 52px; height: 52px; border-radius: 50%; border: 1px solid var(--border); display: grid; place-items: center; font-weight: 600; font-size: 13px; color: var(--text); font-variant-numeric: tabular-nums; background: var(--hover); }
.mk-col-label { margin: 0 0 8px; font-size: 12px; font-weight: 600; color: var(--text-secondary); }
.mk-qbox { padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--hover); font-size: 14px; line-height: 1.6; color: var(--text); white-space: pre-wrap; margin-bottom: 18px; }
.mk-guide { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 12px 14px; background: var(--card); }
.mk-guide b { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: var(--text-secondary); margin-bottom: 6px; }
.mk-guide p { margin: 0; font-size: 13.5px; line-height: 1.65; color: var(--text); white-space: pre-wrap; }
.mk-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); margin-bottom: 16px; }
.mk-toolbar code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; color: var(--text-secondary); }
.mk-rich { border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--card); overflow: hidden; transition: border-color .15s var(--ease), box-shadow .15s var(--ease); }
.mk-rich:focus-within { border-color: var(--primary); box-shadow: 0 0 0 3px var(--ring); }
.mk-rich-bar { display: flex; align-items: center; gap: 2px; padding: 4px 6px; border-bottom: 1px solid var(--border); background: var(--hover); }
.mk-rich-bar button { height: 28px; min-width: 28px; padding: 0 8px; border: 0; border-radius: 6px; background: transparent; color: var(--text-secondary); font: inherit; font-size: 12.5px; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
.mk-rich-bar button:hover { background: var(--card); color: var(--text); }
.mk-rich-bar i.sep { width: 1px; height: 16px; background: var(--border); margin: 0 4px; }
.mk-rich-area { min-height: 96px; padding: 10px 12px; font-size: 13.5px; line-height: 1.6; color: var(--text); outline: none; }
.mk-rich-area:empty::before { content: attr(data-placeholder); color: var(--text-muted); }
.mk-rail { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; }
.mk-chip { flex: none; display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--card); color: var(--text-secondary); font: inherit; font-size: 12.5px; cursor: pointer; transition: background .15s var(--ease), border-color .15s var(--ease); }
.mk-chip:hover { background: var(--hover); }
.mk-chip[aria-current="true"] { border-color: var(--primary); color: var(--text); box-shadow: 0 0 0 3px var(--ring); }
.mk-chip .dc-avatar { width: 24px; height: 24px; font-size: 10px; }
.mk-chip b { font-weight: 600; color: var(--text); font-variant-numeric: tabular-nums; }
.mk-chip[data-done="true"] b { color: var(--success); }
.mk-dots { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 12px; }
.mk-dot { width: 12px; height: 12px; border-radius: 3px; border: 0; padding: 0; background: var(--track); cursor: pointer; }
.mk-dot[data-scored="true"] { background: var(--success); }
.mk-dot[data-flagged="true"] { box-shadow: inset 0 0 0 2px var(--warning); }
.mk-dot[aria-current="true"] { background: var(--primary-solid); outline: 2px solid var(--ring); outline-offset: 1px; }
.mk-nav { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--border); }
.mk-nav > div { display: flex; gap: 8px; flex-wrap: wrap; }
.mk-kbd { font-size: 12px; color: var(--text-muted); }
.mk-kbd kbd { font-family: inherit; font-size: 11px; padding: 1px 5px; border: 1px solid var(--border); border-radius: 4px; background: var(--hover); color: var(--text-secondary); }
.mk-flagrow { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--border); font-size: 13px; color: var(--text); }
.mk-flagrow:last-child { border-bottom: 0; }
.mk-stack > * + * { margin-top: 20px; }
@media (max-width: 900px) {
  .mk-tri, .mk-tri[data-opt3="true"] { grid-template-columns: minmax(0, 1fr); }
  .mk-controls { flex-direction: row; justify-content: center; padding-top: 0; position: static; }
}

.mk-prow { display: grid; grid-template-columns: 140px minmax(0, 1fr) 64px; gap: 14px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--border); font-size: 13px; }
.mk-prow:last-child { border-bottom: 0; }
.mk-prow b { font-weight: 500; color: var(--text); }
.mk-prow span { text-align: right; font-variant-numeric: tabular-nums; color: var(--text-secondary); }
`;

/* ═══ HELPERS (logic unchanged) ═══ */
function interleave(groups) {
  const result = [];
  const maxLen = Math.max(...groups.map((g) => g.length), 0);
  for (let i = 0; i < maxLen; i++) {
    for (const g of groups) {
      if (g[i] !== undefined) result.push(g[i]);
    }
  }
  return result;
}

function toDisplayHTML(raw) {
  if (!raw) return "";
  const looksLikeHTML = /<\/?[a-z][\s\S]*>/i.test(raw);
  if (looksLikeHTML) return raw;
  const div = document.createElement("div");
  div.textContent = raw;
  return div.innerHTML.replace(/\n/g, "<br/>");
}

/* ═══ LOCAL SESSION CACHE (logic unchanged) ═══ */
const SESSION_CACHE_PREFIX = "mkp_session_";

function readLocalMarkingCache(assessmentId) {
  try {
    const raw = localStorage.getItem(SESSION_CACHE_PREFIX + assessmentId);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writeLocalMarkingCache(assessmentId, snapshot) {
  try {
    localStorage.setItem(SESSION_CACHE_PREFIX + assessmentId, JSON.stringify(snapshot));
  } catch {
    /* storage full/unavailable/private-mode — the 30s server push still covers it */
  }
}
// The draft only needs the marked-up HTML of answers the teacher has actually
// annotated; for the rest the original answer is re-rendered on restore.
// Sending every answer's HTML made the snapshot multi-MB (413 / DB timeouts).
function slimEssayHTML(essayHTML, highlights) {
  const out = {};
  for (const [k, v] of Object.entries(essayHTML || {})) {
    if (Array.isArray(highlights?.[k]) && highlights[k].length) out[k] = v;
  }
  return out;
}
function clearLocalMarkingCache(assessmentId) {
  try {
    localStorage.removeItem(SESSION_CACHE_PREFIX + assessmentId);
  } catch {
    /* nothing to do */
  }
}


/* ── Feedback editor ── */
function RichEditor({ value, onChange, placeholder }) {
  const ref = useRef(null);
  const isComposing = useRef(false);

  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== (value || "")) {
      ref.current.innerHTML = value || "";
    }
  }, [value]);

  const execCmd = (cmd, arg = null) => {
    ref.current?.focus();
    document.execCommand(cmd, false, arg);
    onChange(ref.current?.innerHTML || "");
  };

  return (
    <div className="mk-rich">
      <div className="mk-rich-bar" role="toolbar" aria-label="Formatting">
        <button type="button" title="Bold" aria-label="Bold" onMouseDown={(e) => { e.preventDefault(); execCmd("bold"); }}><Bold size={14} /></button>
        <button type="button" title="Italic" aria-label="Italic" onMouseDown={(e) => { e.preventDefault(); execCmd("italic"); }}><Italic size={14} /></button>
        <button type="button" title="Underline" aria-label="Underline" onMouseDown={(e) => { e.preventDefault(); execCmd("underline"); }}><Underline size={14} /></button>
        <i className="sep" aria-hidden="true" />
        <button type="button" title="Bullet list" aria-label="Bullet list" onMouseDown={(e) => { e.preventDefault(); execCmd("insertUnorderedList"); }}><List size={14} /></button>
        <button type="button" title="Clear" style={{ marginLeft: "auto" }} onMouseDown={(e) => { e.preventDefault(); if (ref.current) ref.current.innerHTML = ""; onChange(""); }}>Clear</button>
      </div>
      <div
        ref={ref}
        className="mk-rich-area"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Feedback for the student"
        data-placeholder={placeholder || "Add a note for this student"}
        onCompositionStart={() => (isComposing.current = true)}
        onCompositionEnd={() => { isComposing.current = false; onChange(ref.current?.innerHTML || ""); }}
        onInput={() => { if (!isComposing.current) onChange(ref.current?.innerHTML || ""); }}
      />
    </div>
  );
}

/* ── Marking toast: kit look, plus an optional action (Undo) and dismiss ── */
function MarkToast({ toast, onDismiss }) {
  if (!toast) return null;
  const tone = toast.type === "error" ? "danger" : "success";
  return (
    <div className="dc-toast" role="status" aria-live="polite" key={toast.tId}>
      <span className="dc-toast-dot" data-tone={tone} />
      <span style={{ flex: 1 }}>{toast.message}</span>
      {toast.action && (
        <button type="button" className="mk-linkbtn" style={{ color: "var(--primary)", fontWeight: 600 }} onClick={() => { toast.action.onClick(); onDismiss(); }}>
          {toast.action.label}
        </button>
      )}
      <button type="button" className="mk-linkbtn" aria-label="Dismiss" onClick={onDismiss} style={{ display: "inline-flex" }}><X size={15} /></button>
    </div>
  );
}

function PhoneMarkingBlocked() {
  return (
    <StatusCard Icon={Monitor} title="Marking needs a computer" message="Open this assessment on a laptop or desktop to mark it. Marking is turned off on phones and tablets." />
  );
}

/* ═══ READ-ONLY ESSAY VIEWER: highlight to mark ═══ */
// Block-level tags a contentEditable box may use for its own line breaks
// (Chrome wraps each typed line in its own <div>; other editors may use
// <p> or <li>). Each one is treated as a whole line on its own.
const HL_BLOCK_TAGS = new Set(["DIV", "P", "LI", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "TABLE", "THEAD", "TBODY", "TFOOT", "TR", "TH", "TD", "CAPTION"]);

// Split the answer box into an ordered list of "lines" — each one just an
// array of the DOM sibling nodes that make it up, broken at a <br> or a
// block-level child. Keeping the exact node list (rather than guessing
// from coordinates) means every line's Range always starts/ends on a
// clean node edge, so it can always be wrapped safely.
function getLineGroups(container) {
  const groups = [];
  const pushRun = (nodes) => { if (nodes.length) groups.push(nodes); };
  const walkFlat = (parent) => {
    let run = [];
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === 1 && child.tagName === "BR") {
        pushRun(run); run = [];
      } else if (child.nodeType === 1 && HL_BLOCK_TAGS.has(child.tagName)) {
        pushRun(run); run = [];
        walkFlat(child); // recurse in case this block has its own soft <br>
      } else {
        run.push(child);
      }
    }
    pushRun(run);
  };
  walkFlat(container);
  return groups;
}

function nodesToRange(nodes) {
  if (!nodes.length) return null;
  const r = document.createRange();
  r.setStartBefore(nodes[0]);
  r.setEndAfter(nodes[nodes.length - 1]);
  return r;
}

// Inclusive overlap test between two Ranges.
function rangesOverlap(a, b) {
  try {
    return (
      a.compareBoundaryPoints(Range.END_TO_START, b) <= 0 &&
      a.compareBoundaryPoints(Range.START_TO_END, b) >= 0
    );
  } catch {
    return false;
  }
}

// Clip a whole-line Range down to just the part the drag actually
// covered, so a highlight wraps exactly what was selected (a single
// word included) instead of snapping outward to the whole sentence
// or line. Picks the later of the two start points and the earlier
// of the two end points, using each Range's own boundary — no need to
// re-derive character offsets, so it can't misalign with rich markup.
function intersectRanges(lineRange, rawRange) {
  const startCmp = lineRange.compareBoundaryPoints(Range.START_TO_START, rawRange);
  const startContainer = startCmp < 0 ? rawRange.startContainer : lineRange.startContainer;
  const startOffset = startCmp < 0 ? rawRange.startOffset : lineRange.startOffset;

  const endCmp = lineRange.compareBoundaryPoints(Range.END_TO_END, rawRange);
  const endContainer = endCmp < 0 ? lineRange.endContainer : rawRange.endContainer;
  const endOffset = endCmp < 0 ? lineRange.endOffset : rawRange.endOffset;

  const r = document.createRange();
  r.setStart(startContainer, startOffset);
  r.setEnd(endContainer, endOffset);
  return r;
}

// Wrap a range in a <mark>. surroundContents() throws when the range only
// partly covers an inline element (e.g. a selection that starts inside a
// <b>/<u> and ends outside it), so fall back to extract + re-insert, which
// splits such elements cleanly. Returns false only if both ways fail.
function wrapRangeInMark(range, markEl) {
  try { range.surroundContents(markEl); return true; } catch (e) { /* partial inline markup — fall through */ }
  try {
    markEl.appendChild(range.extractContents());
    range.insertNode(markEl);
    return true;
  } catch (e) {
    return false;
  }
}

let markSeq = 0; // keeps highlight ids unique even when several are made in the same millisecond

function RichEssayViewer({ answerId, html, highlights, maxMarks, onAdd, onRemove, onAdjust, onReason, onLimitReached, markingOption = 1, inlineControls = null }) {
  const containerRef = useRef(null);
  const totalMarks = highlights.reduce((sum, h) => sum + (h.mark || 0), 0);

  const removeMark = useCallback(
    (hid) => {
      const container = containerRef.current;
      if (!container) return;
      const el = container.querySelector(`[data-hid="${hid}"]`);
      if (el) {
        const badge = el.querySelector(".hl-status");
        if (badge) badge.remove();
        const parent = el.parentNode;
        while (el.firstChild) parent.insertBefore(el.firstChild, el);
        parent.removeChild(el);
        parent.normalize();
      }
      onRemove(hid, container.innerHTML);
    },
    [onRemove]
  );


  // React 19 rewrites innerHTML on every re-render when this object is new, which
  // wiped the student's text (and the teacher's selection) the moment a point was
  // added. Keep the object stable unless the HTML really changes.
  const safeInner = useMemo(() => ({
    __html: sanitizeHtml(html) || '<em style="color:var(--text-muted)">No answer was submitted for this question.</em>',
  }), [html]);


  // Highlights a selected range and credits it: ✓ = 1 point from what is left of the question's
  // marks, ✗ = 0. Within a single line the highlight is exactly the selected words; a drag
  // spanning several lines still gets one mark per line (see intersectRanges).
  const applyRange = useCallback((rawRange, isCorrect) => {
    const container = containerRef.current;
    if (!rawRange || !container) return;
    window.getSelection()?.removeAllRanges();

    const lineGroups = getLineGroups(container);
    const lineData = lineGroups
      .map((nodes) => ({ nodes, range: nodesToRange(nodes) }))
      .filter(({ range }) => range && rangesOverlap(range, rawRange));
    if (lineData.length === 0) return;

    let remaining = Math.max(0, (maxMarks || 1) - totalMarks);
    const targets = lineData.map((l) => intersectRanges(l.range, rawRange));

    for (const targetRange of targets) {
      const text = targetRange.toString().trim();
      if (!text) continue;

      // ✓ takes a point from what is left of the question's marks;
      // ✗ is always free — it is worth 0.
      let markValue = 0;
      let fullMark = 1;
      if (isCorrect) {
        if (remaining <= 0) { onLimitReached && onLimitReached(); break; }
        markValue = Math.min(1, remaining);
        fullMark = markValue;
      }
      const status = isCorrect ? "correct" : "wrong";

      const hid = `hl_${Date.now()}_${markSeq++}_${Math.floor(Math.random() * 10000)}`;
      const markEl = document.createElement("mark");
      markEl.className = "hl-mark";
      markEl.dataset.hid = hid;
      markEl.dataset.mark = String(markValue);
      markEl.dataset.fullmark = String(fullMark);
      markEl.dataset.status = status;
      markEl.title = "Click the highlight to remove it";

      if (!wrapRangeInMark(targetRange, markEl)) continue; // nothing was wrapped, so no point is spent
      remaining -= markValue;

      // ✓/✗ badge after the words — its own element so it can be tapped
      // separately from the highlight (which removes the highlight).
      const badge = document.createElement("span");
      badge.className = "hl-status";
      badge.dataset.status = status;
      badge.textContent = isCorrect ? "✓" : "✗";
      badge.title = "Tap to switch between ✓ and ✗";
      markEl.appendChild(badge);

      onAdd({ id: hid, text, mark: markValue, createdAt: Date.now(), confirmed: true }, container.innerHTML);
    }
  }, [maxMarks, totalMarks, onAdd, onLimitReached]);

  // MARKING OPTIONS 1 and 3 — the moment words are selected they are highlighted and credited
  // ✓ (1 point). There is no ✓/✗ box any more. A point can still be switched to ✗ (0) by tapping
  // its ✓ badge, or removed by clicking the highlighted words.
  const autoMark = useCallback(() => {
    const sel = window.getSelection();
    const container = containerRef.current;
    if (!sel || !container || sel.isCollapsed || sel.rangeCount === 0) return;
    const rawRange = sel.getRangeAt(0);
    if (!container.contains(rawRange.commonAncestorContainer)) return;
    const selectedText = sel.toString().trim();
    if (!selectedText || selectedText.length < 3) { sel.removeAllRanges(); return; }
    for (const el of container.querySelectorAll(".hl-mark")) {
      if (rawRange.intersectsNode(el)) { sel.removeAllRanges(); return; }
    }
    applyRange(rawRange.cloneRange(), true);
  }, [applyRange]);

  // Mouse: after the drag ends. Touch screens (tablets): selection is
  // adjusted with handles and never fires mouseup, so watch the selection
  // itself and settle after it stops moving.
  useEffect(() => {
    if (markingOption === 2 || !window.matchMedia || !window.matchMedia("(pointer: coarse)").matches) return undefined;
    let t;
    const onSelChange = () => {
      clearTimeout(t);
      t = setTimeout(autoMark, 450);
    };
    document.addEventListener("selectionchange", onSelChange);
    return () => { clearTimeout(t); document.removeEventListener("selectionchange", onSelChange); };
  }, [autoMark, markingOption]);

  // ── MARKING OPTION 2 ─ select words and a correct (✓) highlight is added
  // straight away; tap its ✓ to flip it to wrong. (Option 1 = ✓/✗ popup.)
  const handleMouseUpOpt2 = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const rawRange = sel.getRangeAt(0);
    const container = containerRef.current;
    if (!container || !container.contains(rawRange.commonAncestorContainer)) return;

    const selectedText = sel.toString().trim();
    if (!selectedText || selectedText.length < 3) {
      sel.removeAllRanges();
      return;
    }

    const existingMarks = container.querySelectorAll(".hl-mark");
    for (const el of existingMarks) {
      if (rawRange.intersectsNode(el)) {
        sel.removeAllRanges();
        return;
      }
    }

    const lineGroups = getLineGroups(container);
    const lineData = lineGroups
      .map((nodes) => ({ nodes, range: nodesToRange(nodes) }))
      .filter(({ range }) => range && rangesOverlap(range, rawRange));

    sel.removeAllRanges();
    if (lineData.length === 0) return;

    let remaining = Math.max(0, (maxMarks || 1) - totalMarks);
    const targets = lineData.map((l) => intersectRanges(l.range, rawRange));

    for (const targetRange of targets) {
      if (remaining <= 0) { onLimitReached && onLimitReached(); break; }
      const text = targetRange.toString().trim();
      if (!text) continue;

      const markValue = Math.min(1, remaining);
      remaining -= markValue;

      const hid = `hl_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      const markEl = document.createElement("mark");
      markEl.className = "hl-mark";
      markEl.dataset.hid = hid;
      markEl.dataset.mark = String(markValue);
      markEl.dataset.fullmark = String(markValue);
      markEl.dataset.status = "correct";
      markEl.title = "Click the highlight to remove it";

      try {
        targetRange.surroundContents(markEl);
      } catch (e) {
        // Clean ranges should always be safe to wrap; if the browser still
        // balks (e.g. a selection edge lands inside other inline markup),
        // skip this one segment instead of falling back to the old
        // flatten-and-reinsert approach that broke layout.
        continue;
      }

      // Small tick/✗ toggle appended right after the highlighted words —
      // a real element (not a ::after) so it can be clicked on its own,
      // separately from clicking the highlight itself to remove it.
      const badge = document.createElement("span");
      badge.className = "hl-status";
      badge.dataset.status = "correct";
      badge.textContent = "✓";
      badge.title = "Tap to mark this point wrong";
      markEl.appendChild(badge);

      onAdd({ id: hid, text, mark: markValue, createdAt: Date.now(), confirmed: true }, container.innerHTML);
    }
  }, [highlights, maxMarks, totalMarks, onAdd, onLimitReached]);

  // Flips a highlight between "correct" (its full mark) and "wrong" (0),
  // without touching the highlight's own remove/adjust plumbing — the
  // toggle state and the original mark value both live on the mark
  // element's dataset, the same place its text and id already live.
  const toggleStatus = useCallback(
    (hid) => {
      const container = containerRef.current;
      const el = container && container.querySelector(`[data-hid="${hid}"]`);
      if (!el) return;
      const fullMark = Number(el.dataset.fullmark ?? el.dataset.mark ?? 1);
      const nowWrong = el.dataset.status !== "wrong";
      let newMark = nowWrong ? 0 : fullMark;
      if (markingOption !== 2) {
        // option 1: flipping ✗ back to ✓ can't push the question past its max marks
        const others = highlights.reduce((sum, h) => (h.id === hid ? sum : sum + (h.mark || 0)), 0);
        const cap = maxMarks != null ? Math.max(0, maxMarks - others) : fullMark;
        newMark = nowWrong ? 0 : Math.min(fullMark, cap);
        if (!nowWrong && newMark <= 0) { onLimitReached && onLimitReached(); return; }
      }

      el.dataset.status = nowWrong ? "wrong" : "correct";
      el.dataset.mark = String(newMark);
      const badge = el.querySelector(".hl-status");
      if (badge) {
        badge.dataset.status = el.dataset.status;
        badge.textContent = nowWrong ? "✗" : "✓";
      }
      onAdjust(hid, newMark, container.innerHTML);
    },
    [onAdjust, highlights, maxMarks, onLimitReached, markingOption]
  );

  const handleContainerClick = useCallback(
    (e) => {
      const statusEl = e.target.closest && e.target.closest(".hl-status");
      if (statusEl) {
        const markEl = statusEl.closest(".hl-mark");
        if (markEl) toggleStatus(markEl.dataset.hid);
        return;
      }
      const markEl = e.target.closest && e.target.closest(".hl-mark");
      if (!markEl) return;
      removeMark(markEl.dataset.hid);
    },
    [removeMark, toggleStatus]
  );

  const adjust = (hlId, delta) => {
    const current = highlights.find((h) => h.id === hlId);
    if (!current) return;
    const others = highlights.reduce((sum, h) => (h.id === hlId ? sum : sum + (h.mark || 0)), 0);
    let next = (current.mark || 0) + delta;
    next = Math.max(0, next);
    if (maxMarks != null) next = Math.min(next, Math.max(0, maxMarks - others));
    const container = containerRef.current;
    const el = container && container.querySelector(`[data-hid="${hlId}"]`);
    if (el) {
      el.dataset.mark = String(next);
      if (next > 0) el.dataset.fullmark = String(next);
      // a point worth 0 is a wrong point — show it as one on the answer too
      el.dataset.status = next > 0 ? "correct" : "wrong";
      const badge = el.querySelector(".hl-status");
      if (badge) {
        badge.dataset.status = el.dataset.status;
        badge.textContent = next > 0 ? "✓" : "✗";
      }
    }
    onAdjust(hlId, next, container ? container.innerHTML : "");
  };


  const pct = maxMarks > 0 ? Math.round((totalMarks / maxMarks) * 100) : 0;
  const essayProps = {
    ref: containerRef,
    className: "mk-essay ruled-paper ruled-paper--readonly",
    contentEditable: false,
    suppressContentEditableWarning: true,
    role: "document",
    "aria-readonly": "true",
    "aria-label": "Student's answer (read only)",
    onMouseUp: markingOption === 2 ? handleMouseUpOpt2 : () => setTimeout(autoMark, 0),
    onClick: handleContainerClick,
    dangerouslySetInnerHTML: safeInner,
  };

  return (
    <div>
      <div className="mk-viewer-head">
        <p className="mk-hint" style={{ margin: 0, flex: "1 1 320px" }}>
          <Highlighter size={14} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            Select the words that earn credit and a point is added. Click a point's tick to mark it wrong.
            {markingOption === 2 ? "" : " Click highlighted words to remove them."} An answer you leave with no highlights is marked wrong.
          </span>
        </p>
        {maxMarks != null && (
          <div className="mk-meter">
            <div style={{ flex: 1 }}><ProgressBar value={pct} tone={pct >= 100 ? "success" : undefined} /></div>
            <span>{totalMarks} / {maxMarks}</span>
          </div>
        )}
      </div>

      <RuledSheetFrame html={html}>
        {inlineControls ? (
          <div className="mk-editor-row">
            <div {...essayProps} key={answerId} style={{ flex: 1, minWidth: 0 }} />
            <div className="mk-gutter"><div className="mk-gutter-inner">{inlineControls}</div></div>
          </div>
        ) : (
          <div {...essayProps} key={answerId} />
        )}
      </RuledSheetFrame>

      {highlights.length > 0 && (
        <div className="mk-points">
          <div className="mk-points-head">Marked points ({highlights.length})</div>
          {highlights.map((h) => (
            <div key={h.id} className="mk-point" data-wrong={(h.mark || 0) <= 0 ? "true" : undefined}>
              <span className="mk-point-dot" aria-hidden="true" />
              <span className="mk-point-text" title={h.text}>“{h.text.slice(0, 70)}{h.text.length > 70 ? "…" : ""}”</span>
              <span className="mk-stepper">
                <button type="button" aria-label="One mark less" onClick={() => adjust(h.id, -1)} disabled={(h.mark || 0) <= 0}>−</button>
                <span>+{h.mark}</span>
                <button type="button" aria-label="One mark more" onClick={() => adjust(h.id, 1)} disabled={maxMarks != null && totalMarks >= maxMarks}>+</button>
              </span>
              <button type="button" className="mk-linkbtn" onClick={() => removeMark(h.id)}>Remove</button>
              {onReason && !h.prior && (
                <input
                  className="dc-input"
                  type="text"
                  value={h.reason || ""}
                  maxLength={500}
                  onChange={(e) => onReason(h.id, e.target.value)}
                  placeholder={(h.mark || 0) > 0 ? "Why this point earned credit (optional, the student sees this)" : "Why this point is wrong (optional, the student sees this)"}
                  aria-label="Reason for this point"
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


/* ═══ MAIN COMPONENT ═══ */
export default function AllQuestionsMarking() {
  const isPhone = useIsPhone();
  const markingOption = useMarkingOption(); // 1 (default), 2 or 3 — set per teacher by the admin; 3 behaves like 1 with a different layout
  const { id: assessmentId } = useParams();

  const [queue, setQueue]           = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [scores, setScores]         = useState({});
  const [remarks, setRemarks]       = useState({});
  const [highlights, setHighlights] = useState({});
  const [essayHTML, setEssayHTML]   = useState({});
  // music paper: marker's red-pen overlays per answer id (array, one PNG per drawing sheet)
  const [musicAnn, setMusicAnn]       = useState({});
  const [dismissed, setDismissed]   = useState(new Set());
  const [wmStrictness, setWmStrictness] = useState("normal"); // word-match suggestion strictness
  const [flags, setFlags]           = useState({});

  const [submissions, setSubmissions] = useState([]);
  // Auto-graded MCQ marks — kept out of the essay `queue` (nothing for a
  // teacher to do with them) but still need to count toward the total
  // score/max shown here, same as Marking.jsx's autoScores does for a
  // single submission.
  const [mcqScores, setMcqScores]     = useState({});
  const [mcqMaxTotal, setMcqMaxTotal] = useState(0);
  const [loading, setLoading]         = useState(true);
  const [saving, setSaving]           = useState(false);
  const [saved, setSaved]             = useState(false);
  const [error, setError]             = useState(null);
  const [allDone, setAllDone]         = useState(false);
  const [pendingJump, setPendingJump] = useState(null);
  const [reviewOpen, setReviewOpen]   = useState(false);
  const [reviewStart, setReviewStart] = useState(0);

  // Which orientation-strip tab is showing. "Live Marking" is the original
  // question-by-question flow; the other four are read-only overview panels
  // built from the same state (see the tab components below).
  const [activeTab, setActiveTab] = useState("Live Marking");

  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  // ── Marking-session cache (autosave / resume-anywhere) ──
  // sessionLoadedRef guards the local-cache/dirty-tracking effect below so
  // it doesn't fire while the initial load/restore is still assembling
  // state. sessionDirtyRef flips true whenever working state changes and
  // is cleared once a server push succeeds — the 30s interval only pushes
  // when there's something new to send. latestStateRef always holds the
  // freshest working state so the interval (set up once) and the
  // unload/visibility flush can read current values without resetting on
  // every keystroke.
  const sessionLoadedRef = useRef(false);
  const sessionDirtyRef = useRef(false);
  const latestStateRef = useRef({});
  const latestCurrentIdRef = useRef(null);
  latestStateRef.current = { scores, remarks, highlights, essayHTML, flags, dismissed };

  const showToast = useCallback((message, type = "info", action) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    const tId = Date.now();
    setToast({ tId, message, type, action });
    toastTimerRef.current = setTimeout(() => {
      setToast((t) => (t && t.tId === tId ? null : t));
    }, 4500);
  }, []);
  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  /* ── LOAD ALL SUBMISSIONS ── */
  useEffect(() => {
    if (!assessmentId) return;
    let isMounted = true;

    (async () => {
      try {
        setLoading(true);
        setError(null);

        // Marks cached locally but never confirmed by the database (the tab
        // was closed or the connection dropped mid-session) are sent first.
        try { await flushPending(assessmentId); } catch { /* kept in the cache; overlaid below */ }

        const res = await API.get(`/e-assessments/marking/all/${assessmentId}`);
        const data = Array.isArray(res.data) ? res.data : [];

        if (!isMounted) return;

        if (data.length === 0) {
          setError("Nothing to mark yet. No one has submitted this assessment.");
          setAllDone(false);
          setQueue([]);
          return;
        }

        setSubmissions(
          data.map((s) => {
            const sub = s.submission || s;
            return { submission_id: sub.id, student_id: sub.student_id, assessment_id: sub.assessment_id };
          })
        );

        // MCQs are auto-marked server-side at submission time — they never
        // need a teacher's input, so they don't belong in the essay queue.
        // But their marks are already earned and must still count toward
        // the total score/max shown while marking, or the running total
        // looks wrong (understated) for any assessment that mixes MCQ and
        // essay questions.
        const mcqInitialScores = {};
        let mcqMax = 0;
        data.forEach((sub) => {
          (sub.answers || [])
            .filter((a) => a.question_type !== "essay")
            .forEach((a) => {
              mcqInitialScores[a.id] = a.marks_awarded != null ? a.marks_awarded : 0;
              mcqMax += Number(a.max_marks) || 0;
            });
        });
        setMcqScores(mcqInitialScores);
        setMcqMaxTotal(mcqMax);

        const groups = data.map((sub) =>
          (sub.answers || [])
            .filter((a) => a.question_type === "essay")
            .map((a) => ({
              id: a.id,
              essay_answer: a.answer_text || a.essay_answer || "",
              question_text: a.question?.question_text || a.question_text || "",
              marking_guide: a.question?.marking_guide || a.marking_guide || "",
              max_marks: a.question?.marks || a.max_marks || a.question_marks || 1,
              question_id: a.question_id,
              // present only if the backend query selects it — used to skip
              // questions that were already graded in a previous session
              marks_awarded: a.marks_awarded,
              // Suggested Remarks: admin pushed this 0-mark back for another look
              return_status: a.return_status || null,
              return_note: a.return_note || null,
              remarks: a.remarks,
              // persisted highlight-to-mark data from a previous marking
              // session (see saveMarking) — a JSON array + the marked-up
              // HTML, so reopening a graded answer shows the same
              // highlights instead of plain text
              highlights: a.highlights,
              highlighted_html: a.highlighted_html,
              music_annotations: a.music_annotations,
              model_answer_sheet: a.question?.model_answer_sheet || a.model_answer_sheet || null,
              _submission_id: sub.submission?.id,
              _student_id: sub.submission?.student_id,
            }))
        );

        const stillPending = readPending(assessmentId);
        const interleaved = interleave(groups).map((it) => applyPendingToRow(it, stillPending));
        if (!isMounted) return;

        const initialHTML = {};
        const initialScores = {};
        const initialHighlights = {};
        const preDismissed = new Set();
        const dbRemarks = {};
        const committedIds = new Set();
        let autoBlankCount = 0;

        for (const item of interleaved) {
          // already graded in an earlier session — surface it as done, don't re-queue it
          if (item.marks_awarded != null && item.return_status !== "pending") {
            // Prefer the teacher's actual saved highlights (real, editable
            // spans) over the old "Previously marked" placeholder — the
            // placeholder is only a fallback for answers that were graded
            // via the plain override box, with no highlight data to show.
            let savedHls = null;
            try {
              const parsed = item.highlights ? JSON.parse(item.highlights) : null;
              if (Array.isArray(parsed) && parsed.length) savedHls = parsed;
            } catch {
              /* malformed/legacy value — fall back to the placeholder below */
            }

            initialHTML[item.id] = savedHls && item.highlighted_html
              ? item.highlighted_html
              : toDisplayHTML(item.essay_answer);
            initialHighlights[item.id] = savedHls || [
              { id: `prior_${item.id}`, text: "Previously marked", mark: item.marks_awarded, confirmed: true, prior: true },
            ];
            {
              // marked before the "other points are wrong" rule? add the ✗s now
              const bf = applyAutoWrong(item.id, initialHTML[item.id], initialHighlights[item.id], item.marks_awarded, item.max_marks);
              if (bf.changed) { initialHTML[item.id] = bf.html; initialHighlights[item.id] = bf.list; }
            }
            initialScores[item.id] = item.marks_awarded;
            if (item.remarks) dbRemarks[item.id] = item.remarks;
            preDismissed.add(item.id);
            committedIds.add(item.id);
          } else if (isBlankAnswerHtml(item.essay_answer)) {
            // blank answer: scored 0 with a big ✗ in the answer space, and kept
            // out of the teacher's queue — nobody has to open an empty answer
            const bx = buildAutoWrong(item.id, "");
            initialHTML[item.id] = bx ? bx.html : "";
            initialHighlights[item.id] = bx ? bx.highlights : [];
            initialScores[item.id] = 0;
            preDismissed.add(item.id);
            committedIds.add(item.id);
            queuePending(assessmentId, item.id, { score: 0, remark: "", highlights: bx ? bx.highlights : [], essayHTML: bx ? bx.html : "" });
            autoBlankCount += 1;
          } else {
            initialHTML[item.id] = toDisplayHTML(item.essay_answer);
          }
        }
        if (autoBlankCount) flushPending(assessmentId).catch(() => {}); // the 30s timer retries on failure

        // ── Resume from a cached working draft ──────────────────────────
        // Two sources: this browser's local cache (instant, survives an
        // accidental refresh even offline) and the server-side draft the
        // 30s autosave pushes (see saveMarkingSession) — which is what
        // makes logging in on another device pick up where this one left
        // off. Whichever was saved more recently wins; either can be
        // missing (first time marking this batch, or never got past the
        // committed-marks_awarded data above).
        let restoredCurrentId = null;
        let restored = false;
        const idSet = new Set(interleaved.map((it) => it.id));
        const localSnap = readLocalMarkingCache(assessmentId);
        let serverSnap = null;
        let serverUpdatedAtMs = 0;
        try {
          const sessRes = await API.get(`/e-assessments/marking-session/${assessmentId}`);
          serverSnap = sessRes.data?.state || null;
          serverUpdatedAtMs = sessRes.data?.updatedAt ? new Date(sessRes.data.updatedAt).getTime() : 0;
        } catch {
          /* no draft yet, or offline right now — local cache (if any) still applies below */
        }
        const localSavedAtMs = localSnap?.savedAt || 0;
        const winningSnap = serverUpdatedAtMs >= localSavedAtMs ? serverSnap : localSnap;

        // The database is authoritative for anything already marked, so a
        // draft may only restore work-in-progress on questions that are
        // still unmarked — it can never un-mark or overwrite a saved one.
        const pickOwnIds = (obj) => {
          const out = {};
          for (const [k, v] of Object.entries(obj || {})) {
            if ((idSet.has(k) || idSet.has(Number(k))) && !committedIds.has(Number(k))) out[k] = v;
          }
          return out;
        };

        let restoredRemarks = { ...dbRemarks };
        let restoredFlags = {};
        if (winningSnap && isMounted) {
          Object.assign(initialScores, pickOwnIds(winningSnap.scores));
          Object.assign(initialHighlights, pickOwnIds(winningSnap.highlights));
          Object.assign(initialHTML, pickOwnIds(winningSnap.essayHTML));
          Object.assign(restoredRemarks, pickOwnIds(winningSnap.remarks));
          restoredFlags = pickOwnIds(winningSnap.flags);
          if (winningSnap.currentAnswerId != null && idSet.has(winningSnap.currentAnswerId)
              && !committedIds.has(winningSnap.currentAnswerId)) {
            restoredCurrentId = winningSnap.currentAnswerId;
          }
          restored = true;
        }

        const initialAnn = {};
        for (const item of interleaved) {
          if (Array.isArray(item.music_annotations) && item.music_annotations.some(Boolean)) initialAnn[item.id] = item.music_annotations;
        }
        setMusicAnn(initialAnn);
        setEssayHTML(initialHTML);
        setScores(initialScores);
        setHighlights(initialHighlights);
        setDismissed(preDismissed);
        setRemarks(restoredRemarks);
        setFlags(restoredFlags);

        if (interleaved.length === 0 || interleaved.every((it) => preDismissed.has(it.id))) {
          setAllDone(true);
          setQueue(interleaved);
        } else {
          setAllDone(false);
          setQueue(interleaved);
          if (restoredCurrentId != null && !preDismissed.has(restoredCurrentId)) {
            setPendingJump(restoredCurrentId);
          } else {
            setCurrentIdx(0);
          }
        }

        if (restored) {
          showToast("Your marking session was restored.", "info");
        }
        // Local cache/dirty-tracking can start reacting to state changes now
        // that the restore is done — see the effect below.
        sessionLoadedRef.current = true;
      } catch (err) {
        console.error("MARKING FETCH ERROR:", err.response?.data || err);
        if (isMounted) {
          setError("These submissions could not be loaded. Try again.");
          setQueue([]);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    })();

    return () => { isMounted = false; };
  }, [assessmentId]);

  /* ── warn on unsaved changes before leaving ── */
  useEffect(() => {
    const handler = (e) => {
      if (!saved && queue.length > 0) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [saved, queue.length]);

  /* ── DERIVED ── */
  const remaining = useMemo(() => queue.filter((q) => !dismissed.has(q.id)), [queue, dismissed]);
  // everything already marked, in queue order — blank answers (auto-marked 0) are left out
  const markedForReview = useMemo(
    () => queue.filter((q) => dismissed.has(q.id) && !isBlankAnswerHtml(q.essay_answer)),
    [queue, dismissed],
  );
  const current    = remaining[currentIdx] ?? null;
  latestCurrentIdRef.current = current?.id ?? null;
  const totalScore =
    Object.values(scores).reduce((s, v) => s + (Number(v) || 0), 0) +
    Object.values(mcqScores).reduce((s, v) => s + (Number(v) || 0), 0);
  const maxPossible = queue.reduce((s, q) => s + (Number(q.max_marks) || 0), 0) + mcqMaxTotal;
  const progressPct = queue.length > 0 ? Math.round(((queue.length - remaining.length) / queue.length) * 100) : 0;

  const hlForCurrent   = current ? highlights[current.id] || [] : [];
  const editableHlForCurrent = hlForCurrent.filter((h) => !h.prior);
  const confirmedCount = hlForCurrent.filter((h) => h.confirmed).length;

  const flaggedAnswers = useMemo(() => queue.filter((q) => flags[q.id]), [queue, flags]);

  const studentStats = useMemo(() => {
    const map = new Map();
    for (const q of queue) {
      const key = q._submission_id ?? q._student_id ?? "unknown";
      if (!map.has(key)) map.set(key, { submissionId: q._submission_id, studentId: q._student_id, total: 0, marked: 0 });
      const entry = map.get(key);
      entry.total += 1;
      if (dismissed.has(q.id)) entry.marked += 1;
    }
    return Array.from(map.values());
  }, [queue, dismissed]);

  useEffect(() => {
    if (pendingJump == null) return;
    const idx = remaining.findIndex((q) => q.id === pendingJump);
    if (idx >= 0) {
      setCurrentIdx(idx);
      setPendingJump(null);
    }
  }, [remaining, pendingJump]);

  /* ── MARKING SESSION CACHE — write-through + periodic server autosave ──
     Local cache is debounced and written on every meaningful change, so a
     refresh or brief connectivity blip never loses work. The 30s interval
     is what actually reaches the server (and therefore other devices) —
     it's set up once (stable deps) and reads the always-current
     latestStateRef so it isn't reset by every keystroke. */
  useEffect(() => {
    if (!sessionLoadedRef.current || !assessmentId) return;
    sessionDirtyRef.current = true;
    const t = setTimeout(() => {
      writeLocalMarkingCache(assessmentId, {
        scores, remarks, highlights, essayHTML, flags,
        dismissed: Array.from(dismissed),
        currentAnswerId: current?.id ?? null,
        savedAt: Date.now(),
      });
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scores, remarks, highlights, essayHTML, flags, dismissed, current?.id, assessmentId]);

  const pushInFlightRef = useRef(false);
  const pushSessionSnapshot = useCallback(async () => {
    if (!assessmentId) return;
    const { scores: s2, remarks: r2, highlights: h2, essayHTML: e2, flags: f2, dismissed: d2 } = latestStateRef.current;
    const snapshot = {
      scores: s2, remarks: r2, highlights: h2, essayHTML: slimEssayHTML(e2, h2), flags: f2,
      dismissed: Array.from(d2 || []),
      currentAnswerId: latestCurrentIdRef.current,
      savedAt: Date.now(),
    };
    writeLocalMarkingCache(assessmentId, snapshot);
    if (pushInFlightRef.current) return; // don't stack large writes
    pushInFlightRef.current = true;
    try {
      await API.put(`/e-assessments/marking-session/${assessmentId}`, { state: snapshot });
      sessionDirtyRef.current = false;
    } catch {
      /* best-effort — local cache already has it, the next tick (or another
         device's own push) will pick things up once connectivity returns */
    } finally {
      pushInFlightRef.current = false;
    }
  }, [assessmentId]);

  // Autosave every 30s, but only when there's something new since the last
  // successful push.
  useEffect(() => {
    if (!assessmentId) return;
    const interval = setInterval(() => {
      if (sessionDirtyRef.current) pushSessionSnapshot();
    }, PENDING_FLUSH_MS);
    return () => clearInterval(interval);
  }, [assessmentId, pushSessionSnapshot]);

  // Best-effort final flush on tab close / backgrounding — uses fetch with
  // keepalive (not the axios instance) so the request can outlive the page.
  useEffect(() => {
    if (!assessmentId) return;
    const flush = () => {
      if (!sessionDirtyRef.current) return;
      const { scores: s2, remarks: r2, highlights: h2, essayHTML: e2, flags: f2, dismissed: d2 } = latestStateRef.current;
      const snapshot = {
        scores: s2, remarks: r2, highlights: h2, essayHTML: slimEssayHTML(e2, h2), flags: f2,
        dismissed: Array.from(d2 || []),
        currentAnswerId: latestCurrentIdRef.current,
        savedAt: Date.now(),
      };
      writeLocalMarkingCache(assessmentId, snapshot);
      try {
        const token = localStorage.getItem("token");
        fetch(`${BASE_URL}/e-assessments/marking-session/${assessmentId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({ state: snapshot }),
          keepalive: true,
        }).catch(() => {});
      } catch {
        /* nothing more we can do at unload time */
      }
    };
    const onVisibility = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [assessmentId]);

  /* ── HIGHLIGHT HANDLERS ──
     Each of these updates that ONE answer's score at the same time it
     updates its highlight list, scoped to just that answerId. This used
     to be a single global useEffect keyed on `highlights` — but since
     `highlights` is one shared object for the whole queue, ANY edit
     anywhere re-ran it for EVERY answer that had highlights, silently
     stomping a manually-typed "Override score" on a totally different
     question the moment you highlighted something elsewhere. It also
     never reset a score back to 0 when the last highlight on an answer
     was removed (it only wrote a new total when `confirmed.length > 0`).
     Recomputing right here, per answerId, on the specific change that
     just happened fixes both. */
  const recomputeScoreFor = (answerId, list) => {
    const total = list.filter((h) => h.confirmed).reduce((sum, h) => sum + (h.mark || 0), 0);
    setScores((prev) => ({ ...prev, [answerId]: total }));
  };

  const addHighlight = useCallback((answerId, hl) => {
    setHighlights((prev) => {
      const list = [...(prev[answerId] || []), { ...hl, confirmed: true }];
      recomputeScoreFor(answerId, list);
      return { ...prev, [answerId]: list };
    });
    setSaved(false);
  }, []);

  const removeHighlight = useCallback((answerId, hlId) => {
    setHighlights((prev) => {
      const list = (prev[answerId] || []).filter((h) => h.id !== hlId);
      recomputeScoreFor(answerId, list);
      return { ...prev, [answerId]: list };
    });
    setSaved(false);
  }, []);

  const adjustHighlight = useCallback((answerId, hlId, newMark) => {
    setHighlights((prev) => {
      const list = (prev[answerId] || []).map((h) => (h.id === hlId ? { ...h, mark: newMark } : h));
      recomputeScoreFor(answerId, list);
      return { ...prev, [answerId]: list };
    });
    setSaved(false);
  }, []);

  const handleEssayAdd = useCallback((hl, newHtml) => {
    if (!current) return;
    addHighlight(current.id, hl);
    setEssayHTML((prev) => ({ ...prev, [current.id]: newHtml }));
  }, [current, addHighlight]);

  const handleEssayRemove = useCallback((hlId, newHtml) => {
    if (!current) return;
    const answerId = current.id;
    const prevHTML = essayHTML[answerId];
    const prevList = highlights[answerId] || [];
    const prevScore = scores[answerId];
    removeHighlight(answerId, hlId);
    setEssayHTML((prev) => ({ ...prev, [answerId]: newHtml }));
    showToast("Highlight removed", "info", {
      label: "Undo",
      onClick: () => {
        setEssayHTML((prev) => ({ ...prev, [answerId]: prevHTML }));
        setHighlights((prev) => ({ ...prev, [answerId]: prevList }));
        setScores((prev) => ({ ...prev, [answerId]: prevScore }));
        setSaved(false);
      },
    });
  }, [current, essayHTML, highlights, scores, removeHighlight, showToast]);

  const handleEssayAdjust = useCallback((hlId, newMark, newHtml) => {
    if (!current) return;
    adjustHighlight(current.id, hlId, newMark);
    setEssayHTML((prev) => ({ ...prev, [current.id]: newHtml }));
  }, [current, adjustHighlight]);

  const handleEssayReason = useCallback((hlId, text) => {
    if (!current) return;
    setHighlights((prev) => ({
      ...prev,
      [current.id]: (prev[current.id] || []).map((h) => (h.id === hlId ? { ...h, reason: text } : h)),
    }));
    setSaved(false);
  }, [current]);

  const handleLimitReached = useCallback(() => {
    showToast("This question already has its full marks.", "info");
  }, [showToast]);

  /* ── MARK & ADVANCE ──
     Instant: the marked question is written to the local cache (see
     utils/markingSync) and the teacher moves straight on. The cache is sent
     to the database in one batch every 30s, and once more on the way out
     of the page. An answer left with no highlights and no score is
     marked wrong — wrapped in a red ✗ — so it visibly reads as wrong. */
  const syncFailToastRef = useRef(0);
  const flushNow = useCallback(async () => {
    try {
      await flushPending(assessmentId);
      return true;
    } catch (err) {
      console.error("MARK SYNC ERROR:", err);
      const now = Date.now();
      if (now - syncFailToastRef.current > 60000) {
        syncFailToastRef.current = now;
        showToast("The server is unreachable. Your marks are kept on this device and will sync automatically.", "error");
      }
      return false;
    }
  }, [assessmentId, showToast]);

  const markAndAdvance = useCallback((bigX = false) => {
    if (!current) return;
    const id = current.id;
    // big X: ignore any highlights/score — the whole answer is wrong
    const score = bigX === true ? 0 : Number(scores[id]) || 0;
    let list = bigX === true ? [] : highlights[id] || [];
    let html = bigX === true ? stripAllMarksHtml(essayHTML[id] || "") : essayHTML[id] || "";
    // nothing credited -> whole answer ✗; some points credited -> every other
    // point the student wrote (up to the marks not earned) gets a red ✗ too
    const auto = applyAutoWrong(id, html, list, score, current.max_marks);
    if (auto.changed) {
      list = auto.list;
      html = auto.html;
      setHighlights((prev) => ({ ...prev, [id]: list }));
      setEssayHTML((prev) => ({ ...prev, [id]: html }));
    }
    setScores((prev) => ({ ...prev, [id]: score }));
    queuePending(assessmentId, id, {
      score, remark: remarks[id] || "", highlights: list, essayHTML: html,
      ...(hasDrawing(current.essay_answer) ? { musicAnn: musicAnn[id] || [] } : {}),
    });
    setDismissed((prev) => new Set(prev).add(id));
    setSaved(true);
    if (remaining.length <= 1) {
      // last question — push everything now, then the working draft is obsolete
      flushNow().then((ok) => {
        if (!ok) return;
        sessionDirtyRef.current = false;
        clearLocalMarkingCache(assessmentId);
        API.delete(`/e-assessments/marking-session/${assessmentId}`).catch(() => {});
      });
    }
  }, [current, scores, remarks, highlights, essayHTML, musicAnn, assessmentId, remaining.length, flushNow]);

  // Approving word-match suggestions: each [answerId, mark] is saved exactly like a manual mark
  // (score + cached for the usual batched save). A suggestion of 0 gets the usual whole-answer ✗.
  const approveMany = useCallback((pairs) => {
    const idxOf = new Map(remaining.map((q, i) => [q.id, i]));
    let before = 0;
    pairs.forEach(([id, raw]) => {
      const item = queue.find((q) => q.id === id);
      if (!item || dismissed.has(id)) return;
      if ((idxOf.get(id) ?? Infinity) < currentIdx) before += 1;
      const mark = Math.max(0, Math.min(Number(raw) || 0, Number(item.max_marks) || 0));
      let list = highlights[id] || [];
      let html = essayHTML[id] || "";
      if (mark === 0) {
        list = [];
        html = stripAllMarksHtml(html);
        const auto = applyAutoWrong(id, html, list, 0, item.max_marks);
        if (auto.changed) { list = auto.list; html = auto.html; }
        setHighlights((prev) => ({ ...prev, [id]: list }));
        setEssayHTML((prev) => ({ ...prev, [id]: html }));
      }
      setScores((prev) => ({ ...prev, [id]: mark }));
      queuePending(assessmentId, id, {
        score: mark, remark: remarks[id] || "", highlights: list, essayHTML: html,
        ...(hasDrawing(item.essay_answer) ? { musicAnn: musicAnn[id] || [] } : {}),
      });
      setDismissed((prev) => new Set(prev).add(id));
    });
    // keep the teacher on the same answer when earlier ones in the list were approved
    if (before) setCurrentIdx((i) => Math.max(0, i - before));
    setSaved(true);
    if (pairs.length > 1 || remaining.length <= pairs.length) flushNow();
  }, [queue, remaining, dismissed, currentIdx, highlights, essayHTML, remarks, musicAnn, assessmentId, flushNow]);

  // Every 30s send whatever is cached to the database; on exit (tab close,
  // backgrounding, leaving the page) flush once more. The cache itself is
  // already on disk, so nothing is lost even if that last request can't finish.
  useEffect(() => {
    if (!assessmentId) return undefined;
    const timer = setInterval(() => {
      if (Object.keys(readPending(assessmentId)).length) flushNow();
    }, PENDING_FLUSH_MS);
    const onExit = () => flushPendingOnExit(assessmentId);
    const onVisibility = () => { if (document.visibilityState === "hidden") onExit(); };
    window.addEventListener("pagehide", onExit);
    window.addEventListener("beforeunload", onExit);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", onExit);
      window.removeEventListener("beforeunload", onExit);
      document.removeEventListener("visibilitychange", onVisibility);
      flushPending(assessmentId).catch(() => {}); // leaving via in-app navigation
    };
  }, [assessmentId, flushNow]);

  // Reopening an answer lifts the automatic whole-answer ✗ so the teacher can
  // highlight the real points; marking it again re-applies it if nothing is credited.
  const clearAutoWrong = useCallback((answerId) => {
    setHighlights((prev) => {
      const l = prev[answerId];
      const isAuto = (h) => isBigXId(answerId, h.id) && !(Number(h.mark) > 0);
      if (!l || !l.some(isAuto)) return prev;
      return { ...prev, [answerId]: l.filter((h) => !isAuto(h)) };
    });
    setEssayHTML((prev) => (prev[answerId] ? { ...prev, [answerId]: stripAutoWrongHtml(prev[answerId], answerId) } : prev));
  }, []);

  const handleScoreChange = (answerId, value, maxMarks) => {
    const num = value === "" ? "" : Math.min(Number(value), maxMarks ?? Infinity);
    setScores((prev) => ({ ...prev, [answerId]: num }));
    setSaved(false);
  };

  const handleRemarkChange = (answerId, html) => {
    setRemarks((prev) => ({ ...prev, [answerId]: html }));
    setSaved(false);
  };

  const toggleFlag = useCallback((answerId) => {
    setFlags((prev) => ({ ...prev, [answerId]: !prev[answerId] }));
  }, []);

  const reopenAnswer = useCallback((answer) => {
    setDismissed((prev) => { const next = new Set(prev); next.delete(answer.id); return next; });
    clearAutoWrong(answer.id);
    setAllDone(false);
    setPendingJump(answer.id);
  }, []);

  // Used by the Review and Flags tabs: jump straight to a given answer in
  // Live Marking, un-marking it first if it was already dismissed.
  const goToAnswer = useCallback((answer) => {
    setDismissed((prev) => {
      if (!prev.has(answer.id)) return prev;
      const next = new Set(prev);
      next.delete(answer.id);
      return next;
    });
    clearAutoWrong(answer.id);
    setAllDone(false);
    setPendingJump(answer.id);
    setActiveTab("Live Marking");
  }, []);

  /* ── NAV ── */
  const goNext = useCallback(() => setCurrentIdx((i) => Math.min(i + 1, remaining.length - 1)), [remaining.length]);
  const goPrev = useCallback(() => setCurrentIdx((i) => Math.max(i - 1, 0)), []);

  const jumpToStudent = useCallback((submissionId) => {
    const idx = remaining.findIndex((q) => q._submission_id === submissionId);
    if (idx >= 0) setCurrentIdx(idx);
    else showToast("This student has nothing left to mark", "info");
  }, [remaining, showToast]);

  /* ── keyboard shortcuts ── */
  useEffect(() => {
    const handler = (e) => {
      if (loading || error || allDone || !current || reviewOpen) return;
      const tag = document.activeElement?.tagName;
      const isEditable = document.activeElement?.isContentEditable;
      if (tag === "TEXTAREA" || tag === "INPUT" || isEditable) return;
      if (e.key === "ArrowRight") { e.preventDefault(); goNext(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); goPrev(); }
      else if (e.key === "Enter") { e.preventDefault(); markAndAdvance(); }
      else if (e.key.toLowerCase() === "f") { e.preventDefault(); toggleFlag(current.id); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [loading, error, allDone, current, reviewOpen, goNext, goPrev, markAndAdvance, toggleFlag]);

  /* ── SAVE ── */
  const saveMarking = async () => {
    const saveStartedAt = Date.now();
    try {
      setSaving(true);
      const submissionId = submissions?.[0]?.submission_id;
      if (!submissionId) { showToast("Nothing to save yet", "error"); return; }

      // MCQ marks are auto-graded server-side and tracked separately in
      // mcqScores (see the load effect above) — they must be included here
      // too, or the backend never re-persists/finalizes them and the
      // submission can end up "marked" with a 0 (or understated) score.
      //
      // `scores[q.id]` (not a fresh highlight recompute) is the source of
      // truth here: the highlight handlers above already keep it in sync
      // with confirmed highlights as they're added/removed/adjusted, AND
      // it's the only place a manually-typed "Override score" lives. This
      // used to recompute straight from `highlights` at save time, which
      // meant an answer marked purely via the override box (no
      // highlighting at all) got sent to the server as 0 — silently
      // discarding the teacher's manual mark.
      const computedScores = {
        ...mcqScores,
        // only questions the teacher has actually marked — never write 0
        // over an untouched question, or it would look "marked" forever
        ...queue.reduce((acc, q) => {
          if (dismissed.has(q.id)) acc[q.id] = Number(scores[q.id]) || 0;
          return acc;
        }, {}),
      };

      const payload = {
        submission_id: submissionId,
        scores: computedScores,
        remarks: remarks || {},
        highlights: highlights || {},
        // the marked-up HTML (the <mark> spans) for each answer — needed
        // alongside `highlights` so a reopened answer shows the actual
        // highlighted text, not just its score
        essayHTML: essayHTML || {},
        musicAnnotations: musicAnn || {},
      };
      await API.post("/e-assessments/save-marking/bulk", payload);
      // everything cached up to the moment this save started is now in the database
      clearPendingBefore(assessmentId, saveStartedAt);

      setSaved(true);
      showToast("Marks saved", "success");

      // Once the whole batch is committed there's no draft left worth
      // keeping — clear it so a future visit doesn't pull back stale
      // working state instead of the (now authoritative) saved marks.
      if (allDone) {
        sessionDirtyRef.current = false;
        clearLocalMarkingCache(assessmentId);
        API.delete(`/e-assessments/marking-session/${assessmentId}`).catch(() => {});
      }
    } catch (err) {
      console.error("SAVE ERROR:", err);
      showToast(err?.response?.data?.message || err?.message || "The marks could not be saved. Try again.", "error");
    } finally {
      setSaving(false);
    }
  };

  const awardedNow = editableHlForCurrent.reduce((sum, h) => sum + (h.mark || 0), 0);
  const markedCount = queue.length - remaining.length;

  const reviewView = reviewOpen && (
    <ReviewMarkedModal
      items={markedForReview}
      startIndex={reviewStart}
      getHtml={(q) => essayHTML[q.id] ?? q.essay_answer}
      getScore={(q) => scores[q.id] ?? (highlights[q.id] || []).reduce((sum, h) => sum + (Number(h.mark) || 0), 0)}
      getRemark={(q) => remarks[q.id]}
      getAnnotations={(q) => musicAnn[q.id]}
      isFlagged={(q) => !!flags[q.id]}
      onRemark={(q) => { setReviewOpen(false); goToAnswer(q); }}
      onClose={() => setReviewOpen(false)}
    />
  );

  const headerActions = (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <Button Icon={Eye} onClick={() => { setReviewStart(0); setReviewOpen(true); }} disabled={markedForReview.length === 0} title="Go back through everything you have marked">
        Review marked ({markedForReview.length})
      </Button>
      <Button variant="primary" Icon={saved ? Check : Save} loading={saving} disabled={saving} onClick={saveMarking}>
        {saving ? "Saving…" : saved ? "Saved" : "Save marks"}
      </Button>
    </div>
  );

  const scoreMetric = { label: "Score awarded", value: totalScore, suffix: maxPossible > 0 ? ` / ${maxPossible}` : "", Icon: CheckCircle2 };

  /* ══ RENDER: phones blocked ══ */
  if (isPhone) return <PhoneMarkingBlocked />;

  /* ══ RENDER: loading ══ */
  if (loading) return <StatusCard loading title="Loading submissions" message="Gathering the answers that need marking." />;

  if (error)
    return (
      <Screen>
        <style>{MK_CSS}</style>
        <PageHeader title="Marking" desc="Essay answers for this assessment." Icon={PenLine} />
        <div className="dc-inline" data-tone="danger" role="alert" style={{ marginTop: 0, marginBottom: 20 }}>
          <AlertTriangle size={15} style={{ color: "var(--destructive)", flexShrink: 0 }} />
          <span className="dc-inline-text">{error}</span>
        </div>
        <AllocationStatsPanel assessmentId={assessmentId} queue={queue} markedCount={markedCount} />
      </Screen>
    );

  /* ══ Live marking: all done ══ */
  const liveMarkingDoneView = (
    <>
        <div className="mk-stack">
          <MetricStrip items={[
            { label: "Submissions", value: submissions.length, Icon: Users },
            { label: "Answers marked", value: Object.keys(scores).length, Icon: ListChecks },
            { ...scoreMetric, label: "Total score" },
            { label: "Flagged", value: flaggedAnswers.length, Icon: Flag },
          ]} />
          <AllocationStatsPanel assessmentId={assessmentId} queue={queue} markedCount={markedCount} />
          {flaggedAnswers.length > 0 && (
            <Panel title="Flagged for a second look" Icon={Flag} desc={`${flaggedAnswers.length} answer${flaggedAnswers.length !== 1 ? "s" : ""}`}>
              {flaggedAnswers.map((a) => (
                <div key={a.id} className="mk-flagrow">
                  <span style={{ minWidth: 0 }}>
                    <b style={{ fontWeight: 600 }}>Student {a._student_id ?? "?"}</b>
                    <span className="dc-muted"> · {(a.question_text || "").slice(0, 80)}{(a.question_text || "").length > 80 ? "…" : ""}</span>
                  </span>
                  <Button size="sm" Icon={RotateCcw} onClick={() => reopenAnswer(a)}>Reopen</Button>
                </div>
              ))}
            </Panel>
          )}
          <Panel>
            <EmptyState Icon={CheckCircle2} title="Everyone in this batch is marked" hint={saved ? "The marks are saved." : "Save to lock in the scores for this batch."}>
              <Button variant="primary" Icon={saved ? Check : Save} loading={saving} disabled={saving} onClick={saveMarking}>
                {saving ? "Saving…" : saved ? "Marks saved" : "Save and finish"}
              </Button>
            </EmptyState>
          </Panel>
        </div>
    </>
  );

  const quickFull = (
    <button
      type="button"
      className="mk-qm"
      data-kind="full"
      title="Keep the marked points and move on (Enter)"
      aria-label="Keep the marked points and move on"
      onClick={() => {
        handleScoreChange(current.id, awardedNow, current.max_marks);
        markAndAdvance();
      }}
    >
      <Check size={20} />
    </button>
  );
  const quickZero = (
    <button
      type="button"
      className="mk-qm"
      data-kind="zero"
      title="Give zero and move on"
      aria-label="Give zero and move on"
      onClick={() => {
        handleScoreChange(current.id, 0, current.max_marks);
        markAndAdvance(true);
      }}
    >
      <X size={20} />
    </button>
  );
  const fraction = current ? (
    <div className="mk-frac" aria-label="Score for this answer">
      {scores[current.id] ?? awardedNow}/{current.max_marks ?? "–"}
    </div>
  ) : null;

  /* ══ Live marking: active queue ══ */
  const liveMarkingActiveView = (
    <>
      <MarkingDeadlineBanner assessmentId={assessmentId} />

      <div className="mk-stack">
        <MetricStrip items={[
          { label: "Remaining", value: remaining.length, Icon: ListChecks, foot: queue.length > 0 ? <ProgressBar value={progressPct} /> : null },
          { label: "Marked", value: markedCount, suffix: queue.length ? ` of ${queue.length}` : "", Icon: CheckCircle2 },
          scoreMetric,
          { label: "Flagged", value: flaggedAnswers.length, Icon: Flag },
        ]} />

        <AllocationStatsPanel assessmentId={assessmentId} queue={queue} markedCount={markedCount} />

        {(studentStats.length > 0 || remaining.length > 0) && (
          <Panel title="Students" Icon={Users} desc="Jump to a student, or pick an answer from the queue.">
            {studentStats.length > 0 && (
              <div className="mk-rail" role="list">
                {studentStats.map((st) => {
                  const isCurrent = st.submissionId === current?._submission_id;
                  const isComplete = st.total > 0 && st.marked === st.total;
                  return (
                    <button
                      key={st.submissionId ?? st.studentId}
                      type="button"
                      role="listitem"
                      className="mk-chip"
                      aria-current={isCurrent ? "true" : undefined}
                      data-done={isComplete ? "true" : undefined}
                      onClick={() => jumpToStudent(st.submissionId)}
                      title={`Student ${st.studentId ?? "?"}: ${st.marked} of ${st.total} marked`}
                    >
                      Student {st.studentId ?? "?"}
                      <b>{isComplete ? <Check size={13} style={{ verticalAlign: -2 }} /> : `${st.marked}/${st.total}`}</b>
                    </button>
                  );
                })}
              </div>
            )}
            {remaining.length > 0 && (
              <div className="mk-dots" aria-label="Answer queue">
                {remaining.map((a, i) => (
                  <button
                    key={a.id}
                    type="button"
                    className="mk-dot"
                    onClick={() => setCurrentIdx(i)}
                    aria-current={i === currentIdx ? "true" : undefined}
                    data-scored={scores[a.id] != null ? "true" : undefined}
                    data-flagged={flags[a.id] ? "true" : undefined}
                    title={`Answer ${i + 1}, student ${a._student_id ?? "?"}`}
                    aria-label={`Answer ${i + 1}, student ${a._student_id ?? "?"}`}
                  />
                ))}
              </div>
            )}
          </Panel>
        )}

        {!current ? (
          <Panel><EmptyState Icon={ListChecks} title="Queue is empty" hint="Nothing is waiting to be marked right now." /></Panel>
        ) : (
          <Panel
            key={current.id}
            title={`Answer ${currentIdx + 1} of ${remaining.length}`}
            Icon={PenLine}
            desc={`Student ${current._student_id ?? "?"} · essay`}
            actions={
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {current.max_marks != null && <Badge>Out of {current.max_marks}</Badge>}
                <Badge tone="success">Awarded {awardedNow}</Badge>
                <Badge>Left {Math.max(0, (current.max_marks || 0) - awardedNow)}</Badge>
              </div>
            }
          >
            <div className="mk-toolbar">
              <code>Response R{String(current.id).padStart(6, "0")}</code>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Button size="sm" Icon={Flag} aria-pressed={!!flags[current.id]} onClick={() => toggleFlag(current.id)} title="Flag for a second look (F)" style={flags[current.id] ? { borderColor: "var(--warning)", color: "var(--warning)", background: "var(--warning-tint)" } : undefined}>
                  {flags[current.id] ? "Flagged" : "Flag answer"}
                </Button>
                <Button size="sm" Icon={SkipForward} onClick={goNext} disabled={currentIdx >= remaining.length - 1}>Skip</Button>
              </div>
            </div>

            {current.return_status === "pending" && (
              <div className="dc-inline" data-tone="warning" role="note" style={{ marginTop: 0, marginBottom: 14 }}>
                <AlertTriangle size={15} style={{ color: "var(--warning)", flexShrink: 0 }} />
                <span className="dc-inline-text">
                  <b style={{ fontWeight: 600 }}>Returned by the admin.</b> You gave this answer 0. Please look at it again.
                  {current.return_note ? <><br />{current.return_note}</> : null}
                </span>
              </div>
            )}

            <p className="mk-col-label">Question</p>
            <div className="mk-qbox">{current.question_text}</div>

            <div className="mk-tri" data-opt3={markingOption === 3 ? "true" : undefined}>
              <div>
                <p className="mk-col-label">Student's answer</p>
                <RichEssayViewer
                  markingOption={markingOption}
                  inlineControls={markingOption === 3 ? <>{quickFull}{quickZero}{fraction}</> : null}
                  answerId={current.id}
                  html={essayHTML[current.id] ?? toDisplayHTML(current.essay_answer || "")}
                  highlights={editableHlForCurrent}
                  maxMarks={current.max_marks}
                  onAdd={handleEssayAdd}
                  onRemove={handleEssayRemove}
                  onAdjust={handleEssayAdjust}
                  onReason={handleEssayReason}
                  onLimitReached={handleLimitReached}
                />

                {hasDrawing(current.essay_answer) && (
                  <MusicMarkingPanel
                    key={current.id}
                    answerHtml={current.essay_answer}
                    modelHtml={current.model_answer_sheet}
                    overlays={musicAnn[current.id] || []}
                    onChange={(next) => setMusicAnn((prev) => ({ ...prev, [current.id]: next }))}
                  />
                )}

                <div className="dc-field" style={{ marginTop: 16 }}>
                  <label className="dc-field-label" htmlFor="mk-override">
                    Override score{current.max_marks != null ? ` (max ${current.max_marks})` : ""}
                  </label>
                  <input
                    id="mk-override"
                    className="dc-input"
                    type="number"
                    min={0}
                    max={current.max_marks ?? undefined}
                    placeholder="Taken from the highlights"
                    value={scores[current.id] ?? ""}
                    onChange={(e) => handleScoreChange(current.id, e.target.value, current.max_marks)}
                    style={{ maxWidth: 220 }}
                  />
                  <span className="dc-field-hint">Optional. Leave empty to use the highlighted points.</span>
                </div>
              </div>

              {markingOption !== 3 && (
                <div className="mk-controls" aria-label="Quick marks">
                  {quickFull}
                  {quickZero}
                  <button
                    type="button"
                    className="mk-qm"
                    data-kind="review"
                    title="Repetition: give no mark and move on"
                    aria-label="Mark as repetition, give no mark"
                    onClick={() => {
                      handleScoreChange(current.id, 0, current.max_marks);
                      const note = "<p>Repetition. No mark awarded.</p>";
                      const existing = remarks[current.id] || "";
                      if (!/repetition/i.test(existing)) {
                        handleRemarkChange(current.id, existing ? `${existing}${note}` : note);
                      }
                      markAndAdvance();
                    }}
                  >
                    <Repeat size={18} />
                  </button>
                  {fraction}
                </div>
              )}

              <div>
                <p className="mk-col-label">Marking scheme</p>
                <div className="mk-guide">
                  <b><BookOpen size={13} />What a full-marks answer contains</b>
                  <p>{current.marking_guide || "No marking guide was set for this question."}</p>
                </div>
                {markingOption === 4 && (
                  <div style={{ marginTop: 14 }}>
                    <WordMatchHint item={current} strictness={wmStrictness} onStrictness={setWmStrictness} onApprove={approveMany} />
                  </div>
                )}
              </div>
            </div>

            <div className="dc-field" style={{ marginTop: 20 }}>
              <span className="dc-field-label">Feedback for the student</span>
              <RichEditor value={remarks[current.id] || ""} onChange={(html) => handleRemarkChange(current.id, html)} />
            </div>

            <div className="mk-nav">
              <div>
                <Button Icon={ChevronLeft} onClick={goPrev} disabled={currentIdx === 0}>Previous</Button>
                <Button Icon={SkipForward} onClick={goNext} disabled={currentIdx >= remaining.length - 1}>Skip</Button>
              </div>
              <span className="mk-kbd"><kbd>←</kbd> <kbd>→</kbd> move · <kbd>Enter</kbd> mark · <kbd>F</kbd> flag</span>
              <div>
                <Button Icon={saved ? Check : Save} loading={saving} disabled={saving} onClick={saveMarking}>{saved ? "Saved" : "Save"}</Button>
                <Button variant="primary" onClick={markAndAdvance}>Mark and next <ChevronRight size={15} /></Button>
              </div>
            </div>
          </Panel>
        )}

      </div>
    </>
  );

  const TAB_LIST = [
    { key: "DashBoard", label: "Overview", Icon: LayoutDashboard },
    { key: "MarkingProgress", label: "Progress", Icon: TrendingUp },
    { key: "Live Marking", label: "Live marking", Icon: PenLine, count: remaining.length || undefined },
    { key: "Review", label: "Review", Icon: ListChecks },
    { key: "Flags", label: "Flags", Icon: Flag, count: flaggedAnswers.length || undefined },
  ];

  /* ══ RENDER: tab dispatch ══ */
  return (
    <Screen>
      <style>{MK_CSS}</style>
      <MarkToast toast={toast} onDismiss={dismissToast} />
      {reviewView}

      <PageHeader
        title={allDone ? "Marking complete" : "Marking"}
        desc={
          allDone ? "Every essay answer in this batch has a mark." : (
            <>
              {remaining.length} answer{remaining.length !== 1 ? "s" : ""} left · {submissions.length} submission{submissions.length !== 1 ? "s" : ""}
              {flaggedAnswers.length > 0 && <> · {flaggedAnswers.length} flagged</>}
              {!saved && queue.length > 0 && <> · unsaved changes</>}
            </>
          )
        }
        Icon={allDone ? CheckCircle2 : PenLine}
        actions={headerActions}
      />

      <Tabs tabs={TAB_LIST} value={activeTab} onChange={setActiveTab} />

      <div style={{ marginTop: 20 }}>
        {activeTab === "DashBoard" && (
          <DashboardTab
            submissions={submissions}
            queue={queue}
            remaining={remaining}
            flaggedAnswers={flaggedAnswers}
            totalScore={totalScore}
            maxPossible={maxPossible}
            progressPct={progressPct}
            onGoTo={setActiveTab}
          />
        )}

        {activeTab === "MarkingProgress" && (
          <ProgressTab queue={queue} remaining={remaining} studentStats={studentStats} progressPct={progressPct} onGoTo={setActiveTab} />
        )}

        {activeTab === "Review" && (
          <ReviewTab
            queue={queue}
            dismissed={dismissed}
            scores={scores}
            highlights={highlights}
            flags={flags}
            onEdit={goToAnswer}
            onFlip={(id) => { setReviewStart(Math.max(0, markedForReview.findIndex((m) => m.id === id))); setReviewOpen(true); }}
          />
        )}

        {activeTab === "Flags" && (
          <FlagsTab flaggedAnswers={flaggedAnswers} dismissed={dismissed} scores={scores} onJump={goToAnswer} />
        )}

        {activeTab === "Live Marking" && (allDone ? liveMarkingDoneView : liveMarkingActiveView)}

        <div style={{ marginTop: 20 }}>
          {markingOption === 4 ? (
            <WordMatchSuggestions
              items={remaining}
              strictness={wmStrictness}
              onStrictness={setWmStrictness}
              onApprove={approveMany}
              onOpen={(id) => {
                const i = remaining.findIndex((q) => q.id === id);
                if (i >= 0) { setCurrentIdx(i); window.scrollTo({ top: 0, behavior: "smooth" }); }
              }}
            />
          ) : (
            <AiMarkingTools assessmentId={assessmentId} />
          )}
        </div>
      </div>
    </Screen>
  );
}

/* ═══ OVERVIEW TAB ═══ */
function DashboardTab({ submissions, queue, remaining, flaggedAnswers, totalScore, maxPossible, progressPct, onGoTo }) {
  const markedCount = queue.length - remaining.length;
  if (queue.length === 0) {
    return <Panel><EmptyState Icon={Inbox} title="Nothing to mark yet" hint="Answers appear here once students submit." /></Panel>;
  }
  return (
    <div className="mk-stack">
      <MetricStrip items={[
        { label: "To be marked", value: remaining.length, Icon: ListChecks },
        { label: "Marked", value: markedCount, Icon: CheckCircle2 },
        { label: "Flagged", value: flaggedAnswers.length, Icon: Flag },
        { label: "Submissions", value: submissions.length, Icon: Users },
      ]} />
      <div className="dc-grid dc-grid-main">
        <Panel
          title="Marking progress"
          Icon={TrendingUp}
          desc={`${progressPct}% of answers marked`}
          actions={remaining.length > 0 ? <Button variant="primary" size="sm" onClick={() => onGoTo("Live Marking")}>Continue marking <ArrowRight size={14} /></Button> : null}
        >
          <ProgressBar value={progressPct} tone={progressPct >= 100 ? "success" : undefined} height={8} />
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 12.5, color: "var(--text-secondary)" }}>
            <span>{markedCount} of {queue.length} marked</span>
            <button type="button" className="mk-linkbtn" style={{ color: "var(--primary)" }} onClick={() => onGoTo("MarkingProgress")}>See progress by student</button>
          </div>
        </Panel>
        <Panel title="Score awarded" Icon={CheckCircle2} style={{ alignSelf: "start" }}>
          <div style={{ fontSize: 28, fontWeight: 600, color: "var(--text)", fontVariantNumeric: "tabular-nums" }}>
            {totalScore}{maxPossible > 0 && <span style={{ fontSize: 15, color: "var(--text-muted)", fontWeight: 500 }}> / {maxPossible}</span>}
          </div>
          {flaggedAnswers.length > 0 && (
            <Button size="sm" Icon={Flag} style={{ marginTop: 12 }} onClick={() => onGoTo("Flags")}>
              Review {flaggedAnswers.length} flagged answer{flaggedAnswers.length !== 1 ? "s" : ""}
            </Button>
          )}
        </Panel>
      </div>
    </div>
  );
}

/* ═══ PROGRESS TAB ═══ */
function ProgressTab({ queue, remaining, studentStats, progressPct, onGoTo }) {
  const markedCount = queue.length - remaining.length;
  return (
    <Panel
      title="Progress by student"
      Icon={TrendingUp}
      desc={`${markedCount} of ${queue.length} answers marked · ${progressPct}%`}
      actions={remaining.length > 0 ? <Button variant="primary" size="sm" onClick={() => onGoTo("Live Marking")}>Continue marking <ArrowRight size={14} /></Button> : null}
    >
      <ProgressBar value={progressPct} tone={progressPct >= 100 ? "success" : undefined} height={8} />
      {studentStats.length === 0 ? (
        <EmptyState Icon={Users} title="No students yet" hint="Students appear here once they submit." />
      ) : (
        <div style={{ marginTop: 14 }} role="list">
          {studentStats.map((st) => {
            const done = st.total > 0 && st.marked === st.total;
            return (
              <div key={st.submissionId ?? st.studentId} className="mk-prow" role="listitem">
                <b>Student {st.studentId ?? "?"}</b>
                <ProgressBar value={st.marked} max={st.total || 1} tone={done ? "success" : undefined} />
                <span>{st.marked}/{st.total}</span>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

/* ═══ REVIEW TAB ═══ */
function ReviewTab({ queue, dismissed, scores, highlights, flags, onEdit, onFlip }) {
  const markedItems = queue.filter((q) => dismissed.has(q.id));
  return (
    <Panel title="Marked answers" Icon={ListChecks} desc={`${markedItems.length} answer${markedItems.length !== 1 ? "s" : ""} marked so far`}>
      {markedItems.length === 0 ? (
        <EmptyState Icon={Inbox} title="Nothing marked yet" hint="Marked answers show up here so you can check them again." />
      ) : (
        <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
          <table className="dc-table" aria-label="Marked answers">
            <thead>
              <tr><th>Student</th><th>Question</th><th className="dc-num">Score</th><th aria-label="Actions" /></tr>
            </thead>
            <tbody>
              {markedItems.map((q) => {
                const awarded = scores[q.id] ?? (highlights[q.id] || []).reduce((sum, h) => sum + (Number(h.mark) || 0), 0);
                return (
                  <tr key={q.id}>
                    <td style={{ whiteSpace: "nowrap" }}>
                      Student {q._student_id ?? "?"}
                      {flags[q.id] && <Badge tone="warning" style={{ marginLeft: 8 }}><Flag size={11} />Flagged</Badge>}
                    </td>
                    <td style={{ color: "var(--text-secondary)" }}>{(q.question_text || "").slice(0, 90)}{(q.question_text || "").length > 90 ? "…" : ""}</td>
                    <td className="dc-num">{awarded} / {q.max_marks ?? "–"}</td>
                    <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                      <span style={{ display: "inline-flex", gap: 6 }}>
                        <Button size="sm" Icon={Eye} onClick={() => onFlip && onFlip(q.id)}>View</Button>
                        <Button size="sm" Icon={RotateCcw} onClick={() => onEdit(q)}>Edit</Button>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/* ═══ FLAGS TAB ═══ */
function FlagsTab({ flaggedAnswers, dismissed, scores, onJump }) {
  return (
    <Panel title="Flagged answers" Icon={Flag} desc={`${flaggedAnswers.length} answer${flaggedAnswers.length !== 1 ? "s" : ""} flagged for a second look`}>
      {flaggedAnswers.length === 0 ? (
        <EmptyState Icon={Flag} title="No flags" hint="Answers you flag while marking are listed here." />
      ) : (
        flaggedAnswers.map((a) => {
          const isMarked = dismissed.has(a.id);
          return (
            <div key={a.id} className="mk-flagrow">
              <span style={{ minWidth: 0 }}>
                <b style={{ fontWeight: 600 }}>Student {a._student_id ?? "?"}</b>
                <span className="dc-muted"> · {(a.question_text || "").slice(0, 80)}{(a.question_text || "").length > 80 ? "…" : ""}</span>
              </span>
              <span style={{ display: "inline-flex", gap: 10, alignItems: "center", flex: "none" }}>
                {isMarked ? <Badge tone="success">Marked {scores[a.id] ?? 0}/{a.max_marks ?? "–"}</Badge> : <Badge>Not marked</Badge>}
                <Button size="sm" onClick={() => onJump(a)}>{isMarked ? "Reopen" : "Mark now"}</Button>
              </span>
            </div>
          );
        })
      )}
    </Panel>
  );
}
