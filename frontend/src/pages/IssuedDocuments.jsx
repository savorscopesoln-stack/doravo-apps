/* Issued documents (update 19, report overhaul Phase 4; update 22: valid / revoked record).
   Every official PDF the school produces (report cards, transcripts, receipts, statements, fee
   structures, analyses, lists, attendance registers, certificates...) is written to a register
   with its document number and verification code. Here an admin can search that register and
   revoke a document, for example a report card printed with a wrong mark. A revoked document
   still opens on the verify page, but it says REVOKED with the reason.

   Update 22: a clear record of valid and revoked documents — All / Valid / Revoked tabs with
   counts, totals per document type, an issued-between filter, the revoked date, reason and who
   revoked each document, and an export of exactly what is shown (PDF / CSV). */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ShieldCheck, Search, ShieldX, ExternalLink, RefreshCw, FileCheck2, FileX2, Files, CalendarClock, X } from "lucide-react";
import API from "../api";
import { getUser } from "../utils/auth";
import ExportButtons from "../components/ExportButtons";
import { Screen, PageHeader, Panel, Button, Badge, EmptyState, Skeleton, MetricStrip, Tabs } from "../components/dashboard/DashboardKit";

const DOC_TYPES = [
  ["", "All documents"],
  ["report-card", "Report cards"], ["result-slip", "Result slips"], ["transcript", "Transcripts"],
  ["exam-report", "Exam reports"], ["progress-report", "Progress reports"], ["analysis", "Exam analyses"],
  ["teacher-report", "Subject reports"], ["list", "Lists"], ["receipt", "Fee receipts"], ["statement", "Fee statements"],
  ["fee-structure", "Fee structures"], ["attendance-report", "Attendance registers"], ["practicum", "Practicum"],
  ["certificate", "Certificates"], ["gate-pass", "Gate passes"], ["leave-out", "Leave-out permits"], ["id-card", "Meal and ID cards"], ["invoice", "Invoices"], ["timetable", "Timetables"], ["prof-doc", "Schemes, plans and records"], ["document", "Other"],
];
const typeLabel = (t) => (DOC_TYPES.find(([k]) => k === t) || [t, t])[1];
const fmt = (d) => { if (!d) return "—"; try { return new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }); } catch { return String(d || ""); } };
const PAGE = 50;
const tenantSlug = () => { try { return (getUser() || {}).tenant || "default"; } catch { return "default"; } };
const EMPTY_SUM = { total: 0, valid: 0, revoked: 0, revoked30: 0, issued30: 0, byType: [] };

