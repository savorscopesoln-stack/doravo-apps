import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../../api";
import {
  MonitorCheck, Search, X, RefreshCw, Layers, CheckCircle2, Clock, XCircle, AlertTriangle, Inbox,
  BookOpen, Users, FileText, Upload, PenLine,
} from "lucide-react";
import { Screen, PageHeader, Panel, MetricStrip, Badge, Button, EmptyState } from "../../components/dashboard/DashboardKit";

const TE_CSS = `
.tea-search { position: relative; }
.tea-search > svg { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--text-muted); pointer-events: none; }
.tea-search .dc-input { padding-left: 32px; padding-right: 30px; width: 280px; }
.tea-clear { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); width: 22px; height: 22px; border: 0; border-radius: 6px; background: transparent; color: var(--text-muted); display: grid; place-items: center; cursor: pointer; }
.tea-clear:hover { background: var(--hover); color: var(--text); }
.tea-meta { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 0 14px; font-size: 13px; color: var(--text-muted); min-height: 30px; }
.tea-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 330px), 1fr)); gap: 16px; }
.tea-card { display: flex; flex-direction: column; gap: 14px; background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); padding: 18px; box-shadow: var(--shadow-sm); transition: border-color .15s var(--ease); }
.tea-card:hover { border-color: var(--border-strong); }
.tea-top { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
.tea-title { margin: 0; font-size: 15px; font-weight: 600; color: var(--text); line-height: 1.35; }
.tea-subject { display: inline-flex; align-items: center; gap: 5px; margin-top: 4px; font-size: 12.5px; color: var(--text-secondary); }
.tea-badges { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; flex: none; }
.tea-counts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border: 1px solid var(--border); border-radius: var(--radius-sm); }
.tea-counts > div { padding: 10px 12px; }
.tea-counts > div + div { border-left: 1px solid var(--border); }
.tea-counts span { display: block; font-size: 11.5px; color: var(--text-muted); }
.tea-counts b { display: block; margin-top: 2px; font-size: 17px; font-weight: 600; color: var(--text); font-variant-numeric: tabular-nums; }
.tea-dl { margin: 0; display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 6px 16px; font-size: 13px; }
.tea-dl dt { color: var(--text-muted); }
.tea-dl dd { margin: 0; color: var(--text); text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tea-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: auto; }
.tea-actions .dc-btn { justify-content: center; }
.tea-actions .tea-wide { grid-column: 1 / -1; }
@media (max-width: 760px) { .tea-search .dc-input { width: 100%; } }
`;

const STATUS = {
  approved: { tone: "success", Icon: CheckCircle2 },
  pending: { tone: "warning", Icon: Clock },
  rejected: { tone: "danger", Icon: XCircle },
};

function AssessmentCard({ a, navigate }) {
  const status = String(a.status || "pending").toLowerCase();
  const st = STATUS[status] || STATUS.pending;
  const StatusIcon = st.Icon;
  const isActive = a.active_status !== "Inactive";

  // These counts need the backend to include them in /e-assessments;
  // until then show "—" instead of a misleading 0.
  const hasStudentData = a.total_students != null;
  const hasSubmissionData = a.total_submissions != null;
  const hasPendingData = a.pending_students != null;

  return (
    <article className="tea-card">
      <div className="tea-top">
        <div style={{ minWidth: 0 }}>
          <h3 className="tea-title">{a.title}</h3>
          <span className="tea-subject"><BookOpen size={13} />{a.subject || "—"}</span>
        </div>
        <div className="tea-badges">
          <Badge tone={st.tone}><StatusIcon size={12} />{status.charAt(0).toUpperCase() + status.slice(1)}</Badge>
          <Badge tone={isActive ? undefined : "danger"}>{isActive ? "Active" : "Inactive"}</Badge>
          {Number(a.assigned_only) === 1 && <Badge tone="info">Assigned to you</Badge>}
        </div>
      </div>

      <div className="tea-counts">
        <div><span>Students</span><b>{hasStudentData ? a.total_students : "—"}</b></div>
        <div><span>Submitted</span><b>{hasSubmissionData ? a.total_submissions : "—"}</b></div>
        <div><span>Not submitted</span><b>{hasPendingData ? a.pending_students : "—"}</b></div>
      </div>

      <dl className="tea-dl">
        <dt>Class</dt><dd>{a.class_name || a.class_id || "N/A"}</dd>
        <dt>Duration</dt><dd>{a.duration_minutes || 30} min</dd>
        <dt>Teacher</dt><dd>{a.teacher_name || "N/A"}</dd>
      </dl>

      <div className="tea-actions">
        <Button Icon={FileText} onClick={() => navigate(`/teacher/e-assessments/${a.id}/questions`)}>Questions</Button>
        <Button Icon={Upload} onClick={() => navigate(`/teacher/e-assessments/${a.id}/submissions`)}>Submissions</Button>
        <Button variant="primary" Icon={PenLine} className="tea-wide" onClick={() => navigate(`/teacher/e-assessments/${a.id}/all-questions-marking`)}>Mark submissions</Button>
      </div>
    </article>
  );
}

