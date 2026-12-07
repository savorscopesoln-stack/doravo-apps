import API from "../api";

/* Server-drawn PDFs (update 17, report overhaul).
   Every official document is now drawn by the server in the Savannah house
   style, with the seal, the security features and a registered verification
   code (POST /api/documents/...). This helper posts the document description,
   saves the returned PDF and hands back the document number and code.

   Returns { ok: true, docNo, code, url, filename } or
           { ok: false, status, code, message, offline } — never throws. */

const filenameFrom = (disposition, fallback) => {
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition || "");
  try { return m ? decodeURIComponent(m[1]) : fallback; } catch { return m ? m[1] : fallback; }
};

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function readError(err) {
  const res = err && err.response;
  if (!res) return { ok: false, status: 0, offline: true, message: "No connection to the server. Official PDFs need an internet connection; you can still print this page." };
  let body = res.data;
  if (body instanceof Blob) {
    try { body = JSON.parse(await body.text()); } catch { body = {}; }
  }
  return { ok: false, status: res.status, code: body && body.code, message: (body && body.message) || "The PDF could not be created. Please try again." };
}

export async function downloadServerPdf(path, body, fallbackName = "document.pdf", { save = true } = {}) {
  try {
    const res = await API.post(path, body, { responseType: "blob", timeout: 180000 });
    const filename = filenameFrom(res.headers?.["content-disposition"], fallbackName);
    if (save) saveBlob(res.data, filename);
    return { ok: true, filename, docNo: res.headers?.["x-doc-no"] || null, code: res.headers?.["x-doc-code"] || null, url: res.headers?.["x-doc-url"] || null, blob: save ? null : res.data };
  } catch (err) {
    return readError(err);
  }
}

/* A table/figures/chart document in the house style (staff). spec = see backend routes/documents.js. */
export const renderDocument = (spec, fallbackName) => downloadServerPdf("/documents/render", spec, fallbackName || `${spec.title || "document"}.pdf`);

/* Same, but throws an Error (with .result) when the server could not make the PDF (update 18). */
export async function renderDocumentStrict(spec, fallbackName) {
  const r = await renderDocument(spec, fallbackName);
  if (!r.ok) { const e = new Error(r.message || "The PDF could not be created."); e.result = r; throw e; }
  return r;
}

/* The classic table-export shape ({ heading?, note?, head[], body[][] }) as a render spec.
   Returns null when it cannot be expressed (too many columns), so the caller can fall back. */
export function tablesToSpec({ title, subtitle, sections, filename, orientation }) {
  const out = [];
  for (const raw of sections || []) {
    const head = (raw.head || []).map((h) => String(h ?? ""));
    if (head.length > 30) return null;
    const body = (raw.body || []).filter(Array.isArray).map((r) => r.map((c) => (c && typeof c === "object" && "content" in c ? c.content : c)));
    const numeric = head.map((_, i) => {
      const vals = body.map((r) => r[i]).filter((v) => v !== null && v !== undefined && String(v).trim() !== "" && String(v).trim() !== "—");
      return vals.length > 0 && vals.every((v) => /^-?[\d,]+(\.\d+)?%?$/.test(String(v).trim()));
    });
    const sec = {
      columns: head.map((h, i) => ({ key: `c${i}`, header: h || " ", ...(numeric[i] ? { align: "right" } : {}) })),
      rows: body.map((r) => Object.fromEntries(head.map((_, i) => [`c${i}`, r[i] ?? ""]))),
    };
    if (raw.heading) sec.heading = String(raw.heading);
    if (raw.note) sec.aside = String(raw.note).slice(0, 80);
    out.push(sec);
  }
  if (!out.length) return null;
  const rows = out.reduce((n, x) => n + x.rows.length, 0);
  return {
    type: "list", title: String(title || "Report"), subtitle: subtitle ? String(subtitle) : "", landscape: orientation !== "portrait",
    lines: [["Report", String(title || "Report")], ["Rows", String(rows)]], sections: out,
    filename: filename ? String(filename).replace(/\.pdf$/i, "") : undefined,
  };
}

/* GET a server-drawn PDF (e.g. a leave permit) and save it. Throws an Error with the server's message. */
export async function downloadServerGet(path, fallbackName = "document.pdf") {
  try {
    const res = await API.get(path, { responseType: "blob", timeout: 120000 });
    const filename = filenameFrom(res.headers?.["content-disposition"], fallbackName);
    saveBlob(res.data, filename);
    return { ok: true, filename, docNo: res.headers?.["x-doc-no"] || null, code: res.headers?.["x-doc-code"] || null };
  } catch (err) {
    const r = await readError(err);
    const e = new Error(r.message); e.result = r; throw e;
  }
}
