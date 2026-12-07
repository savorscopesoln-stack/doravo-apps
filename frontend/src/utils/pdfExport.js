import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { getSchoolInfo, drawSchoolHeader } from "./schoolInfo";
import { pdfText, pdfCell } from "./pdfText";
import { renderDocument, tablesToSpec } from "./serverPdf";

/* =========================================================================
   pdfExport — the school's table report (every admin table export, plus the
   AdminEAssessments PDFs). A4, letterhead style, made to be printed and filed:

     page 1      school letterhead (logo, name, motto, contacts, one rule)
                 report title + subtitle on the left, a small details block
                 on the right (generated, rows, pages)
     table(s)    light grey heading row, thin row rules, a faint zebra;
                 numbers right-aligned, short codes centred, text left
     page 2+     a slim running header (school + report title); the table
                 heading repeats
     every page  footer: report title on the left, "Page x of y" on the right

   Colour is used sparingly: the brand maroon only for the letterhead rule;
   everything else is ink and greys, so it photocopies cleanly.
   No coloured bands or one-sided accent stripes (UI_RULES §1).

   API unchanged (update 18 adds local: true to force the browser copy):
     downloadTablesPdf({ title, subtitle, sections, filename, orientation, schoolName, local })
     sections: [{ heading?, note?, head: string[], body: (string|number|{content})[][] }]
========================================================================= */

const BRAND = [31, 77, 58];      // Savannah green (update 21; was maroon), letterhead rule only
const INK = [17, 24, 39];        // titles, table text
const BODY = [31, 41, 55];
const MUTED = [107, 114, 128];   // labels, notes, footer
const RULE = [209, 213, 219];    // table + footer rules
const HEAD_FILL = [241, 231, 211]; // Savannah sand
const ZEBRA = [251, 246, 236];    // Savannah cream

const MARGIN = 40;
const FOOTER_H = 30;
const RUNNING_H = 34;

const fmtStamp = (d = new Date()) =>
  d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

const slug = (s) => String(s || "report").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "report";

/* Cut `text` so it fits `width` at the current font size, ending in "...". */
function clip(doc, text, width) {
  const s = String(text);
  if (doc.getTextWidth(s) <= width) return s;
  let t = s;
  while (t.length > 1 && doc.getTextWidth(`${t}...`) > width) t = t.slice(0, -1);
  return `${t.trimEnd()}...`;
}

/* Title: one line at 16pt if it fits (down to 13pt), otherwise up to two lines at 13pt. */
function titleLines(doc, text, width) {
  for (let size = 16; size >= 13; size -= 0.5) {
    doc.setFontSize(size);
    if (doc.getTextWidth(text) <= width) return { lines: [text], size };
  }
  doc.setFontSize(13);
  const lines = doc.splitTextToSize(text, width);
  if (lines.length <= 2) return { lines, size: 13 };
  return { lines: [lines[0], clip(doc, lines.slice(1).join(" "), width)], size: 13 };
}

/* Column alignment from the data: numbers/percentages/money right, short codes
   (grades, Yes/No, streams) centred, everything else left. */
const NUMERIC = /^[-+]?(?:KES|KSH|Ksh|\$)?\s?\d[\d,]*(?:\.\d+)?\s?%?$/;
// identifiers look like numbers but read left to right: admission no., codes, phones, ids
const ID_HEAD = /\b(adm|admission|reg|no\.?|number|code|id|phone|tel|mobile|contact|index|upi|nemis|receipt|ref|reference)\b/i;
function columnAligns(head, body) {
  return head.map((h, i) => {
    if (ID_HEAD.test(String(h))) return "left";
    const vals = body
      .map((r) => (Array.isArray(r) ? r[i] : undefined))
      .map((c) => (c && typeof c === "object" ? c.content : c))
      .map((c) => (c == null ? "" : String(c).trim()))
      .filter((c) => c !== "" && c !== "—" && c !== "-");
    if (!vals.length) return "left";
    if (vals.filter((v) => NUMERIC.test(v)).length / vals.length >= 0.8) return "right";
    if (vals.every((v) => v.length <= 4)) return "center";
    return "left";
  });
}

/* Sections that share the same columns get the SAME column widths, so they line up down the
   page. Widths come from the widest text in each column (all those sections together); when
   that is wider than the page, the widest columns are capped and wrap ("water filling"). */
