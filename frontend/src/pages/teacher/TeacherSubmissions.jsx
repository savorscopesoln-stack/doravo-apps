import React, { useEffect, useState, useMemo, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import API from "../../api";
import EvidenceGallery from "../../components/eassessment/EvidenceGallery";
import { downloadTablesPdf } from "../../utils/pdfExport";
import { renderDocumentStrict } from "../../utils/serverPdf";
import {
  Inbox, Search, X, RefreshCw, Lock, Unlock, CheckCircle2, Clock, FileDown, Download,
  ChevronUp, ChevronDown, ChevronsUpDown, AlertTriangle, Layers, Sigma, Percent,
  Camera, MessageSquareWarning, FileText, PenLine, Send,
} from "lucide-react";
import { Screen, PageHeader, Panel, MetricStrip, Badge, Button, EmptyState, Toast, PageOverlay } from "../../components/dashboard/DashboardKit";

const TS_CSS = `
.tsb-search { position: relative; }
.tsb-search > svg { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--text-muted); pointer-events: none; }
.tsb-search .dc-input { padding-left: 32px; padding-right: 30px; width: 220px; }
.tsb-clear { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); width: 22px; height: 22px; border: 0; border-radius: 6px; background: transparent; color: var(--text-muted); display: grid; place-items: center; cursor: pointer; }
.tsb-clear:hover { background: var(--hover); color: var(--text); }
.tsb-sort { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
.tsb-sort:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; border-radius: 4px; }
.tsb-sub { font-size: 11.5px; color: var(--text-muted); margin-top: 2px; font-variant-numeric: tabular-nums; }
.tsb-reason { font-size: 12px; color: var(--text-secondary); margin-top: 3px; max-width: 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tsb-actions { display: flex; gap: 6px; align-items: center; justify-content: flex-end; white-space: nowrap; }
.tsb-bulk { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 12px; margin-bottom: 14px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--hover); font-size: 13px; color: var(--text-secondary); }
.tsb-bulk b { color: var(--text); font-variant-numeric: tabular-nums; }
.tsb-row[data-selected="true"] > td { background: var(--primary-tint); }
.tsb-check { width: 16px; height: 16px; accent-color: var(--primary-solid); cursor: pointer; }
.tsb-foot { display: flex; justify-content: space-between; gap: 12px; margin-top: 12px; font-size: 12.5px; color: var(--text-muted); }
@media (max-width: 760px) { .tsb-search .dc-input { width: 100%; } }
`;

const STATUS_TONE = {
  "Marked": { tone: "success", Icon: CheckCircle2 },
  "Submitted": { tone: undefined, Icon: Clock },
  "Pending": { tone: undefined, Icon: Clock },
  "Remark requested": { tone: "warning", Icon: Clock },
  "Approved for remark": { tone: "info", Icon: Unlock },
  "Returned for re-mark": { tone: "info", Icon: Unlock },
};

function StatusPill({ status }) {
  const t = STATUS_TONE[status] || STATUS_TONE.Submitted;
  const I = t.Icon;
  return <Badge tone={t.tone}><I size={12} />{status}</Badge>;
}

function SortHead({ field, label, sortField, sortDir, onSort }) {
  const active = sortField === field;
  const I = !active ? ChevronsUpDown : sortDir === "asc" ? ChevronUp : ChevronDown;
  return (
    <th aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" className="tsb-sort" onClick={() => onSort(field)}>
        {label}<I size={12} style={{ color: active ? "var(--text)" : "var(--text-muted)" }} />
      </button>
    </th>
  );
}

export default function TeacherSubmissions() {
  const { id } = useParams();
  const navigate = useNavigate();
  const assessmentId = id;

  const [submissions, setSubmissions]   = useState([]);
  const [photoView, setPhotoView]        = useState(null); // { name, loading, evidence, zoom }
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState("");
  const [search, setSearch]             = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortField, setSortField]       = useState("submitted_at");
  const [sortDir, setSortDir]           = useState("desc");
  const [selectedIds, setSelectedIds]   = useState(new Set());
  const [toast, setToast]               = useState(null);
  const [requestingId, setRequestingId] = useState(null);
  const [remarkModal, setRemarkModal]   = useState(null); // full-page form, not a modal
  const [remarkReason, setRemarkReason] = useState("");
  const [remarkReasonErr, setRemarkReasonErr] = useState("");
  const reasonRef = useRef(null);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  };

  /* ─────────────────────────────────────────────
     localStorage — persists remark requests and
     reasons across page refreshes, exactly as the
     original did. Only cleared when the DB returns
     remark_status = "approved" (admin approved).
  ───────────────────────────────────────────── */
  const REMARK_KEY = `remark_requests_${assessmentId}`;

  const getStoredRequests = () => {
    try { return JSON.parse(localStorage.getItem(REMARK_KEY) || "{}"); }
    catch { return {}; }
  };

  const setStoredRequest = (subId, reason = "") => {
    try {
      const stored = getStoredRequests();
      stored[subId] = { requested: true, reason };
      localStorage.setItem(REMARK_KEY, JSON.stringify(stored));
    } catch { /* ignore */ }
  };

  const clearStoredRequest = (subId) => {
    try {
      const stored = getStoredRequests();
      delete stored[subId];
      localStorage.setItem(REMARK_KEY, JSON.stringify(stored));
    } catch { /* ignore */ }
  };

  /* ─────────────────────────────────────────────
     Status helpers — reading DB columns:
       remark_requested : tinyint(1)  1 = requested
       remark_status    : "pending" | "approved" | null
       remark_reason    : text

     Priority: DB values win; localStorage fills the
     gap for submissions not yet synced from the DB.
  ───────────────────────────────────────────── */
  const isMarked   = (sub) => sub.score !== null && sub.score !== undefined;
  const isApproved = (sub) => sub.remark_status === "approved";
  const isPending  = (sub) =>
    sub.remark_requested == 1 && sub.remark_status === "pending";

  // Locked = marked but NOT yet approved for a remark
  // (answers the admin pushed back for re-marking unlock it too)
  const hasReturned = (sub) => Number(sub.returned_pending) > 0;
  const isLocked = (sub) =>
    isMarked(sub) &&
    !isApproved(sub) &&
    !hasReturned(sub);

  /* ─────────────────────────────────────────────
     Fetch — merges DB data with localStorage so
     state is always consistent after a refresh.
  ───────────────────────────────────────────── */
  const fetchSubmissions = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await API.get(`/e-assessments/submissions/${assessmentId}`);
      let data = [];
      if (Array.isArray(res.data))                   data = res.data;
      else if (Array.isArray(res.data?.data))        data = res.data.data;
      else if (Array.isArray(res.data?.submissions)) data = res.data.submissions;

      const stored = getStoredRequests();

      data = data.map(sub => {
        /* ── DB says approved → clear localStorage, unlock ── */
        if (sub.remark_status === "approved") {
          clearStoredRequest(sub.id);
          return sub;
        }

        /* ── DB already shows pending → trust it ── */
        if (sub.remark_requested == 1 && sub.remark_status === "pending") {
          return sub;
        }

        /* ── DB not yet updated but localStorage has a request
              (e.g. teacher requested, page refreshed before DB
              propagated) → apply optimistic state ── */
        const local = stored[sub.id];
        if (local?.requested) {
          return {
            ...sub,
            remark_requested: 1,
            remark_status:    "pending",
            remark_reason:    local.reason || sub.remark_reason || "",
          };
        }

        return sub;
      });

      setSubmissions(data);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load submissions.");
      setSubmissions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (assessmentId) fetchSubmissions();
    else setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assessmentId]);

  /* ── Stats ── */
  const stats = useMemo(() => {
    const total   = submissions.length;
    const marked  = submissions.filter(isMarked).length;
    const pending = total - marked;
    const locked  = submissions.filter(isLocked).length;
    const scores  = submissions.map(s => Number(s.score)).filter(n => !isNaN(n) && n !== 0);
    const average = scores.length
      ? Math.floor(scores.reduce((a, b) => a + b, 0) / scores.length + 1e-9) : "—";
    const highest  = scores.length ? Math.max(...scores) : "—";
    const passRate = scores.length
      ? Math.round((scores.filter(n => n >= 50).length / scores.length) * 100) : "—";
    return { total, marked, pending, locked, average, highest, passRate };
  }, [submissions]);

  /* ── Filter + sort ── */
  const processed = useMemo(() => {
    let list = submissions.filter(s => {
      const name = String(s.student_name || s.student_id || "").toLowerCase();
      const matchSearch = name.includes(search.toLowerCase());
      const matchStatus =
        statusFilter === "all"       ? true :
        statusFilter === "marked"    ? isMarked(s) :
        statusFilter === "pending"   ? !isMarked(s) :
        statusFilter === "locked"    ? isLocked(s) :
        statusFilter === "requested" ? isPending(s) :
        statusFilter === "approved"  ? isApproved(s) : true;
      return matchSearch && matchStatus;
    });
    list = [...list].sort((a, b) => {
      let av = a[sortField], bv = b[sortField];
      if (sortField === "submitted_at") { av = new Date(av || 0); bv = new Date(bv || 0); }
      else { av = Number(av) || 0; bv = Number(bv) || 0; }
      return sortDir === "asc" ? (av > bv ? 1 : -1) : (av < bv ? 1 : -1);
    });
    return list;
  }, [submissions, search, statusFilter, sortField, sortDir]);

  const handleSort = (field) => {
    if (sortField === field) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortField(field); setSortDir("desc"); }
  };

  const toggleSelect = (id) =>
    setSelectedIds(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  const toggleAll = () =>
    setSelectedIds(prev =>
      prev.size === processed.length ? new Set() : new Set(processed.map(s => s.id)));

  /* ── Open the remark request page ── */
  const openRemarkModal = (sub) => {
    if (isPending(sub)) {
      showToast("Remark already requested for this submission.", "error");
      return;
    }
    setRemarkReason("");
    setRemarkReasonErr("");
    setRemarkModal({ sub });
    setTimeout(() => reasonRef.current?.focus(), 80);
  };

  /* ── Submit remark request ──
     1. Validates reason is not empty
     2. POSTs { reason } to the backend
     3. Saves to localStorage so refresh keeps the state
     4. Optimistically updates local React state
  ── */
  const submitRemarkRequest = async () => {
    if (!remarkReason.trim()) {
      setRemarkReasonErr("Enter a reason before sending.");
      return;
    }
    const sub = remarkModal.sub;
    try {
      setRequestingId(sub.id);
      await API.post(`/e-assessments/submissions/${sub.id}/request-remark`, {
        reason: remarkReason.trim(),
      });

      // Persist to localStorage — survives refresh
      setStoredRequest(sub.id, remarkReason.trim());

      // Optimistic update matching exact DB columns
      setSubmissions(prev =>
        prev.map(x =>
          x.id === sub.id
            ? {
                ...x,
                remark_requested: 1,
                remark_status:    "pending",
                remark_reason:    remarkReason.trim(),
              }
            : x
        )
      );
      setRemarkModal(null);
      showToast("Remark request sent to admin.");
    } catch (err) {
      showToast(err?.response?.data?.message || "Failed to send remark request.", "error");
    } finally {
      setRequestingId(null);
    }
  };

  /* ── Bulk export ── */
  const exportSelected = async () => {
    const targets = submissions.filter(s => selectedIds.has(s.id));
    if (!targets.length) { showToast("Select at least one submission.", "error"); return; }
    // Update 19: house-style PDF (server-drawn, registered LS-); browser copy when offline.
    try {
      await downloadTablesPdf({
        title: "Submissions report", subtitle: `Assessment ${assessmentId} · ${targets.length} submission(s)`, orientation: "portrait",
        filename: `bulk_report_assessment_${assessmentId}.pdf`,
        sections: [{ head: ["#", "Student", "Score", "Status", "Submitted"], body: targets.map((t, i) => [i + 1, t.student_name || t.student_id, t.score ?? "Pending", t.status || "Submitted", t.submitted_at ? new Date(t.submitted_at).toLocaleString() : "—"]) }],
      });
    } catch { /* already fell back to the browser copy */ }
    showToast(`Exported ${targets.length} submissions.`);
  };
  const isRemarkCompleted = (sub) =>
    sub.remark_completed == 1 || sub.remark_status === "completed";

  /* ── Single PDF ── */
  const openPhotos = async (sub) => {
    const name = sub.student_name || `Student #${sub.student_id}`;
    setPhotoView({ name, loading: true, evidence: null, zoom: null });
    try {
      const res = await API.get(`/e-assessments/marking/submission/${sub.id}`);
      setPhotoView({ name, loading: false, evidence: res.data?.evidence || null, zoom: null });
    } catch {
      setPhotoView(null);
      showToast("Failed to load photos.", "error");
    }
  };

  // Update 19: one learner's assessment report, drawn by the server in the house style with the
  // seal and a registered verification code (RS-).
  const downloadReport = async (s) => {
    const name = s.student_name || `Student #${s.student_id}`;
    try {
      await renderDocumentStrict({
        type: "result-slip", title: "Assessment report", subtitle: name, landscape: false, holderName: name,
        ref: `submission:${s.id}`, filename: `submission_${s.id}.pdf`,
        lines: [["Learner", name], ["Assessment", String(assessmentId)], ["Score", String(s.score ?? "Not marked")]],
        sections: [
          { heading: "Submission", fields: [["Learner", name], ["Submission ID", String(s.id)], ["Score", String(s.score ?? "Not marked")], ["Status", s.status || "Submitted"], ["Submitted", s.submitted_at ? new Date(s.submitted_at).toLocaleString() : "—"], ...(s.remark_reason ? [["Remark reason", s.remark_reason]] : [])], fieldColumns: 2 },
          { signatures: ["Subject teacher"] },
        ],
      });
      showToast("PDF downloaded.");
    } catch (e) {
      showToast(e.message || "The PDF could not be created.", "error");
    }
  };

  const studentLabel = (sub) => sub.student_name || `Student #${sub.student_id}`;

  /* ── Camera photos: full page ── */
  if (photoView) {
    return (
      <PageOverlay title="Camera photos" desc={`${photoView.name} · captured during the exam`} Icon={Camera} onClose={() => setPhotoView(null)} backLabel="Back to submissions">
        {photoView.loading
          ? <p className="dc-muted" role="status" style={{ margin: 0, fontSize: 13.5 }}>Loading photos…</p>
          : <EvidenceGallery evidence={photoView.evidence} title={null} />}
      </PageOverlay>
    );
  }

  /* ── Remark request: full page ── */
  if (remarkModal) {
    const sub = remarkModal.sub;
    const busy = requestingId === sub.id;
    return (
      <PageOverlay
        title="Request a remark"
        desc={`${studentLabel(sub)} · ${sub.score} pts`}
        Icon={MessageSquareWarning}
        onClose={() => setRemarkModal(null)}
        backLabel="Cancel"
      >
        <Toast toast={toast} />
        <p className="dc-muted" style={{ margin: "0 0 16px", fontSize: 13.5 }}>
          This script is locked because it has been marked. The admin must approve a remark before you can change the score.
        </p>
        <label className="dc-field">
          <span className="dc-field-label">Reason for remark</span>
          <textarea
            ref={reasonRef}
            rows={5}
            className="dc-input dc-textarea"
            placeholder="Explain why this submission should be re-marked"
            value={remarkReason}
            onChange={(e) => { setRemarkReason(e.target.value); setRemarkReasonErr(""); }}
            aria-invalid={remarkReasonErr ? "true" : undefined}
            style={remarkReasonErr ? { borderColor: "var(--destructive)" } : undefined}
          />
        </label>
        {remarkReasonErr && (
          <p role="alert" style={{ margin: "8px 0 0", fontSize: 12.5, color: "var(--destructive)", display: "flex", alignItems: "center", gap: 6 }}>
            <AlertTriangle size={13} /> {remarkReasonErr}
          </p>
        )}
        <div style={{ display: "flex", gap: 8, marginTop: 20 }}>
          <Button variant="primary" Icon={Send} loading={busy} disabled={busy} onClick={submitRemarkRequest}>{busy ? "Sending…" : "Send request"}</Button>
          <Button onClick={() => setRemarkModal(null)}>Cancel</Button>
        </div>
      </PageOverlay>
    );
  }

  const filtersOn = search || statusFilter !== "all";

  return (
    <Screen>
      <style>{TS_CSS}</style>
      <Toast toast={toast} />
      <PageHeader
        title="Submissions"
        desc={assessmentId ? `Assessment #${assessmentId}` : "No assessment selected"}
        Icon={Inbox}
        actions={<Button Icon={RefreshCw} onClick={fetchSubmissions} disabled={loading || !assessmentId}>Refresh</Button>}
      />

      <MetricStrip
        loading={loading}
        items={[
          { label: "Submissions", value: stats.total, Icon: Layers, foot: `${stats.pending} waiting to be marked` },
          { label: "Marked", value: stats.marked, Icon: CheckCircle2, foot: `${stats.locked} locked after marking` },
          { label: "Average score", value: stats.average, Icon: Sigma, foot: stats.highest === "—" ? "No scores yet" : `Highest ${stats.highest}` },
          { label: "Pass rate", value: stats.passRate === "—" ? "—" : `${stats.passRate}%`, Icon: Percent, foot: "Scores of 50 and above" },
        ]}
      />

      {error && (
        <div className="dc-inline" data-tone="danger" role="alert" style={{ marginTop: 0, marginBottom: 20 }}>
          <AlertTriangle size={15} style={{ color: "var(--destructive)", flexShrink: 0 }} />
          <span className="dc-inline-text">{error}</span>
          <Button size="sm" onClick={fetchSubmissions}>Retry</Button>
        </div>
      )}

      <Panel
        title="Scripts"
        desc="Marked scripts lock automatically. Ask the admin for a remark if a score needs to change."
        Icon={FileText}
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <label className="tsb-search">
              <Search size={15} />
              <input className="dc-input" type="search" placeholder="Search student" aria-label="Search student" value={search} onChange={(e) => setSearch(e.target.value)} />
              {search && <button type="button" className="tsb-clear" onClick={() => setSearch("")} aria-label="Clear search"><X size={13} /></button>}
            </label>
            <select className="dc-select" style={{ width: "auto" }} aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All statuses</option>
              <option value="marked">Marked</option>
              <option value="pending">Pending</option>
              <option value="locked">Locked</option>
              <option value="requested">Remark requested</option>
              <option value="approved">Approved for remark</option>
            </select>
          </div>
        }
      >
        {selectedIds.size > 0 && (
          <div className="tsb-bulk">
            <span><b>{selectedIds.size}</b> selected</span>
            <Button size="sm" variant="primary" Icon={Download} onClick={exportSelected}>Export PDF</Button>
            <Button size="sm" onClick={() => setSelectedIds(new Set())}>Clear</Button>
          </div>
        )}

        {loading ? (
          <p className="dc-muted" role="status" style={{ margin: 0, fontSize: 13.5 }}>Loading submissions…</p>
        ) : !error && processed.length === 0 ? (
          <EmptyState Icon={Inbox} title={filtersOn ? "No submissions match your filters" : "No submissions yet"} hint={filtersOn ? undefined : "Scripts appear here as students submit."}>
            {filtersOn && <Button size="sm" onClick={() => { setSearch(""); setStatusFilter("all"); }}>Clear filters</Button>}
          </EmptyState>
        ) : (
          <>
            <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
              <table className="dc-table" aria-label="Submissions">
                <thead>
                  <tr>
                    <th style={{ width: 40 }}>
                      <input type="checkbox" className="tsb-check" aria-label="Select all"
                        checked={selectedIds.size === processed.length && processed.length > 0}
                        onChange={toggleAll} />
                    </th>
                    <th style={{ width: 40 }}>#</th>
                    <th>Student</th>
                    <SortHead field="score" label="Score" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                    <th>Status</th>
                    <SortHead field="submitted_at" label="Submitted" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                    <th>Photos</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {processed.map((sub, i) => {
                    const marked   = isMarked(sub);
                    const locked   = isLocked(sub);
                    const approved = isApproved(sub);
                    const pending  = isPending(sub);
                    const isSelected = selectedIds.has(sub.id);

                    let statusLabel;
                    if (!marked) statusLabel = sub.status || "Submitted";
                    else if (hasReturned(sub)) statusLabel = "Returned for re-mark";
                    else if (approved) statusLabel = "Approved for remark";
                    else if (pending) statusLabel = "Remark requested";
                    else statusLabel = "Marked";

                    return (
                      <tr key={sub.id} className="tsb-row" data-selected={isSelected ? "true" : undefined}>
                        <td>
                          <input type="checkbox" className="tsb-check" aria-label={`Select ${studentLabel(sub)}`} checked={isSelected} onChange={() => toggleSelect(sub.id)} />
                        </td>
                        <td className="dc-num dc-muted">{i + 1}</td>
                        <td>
                          <div style={{ fontWeight: 500, display: "flex", alignItems: "center", gap: 6 }}>
                            {studentLabel(sub)}
                            {locked && !approved && <Lock size={12} color="var(--text-muted)" aria-label="Locked: awaiting admin approval to remark" />}
                            {approved && <Unlock size={12} color="var(--info)" aria-label="Approved by admin: you may remark" />}
                          </div>
                          <div className="tsb-sub">ID {sub.id}</div>
                          {sub.remark_reason && <div className="tsb-reason" title={sub.remark_reason}>{sub.remark_reason}</div>}
                        </td>
                        <td className="dc-num">
                          {marked ? <><b style={{ fontWeight: 600 }}>{sub.score}</b> <span className="dc-muted" style={{ fontSize: 11.5 }}>pts</span></> : <span className="dc-muted">—</span>}
                        </td>
                        <td><StatusPill status={statusLabel} /></td>
                        <td className="dc-num" style={{ whiteSpace: "nowrap", color: "var(--text-secondary)" }}>
                          {sub.submitted_at ? new Date(sub.submitted_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—"}
                        </td>
                        <td>
                          {Number(sub.photo_count) > 0
                            ? <Button size="sm" Icon={Camera} onClick={() => openPhotos(sub)} title="View camera photos taken during the exam">{sub.photo_count}</Button>
                            : <span className="dc-muted">—</span>}
                        </td>
                        <td>
                          <div className="tsb-actions">
                            {(!marked || (approved && !isRemarkCompleted(sub))) && (
                              <Button size="sm" variant="primary" Icon={PenLine} onClick={() => navigate(`/teacher/e-assessments/marking/${sub.id}`)}>
                                {marked ? "Remark" : "Mark"}
                              </Button>
                            )}
                            {locked && !pending && !approved && !isRemarkCompleted(sub) && (
                              <Button size="sm" onClick={() => openRemarkModal(sub)}>Request remark</Button>
                            )}
                            {pending && <Badge tone="warning"><Clock size={12} />Awaiting admin</Badge>}
                            <Button size="sm" Icon={FileDown} onClick={() => downloadReport(sub)} title="Download PDF" aria-label="Download PDF" />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="tsb-foot">
              <span>{processed.length} of {submissions.length} submissions</span>
              {selectedIds.size > 0 && <span>{selectedIds.size} selected</span>}
            </div>
          </>
        )}
      </Panel>
    </Screen>
  );
}
