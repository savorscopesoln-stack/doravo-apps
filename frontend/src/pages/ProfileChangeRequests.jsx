import React, { useEffect, useState } from "react";
import API from "../api";
import { UserCog, Check, X, Clock, CheckCircle2, XCircle, AlertTriangle, Inbox, ArrowRight } from "lucide-react";
import { Screen, PageHeader, Tabs, Button, Badge, Skeleton, EmptyState, Toast } from "../components/dashboard/DashboardKit";

/* =========================================================
   ADMIN: PROFILE CHANGE REQUESTS
   A student's profile fields (class, gender, email, phone,
   assessment number) can only be edited freely the first time,
   right after their forced password change. Every edit after
   that lands here as a pending request instead of applying
   straight away — approving it copies the requested values onto
   the Students row, rejecting it just closes the request out.
========================================================= */

const TABS = [
  { key: "pending", label: "Pending", Icon: Clock },
  { key: "approved", label: "Approved", Icon: CheckCircle2 },
  { key: "rejected", label: "Rejected", Icon: XCircle },
];

const FIELDS = [
  { key: "studentClass", currentKey: "currentClass", label: "Class" },
  { key: "gender", currentKey: "currentGender", label: "Gender" },
  { key: "email", currentKey: "currentEmail", label: "Email" },
  { key: "phone", currentKey: "currentPhone", label: "Phone" },
  { key: "assessmentNumber", currentKey: "currentAssessmentNumber", label: "Assessment no." },
];