function sharedWidths(doc, head, bodies, fontSize, headSize, padX, width) {
  const text = (c) => String(c && typeof c === "object" ? c.content ?? "" : c ?? "");
  const nat = head.map((h, i) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(headSize);
    let w = doc.getTextWidth(String(h));
    doc.setFont("helvetica", "normal"); doc.setFontSize(fontSize);
    for (const body of bodies) for (const r of body) if (Array.isArray(r)) w = Math.max(w, doc.getTextWidth(text(r[i])));
    return w + padX * 2 + 1;
  });
  const sum = nat.reduce((a, b) => a + b, 0);
  if (sum <= width) return nat.map((w) => (w * width) / sum);
  let lo = 0, hi = Math.max(...nat);
  for (let k = 0; k < 40; k++) { const c = (lo + hi) / 2; if (nat.reduce((a, w) => a + Math.min(w, c), 0) > width) hi = c; else lo = c; }
  const capped = nat.map((w) => Math.min(w, lo));
  const rest = width - capped.reduce((a, b) => a + b, 0);
  const open = capped.filter((w, i) => w < nat[i]).length || capped.length;
  return capped.map((w, i) => w + (w < nat[i] || open === capped.length ? rest / open : 0));
}

const isCountSubtitle = (s) => /\b\d+\s+(records?|rows?|requests?|items?|entries|students?|results?)\b/i.test(String(s || ""));

/**
 * Build a PDF made of one or more titled tables and download it.
 * sections: [{ heading?, note?, head: string[], body: (string|number)[][] }]
 */
