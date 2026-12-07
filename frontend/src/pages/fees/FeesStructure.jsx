/* Fees ▸ Fee structure — build the year's fee structure (vote heads x terms) for some classes, publish it,
   and get it to parents and students:
     • students: in-app notice + the structure on their Fees page (with a PDF download)
     • parents / students: SMS, WhatsApp, email (PDF attached) with a short public link (/f/<school>/<code>)
       that opens the structure with no login
     • by hand: copy the link, share to a WhatsApp group, print the PDF, download a contact list (CSV)
   Then "Bill a term" charges the term's amounts through the normal Billing (Billing history can undo it).
   Views live in ?tab=structure&id=..&mode=new|edit so Back works. Backend: routes/feeStructures.js. */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  FileSpreadsheet, Plus, Trash2, Pencil, Copy, Send, Link2, Download, Printer, Globe, EyeOff, RefreshCw,
  FilePlus2, Users, MessageSquare, Mail, Bell, Smartphone, CheckCircle2, AlertTriangle, ArrowLeft, X,
  FileText, Share2, ListChecks,
} from "lucide-react";
import API from "../../api";
import { Panel, Button, Badge, EmptyState, Skeleton, Switch, useConfirm } from "../../components/dashboard/DashboardKit";
import FeeStructureSheet from "../../components/fees/FeeStructureSheet";
import { computeTotals, money } from "../../utils/feeStructure";
import { FEES_BASE, kes, fmtDate, fmtDateTime, errMsg, todayISO } from "../../utils/studentFees";
import { downloadCsv } from "../../utils/tableExport";

const BASE = `${FEES_BASE}/admin/structures`;

const CSS = `
.fst { display: grid; gap: 20px; }
.fst-amt { text-align: right; font-variant-numeric: tabular-nums; }
.fst-sec { font-size: 12.5px; font-weight: 600; color: var(--text-secondary); margin: 0 0 8px; }
.fst-classes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); gap: 8px; }
.fst-check { display: flex; align-items: center; gap: 9px; padding: 9px 11px; border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; font-size: 13.5px; color: var(--text); background: var(--card); }
.fst-check:hover { border-color: var(--border-strong); }
.fst-check[data-on='true'] { border-color: var(--primary); background: var(--primary-tint); }
.fst-check[data-off='true'] { opacity: .55; cursor: not-allowed; }
.fst-check input { accent-color: var(--primary); width: 15px; height: 15px; margin: 0; flex: none; }
.fst-check small { display: block; font-size: 12px; color: var(--text-muted); margin-top: 1px; }
.fst-grid-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: var(--radius-sm); }
.fst-grid { width: 100%; border-collapse: collapse; font-size: 13.5px; min-width: 560px; }
.fst-grid th { text-align: left; font-size: 12px; font-weight: 600; color: var(--text-secondary); padding: 8px 8px; background: var(--hover); border-bottom: 1px solid var(--border); white-space: nowrap; }
.fst-grid td { padding: 6px 8px; border-bottom: 1px solid var(--border); vertical-align: middle; }
.fst-grid tfoot td { font-weight: 700; background: var(--hover); border-bottom: 0; }
.fst-grid .dc-input { height: 34px; }
.fst-grid .num { text-align: right; font-variant-numeric: tabular-nums; }
.fst-grid .w-term { width: 130px; }
.fst-grid .w-total { width: 120px; }
.fst-grid .w-x { width: 44px; }
.fst-grid th .dc-input { height: 30px; font-weight: 600; font-size: 12.5px; }
.fst-icon-btn { width: 32px; height: 32px; border-radius: 8px; border: 1px solid var(--border); background: var(--card); color: var(--text-muted); display: inline-grid; place-items: center; cursor: pointer; }
.fst-icon-btn:hover:not(:disabled) { color: var(--destructive); border-color: var(--border-strong); }
.fst-icon-btn:disabled { opacity: .4; cursor: not-allowed; }
.fst-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.fst-chip { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--border); font-size: 12.5px; color: var(--text); background: var(--card); cursor: pointer; }
.fst-chip:hover:not(:disabled) { border-color: var(--primary); color: var(--primary); }
.fst-chip:disabled { opacity: .45; cursor: default; }
.fst-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.fst-sum { display: flex; flex-wrap: wrap; gap: 6px 22px; align-items: center; padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--hover); font-size: 13px; color: var(--text-secondary); }
.fst-sum b { color: var(--text); font-variant-numeric: tabular-nums; }
.fst-note { display: flex; gap: 10px; align-items: flex-start; padding: 11px 13px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--hover); font-size: 13px; color: var(--text-secondary); line-height: 1.5; }
.fst-note svg { flex: none; margin-top: 2px; }
.fst-note[data-tone='warning'] { border-color: color-mix(in srgb, var(--warning, #B45309) 35%, var(--border)); background: color-mix(in srgb, var(--warning, #B45309) 7%, var(--card)); }
.fst-note[data-tone='success'] { border-color: color-mix(in srgb, var(--success, #15803D) 35%, var(--border)); background: color-mix(in srgb, var(--success, #15803D) 7%, var(--card)); }
.fst-link { display: flex; gap: 8px; flex-wrap: wrap; }
.fst-link .dc-input { flex: 1; min-width: 240px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; }
.fst-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr)); gap: 10px; }
.fst-stat { padding: 11px 13px; border: 1px solid var(--border); border-radius: var(--radius-sm); }
.fst-stat span { display: block; font-size: 12px; color: var(--text-muted); }
.fst-stat b { font-size: 18px; font-weight: 600; font-variant-numeric: tabular-nums; }
.fst-preview { padding: 11px 13px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--hover); font-size: 13.5px; line-height: 1.55; white-space: pre-wrap; word-break: break-word; }
.fst-split { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 20px; align-items: start; }
@media (max-width: 1100px) { .fst-split { grid-template-columns: minmax(0, 1fr); } }
.fst-head { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: center; justify-content: space-between; }
.fst-title { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.fst-title h2 { margin: 0; font-size: 18px; font-weight: 600; color: var(--text); }
.fst-inline { padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--hover); display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.dc-table td.fst-wrap { white-space: normal; min-width: 180px; }
`;