export default function ProfileChangeRequests() {
  const [tab, setTab] = useState("pending");
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actingId, setActingId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [approvingId, setApprovingId] = useState(null); // inline confirm
  const [toast, setToast] = useState(null);
  const notify = (msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  };

  const load = async (status) => {
    try {
      setLoading(true);
      setError("");
      const res = await API.get(`/student/profile-change-requests?status=${status}`);
      setRequests(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.log(err);
      setError("Failed to load requests");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setApprovingId(null);
    setRejectingId(null);
    load(tab);
  }, [tab]);

  // Called after the inline "Apply to record?" confirm.
  const approve = async (id) => {
    try {
      setActingId(id);
      setError("");
      await API.put(`/student/profile-change-requests/${id}/approve`);
      setRequests((prev) => prev.filter((r) => r.id !== id));
      setApprovingId(null);
      notify("Change approved and applied to the student's record");
    } catch (err) {
      console.log(err);
      setError(err.response?.data?.message || "Approval failed");
    } finally {
      setActingId(null);
    }
  };

  const reject = async (id) => {
    try {
      setActingId(id);
      setError("");
      await API.put(`/student/profile-change-requests/${id}/reject`, {
        reason: rejectReason.trim(),
      });
      setRequests((prev) => prev.filter((r) => r.id !== id));
      setRejectingId(null);
      setRejectReason("");
      notify("Request rejected");
    } catch (err) {
      console.log(err);
      setError(err.response?.data?.message || "Rejection failed");
    } finally {
      setActingId(null);
    }
  };

  return (
    <Screen>
      <Toast toast={toast} />
      <PageHeader
        title="Profile change requests"
        Icon={UserCog}
        desc="Students can edit their profile freely only once. Later changes wait here for approval."
      />

      <Tabs value={tab} onChange={setTab} tabs={TABS.map((t) => ({ ...t, count: t.key === tab && !loading && requests.length ? requests.length : undefined }))} />

      {error && (
        <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>
      )}

      <div key={tab} className="dc-route">
        {loading ? (
          <div style={{ display: "grid", gap: 12 }}>
            {[1, 2, 3].map((i) => <Skeleton key={i} h={150} r={12} />)}
          </div>
        ) : requests.length === 0 ? (
          <div className="dc-panel" style={{ padding: 8 }}>
            <EmptyState Icon={Inbox} title={`No ${tab} requests`} hint={tab === "pending" ? "New requests from students appear here." : undefined} />
          </div>
        ) : (
          <div className="dc-card-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(380px, 1fr))" }}>
            {requests.map((r) => {
              const changedCount = FIELDS.filter((f) => (r[f.currentKey] || "") !== (r[`requested_${f.key}`] || "")).length;
              const busy = actingId === r.id;
              return (
                <article key={r.id} className="dc-panel" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
                  <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 15 }}>{r.studentName}</div>
                      <div className="dc-muted dc-num" style={{ fontSize: 12.5, marginTop: 2 }}>
                        {r.admissionNo} · {new Date(r.requested_at).toLocaleString()}
                      </div>
                    </div>
                    {tab === "pending" && <Badge tone="warning">{changedCount} change{changedCount === 1 ? "" : "s"}</Badge>}
                    {tab === "approved" && <Badge tone="success">Approved by {r.reviewed_by_name || "—"}</Badge>}
                    {tab === "rejected" && <Badge tone="danger">Rejected by {r.reviewed_by_name || "—"}</Badge>}
                  </header>

                  {tab === "rejected" && r.rejection_reason && (
                    <div className="dc-inline" data-tone="danger" style={{ fontSize: 13 }}>Reason: {r.rejection_reason}</div>
                  )}

                  {/* Field diff (not a data table, so no export toolbar per card) */}
                  <div role="list" aria-label={`Changes requested by ${r.studentName}`} style={{ border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", overflow: "hidden" }}>
                    {FIELDS.map((f, i) => {
                      const requestedKey = `requested_${f.key}`;
                      const current = r[f.currentKey] || "—";
                      const requested = r[requestedKey] || "—";
                      const changed = (r[f.currentKey] || "") !== (r[requestedKey] || "");
                      return (
                        <div key={f.key} role="listitem" style={{
                          display: "grid", gridTemplateColumns: "110px minmax(0,1fr) 16px minmax(0,1fr)", gap: 8, alignItems: "center",
                          padding: "8px 12px", fontSize: 13, borderTop: i ? "1px solid var(--border)" : 0,
                          background: changed ? "var(--warning-tint)" : undefined,
                        }}>
                          <span className="dc-muted">{f.label}</span>
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: changed ? "var(--text-secondary)" : "var(--text-muted)", textDecoration: changed ? "line-through" : undefined }}>{current}</span>
                          <ArrowRight size={13} color={changed ? "var(--warning)" : "var(--border-strong)"} />
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: changed ? 500 : 400, color: changed ? "var(--text)" : "var(--text-muted)" }}>{requested}</span>
                        </div>
                      );
                    })}
                  </div>

                  {tab === "pending" && rejectingId !== r.id && (
                    <footer style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: "auto" }}>
                      {approvingId === r.id ? (
                        <>
                          <span className="dc-muted" style={{ fontSize: 12.5, marginRight: "auto" }}>Apply to the student's record now?</span>
                          <Button size="sm" disabled={busy} onClick={() => setApprovingId(null)}>Cancel</Button>
                          <Button size="sm" variant="primary" Icon={Check} loading={busy} disabled={busy} onClick={() => approve(r.id)}>Approve</Button>
                        </>
                      ) : (
                        <>
                          <Button size="sm" Icon={X} disabled={busy} onClick={() => { setRejectingId(r.id); setRejectReason(""); }}>Reject</Button>
                          <Button size="sm" variant="primary" Icon={Check} disabled={busy} onClick={() => setApprovingId(r.id)}>Approve</Button>
                        </>
                      )}
                    </footer>
                  )}

                  {rejectingId === r.id && (
                    <div style={{ display: "grid", gap: 8 }}>
                      <label className="dc-field">
                        <span className="dc-field-label">Reason (optional)</span>
                        <input className="dc-input" autoFocus value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="The student sees this" />
                      </label>
                      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                        <Button size="sm" disabled={busy} onClick={() => setRejectingId(null)}>Cancel</Button>
                        <Button size="sm" variant="danger" Icon={X} loading={busy} disabled={busy} onClick={() => reject(r.id)}>Reject request</Button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </Screen>
  );
}
