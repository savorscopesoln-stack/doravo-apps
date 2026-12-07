import React, { useMemo } from "react";
import {
  Undo2, Redo2, Bold, Italic, Underline, Strikethrough, Subscript, Superscript,
  List, ListOrdered, IndentDecrease, IndentIncrease, RemoveFormatting, Table, Lock,
} from "lucide-react";

/* ═══════════════════════════════════════════════════════════
   RuledSheetFrame — the READ-ONLY twin of the student's answer box.

   The student types on ruled exercise-book paper (see
   pages/Student/TakeEAssessment.jsx → EssayEditor and src/ruled-paper.css).
   This frame puts the teacher's marking view on the very same paper —
   same bar / paper / word-count footer — but with the toolbar switched off,
   so the answer can be read and highlighted, never edited.

   `html` is only used to count words/characters (it is the student's raw
   answer; nothing here is rendered as HTML). `children` is the paper itself.

   Was: the switched-off toolbar used text glyphs (↶ ↷ •— 1.— ⇤ ▦) that did
   not match the student's editor, and the "Read only" badge had no icon.
   Now: the same lucide icons as the redesigned EssayEditor toolbar, so the
   marker sees exactly what the student saw (dimmed, not focusable), a lock
   icon on the "Read only" badge, and tabular figures in the word count.
   The .ruled-sheet* classes from ruled-paper.css are unchanged.

   Props (unchanged): html, label, children.
═══════════════════════════════════════════════════════════ */
const TOOLS = [
  [Undo2, "Undo"], [Redo2, "Redo"], "sep",
  [Bold, "Bold"], [Italic, "Italic"], [Underline, "Underline"], [Strikethrough, "Strikethrough"], "sep",
  [Subscript, "Subscript"], [Superscript, "Superscript"], "sep",
  [List, "Bulleted list"], [ListOrdered, "Numbered list"], [IndentDecrease, "Decrease indent"], [IndentIncrease, "Increase indent"], "sep",
  [RemoveFormatting, "Clear formatting"], "sep", [Table, "Insert table", "Table"],
];

const CSS = `
.rsf-tools { display: flex; align-items: center; gap: 2px; flex-wrap: wrap; padding: 6px 8px; border-bottom: 1px solid var(--border); background: var(--card, var(--bg)); }
.rsf-tool { display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-width: 30px; height: 30px; padding: 0 6px; border: 0; border-radius: 6px;
  background: transparent; color: var(--text-secondary); font: inherit; font-size: 12.5px; font-weight: 500; opacity: .4; cursor: not-allowed; }
.rsf-sep { width: 1px; height: 18px; background: var(--border); margin: 0 4px; flex-shrink: 0; }
.rsf-lock { display: inline-flex; align-items: center; gap: 5px; }
.rsf-num { font-variant-numeric: tabular-nums; }
`;

export default function RuledSheetFrame({ html, label = "Student's answer", children }) {
  const { words, chars } = useMemo(() => {
    try {
      const spaced = String(html || "").replace(/<\/(p|div|li|td|th|tr)>|<br\s*\/?>/gi, " $&");
      const text = new DOMParser().parseFromString(spaced, "text/html").body.textContent || "";
      const trimmed = text.trim();
      return { words: trimmed ? trimmed.split(/\s+/).length : 0, chars: text.replace(/\s+/g, " ").trim().length };
    } catch {
      return { words: 0, chars: 0 };
    }
  }, [html]);

  return (
    <div className="ruled-sheet">
      <style>{CSS}</style>
      {/* the student's toolbar, switched off */}
      <div className="rsf-tools" aria-hidden="true">
        {TOOLS.map((t, i) => {
          if (t === "sep") return <span key={`s${i}`} className="rsf-sep" />;
          const [Icon, title, text] = t;
          return (
            <button key={title} type="button" className="rsf-tool" disabled tabIndex={-1} title={title}>
              <Icon size={15} strokeWidth={2} />{text && <span>{text}</span>}
            </button>
          );
        })}
      </div>
      <div className="ruled-sheet__bar">
        <span>{label}</span>
        <span className="ruled-sheet__badge rsf-lock" title="The marker cannot change the student's answer — only highlight it.">
          <Lock size={11} strokeWidth={2.2} aria-hidden="true" />Read only
        </span>
      </div>
      {children}
      <div className="ruled-sheet__foot">
        <span>Words: <span className="rsf-num">{words}</span></span>
        <span>Characters: <span className="rsf-num">{chars}</span></span>
      </div>
    </div>
  );
}
