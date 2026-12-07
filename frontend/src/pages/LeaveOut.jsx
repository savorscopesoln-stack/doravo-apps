import React, { useEffect, useMemo, useState } from "react";
import API from "../api";
import { getStoredUser } from "../permissions";
import { useTheme } from "../context/ThemeContext";
import ExportButtons from "../components/ExportButtons";
import {
  DoorOpen, Zap, ShieldCheck, Search, Lock, Unlock, Check, X, RotateCcw, History, ChevronUp, ArrowLeft,
  Clock, CheckCircle2, LogOut, ListChecks, AlertTriangle, UserPlus, UserMinus, Users,
} from "lucide-react";
import {
  Screen, PageHeader, Panel, Button, Badge, Skeleton, MetricStrip, ThemeToggle, Toast,
} from "../components/dashboard/DashboardKit";

const LEAVE_TYPE_LABELS = {
  short_stay: "Short stay",
  long: "Long stay",
  emergency: "Emergency",
};

const LEAVE_TYPE_TONE = (t) => (t === "emergency" ? "danger" : t === "long" ? "info" : "primary");

const STATUS_LABELS = {
  pending: "Pending",
  pending_subadmin2: "Awaiting sub-admin 2",
  pending_final: "Awaiting final approval",
  pending_admin: "Awaiting admin",
  approved: "Approved",
  admin_granted: "Admin granted",
  rejected: "Rejected",
  denied: "Rejected",
  cancelled: "Cancelled",
  revoked: "Revoked",
  expired: "Expired",
};

const STATUS_TONE = (s) => {
  if (s === "approved" || s === "admin_granted") return "success";
  if (s === "rejected" || s === "denied") return "danger";
  if (["cancelled", "expired", "revoked"].includes(s)) return undefined; // neutral
  return "warning"; // any pending_* stage
};

const PENDING_STATUSES = ["pending", "pending_subadmin2", "pending_final", "pending_admin"];

const DURATION_OPTIONS = [
  { value: 60, label: "1 hour" },
  { value: 120, label: "2 hours" },
  { value: 360, label: "6 hours" },
  { value: 720, label: "12 hours" },
  { value: 1440, label: "1 day" },
  { value: 2880, label: "2 days" },
  { value: 4320, label: "3 days" },
  { value: 7200, label: "5 days" },
];