const RESIDENCE = [
  { key: "all", label: "All students" },
  { key: "boarder", label: "Boarders only" },
  { key: "day", label: "Day scholars only" },
];
const RES_LABEL = Object.fromEntries(RESIDENCE.map((r) => [r.key, r.label]));
const COMMON_VOTE_HEADS = [
  "Tuition", "Boarding", "Personal emoluments", "Repairs, maintenance and improvement", "Local transport and travel",
  "Administration costs", "Electricity, water and conservancy", "Activity", "Medical", "Insurance",
];
const DEFAULT_MESSAGE = "{school}: {structure} fee structure {year}, total {total}. View or download: {link}";
const PLACEHOLDERS = ["{school}", "{structure}", "{year}", "{total}", "{term}", "{term_total}", "{link}"];
const CHANNELS = [
  { key: "app", label: "In-app notice", hint: "Students: bell and Fees page", Icon: Bell, students: true },
  { key: "sms", label: "SMS", hint: "Phones on file", Icon: Smartphone },
  { key: "whatsapp", label: "WhatsApp", hint: "Phones on file", Icon: MessageSquare },
  { key: "email", label: "Email", hint: "PDF attached", Icon: Mail },
];
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function saveBlob(url, fallbackName) {
  const res = await API.get(url, { responseType: "blob" });
  const disposition = res.headers?.["content-disposition"] || "";
  const name = /filename="?([^"]+)"?/i.exec(disposition)?.[1] || fallbackName;
  const blob = res.data instanceof Blob ? res.data : new Blob([res.data]);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
async function openPdf(url) {
  const tab = window.open("", "_blank");
  const res = await API.get(url, { responseType: "blob" });
  const blob = new Blob([res.data], { type: "application/pdf" });
  const href = URL.createObjectURL(blob);
  if (tab) tab.location.href = href; else window.location.assign(href);
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}
async function blobError(err, fallback) {
  try { const t = await err?.response?.data?.text?.(); if (t) return JSON.parse(t).message || fallback; } catch { /* generic */ }
  return errMsg(err, fallback);
}

/* ============================== root ============================== */
export default function FeesStructure({ notify, go, params }) {
  const id = Number(params.get("id")) || null;
  const mode = params.get("mode") || "";
  const open = useCallback((extra) => go("structure", extra), [go]);

  if (mode === "new") return <Editor notify={notify} onDone={(s) => open(s ? { id: s.id } : {})} />;
  if (id && mode === "edit") return <EditExisting id={id} notify={notify} onDone={() => open({ id })} />;
  if (id) return <Detail id={id} notify={notify} open={open} />;
  return <List open={open} notify={notify} />;
}

/* ============================== list ============================== */
function List({ open }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    API.get(BASE).then((r) => setRows(Array.isArray(r.data) ? r.data : [])).catch((e) => { setRows([]); setError(errMsg(e, "Couldn't load the fee structures.")); });
  }, []);

  return (
    <div className="fst">
      <style>{CSS}</style>
      <Panel
        title="Fee structures" Icon={FileSpreadsheet}
        desc="Set the fees for each class for the year, publish, then send it to parents and students. Students also see it on their Fees page."
        actions={<Button variant="primary" Icon={Plus} onClick={() => open({ mode: "new" })}>New fee structure</Button>}
        bodyStyle={{ padding: rows && rows.length ? 0 : undefined }}
      >
        {!rows ? <div style={{ display: "grid", gap: 10 }}><Skeleton h={34} /><Skeleton h={34} /></div>
          : rows.length === 0 ? (
            <EmptyState Icon={FileSpreadsheet} title={error || "No fee structure yet"} hint={error ? undefined : "Create one from scratch, from a common Kenyan vote-head list, or from a term you already billed."}>
              {!error && <Button variant="primary" Icon={Plus} onClick={() => open({ mode: "new" })}>New fee structure</Button>}
            </EmptyState>
          ) : (
            <div className="dc-table-wrap" style={{ border: 0, borderRadius: 0 }}>
              <table className="dc-table" aria-label="Fee structures">
                <thead><tr><th>Name</th><th>Year</th><th>Classes</th><th>Applies to</th><th className="fst-amt">Total for the year</th><th>Status</th><th>Last sent</th><th aria-label="Actions" /></tr></thead>
                <tbody>
                  {rows.map((s) => (
                    <tr key={s.id} style={{ cursor: "pointer" }} onClick={() => open({ id: s.id })}>
                      <td><b style={{ fontWeight: 600 }}>{s.name}</b></td>
                      <td>{s.academic_year}</td>
                      <td className="fst-wrap">{s.classes.join(", ")}</td>
                      <td>{RES_LABEL[s.residence] || "All students"}</td>
                      <td className="fst-amt">{kes(s.totals?.year, { whole: true })}</td>
                      <td>{s.status === "published" ? <Badge tone="success">Published</Badge> : <Badge>Draft</Badge>}</td>
                      <td>{s.last_sent_at ? fmtDate(s.last_sent_at) : "—"}</td>
                      <td style={{ textAlign: "right" }}><Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); open({ id: s.id }); }}>Open</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </Panel>
    </div>
  );
}

/* ============================== editor ============================== */
const toEditor = (s) => ({
  name: s?.name || "",
  academic_year: s?.academic_year || String(new Date().getFullYear() + (new Date().getMonth() >= 9 ? 1 : 0)),
  classes: s?.classes || [],
  residence: s?.residence || "all",
  terms: s?.terms?.length ? [...s.terms] : ["Term 1", "Term 2", "Term 3"],
  items: s?.items?.length
    ? s.items.map((it) => ({ vote_head: it.vote_head, amounts: (s.terms || []).map((t) => (Number(it.amounts?.[t]) ? String(it.amounts[t]) : "")) }))
    : [{ vote_head: "Tuition", amounts: ["", "", ""] }],
  due: (s?.terms || ["Term 1", "Term 2", "Term 3"]).map((t) => s?.due_dates?.[t] || ""),
  notes: s?.notes || "",
});
const fromEditor = (f) => ({
  name: f.name.trim(), academic_year: f.academic_year.trim(), classes: f.classes, residence: f.residence,
  terms: f.terms.map((t) => t.trim()),
  items: f.items.map((it) => ({ vote_head: it.vote_head.trim(), amounts: Object.fromEntries(f.terms.map((t, i) => [t.trim(), it.amounts[i] === "" ? 0 : Number(String(it.amounts[i]).replace(/,/g, ""))])) })),
  due_dates: Object.fromEntries(f.terms.map((t, i) => [t.trim(), f.due[i]]).filter(([, d]) => d)),
  notes: f.notes,
});

function EditExisting({ id, notify, onDone }) {
  const [s, setS] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { API.get(`${BASE}/${id}`).then((r) => setS(r.data)).catch((e) => setError(errMsg(e, "Couldn't load the fee structure."))); }, [id]);
  if (error) return <EmptyState Icon={AlertTriangle} title={error} />;
  if (!s) return <div style={{ display: "grid", gap: 10 }}><Skeleton h={40} /><Skeleton h={200} /></div>;
  return <Editor existing={s} notify={notify} onDone={onDone} />;
}