export default function TeacherEAssessments() {
  const navigate = useNavigate();

  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");


  /* ── Fetch ── */
  const fetchAssessments = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await API.get("/e-assessments");
      const data = res?.data?.data || res?.data || [];
      setAssessments(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err?.response?.data?.message || "Assessments could not be loaded. Try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAssessments(); }, []);

  /* ── Filter ── */
  const filtered = useMemo(() => {
    return assessments.filter((a) => {
      const q = search.toLowerCase();
      const matchSearch =
        !q ||
        String(a.title || "").toLowerCase().includes(q) ||
        String(a.subject || "").toLowerCase().includes(q) ||
        String(a.teacher_name || "").toLowerCase().includes(q);
      const matchStatus =
        statusFilter === "all" ||
        String(a.status || "pending").toLowerCase() === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [assessments, search, statusFilter]);

  /* ── Stats ── */
  const stats = useMemo(() => {
    const s = (a, v) => String(a.status || "").toLowerCase() === v;
    return {
      total: assessments.length,
      approved: assessments.filter((a) => s(a, "approved")).length,
      pending: assessments.filter((a) => s(a, "pending")).length,
      rejected: assessments.filter((a) => s(a, "rejected")).length,
    };
  }, [assessments]);

  const filtersOn = search || statusFilter !== "all";

  return (
    <Screen>
      <style>{TE_CSS}</style>
      <PageHeader
        title="E-assessments"
        desc="Set questions, follow submissions and mark scripts."
        Icon={MonitorCheck}
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <label className="tea-search">
              <Search size={15} />
              <input className="dc-input" type="search" placeholder="Search title, subject or teacher" aria-label="Search assessments" value={search} onChange={(e) => setSearch(e.target.value)} />
              {search && <button type="button" className="tea-clear" onClick={() => setSearch("")} aria-label="Clear search"><X size={13} /></button>}
            </label>
            <select className="dc-select" style={{ width: "auto" }} aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All statuses</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
            </select>
            <Button Icon={RefreshCw} onClick={fetchAssessments} disabled={loading} aria-label="Refresh" title="Refresh" />
          </div>
        }
      />

      <MetricStrip
        loading={loading}
        items={[
          { label: "Assessments", value: stats.total, Icon: Layers, foot: "Visible to you" },
          { label: "Approved", value: stats.approved, Icon: CheckCircle2, foot: "Ready for students" },
          { label: "Pending", value: stats.pending, Icon: Clock, foot: "Awaiting approval" },
          { label: "Rejected", value: stats.rejected, Icon: XCircle, foot: "Need changes" },
        ]}
      />

      {error ? (
        <Panel>
          <EmptyState Icon={AlertTriangle} title="Assessments did not load" hint={error}>
            <Button size="sm" Icon={RefreshCw} onClick={fetchAssessments}>Try again</Button>
          </EmptyState>
        </Panel>
      ) : loading ? (
        <Panel><p className="dc-muted" role="status" style={{ margin: 0, fontSize: 13.5 }}>Loading assessments…</p></Panel>
      ) : (
        <>
          <div className="tea-meta">
            <span>
              {filtered.length} assessment{filtered.length !== 1 ? "s" : ""}
              {statusFilter !== "all" ? ` · ${statusFilter}` : ""}
              {search ? ` · “${search}”` : ""}
            </span>
            {filtersOn && <Button size="sm" onClick={() => { setSearch(""); setStatusFilter("all"); }}>Clear filters</Button>}
          </div>
          {filtered.length === 0 ? (
            <Panel><EmptyState Icon={Inbox} title="No assessments found" hint={filtersOn ? "Try a different search or status." : "Assessments assigned to you appear here."} /></Panel>
          ) : (
            <div className="tea-grid">
              {filtered.map((a) => <AssessmentCard key={a.id} a={a} navigate={navigate} />)}
            </div>
          )}
        </>
      )}
    </Screen>
  );
}
