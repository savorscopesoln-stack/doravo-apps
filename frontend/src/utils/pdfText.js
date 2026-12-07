/* =========================================================
   pdfText — make any text safe for jsPDF's built-in fonts.

   jsPDF's standard fonts (helvetica, times, courier) only cover
   Windows-1252. If a string holds even ONE character outside it
   (Kikuyu/Luhya ĩ ũ, ✓ ✗, Greek μ, subscript ₂, emoji…) jsPDF
   switches the WHOLE string to a 2-byte encoding the font can't
   show, so "Wanjirũ Mũthoni" prints as "W a n j i r i  M i t h o n i"
   — every letter wrong and spaced out, in names, titles and cells.

   pdfText() keeps everything the fonts can draw (all Latin-1 letters
   such as é ü ñ, plus – — ’ “ ” … • € ™) and turns the rest into the
   closest plain form: ĩ → i, ũ → u, ₂ → 2, ✓ → Yes, ✗ → No, ≤ → <=.
   Anything with no plain form becomes "?" so the line stays readable.
========================================================= */
const CP1252_EXTRA = new Set([..."€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ"]);
const drawable = (ch) => ch.codePointAt(0) <= 0xff || CP1252_EXTRA.has(ch);

const MAP = {
  "✓": "Yes", "✔": "Yes", "☑": "Yes", "✗": "No", "✘": "No", "☒": "No", "✕": "x", "✖": "x",
  "−": "-", "‐": "-", "‑": "-", "‒": "-", "―": "—", "≤": "<=", "≥": ">=", "≠": "!=", "≈": "~",
  "→": "->", "←": "<-", "↑": "^", "↓": "v", "μ": "µ", "Ω": "Ohm", "√": "sqrt", "∞": "inf",
  "\u2009": " ", "\u202f": " ", "\u2007": " ", "\u200a": " ", "\u2002": " ", "\u2003": " ",
  "\u200b": "", "\u200c": "", "\u200d": "", "\ufeff": "", "\u2060": "",
};

// A tick/cross that is the whole cell reads as Yes/No; inside a sentence it becomes "(tick)"/"(cross)".
const ALONE = { "✓": "Yes", "✔": "Yes", "☑": "Yes", "✗": "No", "✘": "No", "☒": "No" };
const INLINE = { "✓": "(tick)", "✔": "(tick)", "☑": "(tick)", "✗": "(cross)", "✘": "(cross)", "☒": "(cross)" };

export function pdfText(value) {
  const s = value == null ? "" : String(value);
  if (ALONE[s.trim()]) return ALONE[s.trim()];
  let fine = true;
  for (const ch of s) if (!drawable(ch)) { fine = false; break; }
  if (fine) return s;
  let out = "";
  for (const ch of s) {
    if (drawable(ch)) { out += ch; continue; }
    if (INLINE[ch]) { out += INLINE[ch]; continue; }
    if (MAP[ch] !== undefined) { out += MAP[ch]; continue; }
    // ĩ -> i + ◌̃ -> i ;  ₂ -> 2 ;  ﬁ -> fi
    const base = ch.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    out += base && [...base].every(drawable) ? base : "?";
  }
  return out;
}

/* Same for an autoTable cell, which may be a plain value or { content, ... }. */
export const pdfCell = (c) =>
  c && typeof c === "object" && !Array.isArray(c) ? { ...c, content: pdfText(c.content) } : pdfText(c);