export default function LeaveOutAdmin() {
  const { theme, toggleTheme } = useTheme();

  const user = getStoredUser();
  const role = String(user?.role || "").toLowerCase();
  const isAdmin = role === "admin" || role === "module_admin";
  const isSubAdmin1 = role === "sub_admin";

  /* Sub-Admin 2 is an Emergency-only reviewer: it may never see any
     other leave type, and — per explicit request — it must never see
     counts/totals of any kind either (no analytics card, no "N
     Requests" badge). Everything below keyed off this one flag so
     there's a single place enforcing it on the UI side; the backend
     enforces the same thing independently (see leaveOutRoutes.js). */
  const isSubAdmin2 = role === "sub_admin_2";

  // Sub-Admin 2 owns this list (Admin can manage it too) — anyone on
  // it has their Emergency Leave requests auto-approved at the
  // Sub-Admin 2 stage instead of sitting in the review queue.
  const canManageAutoApprove = isSubAdmin2 || isAdmin;

  const [leaves, setLeaves] = useState([]);
  const [analytics, setAnalytics] = useState([]);
  const [students, setStudents] = useState([]);
  const [approvedLeaves, setApprovedLeaves] = useState([]);
  const [loading, setLoading] = useState(true);

  const [autoApproveList, setAutoApproveList] = useState([]);
  const [autoApproveModalOpen, setAutoApproveModalOpen] = useState(false);
  const [autoApproveStudentId, setAutoApproveStudentId] = useState("");
  const [autoApproveBusy, setAutoApproveBusy] = useState(false);
  const [autoApproveSearch, setAutoApproveSearch] = useState("");

  const [duration, setDuration] = useState(120);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState(isSubAdmin2 ? "emergency" : "all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [rejectModal, setRejectModal] = useState(null); // { id, reason } — rendered as an inline row
  const [confirmAct, setConfirmAct] = useState(null); // { id, kind: "approve" | "revoke" }
  const [grantConfirming, setGrantConfirming] = useState(false);
  const [removeConfirmId, setRemoveConfirmId] = useState(null);
  const [toast, setToast] = useState(null);
  const notify = (msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  };
  const [grantModal, setGrantModal] = useState(null); // form state while open
  const [busyId, setBusyId] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  // Per-row code entry for Sub-Admin 1's unlock gate — keyed by leave id
  // so multiple locked rows can each hold their own in-progress code.
  const [codeInputs, setCodeInputs] = useState({});
  const [unlockingId, setUnlockingId] = useState(null);
  const [unlockError, setUnlockError] = useState({});

  /* ================= LOAD ================= */
  useEffect(() => {
    instantLoad();
  }, []);

  const instantLoad = async () => {
    try {
      setLoading(true);
      // Sub-Admin 2 never sees analytics/counters, so don't even fetch
      // them — one less thing the backend has to reject.
      await Promise.all([
        loadLeaves(),
        ...(isSubAdmin2 ? [] : [loadAnalytics()]),
        loadStudents(),
        loadApprovedLeaves(),
        ...(canManageAutoApprove ? [loadAutoApproveList()] : []),
      ]);
    } catch (err) {
      console.log(err);
    } finally {
      setLoading(false);
    }
  };

  const loadLeaves = async () => {
    const res = await API.get("/leave-outs");
    setLeaves(res.data || []);
  };

  const loadAnalytics = async () => {
    const res = await API.get("/leave-outs/analytics");
    setAnalytics(res.data || []);
  };

  const loadStudents = async () => {
    try {
      const res = await API.get("/students");
      setStudents(res.data || []);
    } catch (err) {
      console.log(err);
    }
  };

  const loadApprovedLeaves = async () => {
    try {
      const res = await API.get("/leave-outs/approved");
      setApprovedLeaves(res.data || []);
    } catch (err) {
      console.log(err);
    }
  };

  const loadAutoApproveList = async () => {
    try {
      const res = await API.get("/leave-outs/auto-approve-list");
      setAutoApproveList(res.data || []);
    } catch (err) {
      console.log(err);
    }
  };

  // Reload after any action. Skips analytics entirely for Sub-Admin 2.
  const refresh = async () =>
    Promise.all([loadLeaves(), ...(isSubAdmin2 ? [] : [loadAnalytics()]), loadApprovedLeaves()]);

  const getStudent = (id) => students.find((x) => x.id === id);
  const getStudentName = (id) => getStudent(id)?.name || `Student ${id}`;
  const getStudentAdmission = (id) => getStudent(id)?.admissionNo || "";

  const leaveTypeLabel = (t) => LEAVE_TYPE_LABELS[t] || "Short Stay";
  const statusLabel = (s) => STATUS_LABELS[s] || s;

  /* ================= PERMISSION HELPERS (mirrors backend rules) =================
     "module_admin" acts as a full admin throughout this page (same as
     "admin") whenever they've been granted the Leave Out page at all —
     they are NOT a third sub-admin workflow tier, so every "admin"-only
     or "admin"-included check below also includes them. */
  const canAct = (l) => {
    if (l.leave_type === "long") return l.status === "pending_admin" && (role === "admin" || role === "module_admin");
    if (l.leave_type === "emergency") {
      if (l.status === "pending_subadmin2") return ["sub_admin_2", "admin", "module_admin"].includes(role);
      if (l.status === "pending_final") return ["sub_admin", "admin", "module_admin"].includes(role);
      return false;
    }
    return l.status === "pending" && ["admin", "sub_admin", "sub_admin_2", "module_admin"].includes(role);
  };

  const canRevoke = (l) => {
    if (["revoked", "rejected", "denied", "cancelled", "expired"].includes(l.status)) return false;
    if (l.leave_type === "long" && role !== "admin") return false;
    return true;
  };

  /* ================= UNLOCK (Sub-Admin 1 code gate) =================
     A locked row (l.locked === true, only ever set for Sub-Admin 1)
     has no `reason` from the API and can't be approved/rejected until
     this succeeds. The student hands Sub-Admin 1 the code they were
     shown at submission time — this is the one place that code gets
     typed in. */
  const unlockLeave = async (l) => {
    const code = (codeInputs[l.id] || "").trim();
    if (!code) return;

    setUnlockingId(l.id);
    setUnlockError((prev) => ({ ...prev, [l.id]: "" }));
    try {
      await API.put(`/leave-outs/${l.id}/verify-code`, { code });
      setCodeInputs((prev) => ({ ...prev, [l.id]: "" }));
      await refresh();
    } catch (err) {
      setUnlockError((prev) => ({ ...prev, [l.id]: err?.response?.data?.message || "Incorrect code" }));
    } finally {
      setUnlockingId(null);
    }
  };

  /* ================= ACTIONS ================= */

  const approve = async (l) => {
    // Confirmation happens inline in the row (confirmAct) before this runs.
    try {
      setBusyId(l.id);
      await API.put(`/leave-outs/${l.id}/approve`, { approvedAt: new Date(), duration });
      setConfirmAct(null);
      notify(`Approved leave for ${getStudentName(l.student_id)}`);
      await refresh();
    } catch (err) {
      notify(err?.response?.data?.message || "Approve failed", "error");
    } finally {
      setBusyId(null);
    }
  };

  const openReject = (l) => setRejectModal({ id: l.id, reason: "" });

  const confirmReject = async () => {
    if (!rejectModal) return;
    try {
      setBusyId(rejectModal.id);
      await API.put(`/leave-outs/${rejectModal.id}/deny`, { reason: rejectModal.reason });
      setRejectModal(null);
      notify("Request rejected");
      await refresh();
    } catch (err) {
      notify(err?.response?.data?.message || "Reject failed", "error");
    } finally {
      setBusyId(null);
    }
  };

  const revoke = async (l) => {
    try {
      setBusyId(l.id);
      await API.put(`/leave-outs/${l.id}/revoke`);
      setConfirmAct(null);
      notify(`Leave revoked. ${getStudentName(l.student_id)} has been told to report back.`);
      await refresh();
    } catch (err) {
      notify(err?.response?.data?.message || "Revoke failed", "error");
    } finally {
      setBusyId(null);
    }
  };

  const openForceGrant = () => {
    setGrantConfirming(false);
    setGrantModal({
      student_id: students[0]?.id || "",
      leave_type: "short_stay",
      request_date: new Date().toISOString().slice(0, 10),
      duration: 120,
      reason: "",
    });
  };

  const submitForceGrant = async () => {
    if (!grantModal?.student_id) {
      notify("Select a student.", "error");
      return;
    }
    const studentName = getStudentName(Number(grantModal.student_id));
    // First click shows an inline confirmation; the second one submits.
    if (!grantConfirming) {
      setGrantConfirming(true);
      return;
    }

    try {
      setBusyId("grant");
      await API.post("/leave-outs/force-grant", {
        student_id: Number(grantModal.student_id),
        leave_type: grantModal.leave_type,
        request_date: grantModal.request_date,
        duration: Number(grantModal.duration) || undefined,
        reason: grantModal.reason,
      });
      setGrantModal(null);
      setGrantConfirming(false);
      notify(`Leave granted to ${studentName}`);
      await refresh();
    } catch (err) {
      notify(err?.response?.data?.message || "Force grant failed", "error");
    } finally {
      setBusyId(null);
    }
  };

  const openAutoApproveModal = () => {
    setAutoApproveStudentId(students[0]?.id || "");
    setAutoApproveSearch("");
    setRemoveConfirmId(null);
    setAutoApproveModalOpen(true);
  };

  // Students not already on the list, filtered by the search box —
  // matches name or admission number so a long roll is easy to narrow
  // down instead of scrolling a huge <select>.
  const autoApproveCandidates = useMemo(() => {
    const onListIds = new Set(autoApproveList.map((a) => a.student_id));
    const term = autoApproveSearch.toLowerCase().trim();
    return students.filter((s) => {
      if (onListIds.has(s.id)) return false;
      if (!term) return true;
      return (
        (s.name || "").toLowerCase().includes(term) ||
        (s.admissionNo || "").toLowerCase().includes(term)
      );
    });
  }, [students, autoApproveList, autoApproveSearch]);

  // Keep the selected option valid as the search narrows the list —
  // otherwise "Add" could silently submit a student no longer shown.
  useEffect(() => {
    if (!autoApproveCandidates.some((s) => String(s.id) === String(autoApproveStudentId))) {
      setAutoApproveStudentId(autoApproveCandidates[0]?.id || "");
    }
  }, [autoApproveCandidates]); // eslint-disable-line react-hooks/exhaustive-deps

  const addToAutoApprove = async () => {
    if (!autoApproveStudentId) {
      notify("Select a student.", "error");
      return;
    }
    try {
      setAutoApproveBusy(true);
      await API.post("/leave-outs/auto-approve-list", { student_id: Number(autoApproveStudentId) });
      notify(`${getStudentName(Number(autoApproveStudentId))} added to the auto-approve list`);
      await loadAutoApproveList();
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to add student.", "error");
    } finally {
      setAutoApproveBusy(false);
    }
  };

  const removeFromAutoApprove = async (studentId) => {
    // Two-step: the first click arms an inline confirm on that row.
    if (removeConfirmId !== studentId) {
      setRemoveConfirmId(studentId);
      return;
    }
    try {
      setAutoApproveBusy(true);
      await API.delete(`/leave-outs/auto-approve-list/${studentId}`);
      setRemoveConfirmId(null);
      notify(`${getStudentName(studentId)} removed from the auto-approve list`);
      await loadAutoApproveList();
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to remove student.", "error");
    } finally {
      setAutoApproveBusy(false);
    }
  };

  // Rows for the PDF / CSV export of the approved-leaves table (both carry the school letterhead).
  const approvedExportData = () => {
    const columns = [
        { label: "Student", get: (r) => r.student_name || `Student ${r.student_id}` },
        { label: "Admission No", get: (r) => r.admissionNo || "" },
        { label: "Class", get: (r) => r.studentClass || "" },
        { label: "Leave Type", get: (r) => leaveTypeLabel(r.leave_type) },
        { label: "Reason", get: (r) => r.reason || "" },
        { label: "Status", get: (r) => statusLabel(r.status) },
        { label: "Gate Code", get: (r) => r.gate_code || "" },
        { label: "Approved At", get: (r) => (r.approved_at ? new Date(r.approved_at).toLocaleString() : "") },
        { label: "Approved By", get: (r) => r.final_approver_name || r.granted_by_name || "" },
        { label: "Exit Time", get: (r) => (r.exit_time ? new Date(r.exit_time).toLocaleString() : "") },
        { label: "Reentry Time", get: (r) => (r.reentry_time ? new Date(r.reentry_time).toLocaleString() : "") },
      ];
    return { head: columns.map((c) => c.label), body: approvedLeaves.map((r) => columns.map((c) => c.get(r))) };
  };

  /* ================= FILTER ================= */

  const filteredLeaves = useMemo(() => {
    const term = search.toLowerCase().trim();
    return leaves.filter((l) => {
      // Belt-and-braces: even though the backend already scopes
      // Sub-Admin 2 to emergency-only leaves, never render anything
      // else here either.
      if (isSubAdmin2 && l.leave_type !== "emergency") return false;
      if (typeFilter !== "all" && l.leave_type !== typeFilter) return false;

      if (statusFilter === "pending" && !PENDING_STATUSES.includes(l.status)) return false;
      if (statusFilter !== "all" && statusFilter !== "pending" && l.status !== statusFilter) return false;

      if (!term) return true;
      // A locked row has no reason to search by anyway — student name/
      // admission no. still works fine since those come from the
      // /students list on the frontend, not the redacted API row.
      return (
        getStudentName(l.student_id).toLowerCase().includes(term) ||
        getStudentAdmission(l.student_id).toLowerCase().includes(term) ||
        String(l.student_id).includes(term)
      );
    });
  }, [leaves, search, typeFilter, statusFilter, students]);

  /* ================= UI ================= */

  const pendingCount = leaves.filter((l) => PENDING_STATUSES.includes(l.status) && (!isSubAdmin2 || l.leave_type === "emergency")).length;
  const outNow = approvedLeaves.filter((l) => l.exit_time && !l.reentry_time).length;
  const selectedGrantName = grantModal?.student_id ? getStudentName(Number(grantModal.student_id)) : "";

  const StudentCell = ({ name, sub }) => (
    <>
      <div style={{ fontWeight: 500 }}>{name}</div>
      <div className="dc-num dc-muted" style={{ fontSize: 12.5, marginTop: 2 }}>{sub}</div>
    </>
  );
  const Empty = ({ cols, text }) => (
    <tr><td colSpan={cols} className="dc-muted" style={{ textAlign: "center", padding: "28px 12px" }}>{text}</td></tr>
  );

  /* ---------- Full-page view: force give leave ---------- */
  if (grantModal) {
    return (
      <Screen>
        <Toast toast={toast} />
        <PageHeader
          title="Give leave directly"
          Icon={Zap}
          desc="Grants leave immediately with no approval workflow. It is recorded as admin granted with your account and the time."
          actions={<Button Icon={ArrowLeft} onClick={() => setGrantModal(null)}>Leave requests</Button>}
        />
        <Panel title="Leave details" delay={0}>
          <div className="dc-form-2">
            <label className="dc-field">
              <span className="dc-field-label">Student</span>
              <select className="dc-select" value={grantModal.student_id}
                onChange={(e) => { setGrantConfirming(false); setGrantModal({ ...grantModal, student_id: e.target.value }); }}>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} {s.admissionNo ? `(${s.admissionNo})` : ""}</option>
                ))}
              </select>
            </label>
            <label className="dc-field">
              <span className="dc-field-label">Leave type</span>
              <select className="dc-select" value={grantModal.leave_type}
                onChange={(e) => { setGrantConfirming(false); setGrantModal({ ...grantModal, leave_type: e.target.value }); }}>
                <option value="short_stay">Short stay</option>
                <option value="emergency">Emergency</option>
                <option value="long">Long stay</option>
              </select>
            </label>
            <label className="dc-field">
              <span className="dc-field-label">Start date</span>
              <input className="dc-input" type="date" value={grantModal.request_date}
                onChange={(e) => setGrantModal({ ...grantModal, request_date: e.target.value })} />
            </label>
            <label className="dc-field">
              <span className="dc-field-label">Duration</span>
              <select className="dc-select" value={grantModal.duration}
                onChange={(e) => setGrantModal({ ...grantModal, duration: e.target.value })}>
                {DURATION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            <label className="dc-field is-full">
              <span className="dc-field-label">Reason or notes</span>
              <textarea className="dc-input dc-textarea" rows={4} placeholder="Why this leave is being granted directly"
                value={grantModal.reason} onChange={(e) => setGrantModal({ ...grantModal, reason: e.target.value })} />
            </label>
          </div>

          {grantConfirming && (
            <div className="dc-inline" data-tone="warning" role="status" style={{ marginTop: 18 }}>
              <AlertTriangle size={16} color="var(--warning)" />
              <span>Grant {leaveTypeLabel(grantModal.leave_type).toLowerCase()} leave to {selectedGrantName} now, with no approval? This action is logged.</span>
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
            <Button variant="ghost" onClick={() => (grantConfirming ? setGrantConfirming(false) : setGrantModal(null))}>
              {grantConfirming ? "Back" : "Cancel"}
            </Button>
            <Button variant="primary" Icon={grantConfirming ? Check : Zap} loading={busyId === "grant"} disabled={busyId === "grant"} onClick={submitForceGrant}>
              {grantConfirming ? "Confirm and grant" : "Grant leave"}
            </Button>
          </div>
        </Panel>
      </Screen>
    );
  }

  /* ---------- Full-page view: auto-approve list ---------- */
  if (autoApproveModalOpen) {
    return (
      <Screen>
        <Toast toast={toast} />
        <PageHeader
          title="Auto-approve list"
          Icon={ShieldCheck}
          desc="Emergency leave requests from these students are approved on submission, with no review."
          actions={<Button Icon={ArrowLeft} onClick={() => setAutoApproveModalOpen(false)}>Leave requests</Button>}
        />
        <div className="dc-grid dc-grid-main">
          <Panel title="On the list" desc={`${autoApproveList.length} student${autoApproveList.length === 1 ? "" : "s"}`} delay={0}>
            <div className="dc-table-wrap">
              <table className="dc-table" aria-label="Auto-approve list">
                <thead><tr><th>Student</th><th>Added by</th><th /></tr></thead>
                <tbody>
                  {autoApproveList.length === 0 && <Empty cols={3} text="No students on the auto-approve list yet." />}
                  {autoApproveList.map((a) => (
                    <tr key={a.student_id}>
                      <td><StudentCell name={a.student_name || getStudentName(a.student_id)} sub={a.admissionNo || `ID ${a.student_id}`} /></td>
                      <td>{a.added_by_name || "—"}</td>
                      <td style={{ textAlign: "right" }}>
                        {removeConfirmId === a.student_id ? (
                          <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                            <span className="dc-muted" style={{ fontSize: 12.5 }}>Future requests will need review.</span>
                            <Button size="sm" disabled={autoApproveBusy} onClick={() => setRemoveConfirmId(null)}>Cancel</Button>
                            <Button size="sm" variant="danger" loading={autoApproveBusy} disabled={autoApproveBusy} onClick={() => removeFromAutoApprove(a.student_id)}>Remove</Button>
                          </div>
                        ) : (
                          <Button size="sm" variant="ghost" Icon={UserMinus} disabled={autoApproveBusy} onClick={() => removeFromAutoApprove(a.student_id)}>Remove</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel title="Add a student" Icon={UserPlus} delay={1}>
            <div style={{ display: "grid", gap: 14 }}>
              <label className="dc-field">
                <span className="dc-field-label">Search</span>
                <div className="dc-input-wrap">
                  <Search size={15} />
                  <input className="dc-input" type="text" placeholder="Name or admission number"
                    value={autoApproveSearch} onChange={(e) => setAutoApproveSearch(e.target.value)} />
                </div>
              </label>
              <label className="dc-field">
                <span className="dc-field-label">Student</span>
                <select className="dc-select" value={autoApproveStudentId} onChange={(e) => setAutoApproveStudentId(e.target.value)}>
                  {autoApproveCandidates.length === 0 && <option value="">No matching students</option>}
                  {autoApproveCandidates.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} {s.admissionNo ? `(${s.admissionNo})` : ""}</option>
                  ))}
                </select>
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <Button variant="primary" Icon={UserPlus} loading={autoApproveBusy} disabled={autoApproveBusy || !autoApproveStudentId} onClick={addToAutoApprove}>
                  Add to list
                </Button>
              </div>
            </div>
          </Panel>
        </div>
      </Screen>
    );
  }

  /* ---------- Main view ---------- */
  return (
    <Screen>
      <Toast toast={toast} />
      <PageHeader
        title={isSubAdmin2 ? "Emergency leave-outs" : "Leave-outs"}
        Icon={DoorOpen}
        desc={isSubAdmin2
          ? "Review and act on emergency leave requests."
          : "Approve requests, run the emergency and long-stay workflows, and review leave history."}
        actions={
          <>
            {canManageAutoApprove && <Button Icon={ShieldCheck} onClick={openAutoApproveModal}>Auto-approve list</Button>}
            {isAdmin && <Button variant="primary" Icon={Zap} onClick={openForceGrant} disabled={loading || !students.length}>Give leave</Button>}
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
          </>
        }
      >
        {isSubAdmin1 && (
          <p style={{ display: "flex", alignItems: "center", gap: 6, margin: "8px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
            <Lock size={14} /> New requests stay locked until you enter the code the student gives you.
          </p>
        )}
      </PageHeader>

      {/* Sub-Admin 2 gets no counts or totals of any kind, per policy. */}
      {!isSubAdmin2 && (
        <MetricStrip
          delay={0}
          loading={loading}
          items={[
            { label: "Awaiting action", value: pendingCount, Icon: Clock, foot: "Any approval stage" },
            { label: "Approved", value: approvedLeaves.length, Icon: CheckCircle2, foot: "Approved records" },
            { label: "Out now", value: outNow, Icon: LogOut, foot: "Exited, not yet back" },
            { label: "All requests", value: leaves.length, Icon: ListChecks, foot: "Loaded for review" },
          ]}
        />
      )}

      {/* ================= REQUESTS ================= */}
      <Panel
        title={isSubAdmin2 ? "Emergency leave requests" : "Leave requests"}
        desc={isSubAdmin2 ? undefined : `${filteredLeaves.length} shown`}
        delay={1}
        style={{ marginBottom: 20 }}
      >
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 16 }}>
          <label className="dc-field" style={{ flex: "2 1 260px" }}>
            <span className="dc-field-label">Search</span>
            <div className="dc-input-wrap">
              <Search size={15} />
              <input className="dc-input" placeholder="Name or admission number" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </label>
          {/* Sub-Admin 2 is locked to Emergency only, so the type filter is hidden. */}
          {!isSubAdmin2 && (
            <label className="dc-field" style={{ flex: "1 1 160px" }}>
              <span className="dc-field-label">Type</span>
              <select className="dc-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                <option value="all">All types</option>
                <option value="short_stay">Short stay</option>
                <option value="emergency">Emergency</option>
                <option value="long">Long stay</option>
              </select>
            </label>
          )}
          <label className="dc-field" style={{ flex: "1 1 190px" }}>
            <span className="dc-field-label">Status</span>
            <select className="dc-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All statuses</option>
              <option value="pending">Pending (any stage)</option>
              <option value="pending_subadmin2">Awaiting sub-admin 2</option>
              <option value="pending_final">Awaiting final approval</option>
              <option value="pending_admin">Awaiting admin</option>
              <option value="approved">Approved</option>
              <option value="admin_granted">Admin granted</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
              <option value="revoked">Revoked</option>
              <option value="expired">Expired</option>
            </select>
          </label>
          <label className="dc-field" style={{ flex: "1 1 160px" }}>
            <span className="dc-field-label">Return within (on approve)</span>
            <select className="dc-select" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
              {DURATION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        </div>

        <div className="dc-table-wrap" style={{ maxHeight: 680 }}>
          <table className="dc-table" aria-label={isSubAdmin2 ? "Emergency leave requests" : "Leave requests"}>
            <thead>
              <tr><th>Student</th><th>Type</th><th>Reason</th><th>Submitted</th><th>Status</th><th style={{ textAlign: "right" }}>Actions</th></tr>
            </thead>
            <tbody>
              {loading && [0, 1, 2, 3].map((i) => (
                <tr key={i}>{[140, 80, 200, 110, 90, 120].map((w, j) => <td key={j}><Skeleton w={w} /></td>)}</tr>
              ))}
              {!loading && filteredLeaves.length === 0 && <Empty cols={6} text="No leave requests match these filters." />}
              {!loading && filteredLeaves.map((l) => {
                const confirming = confirmAct?.id === l.id ? confirmAct.kind : null;
                const busy = busyId === l.id;
                return (
                  <React.Fragment key={l.id}>
                    <tr>
                      <td><StudentCell name={getStudentName(l.student_id)} sub={getStudentAdmission(l.student_id) || `ID ${l.student_id}`} /></td>
                      <td>
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          <Badge tone={LEAVE_TYPE_TONE(l.leave_type)}>{leaveTypeLabel(l.leave_type)}</Badge>
                          {l.is_admin_granted ? <Badge>Admin granted</Badge> : null}
                          {l.subadmin2_auto_approved ? <Badge>Auto-approved</Badge> : null}
                        </div>
                      </td>
                      <td style={{ minWidth: 180 }}>
                        {l.locked ? (
                          <span className="dc-muted" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Lock size={13} /> Enter the code to view</span>
                        ) : (l.reason || "—")}
                      </td>
                      <td className="dc-num dc-muted" style={{ whiteSpace: "nowrap" }}>{l.createdAt ? new Date(l.createdAt).toLocaleString() : "—"}</td>
                      <td><Badge tone={STATUS_TONE(l.status)}>{statusLabel(l.status)}</Badge></td>
                      <td style={{ textAlign: "right" }}>
                        {l.locked ? (
                          <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                            <div style={{ display: "flex", gap: 6 }}>
                              <input
                                className="dc-input dc-num"
                                placeholder="Code"
                                aria-label={`Unlock code for ${getStudentName(l.student_id)}`}
                                value={codeInputs[l.id] || ""}
                                onChange={(e) => setCodeInputs((prev) => ({ ...prev, [l.id]: e.target.value }))}
                                onKeyDown={(e) => { if (e.key === "Enter") unlockLeave(l); }}
                                style={{ width: 110, height: 32 }}
                                maxLength={12}
                              />
                              <Button size="sm" Icon={Unlock} loading={unlockingId === l.id}
                                disabled={unlockingId === l.id || !(codeInputs[l.id] || "").trim()} onClick={() => unlockLeave(l)}>
                                Unlock
                              </Button>
                            </div>
                            {unlockError[l.id] && <span style={{ fontSize: 12, color: "var(--destructive)" }}>{unlockError[l.id]}</span>}
                          </div>
                        ) : confirming ? (
                          <div style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
                            <span className="dc-muted" style={{ fontSize: 12.5 }}>
                              {confirming === "approve"
                                ? `Approve, return within ${DURATION_OPTIONS.find((o) => o.value === duration)?.label || `${duration} min`}?`
                                : "Revoke? The student is told to report back."}
                            </span>
                            <Button size="sm" disabled={busy} onClick={() => setConfirmAct(null)}>Cancel</Button>
                            <Button size="sm" variant={confirming === "approve" ? "primary" : "danger"} loading={busy} disabled={busy}
                              onClick={() => (confirming === "approve" ? approve(l) : revoke(l))}>
                              {confirming === "approve" ? "Approve" : "Revoke"}
                            </Button>
                          </div>
                        ) : (
                          <div style={{ display: "inline-flex", gap: 6, justifyContent: "flex-end", whiteSpace: "nowrap" }}>
                            {canAct(l) && (
                              <>
                                <Button size="sm" variant="primary" Icon={Check} disabled={busy} onClick={() => setConfirmAct({ id: l.id, kind: "approve" })}>Approve</Button>
                                <Button size="sm" Icon={X} disabled={busy} onClick={() => openReject(l)}>Reject</Button>
                              </>
                            )}
                            {canRevoke(l) && (
                              <Button size="sm" variant="ghost" Icon={RotateCcw} disabled={busy} onClick={() => setConfirmAct({ id: l.id, kind: "revoke" })}>Revoke</Button>
                            )}
                            <Button size="sm" variant="ghost" Icon={expandedId === l.id ? ChevronUp : History}
                              aria-expanded={expandedId === l.id}
                              aria-label={expandedId === l.id ? "Hide approval history" : "Show approval history"}
                              title={expandedId === l.id ? "Hide approval history" : "Approval history"}
                              onClick={() => setExpandedId(expandedId === l.id ? null : l.id)} />
                          </div>
                        )}
                      </td>
                    </tr>

                    {rejectModal?.id === l.id && (
                      <tr>
                        <td colSpan={6} style={{ background: "var(--hover)" }}>
                          <div style={{ display: "grid", gap: 10, padding: "4px 0" }}>
                            <label className="dc-field">
                              <span className="dc-field-label">Reason for rejecting {getStudentName(l.student_id)}'s request</span>
                              <textarea className="dc-input dc-textarea" rows={3} autoFocus placeholder="The student will see this reason"
                                value={rejectModal.reason} onChange={(e) => setRejectModal({ ...rejectModal, reason: e.target.value })} />
                            </label>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              <span className="dc-muted" style={{ fontSize: 12.5 }}>The student is notified. This can't be undone.</span>
                              <div style={{ display: "flex", gap: 6 }}>
                                <Button size="sm" onClick={() => setRejectModal(null)}>Cancel</Button>
                                <Button size="sm" variant="danger" Icon={X} loading={busy} disabled={busy} onClick={confirmReject}>Reject request</Button>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}

                    {expandedId === l.id && !l.locked && (
                      <tr>
                        <td colSpan={6} style={{ background: "var(--hover)" }}>
                          <ApprovalHistory leave={l} />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* ================= APPROVED RECORDS + PER-STUDENT ================= */}
      <div className={`dc-grid${isSubAdmin2 ? "" : " dc-grid-main"}`}>
        <Panel
          title="Approved leave records"
          desc={isSubAdmin2 ? undefined : `${approvedLeaves.length} record${approvedLeaves.length === 1 ? "" : "s"}`}
          delay={2}
          actions={
            <ExportButtons title="Approved Leave-Outs" subtitle={`${approvedLeaves.length} record(s)`} filename="approved-leaves"
              orientation="landscape" getData={approvedExportData} disabled={!approvedLeaves.length} />
          }
        >
          <div className="dc-table-wrap" data-no-export>
            <table className="dc-table" aria-label="Approved leave records">
              <thead>
                <tr><th>Student</th><th>Type</th><th>Approved</th><th>By</th><th>Gate code</th><th>Exit / return</th></tr>
              </thead>
              <tbody>
                {loading && [0, 1, 2].map((i) => (
                  <tr key={i}>{[130, 80, 110, 90, 60, 110].map((w, j) => <td key={j}><Skeleton w={w} /></td>)}</tr>
                ))}
                {!loading && approvedLeaves.length === 0 && <Empty cols={6} text="No approved leaves yet." />}
                {!loading && approvedLeaves.map((l) => (
                  <tr key={l.id}>
                    <td><StudentCell name={l.student_name || getStudentName(l.student_id)} sub={l.admissionNo || `ID ${l.student_id}`} /></td>
                    <td><Badge tone={LEAVE_TYPE_TONE(l.leave_type)}>{leaveTypeLabel(l.leave_type)}</Badge></td>
                    <td className="dc-num dc-muted" style={{ whiteSpace: "nowrap" }}>{l.approved_at ? new Date(l.approved_at).toLocaleString() : "—"}</td>
                    <td>{l.final_approver_name || l.granted_by_name || "—"}</td>
                    <td className="dc-num" style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontWeight: 500, letterSpacing: ".04em" }}>{l.gate_code || "—"}</td>
                    <td className="dc-num" style={{ whiteSpace: "nowrap" }}>
                      {l.exit_time ? new Date(l.exit_time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}
                      <span className="dc-muted"> → </span>
                      {l.reentry_time ? new Date(l.reentry_time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : <span className="dc-muted">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        {/* Per-student totals — never shown to Sub-Admin 2. */}
        {!isSubAdmin2 && (
          <Panel title="Leave by student" Icon={Users} delay={3}>
            <div className="dc-table-wrap">
              <table className="dc-table" aria-label="Leave by student">
                <thead>
                  <tr><th>Student</th><th style={{ textAlign: "right" }}>Total</th><th style={{ textAlign: "right" }}>Approved</th><th style={{ textAlign: "right" }}>Pending</th><th style={{ textAlign: "right" }}>Rejected</th></tr>
                </thead>
                <tbody>
                  {loading && [0, 1, 2].map((i) => (
                    <tr key={i}>{[120, 30, 30, 30, 30].map((w, j) => <td key={j}><Skeleton w={w} /></td>)}</tr>
                  ))}
                  {!loading && analytics.length === 0 && <Empty cols={5} text="No leave history yet." />}
                  {!loading && analytics.map((a) => (
                    <tr key={a.student_id}>
                      <td style={{ fontWeight: 500 }}>{getStudentName(a.student_id)}</td>
                      <td className="dc-num" style={{ textAlign: "right" }}>{a.totalLeaves}</td>
                      <td className="dc-num" style={{ textAlign: "right", color: "var(--success)" }}>{a.approvedLeaves}</td>
                      <td className="dc-num" style={{ textAlign: "right", color: a.pendingLeaves ? "var(--warning)" : undefined }}>{a.pendingLeaves}</td>
                      <td className="dc-num" style={{ textAlign: "right", color: a.deniedLeaves ? "var(--destructive)" : undefined }}>{a.deniedLeaves}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
      </div>
    </Screen>
  );
}

/* ================= APPROVAL HISTORY ================= */
function ApprovalHistory({ leave: l }) {
  const fmt = (d) => (d ? new Date(d).toLocaleString() : null);
  const rows = [];

  rows.push({ label: "Submitted", who: l.submitted_by_name || `Student ${l.student_id}`, when: fmt(l.createdAt) });

  if (l.subadmin2_approver_name) {
    rows.push({ label: "Approved (sub-admin 2)", who: l.subadmin2_approver_name, when: fmt(l.subadmin2_approved_at) });
  }
  if (l.final_approver_name) {
    rows.push({ label: "Final approval", who: l.final_approver_name, when: fmt(l.final_approved_at) });
  }
  if (l.rejected_by_name) {
    rows.push({ label: `Rejected${l.reject_stage ? ` (${STATUS_LABELS[l.reject_stage] || l.reject_stage})` : ""}`, who: l.rejected_by_name, when: fmt(l.rejected_at), bad: true });
  }
  if (l.granted_by_name) {
    rows.push({ label: "Admin granted", who: l.granted_by_name, when: fmt(l.granted_at) });
  }
  if (l.code_verified_by_name) {
    rows.push({ label: "Code verified (sub-admin 1)", who: l.code_verified_by_name, when: fmt(l.code_verified_at) });
  }

  return (
    <div style={{ padding: "4px 4px 8px" }}>
      {l.deny_reason && l.status === "rejected" && (
        <div className="dc-inline" data-tone="danger" style={{ marginBottom: 10, fontSize: 13 }}>Reason: {l.deny_reason}</div>
      )}
      <div className="dc-list">
        {rows.map((r, i) => (
          <div key={i} className="dc-list-row" style={{ padding: "9px 0" }}>
            <span style={{ width: 8, height: 8, borderRadius: 999, flexShrink: 0, background: r.bad ? "var(--destructive)" : "var(--border-strong)" }} />
            <div style={{ flex: 1, minWidth: 0, fontSize: 13, color: r.bad ? "var(--destructive)" : "var(--text)" }}>
              <span style={{ fontWeight: 500 }}>{r.label}</span>
              <span className="dc-muted"> · {r.who}</span>
            </div>
            <span className="dc-num dc-muted" style={{ fontSize: 12.5 }}>{r.when || "—"}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