export async function downloadTablesPdf({
  title, subtitle, sections, filename, orientation = "landscape", schoolName, local = false,
}) {
  /* Update 18: staff exports are drawn by the server in the Savannah house style, with the seal
     and a registered verification code (LS-). Offline, for learners (not staff) or if the server
     cannot make it, the browser draws the classic letterhead PDF below, exactly as before. */
  if (!local) {
    const spec = tablesToSpec({ title, subtitle, sections, filename, orientation });
    if (spec) {
      const r = await renderDocument(spec, filename ? String(filename) : `${slug(title)}.pdf`);
      if (r.ok) return r;
    }
  }
  const school = await getSchoolInfo();
  // Plain helvetica only draws Windows-1252: see pdfText.js (ĩ/ũ/✓ used to garble the whole line).
  const safeTitle = pdfText(title || "Report");
  const safeSub = subtitle ? pdfText(subtitle) : "";
  const outName = filename ? String(filename) : `${slug(title)}.pdf`;
  const stamp = pdfText(fmtStamp());

  const doc = new jsPDF({ orientation, unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const contentW = pageW - MARGIN * 2;

  const secs = (sections || []).map((raw) => ({
    heading: raw.heading ? pdfText(raw.heading) : "",
    note: raw.note ? pdfText(raw.note) : "",
    head: (raw.head || []).map((h) => pdfText(h)),
    body: (raw.body || []).map((r) => (Array.isArray(r) ? r.map(pdfCell) : r)),
  }));
  const totalRows = secs.reduce((n, s) => n + s.body.length, 0);
  const headKey = (s) => JSON.stringify(s.head);
  const sameHeads = new Map(); // head signature -> sections using it
  secs.forEach((s) => { const k = headKey(s); if (!sameHeads.has(k)) sameHeads.set(k, []); sameHeads.get(k).push(s); });

  /* ---- page 1: letterhead ---- */
  const info = schoolName && !school.name ? { ...school, name: schoolName } : school;
  let y = drawSchoolHeader(doc, info, { margin: MARGIN, top: 28, color: BRAND });
  const schoolLabel = pdfText(info.name || "");

  /* ---- title block: title + subtitle left, details right ---- */
  const metaW = 150;
  const titleW = contentW - metaW - 16;
  y += 6;
  doc.setFont("helvetica", "bold");
  const t = titleLines(doc, safeTitle, titleW);
  doc.setTextColor(...INK);
  doc.text(t.lines, MARGIN, y + t.size * 0.8, { lineHeightFactor: 1.15 });
  let leftBottom = y + t.size * 0.8 + (t.lines.length - 1) * t.size * 1.15;
  if (safeSub) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...MUTED);
    const subLines = doc.splitTextToSize(safeSub, titleW).slice(0, 2);
    doc.text(subLines, MARGIN, leftBottom + 15, { lineHeightFactor: 1.3 });
    leftBottom += 15 + (subLines.length - 1) * 12.4;
  }

  // details block (label / value rows, right-aligned to the margin)
  const meta = [["Generated", stamp]];
  if (!isCountSubtitle(safeSub)) meta.push(["Rows", String(totalRows)]);
  meta.push(["Pages", "__PAGES__"]);
  const metaX = pageW - MARGIN;
  let my = y + 8;
  const metaRows = [];
  meta.forEach(([label, value]) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(label.toUpperCase(), metaX - metaW, my, { charSpace: 0.4 });
    doc.setFontSize(8.5);
    doc.setTextColor(...BODY);
    if (value !== "__PAGES__") doc.text(value, metaX, my, { align: "right" });
    metaRows.push({ y: my, value });
    my += 13;
  });

  y = Math.max(leftBottom, my - 13) + 18;

  /* ---- tables ---- */
  const tableTop = MARGIN + RUNNING_H - 6; // where tables continue on page 2+
  secs.forEach((sec, si) => {
    const cols = sec.head.length;
    const wide = cols > 16 ? 2 : cols > 11 ? 1 : 0;
    const fontSize = [8.5, 7.5, 6.2][wide];
    const pad = [{ top: 5, bottom: 5, left: 6, right: 6 }, { top: 4, bottom: 4, left: 4, right: 4 }, { top: 3, bottom: 3, left: 2.5, right: 2.5 }][wide];
    const group = sameHeads.get(headKey(sec));
    const aligns = columnAligns(sec.head, group.flatMap((s) => s.body));
    const headSize = Math.max(6, fontSize - (wide ? 0.3 : 1));
    const headCells = sec.head.map((h) => (wide ? h : String(h).toUpperCase()));
    const widths = group.length > 1 && cols ? sharedWidths(doc, headCells, group.map((s) => s.body), fontSize, headSize, pad.left, contentW) : null;

    if (sec.heading || sec.note) {
      if (y > pageH - FOOTER_H - 90) { doc.addPage(); y = tableTop; }
      if (sec.heading) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.setTextColor(...INK);
        doc.text(clip(doc, sec.heading, contentW - 90), MARGIN, y + 9);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(...MUTED);
        doc.text(`${sec.body.length} ${sec.body.length === 1 ? "row" : "rows"}`, pageW - MARGIN, y + 9, { align: "right" });
        y += 16;
      }
      if (sec.note) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(...MUTED);
        const lines = doc.splitTextToSize(sec.note, contentW);
        doc.text(lines, MARGIN, y + 7, { lineHeightFactor: 1.3 });
        y += 7 + lines.length * 11;
      }
      y += 4;
    }

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN, right: MARGIN, top: tableTop, bottom: FOOTER_H + 14 },
      head: [headCells.map((h, i) => ({ content: h, styles: { halign: aligns[i] } }))],
      body: sec.body.length
        ? sec.body
        : [[{ content: "No records to show", colSpan: Math.max(1, cols), styles: { halign: "center", textColor: MUTED, fontStyle: "italic", cellPadding: 12 } }]],
      theme: "plain",
      showHead: "everyPage",
      rowPageBreak: "avoid",
      styles: {
        font: "helvetica",
        fontSize,
        cellPadding: pad,
        textColor: BODY,
        overflow: "linebreak",
        valign: "middle",
        lineColor: RULE,
        lineWidth: { bottom: 0.4 },
      },
      headStyles: {
        fillColor: HEAD_FILL,
        textColor: INK,
        fontStyle: "bold",
        fontSize: headSize,
        lineColor: [156, 163, 175],
        lineWidth: { bottom: 0.8 },
        cellPadding: { ...pad, top: pad.top + 1, bottom: pad.bottom + 1 },
      },
      alternateRowStyles: { fillColor: ZEBRA },
      columnStyles: Object.fromEntries(
        sec.head.map((h, i) => [i, {
          halign: aligns[i],
          // name-like columns stay on one line when the table has room for it
          ...(widths ? { cellWidth: widths[i] } : /name|admission|adm\b/i.test(String(h)) && !wide ? { cellWidth: "wrap" } : {}),
        }]),
      ),
    });
    y = doc.lastAutoTable.finalY + (si < secs.length - 1 ? 24 : 0);
  });

  /* ---- every page: running header (page 2+), footer, page numbers ---- */
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.5);

    if (i > 1) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...INK);
      const left = clip(doc, schoolLabel.toUpperCase() || safeTitle, contentW / 2 - 10);
      doc.text(left, MARGIN, MARGIN);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...MUTED);
      doc.text(clip(doc, safeTitle, contentW / 2 - 10), pageW - MARGIN, MARGIN, { align: "right" });
      doc.line(MARGIN, MARGIN + 7, pageW - MARGIN, MARGIN + 7);
    }

    const fy = pageH - FOOTER_H;
    doc.line(MARGIN, fy, pageW - MARGIN, fy);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(clip(doc, [safeTitle, stamp].join("  ·  "), contentW - 90), MARGIN, fy + 13);
    doc.text(`Page ${i} of ${pages}`, pageW - MARGIN, fy + 13, { align: "right" });
  }

  // page count in the page-1 details block (only known now)
  doc.setPage(1);
  metaRows.filter((r) => r.value === "__PAGES__").forEach((r) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...BODY);
    doc.text(String(pages), metaX, r.y, { align: "right" });
  });

  doc.save(outName.toLowerCase().endsWith(".pdf") ? outName : `${outName}.pdf`);
}