function Editor({ existing, notify, onDone }) {
  const [f, setF] = useState(() => toEditor(existing));
  const [classes, setClasses] = useState([]);
  const [others, setOthers] = useState([]);
  const [batches, setBatches] = useState([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const set = (patch) => setF((x) => ({ ...x, ...patch }));

  useEffect(() => {
    API.get(`${FEES_BASE}/admin/classes`).then((r) => setClasses(Array.isArray(r.data) ? r.data : [])).catch(() => {});
    if (!existing) {
      API.get(BASE).then((r) => setOthers(Array.isArray(r.data) ? r.data : [])).catch(() => {});
      API.get(`${FEES_BASE}/admin/structures-billing-batches`).then((r) => setBatches((Array.isArray(r.data) ? r.data : []).filter((b) => b.active > 0))).catch(() => {});
    }
  }, [existing]);

  const allClasses = useMemo(() => [...new Set([...classes, ...f.classes])], [classes, f.classes]);
  const asStructure = useMemo(() => { const d = fromEditor(f); return { ...d, residence_label: RES_LABEL[d.residence] }; }, [f]);
  const totals = useMemo(() => computeTotals(asStructure.terms, asStructure.items), [asStructure]);

  const setItem = (idx, patch) => set({ items: f.items.map((x, i) => (i === idx ? { ...x, ...patch } : x)) });
  const setAmount = (idx, ti, v) => setItem(idx, { amounts: f.items[idx].amounts.map((a, j) => (j === ti ? v.replace(/[^\d.,]/g, "") : a)) });
  const blankRow = (name = "") => ({ vote_head: name, amounts: f.terms.map(() => "") });
  const addTerm = () => f.terms.length < 6 && set({ terms: [...f.terms, `Term ${f.terms.length + 1}`], items: f.items.map((it) => ({ ...it, amounts: [...it.amounts, ""] })), due: [...f.due, ""] });
  const removeTerm = (ti) => f.terms.length > 1 && set({ terms: f.terms.filter((_, j) => j !== ti), items: f.items.map((it) => ({ ...it, amounts: it.amounts.filter((_, j) => j !== ti) })), due: f.due.filter((_, j) => j !== ti) });
  const present = new Set(f.items.map((i) => i.vote_head.trim().toLowerCase()));

  function startFrom(value) {
    if (!value) return;
    const [kind, key] = value.split(":");
    if (kind === "s") {
      const s = others.find((x) => String(x.id) === key);
      if (!s) return;
      const e = toEditor(s);
      set({ terms: e.terms, items: e.items, due: e.terms.map(() => ""), residence: e.residence, notes: e.notes, classes: f.classes.length ? f.classes : e.classes, name: f.name || `${s.name}` });
      notify(`Copied ${plural(s.items.length, "vote head")} from ${s.name}.`);
    } else if (kind === "b") {
      API.get(`${FEES_BASE}/admin/structures-billing-batches/${encodeURIComponent(key)}/items`).then((r) => {
        const list = Array.isArray(r.data) ? r.data : [];
        if (!list.length) return notify("That batch has no active items.", "error");
        const term = list[0].term;
        const ti = Math.max(0, f.terms.findIndex((t) => t.toLowerCase() === String(term || "").toLowerCase()));
        const keep = f.items.filter((i) => i.vote_head.trim() || i.amounts.some(Boolean));
        const rows = keep.map((x) => ({ ...x, amounts: [...x.amounts] }));
        for (const it of list) {
          const name = it.category || it.description;
          let row = rows.find((x) => x.vote_head.trim().toLowerCase() === String(name).toLowerCase());
          if (!row) { row = blankRow(name); rows.push(row); }
          row.amounts = row.amounts.map((a, j) => (j === ti ? String((Number(String(a).replace(/,/g, "")) || 0) + Number(it.amount || 0)) : a));
        }
        set({ items: rows, academic_year: list[0].academic_year || f.academic_year });
        notify(`Added ${plural(list.length, "item")} to ${f.terms[ti]}.`);
      }).catch((e) => notify(errMsg(e, "Couldn't read that batch."), "error"));
    }
  }

  async function save(publish) {
    setError("");
    const body = fromEditor(f);
    if (!body.name) return setError("Give the fee structure a name, e.g. Form 1 Boarding.");
    if (!body.classes.length) return setError("Pick at least one class.");
    if (body.terms.some((t) => !t)) return setError("Every term needs a name.");
    if (new Set(body.terms.map((t) => t.toLowerCase())).size !== body.terms.length) return setError("Two terms have the same name.");
    if (body.items.some((i) => !i.vote_head && Object.values(i.amounts).some((v) => v > 0))) return setError("Every row with an amount needs a vote head name.");
    if (body.items.some((i) => Object.values(i.amounts).some((v) => !Number.isFinite(v) || v < 0))) return setError("Amounts must be shillings, e.g. 12500.");
    setBusy(publish ? "publish" : "save");
    try {
      const r = existing ? await API.put(`${BASE}/${existing.id}`, body) : await API.post(BASE, body);
      let saved = r.data;
      if (publish && saved.status !== "published") saved = (await API.post(`${BASE}/${saved.id}/publish`)).data;
      notify(publish ? "Fee structure saved and published." : "Fee structure saved.");
      onDone(saved);
    } catch (err) {
      setError(errMsg(err, "Couldn't save the fee structure."));
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="fst">
      <style>{CSS}</style>
      <div className="fst-head">
        <div className="fst-title">
          <Button size="sm" variant="ghost" Icon={ArrowLeft} onClick={() => onDone(existing || null)}>{existing ? "Back to the structure" : "All fee structures"}</Button>
          <h2>{existing ? `Edit: ${existing.name}` : "New fee structure"}</h2>
        </div>
      </div>

      {existing?.status === "published" && (
        <div className="fst-note" data-tone="warning"><AlertTriangle size={15} /><span>This structure is published. Saved changes show at once on the public link and on students' Fees pages. Charges already billed from it do not change; correct those in Billing.</span></div>
      )}

      <div className="fst-split">
        <Panel title="Details" Icon={FileSpreadsheet}>
          <div style={{ display: "grid", gap: 18 }}>
            {!existing && (others.length > 0 || batches.length > 0) && (
              <label className="dc-field">
                <span className="dc-field-label">Start from (optional)</span>
                <select className="dc-select" value="" onChange={(e) => startFrom(e.target.value)}>
                  <option value="">Blank, or pick one to copy its vote heads…</option>
                  {others.length > 0 && <optgroup label="An earlier fee structure">{others.map((s) => <option key={s.id} value={`s:${s.id}`}>{s.name} · {s.academic_year}</option>)}</optgroup>}
                  {batches.length > 0 && <optgroup label="A term already billed">{batches.slice(0, 30).map((b) => <option key={b.batch_id} value={`b:${b.batch_id}`}>{[b.term, b.academic_year].filter(Boolean).join(" ") || "No term"} · {b.description}{b.item_types > 1 ? ` +${b.item_types - 1}` : ""} · {fmtDate(b.created_at)}</option>)}</optgroup>}
                </select>
              </label>
            )}
            <div className="dc-form-2">
              <label className="dc-field">
                <span className="dc-field-label">Name</span>
                <input className="dc-input" value={f.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Form 1 Boarding" />
              </label>
              <label className="dc-field">
                <span className="dc-field-label">Academic year</span>
                <input className="dc-input" value={f.academic_year} maxLength={20} onChange={(e) => set({ academic_year: e.target.value })} placeholder="2027" />
              </label>
            </div>
            <div>
              <p className="fst-sec">Classes</p>
              {allClasses.length === 0 ? <div className="dc-field-hint">No classes found.</div> : (
                <div className="fst-classes">
                  {allClasses.map((c) => {
                    const on = f.classes.includes(c);
                    return (
                      <label key={c} className="fst-check" data-on={String(on)}>
                        <input type="checkbox" checked={on} onChange={() => set({ classes: on ? f.classes.filter((x) => x !== c) : [...f.classes, c] })} />{c}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
            <label className="dc-field">
              <span className="dc-field-label">Applies to</span>
              <select className="dc-select" value={f.residence} onChange={(e) => set({ residence: e.target.value })}>
                {RESIDENCE.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
              <span className="dc-field-hint">Boarders and day scholars are told apart by the boarding status recorded at admission. Students with no status recorded only see structures for all students.</span>
            </label>

            <div>
              <p className="fst-sec">Vote heads and amounts (KES)</p>
              <div className="fst-grid-wrap">
                <table className="fst-grid" aria-label="Fee structure editor" data-no-export>
                  <thead>
                    <tr>
                      <th>Vote head</th>
                      {f.terms.map((t, ti) => (
                        <th key={ti} className="w-term">
                          <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                            <input className="dc-input num" value={t} maxLength={40} aria-label={`Term ${ti + 1} name`} onChange={(e) => set({ terms: f.terms.map((x, j) => (j === ti ? e.target.value : x)) })} />
                            {f.terms.length > 1 && <button type="button" className="fst-icon-btn" style={{ width: 26, height: 26 }} aria-label={`Remove ${t}`} onClick={() => removeTerm(ti)}><X size={12} /></button>}
                          </div>
                        </th>
                      ))}
                      <th className="w-total num">Total</th>
                      <th className="w-x" aria-label="Remove" />
                    </tr>
                  </thead>
                  <tbody>
                    {f.items.map((it, idx) => (
                      <tr key={idx}>
                        <td><input className="dc-input" value={it.vote_head} maxLength={60} placeholder="e.g. Tuition" aria-label={`Row ${idx + 1} vote head`} onChange={(e) => setItem(idx, { vote_head: e.target.value })} /></td>
                        {f.terms.map((t, ti) => (
                          <td key={ti}><input className="dc-input num" inputMode="decimal" value={it.amounts[ti]} placeholder="0" aria-label={`${it.vote_head || `Row ${idx + 1}`} ${t}`} onChange={(e) => setAmount(idx, ti, e.target.value)} /></td>
                        ))}
                        <td className="num">{money(totals.rows[idx])}</td>
                        <td><button type="button" className="fst-icon-btn" aria-label={`Remove row ${idx + 1}`} disabled={f.items.length === 1} onClick={() => set({ items: f.items.filter((_, i) => i !== idx) })}><Trash2 size={14} /></button></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td>Total</td>
                      {f.terms.map((t, ti) => <td key={ti} className="num">{money(totals.byTerm[asStructure.terms[ti]])}</td>)}
                      <td className="num" style={{ color: "var(--primary)" }}>{money(totals.year)}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className="fst-row" style={{ marginTop: 8 }}>
                <Button size="sm" Icon={Plus} onClick={() => set({ items: [...f.items, blankRow()] })}>Add vote head</Button>
                <Button size="sm" Icon={Plus} disabled={f.terms.length >= 6} onClick={addTerm}>Add term</Button>
              </div>
              <div style={{ marginTop: 10 }}>
                <div className="dc-field-hint" style={{ marginBottom: 6 }}>Common vote heads:</div>
                <div className="fst-chips">
                  {COMMON_VOTE_HEADS.map((v) => (
                    <button type="button" key={v} className="fst-chip" disabled={present.has(v.toLowerCase())}
                      onClick={() => {
                        const empty = f.items.findIndex((i) => !i.vote_head.trim() && !i.amounts.some(Boolean));
                        if (empty >= 0) setItem(empty, { vote_head: v }); else set({ items: [...f.items, blankRow(v)] });
                      }}><Plus size={12} />{v}</button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <p className="fst-sec">Due dates (optional)</p>
              <div className="fst-classes">
                {f.terms.map((t, ti) => (
                  <label key={ti} className="dc-field">
                    <span className="dc-field-label">{t || `Term ${ti + 1}`}</span>
                    <input className="dc-input" type="date" value={f.due[ti] || ""} onChange={(e) => set({ due: f.due.map((d, j) => (j === ti ? e.target.value : d)) })} />
                  </label>
                ))}
              </div>
            </div>

            <label className="dc-field">
              <span className="dc-field-label">Notes for parents (optional)</span>
              <textarea className="dc-input dc-textarea" rows={3} maxLength={2000} value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="e.g. Fees once paid are not refundable. Uniform is bought separately." style={{ width: "100%", resize: "vertical" }} />
            </label>

            <div className="fst-sum">
              <span>Total for the year <b>{kes(totals.year, { whole: true })}</b></span>
              {asStructure.terms.map((t) => <span key={t}>{t} <b>{kes(totals.byTerm[t], { whole: true })}</b></span>)}
            </div>
            {error && <div className="dc-field-hint" data-tone="danger" role="alert">{error}</div>}
            <div className="fst-row">
              <Button variant="primary" Icon={Globe} loading={busy === "publish"} disabled={!!busy} onClick={() => save(true)}>{existing?.status === "published" ? "Save changes" : "Save and publish"}</Button>
              {existing?.status !== "published" && <Button Icon={FileText} loading={busy === "save"} disabled={!!busy} onClick={() => save(false)}>Save as draft</Button>}
              <Button variant="ghost" disabled={!!busy} onClick={() => onDone(existing || null)}>Cancel</Button>
            </div>
          </div>
        </Panel>

        <Panel title="Preview" Icon={FileText} desc="How parents and students will see it. The PDF adds your letterhead and payment details.">
          <div className="fst-preview-head" style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>{asStructure.name || "Untitled"}</div>
            <div className="dc-muted" style={{ fontSize: 13 }}>Fee structure {asStructure.academic_year}</div>
          </div>
          <FeeStructureSheet structure={asStructure} />
        </Panel>
      </div>
    </div>
  );
}

/* ============================== detail ============================== */
function Detail({ id, notify, open }) {
  const ask = useConfirm();
  const [s, setS] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [copying, setCopying] = useState(null);

  const load = useCallback(() => API.get(`${BASE}/${id}`).then((r) => setS(r.data)).catch((e) => setError(errMsg(e, "Couldn't load the fee structure."))), [id]);
  useEffect(() => { load(); }, [load]);

  const act = async (key, fn) => {
    setBusy(key);
    try { await fn(); } catch (err) { notify(await blobError(err, "That didn't work."), "error"); } finally { setBusy(""); }
  };

  if (error) return <EmptyState Icon={AlertTriangle} title={error}><Button Icon={ArrowLeft} onClick={() => open({})}>All fee structures</Button></EmptyState>;
  if (!s) return <div style={{ display: "grid", gap: 10 }}><Skeleton h={40} /><Skeleton h={260} /></div>;
  const published = s.status === "published";
  const fileBase = `Fee-structure-${s.name}-${s.academic_year}`.replace(/[^A-Za-z0-9]+/g, "-");

  return (
    <div className="fst">
      <style>{CSS}</style>
      <div className="fst-head">
        <div className="fst-title">
          <Button size="sm" variant="ghost" Icon={ArrowLeft} onClick={() => open({})}>All fee structures</Button>
          <h2>{s.name}</h2>
          <span className="dc-muted" style={{ fontSize: 13.5 }}>{s.academic_year}</span>
          {published ? <Badge tone="success">Published</Badge> : <Badge>Draft</Badge>}
        </div>
        <div className="fst-row">
          <Button size="sm" Icon={Pencil} onClick={() => open({ id: s.id, mode: "edit" })}>Edit</Button>
          <Button size="sm" Icon={Copy} onClick={() => setCopying({ name: `${s.name}`, academic_year: String((parseInt(s.academic_year, 10) || new Date().getFullYear()) + 1) })}>Copy</Button>
          <Button size="sm" Icon={Download} loading={busy === "pdf"} onClick={() => act("pdf", () => saveBlob(`${BASE}/${s.id}/pdf`, `${fileBase}.pdf`))}>PDF</Button>
          <Button size="sm" Icon={FileSpreadsheet} loading={busy === "xlsx"} onClick={() => act("xlsx", () => saveBlob(`${BASE}/${s.id}/xlsx`, `${fileBase}.xlsx`))}>Excel</Button>
          <Button size="sm" Icon={Printer} loading={busy === "print"} onClick={() => act("print", () => openPdf(`${BASE}/${s.id}/pdf`))}>Print</Button>
          {published
            ? <Button size="sm" Icon={EyeOff} loading={busy === "unpub"} onClick={async () => { if (await ask("Unpublish? The link stops working and students no longer see this structure until you publish again.", { confirmLabel: "Unpublish" })) act("unpub", async () => { setS((await API.post(`${BASE}/${s.id}/unpublish`)).data); notify("Unpublished."); }); }}>Unpublish</Button>
            : <Button size="sm" variant="primary" Icon={Globe} loading={busy === "pub"} onClick={() => act("pub", async () => { setS((await API.post(`${BASE}/${s.id}/publish`)).data); notify("Published. Students can see it on their Fees page."); })}>Publish</Button>}
          <Button size="sm" variant="ghost" Icon={Trash2} onClick={async () => { if (await ask(`Delete "${s.name}"? Its link stops working. Charges already billed from it stay in Billing.`, { danger: true, confirmLabel: "Delete" })) act("del", async () => { await API.delete(`${BASE}/${s.id}`); notify("Fee structure deleted."); open({}); }); }}>Delete</Button>
        </div>
      </div>

      {copying && (
        <div className="fst-inline">
          <Copy size={15} />
          <span style={{ fontSize: 13, fontWeight: 500 }}>Copy as a new draft:</span>
          <input className="dc-input" style={{ flex: 2, minWidth: 200 }} value={copying.name} onChange={(e) => setCopying({ ...copying, name: e.target.value })} aria-label="Name of the copy" />
          <input className="dc-input" style={{ width: 110 }} value={copying.academic_year} onChange={(e) => setCopying({ ...copying, academic_year: e.target.value })} aria-label="Academic year of the copy" />
          <Button size="sm" variant="primary" loading={busy === "copy"} onClick={() => act("copy", async () => { const r = await API.post(`${BASE}/${s.id}/copy`, copying); setCopying(null); notify("Copied. Check the amounts, then publish."); open({ id: r.data.id, mode: "edit" }); })}>Make copy</Button>
          <Button size="sm" onClick={() => setCopying(null)}>Cancel</Button>
        </div>
      )}

      <div className="fst-split">
        <Panel title="Fee structure" Icon={FileText} desc={`Last saved ${fmtDateTime(s.updated_at || s.created_at)}${s.updated_by || s.created_by ? ` by ${s.updated_by || s.created_by}` : ""}.`}>
          <FeeStructureSheet structure={s} />
        </Panel>
        <div style={{ display: "grid", gap: 20 }}>
          {published ? <Share s={s} notify={notify} onChange={setS} ask={ask} /> : (
            <Panel title="Share with parents and students" Icon={Share2}>
              <EmptyState Icon={Globe} title="Publish to share" hint="Publishing creates the link for parents and shows the structure on students' Fees pages.">
                <Button variant="primary" Icon={Globe} loading={busy === "pub"} onClick={() => act("pub", async () => { setS((await API.post(`${BASE}/${s.id}/publish`)).data); notify("Published."); })}>Publish</Button>
              </EmptyState>
            </Panel>
          )}
          {published && <Bill s={s} notify={notify} onBilled={load} ask={ask} />}
        </div>
      </div>
      {published && <SendPanel s={s} notify={notify} onSent={load} ask={ask} />}
    </div>
  );
}

/* ---------- link, quick share, contact list ---------- */
function Share({ s, notify, onChange, ask }) {
  const [busy, setBusy] = useState("");
  const text = `${s.name} fee structure ${s.academic_year}: ${s.link}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(s.link); notify("Link copied."); } catch { notify("Select the link and copy it.", "error"); }
  };
  const contacts = async () => {
    setBusy("csv");
    try {
      const r = await API.get(`${BASE}/${s.id}/recipients`);
      const rows = Array.isArray(r.data) ? r.data : [];
      await downloadCsv({
        title: `Contacts - ${s.name} ${s.academic_year}`,
        subtitle: `Fee structure link: ${s.link}`,
        head: ["Student", "Adm. no.", "Class", "Boarding", "Parent / guardian", "Parent phone", "Parent phone 2", "Parent email", "Student phone", "Student email", "Link"],
        body: rows.map((x) => [x.student, x.admissionNo, x.studentClass, x.residence, x.guardian, x.guardianPhone, x.guardian2Phone, x.guardianEmail, x.studentPhone, x.studentEmail, s.link]),
        filename: `Contacts-${s.name}-${s.academic_year}`.replace(/[^A-Za-z0-9]+/g, "-"),
      });
    } catch (err) {
      notify(errMsg(err, "Couldn't build the contact list."), "error");
    } finally {
      setBusy("");
    }
  };
  return (
    <Panel title="Link for parents" Icon={Link2} desc="Opens the structure and a PDF download with no login. Put it in a WhatsApp group, a circular or the school website.">
      <div style={{ display: "grid", gap: 12 }}>
        {s.link ? (
          <div className="fst-link">
            <input className="dc-input" readOnly value={s.link} aria-label="Public link" onFocus={(e) => e.target.select()} />
            <Button Icon={Copy} onClick={copy}>Copy</Button>
          </div>
        ) : <div className="fst-note" data-tone="warning"><AlertTriangle size={15} /><span>The portal address is not set on the server (PUBLIC_APP_URL), so a link can't be built. Ask your administrator.</span></div>}
        <div className="fst-row">
          {s.link && <Button size="sm" Icon={MessageSquare} onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener")}>Share on WhatsApp</Button>}
          {s.link && <Button size="sm" Icon={Mail} onClick={() => { window.location.href = `mailto:?subject=${encodeURIComponent(`${s.name} fee structure ${s.academic_year}`)}&body=${encodeURIComponent(text)}`; }}>Email app</Button>}
          {s.link && <Button size="sm" Icon={Globe} onClick={() => window.open(s.link, "_blank", "noopener")}>Open</Button>}
          <Button size="sm" Icon={ListChecks} loading={busy === "csv"} onClick={contacts}>Contact list (CSV)</Button>
          <Button size="sm" variant="ghost" Icon={RefreshCw} loading={busy === "new"} onClick={async () => {
            if (!(await ask("Make a new link? The old link stops working at once, including in messages already sent.", { confirmLabel: "New link" }))) return;
            setBusy("new");
            try { onChange((await API.post(`${BASE}/${s.id}/new-link`)).data); notify("New link made."); } catch (err) { notify(errMsg(err), "error"); } finally { setBusy(""); }
          }}>New link</Button>
        </div>
      </div>
    </Panel>
  );
}

/* ---------- bill a term ---------- */
function Bill({ s, notify, onBilled, ask }) {
  const [term, setTerm] = useState(s.terms[0]);
  const [due, setDue] = useState(s.due_dates?.[s.terms[0]] || "");
  const [notifyStudents, setNotifyStudents] = useState(true);
  const [again, setAgain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const billed = s.billed || {};
  const prev = billed[term];
  const amount = s.totals?.byTerm?.[term] || 0;

  async function bill() {
    setError("");
    const ok = await ask(`Bill ${term} (${kes(amount, { whole: true })} per student) to every student in ${s.classes.join(", ")}${s.residence !== "all" ? ` (${RES_LABEL[s.residence].toLowerCase()})` : ""}?`, { confirmLabel: "Bill students" });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await API.post(`${BASE}/${s.id}/bill`, { term, due_date: due || null, notifyStudents, again });
      notify(`Billed ${plural(r.data.students, "student")} · ${kes(r.data.totalPerStudent, { whole: true })} each.`);
      setAgain(false);
      onBilled();
    } catch (err) {
      setError(errMsg(err, "Couldn't bill the students."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Bill students from this structure" Icon={FilePlus2} desc="Adds the term's vote heads to each student's account. It appears in Billing history, where it can be removed.">
      <div style={{ display: "grid", gap: 14 }}>
        <div className="dc-form-2">
          <label className="dc-field">
            <span className="dc-field-label">Term</span>
            <select className="dc-select" value={term} onChange={(e) => { setTerm(e.target.value); setDue(s.due_dates?.[e.target.value] || ""); setAgain(false); }}>
              {s.terms.map((t) => <option key={t} value={t}>{t} · {kes(s.totals?.byTerm?.[t], { whole: true })}{billed[t] ? " · billed" : ""}</option>)}
            </select>
          </label>
          <label className="dc-field">
            <span className="dc-field-label">Due date</span>
            <input className="dc-input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            <span className="dc-field-hint">{due && due < todayISO() ? "This date has passed, so the charges count as overdue at once." : "Empty means due immediately."}</span>
          </label>
        </div>
        <div className="fst-row">
          <Switch checked={notifyStudents} onChange={setNotifyStudents} label="Notify students" />
          <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>{notifyStudents ? "In-app notice to each student" : "No notice"}</span>
        </div>
        {prev && (
          <div className="fst-note" data-tone="warning">
            <AlertTriangle size={15} />
            <div>
              {term} was billed on {fmtDate(prev.at)} to {plural(prev.students, "student")}{prev.by ? ` by ${prev.by}` : ""}.
              <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 6, cursor: "pointer" }}>
                <input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} style={{ accentColor: "var(--primary)" }} /> Bill again anyway
              </label>
            </div>
          </div>
        )}
        {error && <div className="dc-field-hint" data-tone="danger" role="alert">{error}</div>}
        <div><Button variant="primary" Icon={FilePlus2} loading={busy} disabled={busy || !amount || (prev && !again)} onClick={bill}>Bill {term}</Button></div>
        {Object.keys(billed).length > 0 && (
          <div className="dc-field-hint">Billed so far: {s.terms.filter((t) => billed[t]).map((t) => `${t} (${fmtDate(billed[t].at)})`).join(", ")}.</div>
        )}
      </div>
    </Panel>
  );
}

/* ---------- send ---------- */
function smsParts(n) { return n <= 160 ? 1 : Math.ceil(n / 153); }

function SendPanel({ s, notify, onSent, ask }) {
  const [aud, setAud] = useState(null);
  const [channels, setChannels] = useState(["app"]);
  const [toParents, setToParents] = useState(true);
  const [toStudents, setToStudents] = useState(false);
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    API.get(`${BASE}/${s.id}/audience`).then((r) => {
      setAud(r.data);
      const av = r.data.available || {};
      setChannels(["app", ...(av.sms ? ["sms"] : []), ...(av.email ? ["email"] : [])]);
    }).catch(() => setAud({ students: 0, available: {} }));
  }, [s.id]);

  const firstTerm = s.terms[0];
  const preview = useMemo(() => {
    const vars = {
      school: aud?.schoolName || "School", structure: s.name, year: s.academic_year, link: s.link || "(link)",
      total: kes(s.totals?.year, { whole: true }), term: firstTerm, term_total: kes(s.totals?.byTerm?.[firstTerm], { whole: true }),
    };
    let t = message.trim() || DEFAULT_MESSAGE;
    if (!t.includes("{link}")) t += " {link}";
    return t.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  }, [message, s, aud, firstTerm]);

  const av = aud?.available || {};
  const phones = (toParents ? aud?.parentPhones || 0 : 0) + (toStudents ? aud?.studentPhones || 0 : 0);
  const emails = (toParents ? aud?.parentEmails || 0 : 0) + (toStudents ? aud?.studentEmails || 0 : 0);
  const reach = {
    app: aud?.students || 0, sms: phones, whatsapp: phones, email: emails,
  };
  const toggle = (k) => setChannels((c) => (c.includes(k) ? c.filter((x) => x !== k) : [...c, k]));
  const outside = channels.filter((c) => c !== "app");

  async function send() {
    setError("");
    if (!channels.length) return setError("Choose at least one way to send it.");
    if (outside.length && !toParents && !toStudents) return setError("Choose parents, students or both.");
    const parts = [];
    if (channels.includes("app")) parts.push(`an in-app notice to ${plural(reach.app, "student")}`);
    for (const c of ["sms", "whatsapp"]) if (channels.includes(c)) parts.push(`${c === "sms" ? "an SMS" : "a WhatsApp message"} to ${plural(reach[c], "number")}`);
    if (channels.includes("email")) parts.push(`an email to ${plural(reach.email, "address", "addresses")}`);
    if (!(await ask(`Send ${parts.join(", ")}?`, { confirmLabel: "Send now" }))) return;
    setBusy(true);
    setResult(null);
    try {
      const r = await API.post(`${BASE}/${s.id}/send`, { channels, toParents, toStudents, message: message.trim() === DEFAULT_MESSAGE ? "" : message });
      setResult(r.data);
      const sent = Object.values(r.data.summary).reduce((a, x) => a + x.sent, 0);
      notify(`Sent ${plural(sent, "message")}.`);
      onSent();
    } catch (err) {
      setError(errMsg(err, "Couldn't send."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Send to parents and students" Icon={Send} desc="Every message carries the link. A parent with several children in this structure gets one message.">
      {!aud ? <div style={{ display: "grid", gap: 10 }}><Skeleton h={60} /><Skeleton h={120} /></div> : (
        <div style={{ display: "grid", gap: 18 }}>
          <div className="fst-stats">
            <div className="fst-stat"><span>Students</span><b>{aud.students}</b></div>
            <div className="fst-stat"><span>Parent phones</span><b>{aud.parentPhones}</b></div>
            <div className="fst-stat"><span>Parent emails</span><b>{aud.parentEmails}</b></div>
            <div className="fst-stat"><span>Student phones</span><b>{aud.studentPhones}</b></div>
            <div className="fst-stat"><span>Student emails</span><b>{aud.studentEmails}</b></div>
          </div>
          {(aud.noParentContact > 0 || aud.unknownResidence > 0) && (
            <div className="fst-note">
              <Users size={15} />
              <span>
                {aud.noParentContact > 0 && <>{plural(aud.noParentContact, "student has", "students have")} no parent phone or email on file (Admissions). </>}
                {aud.unknownResidence > 0 && <>{plural(aud.unknownResidence, "student", "students")} in these classes {aud.unknownResidence === 1 ? "has" : "have"} no boarder or day status, so {aud.unknownResidence === 1 ? "is" : "are"} not included. </>}
                Share the link or print the PDF for them.
              </span>
            </div>
          )}

          <div>
            <p className="fst-sec">Send by</p>
            <div className="fst-classes">
              {CHANNELS.map((c) => {
                const off = c.key !== "app" && !av[c.key];
                const on = channels.includes(c.key) && !off;
                return (
                  <label key={c.key} className="fst-check" data-on={String(on)} data-off={String(off)} title={off ? "Not set up. Add it under Notification Settings." : undefined}>
                    <input type="checkbox" checked={on} disabled={off} onChange={() => toggle(c.key)} />
                    <c.Icon size={15} style={{ flex: "none", color: "var(--text-muted)" }} />
                    <span>{c.label}<small>{off ? "Not set up (Notification Settings)" : `${c.hint} · ${reach[c.key]}`}</small></span>
                  </label>
                );
              })}
            </div>
          </div>

          {outside.length > 0 && (
            <div>
              <p className="fst-sec">Send SMS, WhatsApp and email to</p>
              <div className="fst-row">
                <label className="fst-check" data-on={String(toParents)}><input type="checkbox" checked={toParents} onChange={(e) => setToParents(e.target.checked)} />Parents and guardians</label>
                <label className="fst-check" data-on={String(toStudents)}><input type="checkbox" checked={toStudents} onChange={(e) => setToStudents(e.target.checked)} />Students</label>
              </div>
            </div>
          )}

          {outside.length > 0 && (
            <div className="dc-form-2">
              <label className="dc-field">
                <span className="dc-field-label">Message</span>
                <textarea className="dc-input dc-textarea" rows={4} maxLength={600} value={message} onChange={(e) => setMessage(e.target.value)} style={{ width: "100%", resize: "vertical" }} />
                <div className="fst-chips" style={{ marginTop: 6 }}>
                  {PLACEHOLDERS.map((p) => <button key={p} type="button" className="fst-chip" onClick={() => setMessage((m) => `${m}${m.endsWith(" ") || !m ? "" : " "}${p}`)}>{p}</button>)}
                  <button type="button" className="fst-chip" onClick={() => setMessage(DEFAULT_MESSAGE)}>Reset</button>
                </div>
              </label>
              <div className="dc-field">
                <span className="dc-field-label">What they receive</span>
                <div className="fst-preview">{preview}</div>
                <span className="dc-field-hint">{preview.length} characters{channels.includes("sms") ? ` · ${plural(smsParts(preview.length), "SMS")} per number` : ""}{channels.includes("email") ? " · the email also attaches the PDF" : ""}</span>
              </div>
            </div>
          )}

          {error && <div className="dc-field-hint" data-tone="danger" role="alert">{error}</div>}
          <div><Button variant="primary" Icon={Send} loading={busy} disabled={busy || !aud.students} onClick={send}>Send</Button></div>

          {result && <SendResult result={result} s={s} />}
          {!result && s.last_sent_at && <div className="dc-field-hint">Last sent {fmtDateTime(s.last_sent_at)}.</div>}
        </div>
      )}
    </Panel>
  );
}

const CH_LABEL = { app: "In-app", sms: "SMS", whatsapp: "WhatsApp", email: "Email" };
function SendResult({ result, s }) {
  const [onlyProblems, setOnlyProblems] = useState(false);
  const rows = result.results.filter((r) => !onlyProblems || r.status !== "sent");
  const problems = result.results.filter((r) => r.status !== "sent").length;
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <div className="fst-note" data-tone={problems ? "warning" : "success"}>
        {problems ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
        <span>
          {result.channels.map((c) => {
            const x = result.summary[c];
            return `${CH_LABEL[c]}: ${x.sent} sent${x.failed ? `, ${x.failed} failed` : ""}${x.skipped ? `, ${x.skipped} not set up` : ""}`;
          }).join(" · ")}
        </span>
      </div>
      {result.results.length > 1 && (
        <>
          {problems > 0 && (
            <label className="fst-row" style={{ fontSize: 13, cursor: "pointer" }}>
              <input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} style={{ accentColor: "var(--primary)" }} /> Show only the {plural(problems, "message")} not delivered
            </label>
          )}
          <div className="dc-table-wrap" style={{ maxHeight: 360 }}>
            <table className="dc-table" aria-label={`Delivery results - ${s.name} ${s.academic_year}`}>
              <thead><tr><th>Channel</th><th>To</th><th>For</th><th>Students</th><th>Result</th><th>Reason</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td>{CH_LABEL[r.channel]}</td>
                    <td>{r.to}</td>
                    <td>{r.kind === "parent" ? "Parent" : "Student"}</td>
                    <td className="fst-wrap">{r.students || "—"}</td>
                    <td>{r.status === "sent" ? <Badge tone="success">Sent</Badge> : r.status === "skipped" ? <Badge tone="warning">Not set up</Badge> : <Badge tone="danger">Failed</Badge>}</td>
                    <td className="fst-wrap">{r.error || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