export default function IssuedDocuments() {
  const [status, setStatus] = useState("all");
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [sum, setSum] = useState(EMPTY_SUM);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revoking, setRevoking] = useState(null); // code
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const filters = useMemo(() => ({ type: type || undefined, q: query || undefined, from: from || undefined, to: to || undefined }), [type, query, from, to]);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [list, totals] = await Promise.all([
        API.get("/documents/issued", { params: { ...filters, status: status === "all" ? undefined : status, limit: PAGE, offset } }),
        API.get("/documents/issued/summary", { params: { q: filters.q, from: filters.from, to: filters.to } }).catch(() => ({ data: EMPTY_SUM })),
      ]);
      const r = Array.isArray(list.data?.rows) ? list.data.rows : [];
      setRows(r);
      setTotal(Number.isFinite(list.data?.total) ? list.data.total : r.length);
      setSum({ ...EMPTY_SUM, ...(totals.data || {}) });
    } catch (e) {
      setError(e?.response?.data?.message || "The register could not be loaded.");
      setRows([]); setTotal(0);
    } finally { setLoading(false); }
  }, [filters, status, offset]);
  useEffect(() => { load(); }, [load]);

  const revoke = async (code) => {
    if (!reason.trim()) return;
    setBusy(true); setNote("");
    try {
      await API.post(`/documents/issued/${encodeURIComponent(code)}/revoke`, { reason: reason.trim() });
      setNote(`Document ${code} revoked. Anyone who checks it now sees REVOKED and your reason. It is listed under Revoked.`);
      setRevoking(null); setReason("");
      load();
    } catch (e) {
      setNote(e?.response?.data?.message || "The document could not be revoked.");
    } finally { setBusy(false); }
  };

  // Per-type counts follow the tab, so the type list reads "Report cards (12)".
  const typeCount = (k) => {
    const t = sum.byType.find((x) => x.type === k);
    if (!t) return 0;
    return status === "valid" ? t.valid : status === "revoked" ? t.revoked : t.total;
  };
  const tabCount = { all: sum.total, valid: sum.valid, revoked: sum.revoked };
  const filtered = !!(query || type || from || to);
  const clearFilters = () => { setQ(""); setQuery(""); setType(""); setFrom(""); setTo(""); setOffset(0); };
  const revokedRate = sum.total ? Math.round((sum.revoked / sum.total) * 1000) / 10 : 0;

  // Export: every row of the current selection (not just this page), in the order shown.
  const exportData = async () => {
    const all = [];
    for (let off = 0; off < 5000; off += 500) {
      const { data } = await API.get("/documents/issued", { params: { ...filters, status: status === "all" ? undefined : status, limit: 500, offset: off } });
      const r = Array.isArray(data?.rows) ? data.rows : [];
      all.push(...r);
      if (r.length < 500) break;
    }
    return {
      head: ["Document no.", "Verification code", "Type", "Title", "Holder", "Issued", "Status", "Revoked on", "Reason", "Revoked by"],
      body: all.map((r) => [r.docNo, r.code, typeLabel(r.type), r.title || "", r.holder || "", fmt(r.issuedAt), r.status === "revoked" ? "Revoked" : "Valid",
        r.revokedAt ? fmt(r.revokedAt) : "", r.revokeReason || "", r.revokedBy || ""]),
    };
  };

  return (
    <Screen>
      <PageHeader title="Issued documents" Icon={ShieldCheck}
        desc="Every official PDF with its document number and verification code. Keep a clear record of what is valid and what has been revoked, check a document, or revoke one issued in error." />

      <MetricStrip loading={loading && !sum.total} items={[
        { label: "Documents issued", value: sum.total, Icon: Files, foot: filtered ? "In this search / date range" : "All time" },
        { label: "Valid", value: sum.valid, Icon: FileCheck2, foot: sum.total ? `${Math.round((sum.valid / sum.total) * 1000) / 10}% of issued` : "Nothing issued yet" },
        { label: "Revoked", value: sum.revoked, Icon: FileX2, foot: sum.total ? `${revokedRate}% of issued` : "None" },
        { label: "Last 30 days", value: sum.issued30, Icon: CalendarClock, foot: `${sum.revoked30} revoked in the same period` },
      ]} />

      <Panel title="Register" Icon={Search}
        actions={<span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <ExportButtons title={`Issued documents — ${status === "all" ? "all" : status}`} subtitle={[type && typeLabel(type), query && `Search: ${query}`, (from || to) && `Issued ${from || "…"} to ${to || "…"}`].filter(Boolean).join(" · ")}
            filename={`issued-documents-${status}`} getData={exportData} orientation="landscape" disabled={!total} />
          <Button size="sm" Icon={RefreshCw} onClick={load} loading={loading}>Refresh</Button>
        </span>}>

        <Tabs value={status} onChange={(k) => { setStatus(k); setOffset(0); setRevoking(null); }} tabs={[
          { key: "all", label: "All", Icon: Files, count: tabCount.all },
          { key: "valid", label: "Valid", Icon: FileCheck2, count: tabCount.valid },
          { key: "revoked", label: "Revoked", Icon: FileX2, count: tabCount.revoked },
        ]} />

        <form className="idoc-filters" onSubmit={(e) => { e.preventDefault(); setOffset(0); setQuery(q.trim()); }}>
          <label className="dc-field"><span>Type</span>
            <select className="dc-select" aria-label="Type" value={type} onChange={(e) => { setOffset(0); setType(e.target.value); }}>
              {DOC_TYPES.map(([k, l]) => <option key={k} value={k}>{k ? `${l} (${typeCount(k)})` : l}</option>)}
            </select>
          </label>
          <label className="dc-field" style={{ flex: 1, minWidth: 220 }}><span>Search</span>
            <input className="dc-input" aria-label="Search" placeholder="Document no., code, title, name or revoke reason" value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} />
          </label>
          <label className="dc-field"><span>Issued from</span>
            <input className="dc-input" type="date" aria-label="Issued from" value={from} onChange={(e) => { setOffset(0); setFrom(e.target.value); }} />
          </label>
          <label className="dc-field"><span>to</span>
            <input className="dc-input" type="date" aria-label="Issued to" value={to} onChange={(e) => { setOffset(0); setTo(e.target.value); }} />
          </label>
          <Button type="submit" variant="primary" Icon={Search}>Search</Button>
          {filtered && <Button type="button" variant="ghost" Icon={X} onClick={clearFilters}>Clear</Button>}
        </form>

        {sum.byType.length > 0 && (
          <div className="idoc-types" aria-label="Documents by type">
            {sum.byType.slice(0, 10).map((t) => (
              <button key={t.type} type="button" className={`idoc-type${type === t.type ? " is-on" : ""}`} onClick={() => { setOffset(0); setType(type === t.type ? "" : t.type); }}>
                <b>{typeLabel(t.type)}</b>
                <span><i className="idoc-dot ok" />{t.valid} valid</span>
                <span><i className="idoc-dot bad" />{t.revoked} revoked</span>
              </button>
            ))}
          </div>
        )}

        {note && <div role="status" className="dc-inline" data-tone="info" style={{ margin: "12px 0" }}>{note}</div>}
        {error && <div role="alert" className="dc-inline" data-tone="danger" style={{ margin: "12px 0" }}>{error}</div>}

        {loading ? (
          <div style={{ display: "grid", gap: 8, marginTop: 12 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={34} />)}</div>
        ) : !rows.length ? (
          <EmptyState Icon={status === "revoked" ? FileX2 : ShieldCheck}
            title={status === "revoked" ? "No revoked documents" : status === "valid" ? "No valid documents found" : "No documents found"}
            hint={filtered ? "Try another search, type or date range." : status === "revoked" ? "Documents you revoke are kept here with the date, reason and who revoked them." : "Documents appear here as soon as they are downloaded or printed."} />
        ) : (
          <div className="dc-table-wrap" style={{ marginTop: 12 }}>
            <table className="dc-table" aria-label="Issued documents" data-no-export>
              <thead><tr>
                <th>Document no.</th><th>Type</th><th>Title</th><th>Holder</th><th>Issued</th><th>Status</th>
                {status !== "valid" && <th>Revocation</th>}
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr></thead>
              <tbody>
                {rows.map((r) => {
                  const revoked = r.status === "revoked" || !!r.revokedAt;
                  const cols = status !== "valid" ? 8 : 7;
                  return (
                    <React.Fragment key={r.code}>
                      <tr className={revoked ? "idoc-revoked" : ""}>
                        <td><b className={revoked ? "idoc-strike" : ""}>{r.docNo}</b><div className="dc-muted" style={{ fontSize: 12, fontFamily: "monospace" }}>{r.code}</div></td>
                        <td>{typeLabel(r.type)}</td>
                        <td style={{ maxWidth: 300 }}>{r.title || "—"}</td>
                        <td>{r.holder || "—"}</td>
                        <td style={{ whiteSpace: "nowrap" }}>{fmt(r.issuedAt)}</td>
                        <td>{revoked ? <Badge tone="danger">Revoked</Badge> : <Badge tone="success">Valid</Badge>}</td>
                        {status !== "valid" && (
                          <td style={{ minWidth: 200 }}>
                            {revoked ? (
                              <div className="idoc-why">
                                <div><b>{fmt(r.revokedAt)}</b></div>
                                {r.revokeReason && <div>{r.revokeReason}</div>}
                                <div className="dc-muted">by {r.revokedBy || "an administrator"}</div>
                              </div>
                            ) : <span className="dc-muted">—</span>}
                          </td>
                        )}
                        <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                          <a className="dc-btn dc-btn-ghost dc-btn-sm" style={{ display: "inline-flex", alignItems: "center", gap: 4, textDecoration: "none" }} href={`/verify/doc/${encodeURIComponent(tenantSlug())}/${encodeURIComponent(r.code)}`} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Check</a>
                          {!revoked && <Button size="sm" variant="ghost" Icon={ShieldX} onClick={() => { setRevoking(revoking === r.code ? null : r.code); setReason(""); }}>Revoke</Button>}
                        </td>
                      </tr>
                      {revoking === r.code && (
                        <tr><td colSpan={cols}>
                          <form className="idoc-revoke" onSubmit={(e) => { e.preventDefault(); revoke(r.code); }}>
                            <label className="dc-field" style={{ flex: 1 }}><span>Reason (shown to anyone who checks it, and kept in the register)</span>
                              <input className="dc-input" aria-label="Reason" autoFocus maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Printed with a wrong Mathematics mark; replaced by a new copy" />
                            </label>
                            <Button type="submit" variant="danger" disabled={!reason.trim()} loading={busy}>Revoke document</Button>
                            <Button type="button" onClick={() => setRevoking(null)}>Cancel</Button>
                          </form>
                        </td></tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12, gap: 8, flexWrap: "wrap" }}>
          <span className="dc-muted" style={{ fontSize: 13 }}>{rows.length ? `Showing ${offset + 1}–${offset + rows.length} of ${total.toLocaleString()}` : ""}</span>
          <div style={{ display: "flex", gap: 8 }}>
            <Button size="sm" disabled={offset === 0 || loading} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</Button>
            <Button size="sm" disabled={offset + rows.length >= total || loading} onClick={() => setOffset(offset + PAGE)}>Next</Button>
          </div>
        </div>
      </Panel>
      <style>{`
.idoc-filters,.idoc-revoke{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-top:12px}
.idoc-filters .dc-field,.idoc-revoke .dc-field{display:grid;gap:4px;font-size:13px}
.idoc-types{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.idoc-type{display:grid;gap:2px;text-align:left;padding:8px 12px;border-radius:10px;border:1px solid var(--dc-border,#e7e5e4);background:var(--dc-surface,#fff);cursor:pointer;font:inherit;font-size:12px;color:inherit}
.idoc-type b{font-size:13px}
.idoc-type span{display:flex;align-items:center;gap:6px;color:var(--dc-muted,#57534e)}
.idoc-type.is-on{border-color:var(--dc-accent,#1F4D3A);box-shadow:0 0 0 2px color-mix(in srgb,var(--dc-accent,#1F4D3A) 25%,transparent)}
.idoc-dot{display:inline-block;width:8px;height:8px;border-radius:50%}
.idoc-dot.ok{background:#1F7A4D}.idoc-dot.bad{background:#B42318}
.idoc-revoked td{background:color-mix(in srgb,#B42318 5%,transparent)}
.idoc-strike{text-decoration:line-through;text-decoration-color:#B42318}
.idoc-why{display:grid;gap:2px;font-size:12.5px}
`}</style>
    </Screen>
  );
}
