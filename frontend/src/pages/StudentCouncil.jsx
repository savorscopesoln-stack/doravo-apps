import React, { useEffect, useState, useCallback } from "react";
import API, { resolvePhotoUrl } from "../api";
import {
  Vote, Plus, Users, FileText, Flag, Layers, BarChart3, CheckCircle2,
  XCircle, Check, Search, UserRound, Trash2, Eye, Inbox,
  Clock, PlayCircle, StopCircle, Award, Landmark, Ban, RotateCcw, Save, Settings2, ShieldBan,
} from "lucide-react";
import {
  Screen, PageHeader, Panel, Button, Badge, Skeleton, EmptyState, MetricStrip,
  Toast, Tabs, PageOverlay, ProgressBar, ConfirmProvider, useConfirm, initials as toInitials,
} from "../components/dashboard/DashboardKit";
import { VotingSettingsTab, BlacklistTab, LiveCount } from "../components/voting/VotingAdmin";

const STAGES = [
  "DRAFT", "APPLICATIONS_OPEN", "APPLICATIONS_CLOSED",
  "CANDIDATES_FINALIZED", "VOTING_OPEN", "VOTING_CLOSED", "RESULTS",
];
const STAGE_LABELS = {
  DRAFT: "Draft", APPLICATIONS_OPEN: "Applications open", APPLICATIONS_CLOSED: "Applications closed",
  CANDIDATES_FINALIZED: "Candidates finalised", VOTING_OPEN: "Voting open",
  VOTING_CLOSED: "Voting closed", RESULTS: "Results published",
};

const TABS = [
  { key: "posts", label: "Posts", Icon: Layers },
  { key: "applications", label: "Applications", Icon: FileText },
  { key: "candidates", label: "Candidates", Icon: Users },
  { key: "parties", label: "Parties", Icon: Flag },
  { key: "voting", label: "Voting and results", Icon: BarChart3 },
  { key: "settings", label: "Live view and conditions", Icon: Settings2 },
  { key: "blacklist", label: "Blacklist", Icon: ShieldBan },
];

const errMsg = (err, fallback) => err?.response?.data?.message || fallback;

export default function StudentCouncil() {
  return (
    <ConfirmProvider>
      <StudentCouncilInner />
    </ConfirmProvider>
  );
}

function StudentCouncilInner() {
  const askConfirm = useConfirm();
  const [elections, setElections] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("posts");
  const [toast, setToast] = useState(null);
  const [showNewElection, setShowNewElection] = useState(false);
  const [busy, setBusy] = useState(false);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  };

  const loadElections = useCallback(async () => {
    try {
      const res = await API.get("/student-council/elections");
      setElections(res.data || []);
      if (!selectedId && res.data?.length) setSelectedId(res.data[0].id);
    } catch (err) {
      console.log(err);
    }
  }, [selectedId]);

  const loadDetail = useCallback(async (id) => {
    if (!id) return setDetail(null);
    try {
      const res = await API.get(`/student-council/elections/${id}`);
      setDetail(res.data);
    } catch (err) {
      console.log(err);
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await loadElections();
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const refreshAll = async () => {
    await Promise.all([loadElections(), loadDetail(selectedId)]);
  };

  const doTransition = async (action, confirmMsg, opts = {}) => {
    if (confirmMsg && !(await askConfirm(confirmMsg, opts))) return;
    setBusy(true);
    try {
      await API.post(`/student-council/elections/${selectedId}/${action}`);
      showToast(opts.done || "Election updated");
      await refreshAll();
    } catch (err) {
      showToast(errMsg(err, "Action failed"), "error");
    } finally {
      setBusy(false);
    }
  };

  const election = detail?.election;
  const stageIndex = election ? STAGES.indexOf(election.status) : -1;
  const ov = detail?.overview || {};

  /* The one action that moves the election to its next stage. */
  const nextAction = (() => {
    if (!election) return null;
    switch (election.status) {
      case "DRAFT":
        return { label: "Open applications", Icon: PlayCircle, run: () => doTransition("open-applications", null, { done: "Applications are open" }) };
      case "APPLICATIONS_OPEN":
        return { label: "Close applications", Icon: StopCircle, run: () => doTransition("close-applications", "Close applications for this election? Students will no longer be able to apply.", { confirmLabel: "Close applications", done: "Applications closed" }) };
      case "APPLICATIONS_CLOSED":
        return { label: "Finalise candidates", Icon: CheckCircle2, run: () => doTransition("finalize-candidates", "Finalise all approved candidates? This locks their party, running mate and manifesto.", { confirmLabel: "Finalise", done: "Candidates finalised" }) };
      case "CANDIDATES_FINALIZED":
        return ov.ballotsGenerated
          ? { label: "Open voting", Icon: PlayCircle, run: () => doTransition("open-voting", null, { done: "Voting is open" }) }
          : { label: "Generate ballots", Icon: Award, run: () => doTransition("generate-ballots", null, { done: "Ballots generated" }) };
      case "VOTING_OPEN":
        return { label: "Close voting", Icon: StopCircle, danger: true, run: () => doTransition("close-voting", "Close voting? Students will no longer be able to vote.", { confirmLabel: "Close voting", danger: true, done: "Voting closed" }) };
      case "VOTING_CLOSED":
        return { label: "Publish results", Icon: BarChart3, run: () => doTransition("publish-results", "Publish the results to students?", { confirmLabel: "Publish", done: "Results published" }) };
      default:
        return null;
    }
  })();

  return (
    <Screen>
      <style>{SC_CSS}</style>
      <Toast toast={toast} />

      <PageHeader
        title="Voting"
        Icon={Vote}
        desc="Run each election from posts and applications through to voting and results: who may vote, what students see live, and the blacklist."
        actions={elections.length > 0 && (
          <>
            <select
              className="dc-select"
              style={{ width: 340, maxWidth: "100%" }}
              value={selectedId || ""}
              onChange={(e) => { setSelectedId(Number(e.target.value)); setActiveTab("posts"); }}
              aria-label="Election"
            >
              {elections.map((e) => (
                <option key={e.id} value={e.id}>{e.title} · {STAGE_LABELS[e.status]}</option>
              ))}
            </select>
            <Button variant="primary" Icon={Plus} onClick={() => setShowNewElection(true)}>New election</Button>
          </>
        )}
      />

      {loading ? (
        <div style={{ display: "grid", gap: 12 }}>
          <Skeleton h={96} />
          <Skeleton h={110} />
          <Skeleton h={240} />
        </div>
      ) : elections.length === 0 ? (
        <Panel>
          <EmptyState Icon={Vote} title="No elections yet" hint="Create an election, add the posts students can run for, then open applications.">
            <Button variant="primary" Icon={Plus} onClick={() => setShowNewElection(true)}>Create election</Button>
          </EmptyState>
        </Panel>
      ) : !election ? (
        <Skeleton h={240} />
      ) : (
        <>
          <Panel
            title={election.title}
            desc={election.description || `Stage ${stageIndex + 1} of ${STAGES.length}: ${STAGE_LABELS[election.status]}`}
            actions={nextAction && (
              <Button
                variant={nextAction.danger ? "danger" : "primary"}
                Icon={nextAction.Icon}
                loading={busy}
                disabled={busy}
                onClick={nextAction.run}
              >
                {nextAction.label}
              </Button>
            )}
            delay={0}
            style={{ marginBottom: 20 }}
          >
            <ol className="sc-steps" aria-label="Election stages">
              {STAGES.map((s, i) => {
                const state = i < stageIndex ? "done" : i === stageIndex ? "current" : "todo";
                return (
                  <li key={s} className="sc-step" data-state={state} aria-current={state === "current" ? "step" : undefined}>
                    <span className="sc-step-dot">{state === "done" ? <Check size={12} strokeWidth={3} /> : i + 1}</span>
                    <span className="sc-step-label">{STAGE_LABELS[s]}</span>
                  </li>
                );
              })}
            </ol>
          </Panel>

          <MetricStrip
            delay={1}
            items={[
              { label: "Applications", value: ov.totalApplications ?? 0, Icon: FileText, foot: "Submitted by students" },
              { label: "Candidates", value: ov.candidateCount ?? 0, Icon: Users, foot: "Approved to run" },
              { label: "Registered voters", value: ov.registeredVoters ?? 0, Icon: UserRound, foot: "Eligible students" },
              { label: "Votes submitted", value: ov.votesSubmitted ?? 0, Icon: CheckCircle2, foot: `${ov.votingPercentage ?? 0}% turnout` },
            ]}
          />

          <Panel delay={2} bodyStyle={{ paddingTop: 0 }}>
            <Tabs
              value={activeTab}
              onChange={setActiveTab}
              tabs={TABS.map((t) => ({
                ...t,
                count: t.key === "posts" ? detail.posts?.length
                  : t.key === "parties" ? detail.parties?.length
                  : t.key === "applications" ? ov.totalApplications
                  : t.key === "candidates" ? ov.candidateCount
                  : undefined,
              }))}
            />
            <div className="sc-tab-body">
              {activeTab === "posts" && (
                <PostsTab electionId={election.id} election={election} posts={detail.posts || []} onChange={refreshAll} showToast={showToast} />
              )}
              {activeTab === "applications" && (
                <ApplicationsTab electionId={election.id} election={election} posts={detail.posts || []} onChange={refreshAll} showToast={showToast} />
              )}
              {activeTab === "candidates" && (
                <CandidatesTab electionId={election.id} election={election} parties={detail.parties || []} onChange={refreshAll} showToast={showToast} />
              )}
              {activeTab === "parties" && (
                <PartiesTab electionId={election.id} election={election} parties={detail.parties || []} onChange={refreshAll} showToast={showToast} />
              )}
              {activeTab === "voting" && (
                <VotingResultsTab electionId={election.id} election={election} />
              )}
              {activeTab === "settings" && (
                <VotingSettingsTab election={election} settings={detail.voting_settings} onSaved={refreshAll} showToast={showToast} />
              )}
              {activeTab === "blacklist" && (
                <BlacklistTab election={election} elections={elections} showToast={showToast} askConfirm={askConfirm} />
              )}
            </div>
          </Panel>
        </>
      )}

      {showNewElection && (
        <NewElectionPage
          onClose={() => setShowNewElection(false)}
          onCreated={async (id) => {
            setShowNewElection(false);
            await loadElections();
            setSelectedId(id);
          }}
          showToast={showToast}
        />
      )}
    </Screen>
  );
}

/* ═══════════════════════ SHARED BITS ═══════════════════════ */

const STATUS_TONES = { pending: "warning", approved: "success", active: "success", rejected: "danger", suspended: "danger" };

function StatusBadge({ status }) {
  const label = status ? status.charAt(0).toUpperCase() + status.slice(1) : "Unknown";
  return <Badge tone={STATUS_TONES[status]}>{label}</Badge>;
}

function Avatar({ photoUrl, name, size = 40 }) {
  const url = resolvePhotoUrl(photoUrl);
  if (url) {
    return <img src={url} alt="" className="sc-avatar" style={{ width: size, height: size }} />;
  }
  return (
    <span className="sc-avatar sc-avatar-fallback" style={{ width: size, height: size, fontSize: Math.max(10, size / 2.8) }} aria-hidden="true">
      {toInitials(name || "?")}
    </span>
  );
}

function Field({ label, hint, children }) {
  return (
    <label className="dc-field">
      <span className="dc-field-label">{label}</span>
      {children}
      {hint && <span className="dc-field-hint">{hint}</span>}
    </label>
  );
}

function SectionHead({ children, actions }) {
  return (
    <div className="sc-section-head">
      <div className="dc-muted" style={{ fontSize: 13 }}>{children}</div>
      {actions}
    </div>
  );
}

/* ═══════════════════════ NEW ELECTION ═══════════════════════ */

function NewElectionPage({ onClose, onCreated, showToast }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e?.preventDefault();
    if (!title.trim()) return showToast("Enter a title for the election", "error");
    setSaving(true);
    try {
      const res = await API.post("/student-council/elections", { title, description });
      showToast("Election created");
      onCreated(res.data.id);
    } catch (err) {
      showToast(errMsg(err, "Could not create the election"), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageOverlay title="New election" Icon={Vote} desc="The election starts as a draft. Add posts before opening applications." onClose={onClose} backLabel="Cancel">
      <form onSubmit={submit} className="sc-form">
        <Field label="Title">
          <input className="dc-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Student council elections 2026" autoFocus />
        </Field>
        <Field label="Description" hint="Optional. Shown to students on the elections page.">
          <textarea className="dc-input dc-textarea" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="sc-form-actions">
          <Button type="submit" variant="primary" Icon={Plus} loading={saving} disabled={saving}>Create election</Button>
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </PageOverlay>
  );
}

/* ═══════════════════════ POSTS TAB ═══════════════════════ */

function PostsTab({ electionId, election, posts, onChange, showToast }) {
  const askConfirm = useConfirm();
  const [showForm, setShowForm] = useState(false);
  const canEdit = ["DRAFT", "APPLICATIONS_OPEN"].includes(election.status);

  const remove = async (post) => {
    if (!(await askConfirm(`Delete the post "${post.title}"?`, { confirmLabel: "Delete", danger: true }))) return;
    try {
      await API.delete(`/student-council/posts/${post.id}`);
      showToast("Post deleted");
      onChange();
    } catch (err) {
      showToast(errMsg(err, "Could not delete the post"), "error");
    }
  };

  return (
    <div>
      <SectionHead actions={canEdit && <Button size="sm" variant="primary" Icon={Plus} onClick={() => setShowForm(true)}>Add post</Button>}>
        {posts.length} post{posts.length !== 1 ? "s" : ""}. A post is either college-wide or limited to one class.
        {!canEdit && " Posts are locked once applications close."}
      </SectionHead>

      {posts.length === 0 ? (
        <EmptyState Icon={Layers} title="No posts yet" hint={canEdit ? "Add the positions students can apply for, such as chairperson or class representative." : undefined} />
      ) : (
        <div className="sc-cards">
          {posts.map((p) => (
            <div key={p.id} className="sc-card">
              <div className="sc-card-top">
                <div className="sc-card-title">{p.title}</div>
                {canEdit && (
                  <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => remove(p)} title="Delete post" aria-label={`Delete ${p.title}`} />
                )}
              </div>
              {p.description && <div className="sc-card-text">{p.description}</div>}
              <div style={{ marginTop: 10 }}>
                {p.scope === "CLASS_BASED"
                  ? <Badge tone="info">Class {p.studentClass}</Badge>
                  : <Badge tone="primary">College-wide</Badge>}
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <PostFormPage electionId={electionId} onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); onChange(); }} showToast={showToast} />
      )}
    </div>
  );
}

function PostFormPage({ electionId, onClose, onSaved, showToast }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [scope, setScope] = useState("COLLEGE_WIDE");
  const [studentClass, setStudentClass] = useState("");
  const [classOptions, setClassOptions] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    API.get("/student-classes").then((res) => setClassOptions((res.data || []).map((r) => r.studentClass).filter(Boolean))).catch(() => {});
  }, []);

  const submit = async (e) => {
    e?.preventDefault();
    if (!title.trim()) return showToast("Enter a title for the post", "error");
    if (scope === "CLASS_BASED" && !studentClass) return showToast("Choose the class this post belongs to", "error");
    setSaving(true);
    try {
      await API.post(`/student-council/elections/${electionId}/posts`, { title, description, scope, studentClass });
      showToast("Post added");
      onSaved();
    } catch (err) {
      showToast(errMsg(err, "Could not add the post"), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageOverlay title="Add post" Icon={Layers} desc="A position students can apply for in this election." onClose={onClose} backLabel="Cancel">
      <form onSubmit={submit} className="sc-form">
        <div className="dc-form-2">
          <Field label="Title">
            <input className="dc-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Chairperson" autoFocus />
          </Field>
          <Field label="Description" hint="Optional">
            <input className="dc-input" value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        </div>
        <div className="dc-field">
          <span className="dc-field-label">Who votes for this post</span>
          <div className="sc-seg" role="radiogroup" aria-label="Scope">
            <button type="button" role="radio" aria-checked={scope === "COLLEGE_WIDE"} onClick={() => setScope("COLLEGE_WIDE")}>
              <b>College-wide</b><span>Every student votes</span>
            </button>
            <button type="button" role="radio" aria-checked={scope === "CLASS_BASED"} onClick={() => setScope("CLASS_BASED")}>
              <b>Class-based</b><span>Only one class votes</span>
            </button>
          </div>
        </div>
        {scope === "CLASS_BASED" && (
          <Field label="Class">
            <input className="dc-input" list="sc-class-options" value={studentClass} onChange={(e) => setStudentClass(e.target.value)} placeholder="e.g. BIO/Y2/A" />
            <datalist id="sc-class-options">
              {classOptions.map((c) => <option key={c} value={c} />)}
            </datalist>
          </Field>
        )}
        <div className="sc-form-actions">
          <Button type="submit" variant="primary" Icon={Plus} loading={saving} disabled={saving}>Add post</Button>
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </PageOverlay>
  );
}

/* ═══════════════════════ APPLICATIONS TAB ═══════════════════════ */

function ApplicationsTab({ electionId, election, posts, onChange, showToast }) {
  const askConfirm = useConfirm();
  const [applications, setApplications] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [selected, setSelected] = useState(null);
  const [reasonFor, setReasonFor] = useState(null); // { kind: "reject" | "suspend", application }
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      const res = await API.get(`/student-council/elections/${electionId}/applications`, { params });
      setApplications(res.data || []);
    } catch (err) {
      console.log(err);
    } finally {
      setLoading(false);
    }
  }, [electionId, statusFilter]);

  useEffect(() => { load(); }, [load]);

  const afterChange = () => { load(); onChange(); };

  const approve = async (id) => {
    try {
      await API.put(`/student-council/applications/${id}/approve`);
      showToast("Application approved");
      afterChange();
    } catch (err) {
      showToast(errMsg(err, "Could not approve the application"), "error");
    }
  };

  /* Reject and suspend collect an optional reason on their own page. */
  const reject = (id) => setReasonFor({ kind: "reject", application: applications.find((a) => a.id === id) || { id } });
  const suspend = (id) => setReasonFor({ kind: "suspend", application: applications.find((a) => a.id === id) || { id } });

  const submitReason = async (reason) => {
    const { kind, application } = reasonFor;
    try {
      await API.put(`/student-council/applications/${application.id}/${kind}`, { reason });
      showToast(kind === "reject" ? "Application rejected" : "Application suspended");
      setReasonFor(null);
      afterChange();
    } catch (err) {
      showToast(errMsg(err, kind === "reject" ? "Could not reject the application" : "Could not suspend the application"), "error");
    }
  };

  const reactivate = async (id) => {
    try {
      await API.put(`/student-council/applications/${id}/reactivate`);
      showToast("Application reactivated");
      afterChange();
    } catch (err) {
      showToast(errMsg(err, "Could not reactivate the application"), "error");
    }
  };

  const remove = async (id) => {
    if (!(await askConfirm("Permanently delete this application? This cannot be undone.", { confirmLabel: "Delete", danger: true }))) return;
    try {
      await API.delete(`/student-council/applications/${id}`);
      showToast("Application deleted");
      afterChange();
    } catch (err) {
      showToast(errMsg(err, "Could not delete the application"), "error");
    }
  };

  if (reasonFor) {
    return <ReasonPage {...reasonFor} onCancel={() => setReasonFor(null)} onSubmit={submitReason} />;
  }

  return (
    <div>
      <SectionHead
        actions={
          <select className="dc-select" style={{ width: 180 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="suspended">Suspended</option>
            <option value="rejected">Rejected</option>
          </select>
        }
      >
        {loading ? "Loading…" : `${applications.length} application${applications.length !== 1 ? "s" : ""}${statusFilter ? ` · ${statusFilter}` : ""}. Approved applicants become candidates.`}
      </SectionHead>

      {loading ? (
        <div style={{ display: "grid", gap: 8 }}>
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} h={44} />)}
        </div>
      ) : applications.length === 0 ? (
        <EmptyState Icon={Inbox} title="No applications" hint={statusFilter ? "No applications have this status." : election.status === "DRAFT" ? "Open applications to let students apply." : undefined} />
      ) : (
        <div className="dc-table-wrap">
          <table className="dc-table" aria-label="Applications">
            <thead>
              <tr>
                <th>Applicant</th>
                <th>Admission no.</th>
                <th>Class</th>
                <th>Post</th>
                <th>Status</th>
                <th>Applied</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {applications.map((a) => (
                <tr key={a.id}>
                  <td>
                    <button type="button" className="sc-person" onClick={() => setSelected(a)}>
                      <Avatar photoUrl={a.photoUrl} name={a.name} size={30} />
                      <span>{a.name}</span>
                    </button>
                  </td>
                  <td className="dc-num">{a.admissionNo}</td>
                  <td>{a.studentClass}</td>
                  <td>{a.postTitle}</td>
                  <td><StatusBadge status={a.status} /></td>
                  <td className="dc-num">{a.appliedAt ? new Date(a.appliedAt).toLocaleDateString() : "—"}</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    <div className="sc-row-actions">
                      {a.status === "pending" && (
                        <>
                          <Button size="sm" variant="primary" Icon={Check} onClick={() => approve(a.id)}>Approve</Button>
                          <Button size="sm" Icon={XCircle} onClick={() => reject(a.id)}>Reject</Button>
                        </>
                      )}
                      {a.status === "suspended" && (
                        <Button size="sm" Icon={RotateCcw} onClick={() => reactivate(a.id)}>Reactivate</Button>
                      )}
                      <Button size="sm" variant="ghost" Icon={Eye} onClick={() => setSelected(a)} title="View details" aria-label={`View ${a.name}`} />
                      {(a.status === "pending" || a.status === "approved") && (
                        <Button size="sm" variant="ghost" Icon={Ban} onClick={() => suspend(a.id)} title="Suspend" aria-label={`Suspend ${a.name}`} />
                      )}
                      {a.status !== "approved" && (
                        <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => remove(a.id)} title="Delete" aria-label={`Delete ${a.name}`} />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <ApplicantDetailPage
          application={selected}
          onClose={() => setSelected(null)}
          onApprove={approve}
          onReject={reject}
          onSuspend={suspend}
          onReactivate={reactivate}
          onDelete={remove}
          showToast={showToast}
          onChange={afterChange}
        />
      )}
    </div>
  );
}

function ReasonPage({ kind, application, onCancel, onSubmit }) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const isReject = kind === "reject";

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    await onSubmit(reason.trim());
    setSaving(false);
  };

  return (
    <PageOverlay
      title={isReject ? "Reject application" : "Suspend applicant"}
      Icon={isReject ? XCircle : Ban}
      desc={application?.name ? `${application.name}${application.postTitle ? ` · ${application.postTitle}` : ""}` : undefined}
      onClose={onCancel}
      backLabel="Cancel"
    >
      <form onSubmit={submit} className="sc-form">
        {!isReject && (
          <div className="dc-inline" data-tone="warning">
            The applicant is removed from the candidate list until you reactivate them.
          </div>
        )}
        <Field label="Reason" hint="Optional. The student can see this.">
          <textarea className="dc-input dc-textarea" rows={4} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </Field>
        <div className="sc-form-actions">
          <Button type="submit" variant="danger" Icon={isReject ? XCircle : Ban} loading={saving} disabled={saving}>
            {isReject ? "Reject application" : "Suspend applicant"}
          </Button>
          <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </PageOverlay>
  );
}

function ApplicantDetailPage({ application, onClose, onApprove, onReject, onSuspend, onReactivate, onDelete, showToast, onChange }) {
  const [manifesto, setManifesto] = useState(application.manifesto || "");
  const [saving, setSaving] = useState(false);

  const saveManifesto = async () => {
    setSaving(true);
    try {
      await API.put(`/student-council/applications/${application.id}/manifesto`, { manifesto });
      showToast("Manifesto saved");
      onChange();
    } catch (err) {
      showToast(errMsg(err, "Could not save the manifesto"), "error");
    } finally {
      setSaving(false);
    }
  };

  const run = (fn) => () => { fn(application.id); onClose(); };
  const s = application.status;

  return (
    <PageOverlay
      title={application.name}
      Icon={UserRound}
      desc={`Applying for ${application.postTitle || "—"}`}
      onClose={onClose}
      actions={
        <>
          {s === "pending" && <Button variant="primary" Icon={Check} onClick={run(onApprove)}>Approve</Button>}
          {s === "pending" && <Button Icon={XCircle} onClick={run(onReject)}>Reject</Button>}
          {s === "suspended" && <Button Icon={RotateCcw} onClick={run(onReactivate)}>Reactivate</Button>}
          {(s === "pending" || s === "approved") && <Button Icon={Ban} onClick={run(onSuspend)}>Suspend</Button>}
          {s !== "approved" && <Button variant="danger" Icon={Trash2} onClick={run(onDelete)}>Delete</Button>}
        </>
      }
    >
      <div className="sc-detail">
        <aside className="sc-detail-side">
          <Avatar photoUrl={application.photoUrl} name={application.name} size={72} />
          <div>
            <div className="sc-card-title" style={{ fontSize: 16 }}>{application.name}</div>
            <div style={{ marginTop: 6 }}><StatusBadge status={s} /></div>
          </div>
          <dl className="sc-dl">
            <dt>Admission no.</dt><dd className="dc-num">{application.admissionNo || "—"}</dd>
            <dt>Class</dt><dd>{application.studentClass || "—"}</dd>
            <dt>Year</dt><dd>{application.yearOfStudy || "—"}</dd>
            <dt>Gender</dt><dd>{application.gender || "—"}</dd>
            {application.Phone && (<><dt>Phone</dt><dd className="dc-num">{application.Phone}</dd></>)}
            <dt>Post</dt><dd>{application.postTitle || "—"}</dd>
          </dl>
        </aside>

        <div className="sc-detail-main">
          {application.rejectionReason && (
            <div className="dc-inline" data-tone="danger">Reason given: {application.rejectionReason}</div>
          )}
          {s === "approved" && (
            <div className="dc-inline" data-tone="info">
              This applicant is now a candidate. Assign their party and running mate from the Candidates tab.
            </div>
          )}
          <Field label="Manifesto">
            <textarea className="dc-input dc-textarea" rows={10} value={manifesto} onChange={(e) => setManifesto(e.target.value)} />
          </Field>
          <div>
            <Button Icon={Save} loading={saving} disabled={saving || manifesto === (application.manifesto || "")} onClick={saveManifesto}>Save manifesto</Button>
          </div>
        </div>
      </div>
    </PageOverlay>
  );
}

/* ═══════════════════════ CANDIDATES TAB ═══════════════════════ */

function CandidatesTab({ electionId, election, parties, onChange, showToast }) {
  const askConfirm = useConfirm();
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [runningMateFor, setRunningMateFor] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get(`/student-council/elections/${electionId}/candidates`);
      setCandidates(res.data || []);
    } catch (err) {
      console.log(err);
    } finally {
      setLoading(false);
    }
  }, [electionId]);

  useEffect(() => { load(); }, [load]);

  const act = async (request, okMsg, failMsg, alsoParent = true) => {
    try {
      await request();
      showToast(okMsg);
      load();
      if (alsoParent) onChange();
    } catch (err) {
      showToast(errMsg(err, failMsg), "error");
    }
  };

  const assignParty = (candidateId, partyId) =>
    act(() => API.put(`/student-council/candidates/${candidateId}/party`, { partyId: partyId || null }), "Party updated", "Could not assign the party", false);

  const removeRunningMate = (candidateId) =>
    act(() => API.delete(`/student-council/candidates/${candidateId}/running-mate`), "Running mate removed", "Could not remove the running mate", false);

  const suspendCandidate = async (candidateId) => {
    if (!(await askConfirm("Suspend this candidate? They are left off ballots until reactivated.", { confirmLabel: "Suspend", danger: true }))) return;
    act(() => API.put(`/student-council/candidates/${candidateId}/suspend`), "Candidate suspended", "Could not suspend the candidate");
  };

  const reactivateCandidate = (candidateId) =>
    act(() => API.put(`/student-council/candidates/${candidateId}/reactivate`), "Candidate reactivated", "Could not reactivate the candidate");

  const unfinalizeCandidate = async (candidateId) => {
    if (!(await askConfirm("Unlock this candidate so their party and running mate can be changed?", { confirmLabel: "Unlock" }))) return;
    act(() => API.put(`/student-council/candidates/${candidateId}/unfinalize`), "Candidate unlocked", "Could not unlock the candidate");
  };

  const removeCandidate = async (candidateId) => {
    if (!(await askConfirm("Remove this candidate? Their application will be marked as rejected.", { confirmLabel: "Remove", danger: true }))) return;
    act(() => API.delete(`/student-council/candidates/${candidateId}`), "Candidate removed", "Could not remove the candidate");
  };

  // group by post
  const byPost = {};
  for (const c of candidates) {
    if (!byPost[c.postTitle]) byPost[c.postTitle] = [];
    byPost[c.postTitle].push(c);
  }

  if (runningMateFor) {
    return (
      <RunningMatePage
        candidate={runningMateFor}
        onClose={() => setRunningMateFor(null)}
        onAssigned={() => { setRunningMateFor(null); load(); }}
        showToast={showToast}
      />
    );
  }

  if (loading) {
    return (
      <div className="sc-cards">
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} h={190} />)}
      </div>
    );
  }

  if (Object.keys(byPost).length === 0) {
    return <EmptyState Icon={Users} title="No candidates yet" hint="Approve applications to add candidates." />;
  }

  return (
    <div style={{ display: "grid", gap: 24 }}>
      {Object.entries(byPost).map(([postTitle, list]) => (
        <section key={postTitle}>
          <h4 className="sc-group-title">
            <Landmark size={15} />{postTitle}
            <span className="dc-muted" style={{ fontWeight: 500 }}>· {list.length} candidate{list.length !== 1 ? "s" : ""}</span>
          </h4>
          <div className="sc-cards">
            {list.map((c) => (
              <div key={c.id} className="sc-card">
                <div className="sc-card-top" style={{ alignItems: "center" }}>
                  <Avatar photoUrl={c.photoUrl} name={c.name} size={44} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="sc-card-title sc-ellipsis">{c.name}</div>
                    <div className="dc-muted" style={{ fontSize: 12.5 }}>{c.admissionNo} · {c.studentClass}</div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
                    {c.status === "suspended" && <StatusBadge status="suspended" />}
                    {c.isFinalized && <Badge tone="success">Finalised</Badge>}
                  </div>
                </div>

                <div className="sc-card-fields">
                  <Field label="Party">
                    <select
                      className="dc-select"
                      value={c.partyId || ""}
                      disabled={c.isFinalized}
                      onChange={(e) => assignParty(c.id, e.target.value ? Number(e.target.value) : null)}
                    >
                      <option value="">Independent</option>
                      {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </Field>

                  <div className="dc-field">
                    <span className="dc-field-label">Running mate</span>
                    {c.runningMateStudentId ? (
                      <div className="sc-mate">
                        <Avatar photoUrl={c.runningMatePhotoUrl} name={c.runningMateName} size={28} />
                        <span className="sc-ellipsis" style={{ flex: 1 }}>{c.runningMateName}</span>
                        {!c.isFinalized && (
                          <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => removeRunningMate(c.id)} title="Remove running mate" aria-label="Remove running mate" />
                        )}
                      </div>
                    ) : c.isFinalized ? (
                      <span className="dc-muted" style={{ fontSize: 13 }}>None</span>
                    ) : (
                      <div><Button size="sm" Icon={Plus} onClick={() => setRunningMateFor(c)}>Assign running mate</Button></div>
                    )}
                  </div>
                </div>

                <div className="sc-card-foot">
                  {c.status === "active"
                    ? <Button size="sm" variant="ghost" Icon={Ban} onClick={() => suspendCandidate(c.id)}>Suspend</Button>
                    : <Button size="sm" variant="ghost" Icon={RotateCcw} onClick={() => reactivateCandidate(c.id)}>Reactivate</Button>}
                  {c.isFinalized
                    ? <Button size="sm" variant="ghost" Icon={XCircle} onClick={() => unfinalizeCandidate(c.id)}>Unlock</Button>
                    : <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => removeCandidate(c.id)}>Remove</Button>}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function RunningMatePage({ candidate, onClose, onAssigned, showToast }) {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [roleLabel, setRoleLabel] = useState("");
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const t = setTimeout(async () => {
      if (!search.trim()) return setResults([]);
      setSearching(true);
      try {
        const res = await API.get("/students", { params: { search, status: "active" } });
        setResults((res.data || []).filter((s) => s.id !== candidate.studentId));
      } catch (err) {
        console.log(err);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [search, candidate.studentId]);

  const assign = async (studentId) => {
    try {
      await API.put(`/student-council/candidates/${candidate.id}/running-mate`, { studentId, roleLabel });
      showToast("Running mate assigned");
      onAssigned();
    } catch (err) {
      showToast(errMsg(err, "Could not assign the running mate"), "error");
    }
  };

  return (
    <PageOverlay title="Assign running mate" Icon={Users} desc={`For ${candidate.name} · ${candidate.postTitle || ""}`} onClose={onClose} backLabel="Cancel">
      <div className="sc-form">
        <div className="dc-form-2">
          <Field label="Role" hint="Optional">
            <input className="dc-input" value={roleLabel} onChange={(e) => setRoleLabel(e.target.value)} placeholder="e.g. Deputy chairperson" />
          </Field>
          <div className="dc-field">
            <span className="dc-field-label">Find a student</span>
            <div className="dc-input-wrap" style={{ flex: "none" }}>
              <Search size={15} />
              <input className="dc-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or admission number" aria-label="Search students" autoFocus />
            </div>
          </div>
        </div>

        {searching ? (
          <div style={{ display: "grid", gap: 8 }}>
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} h={44} />)}
          </div>
        ) : !search.trim() ? (
          <div className="dc-muted" style={{ fontSize: 13 }}>Start typing to search active students. Select a student to assign them.</div>
        ) : results.length === 0 ? (
          <EmptyState Icon={Search} title="No students found" hint="Check the spelling or try the admission number." />
        ) : (
          <div className="dc-list">
            {results.map((s) => (
              <div key={s.id} className="dc-list-row">
                <Avatar photoUrl={s.photoUrl} name={s.name} size={32} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="dc-list-title">{s.name}</div>
                  <div className="dc-list-sub">{s.admissionNo} · {s.studentClass}</div>
                </div>
                <Button size="sm" Icon={Plus} onClick={() => assign(s.id)}>Assign</Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </PageOverlay>
  );
}

/* ═══════════════════════ PARTIES TAB ═══════════════════════ */

function PartiesTab({ electionId, election, parties, onChange, showToast }) {
  const askConfirm = useConfirm();
  const [showForm, setShowForm] = useState(false);

  const remove = async (party) => {
    if (!(await askConfirm(`Delete the party "${party.name}"? Its candidates will run as independents.`, { confirmLabel: "Delete", danger: true }))) return;
    try {
      await API.delete(`/student-council/parties/${party.id}`);
      showToast("Party deleted");
      onChange();
    } catch (err) {
      showToast(errMsg(err, "Could not delete the party"), "error");
    }
  };

  return (
    <div>
      <SectionHead actions={<Button size="sm" variant="primary" Icon={Plus} onClick={() => setShowForm(true)}>Add party</Button>}>
        {parties.length} part{parties.length === 1 ? "y" : "ies"}. Candidates without a party run as independents.
      </SectionHead>

      {parties.length === 0 ? (
        <EmptyState Icon={Flag} title="No parties yet" hint="Parties are optional." />
      ) : (
        <div className="sc-cards">
          {parties.map((p) => (
            <div key={p.id} className="sc-card">
              <div className="sc-card-top" style={{ alignItems: "center" }}>
                <span className="sc-swatch" style={{ background: p.colorHex || "var(--primary)" }} aria-hidden="true" />
                <div className="sc-card-title" style={{ flex: 1 }}>{p.name}</div>
                <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => remove(p)} title="Delete party" aria-label={`Delete ${p.name}`} />
              </div>
              {p.slogan && <div className="sc-card-text">{p.slogan}</div>}
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <PartyFormPage electionId={electionId} onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); onChange(); }} showToast={showToast} />
      )}
    </div>
  );
}

function PartyFormPage({ electionId, onClose, onSaved, showToast }) {
  const [name, setName] = useState("");
  const [slogan, setSlogan] = useState("");
  const [colorHex, setColorHex] = useState("#8B1E2D");
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e?.preventDefault();
    if (!name.trim()) return showToast("Enter a name for the party", "error");
    setSaving(true);
    try {
      await API.post(`/student-council/elections/${electionId}/parties`, { name, slogan, colorHex });
      showToast("Party added");
      onSaved();
    } catch (err) {
      showToast(errMsg(err, "Could not add the party"), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageOverlay title="Add party" Icon={Flag} desc="Parties appear next to candidate names on the ballot." onClose={onClose} backLabel="Cancel">
      <form onSubmit={submit} className="sc-form">
        <div className="dc-form-2">
          <Field label="Name">
            <input className="dc-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Unity Party" autoFocus />
          </Field>
          <Field label="Slogan" hint="Optional">
            <input className="dc-input" value={slogan} onChange={(e) => setSlogan(e.target.value)} />
          </Field>
        </div>
        <Field label="Colour">
          <div className="sc-color">
            <input type="color" value={colorHex} onChange={(e) => setColorHex(e.target.value)} aria-label="Party colour" />
            <span className="dc-num dc-muted">{colorHex.toUpperCase()}</span>
          </div>
        </Field>
        <div className="sc-form-actions">
          <Button type="submit" variant="primary" Icon={Plus} loading={saving} disabled={saving}>Add party</Button>
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </PageOverlay>
  );
}

/* ═══════════════════════ VOTING & RESULTS TAB ═══════════════════════ */

function VotingResultsTab({ electionId, election }) {
  const [progress, setProgress] = useState(null);
  const [results, setResults] = useState(null);
  const live = election.status === "VOTING_OPEN";
  const closed = ["VOTING_CLOSED", "RESULTS"].includes(election.status);

  useEffect(() => {
    let interval;
    const loadProgress = () => API.get(`/student-council/elections/${electionId}/progress`).then((r) => setProgress(r.data)).catch(() => {});
    loadProgress();
    if (live) interval = setInterval(loadProgress, 5000);
    return () => interval && clearInterval(interval);
  }, [electionId, live]);

  useEffect(() => {
    if (closed) {
      API.get(`/student-council/elections/${electionId}/results`).then((r) => setResults(r.data)).catch(() => {});
    }
  }, [electionId, closed]);

  return (
    <div style={{ display: "grid", gap: 20 }}>
      {progress && (
        <div className="sc-turnout">
          <div className="sc-turnout-head">
            <div>
              <div className="sc-card-title">Turnout {live && <Badge tone="success" style={{ marginLeft: 6 }}>Live</Badge>}</div>
              <div className="dc-muted" style={{ fontSize: 13, marginTop: 2 }}>
                {progress.votesSubmitted} of {progress.registeredVoters} registered voters · {progress.remainingVoters} yet to vote
              </div>
            </div>
            <div className="sc-turnout-pct dc-num">{progress.votingPercentage}%</div>
          </div>
          <ProgressBar value={progress.votingPercentage} max={100} height={8} />
        </div>
      )}

      {["VOTING_OPEN", "VOTING_CLOSED"].includes(election.status) && <LiveCount electionId={electionId} live={live} />}

      {!results && !closed && (
        <div className="dc-inline" data-tone="info">
          <Clock size={14} /> Final results are listed here once voting has closed. The live count above is visible to officers only.
        </div>
      )}

      {results && (
        <div className="sc-results">
          {results.posts.map(({ post, results: postResults }) => {
            const total = postResults.reduce((sum, x) => sum + x.votes, 0) || 1;
            return (
              <section key={post.id} className="sc-card">
                <h4 className="sc-group-title" style={{ marginBottom: 6 }}><Landmark size={15} />{post.title}</h4>
                <div className="dc-list">
                  {postResults.map((r, i) => {
                    const pct = Math.round((r.votes / total) * 100);
                    const winner = i === 0 && r.votes > 0;
                    return (
                      <div key={r.candidate?.studentId || i} className="dc-list-row" style={{ alignItems: "center" }}>
                        <Avatar photoUrl={r.candidate?.photoUrl} name={r.candidate?.name} size={32} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="sc-result-line">
                            <span className="dc-list-title sc-ellipsis">
                              {r.candidate?.name || "Unknown"}
                              {winner && <Badge tone="success" style={{ marginLeft: 8 }}>Leading</Badge>}
                            </span>
                            <span className="dc-num dc-muted">{r.votes} vote{r.votes !== 1 ? "s" : ""} · {pct}%</span>
                          </div>
                          <ProgressBar value={pct} max={100} tone={winner ? undefined : "muted"} />
                        </div>
                      </div>
                    );
                  })}
                  {postResults.length === 0 && <div className="dc-muted" style={{ fontSize: 13 }}>No votes recorded for this post.</div>}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════ STYLES ═══════════════════════ */

const SC_CSS = `
.sc-steps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 0; }
.sc-step { position: relative; display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; padding: 0 4px; }
.sc-step::before { content: ""; position: absolute; top: 12px; left: -50%; right: 50%; height: 1px; background: var(--border-strong, var(--border)); z-index: 0; }
.sc-step:first-child::before { display: none; }
.sc-step[data-state='done']::before, .sc-step[data-state='current']::before { background: var(--primary); }
.sc-step-dot { position: relative; z-index: 1; width: 25px; height: 25px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 600;
  background: var(--card); color: var(--text-muted); border: 1px solid var(--border-strong, var(--border)); }
.sc-step[data-state='done'] .sc-step-dot { background: var(--primary); border-color: var(--primary); color: #fff; }
.sc-step[data-state='current'] .sc-step-dot { background: var(--primary-tint); border-color: var(--primary); color: var(--primary); }
.sc-step-label { font-size: 12.5px; color: var(--text-muted); line-height: 1.3; }
.sc-step[data-state='current'] .sc-step-label { color: var(--text); font-weight: 600; }
.sc-step[data-state='done'] .sc-step-label { color: var(--text-secondary); }
@media (max-width: 760px) {
  .sc-steps { grid-template-columns: 1fr; gap: 10px; }
  .sc-step { flex-direction: row; text-align: left; }
  .sc-step::before { display: none; }
}

.sc-tab-body { padding-top: 4px; }
.sc-section-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; }

.sc-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
.sc-card { background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); padding: 14px 16px; min-width: 0; }
.sc-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.sc-card-title { font-weight: 600; font-size: 14px; color: var(--text); }
.sc-card-text { font-size: 13px; color: var(--text-secondary); margin-top: 4px; line-height: 1.45; }
.sc-card-fields { display: grid; gap: 12px; margin-top: 14px; }
.sc-card-foot { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--border); }
.sc-group-title { display: flex; align-items: center; gap: 8px; margin: 0 0 12px; font-size: 14px; font-weight: 600; color: var(--text); }
.sc-group-title svg { color: var(--text-muted); }
.sc-ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sc-swatch { width: 14px; height: 14px; border-radius: 4px; flex-shrink: 0; box-shadow: inset 0 0 0 1px rgba(0,0,0,.08); }

.sc-avatar { border-radius: 50%; object-fit: cover; flex-shrink: 0; border: 1px solid var(--border); display: inline-block; }
.sc-avatar-fallback { display: inline-grid; place-items: center; background: var(--primary-tint); color: var(--primary); font-weight: 600; border: none; }

.sc-person { display: inline-flex; align-items: center; gap: 10px; background: none; border: none; padding: 0; cursor: pointer; color: var(--text); font: inherit; font-weight: 500; text-align: left; }
.sc-person:hover span { color: var(--primary); text-decoration: underline; text-underline-offset: 2px; }
.sc-row-actions { display: inline-flex; gap: 6px; align-items: center; }
.sc-mate { display: flex; align-items: center; gap: 8px; font-size: 13px; min-height: 34px; }

.sc-form { display: grid; gap: 16px; }
.sc-form-actions { display: flex; gap: 8px; flex-wrap: wrap; padding-top: 4px; }
.sc-seg { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.sc-seg button { display: grid; gap: 2px; text-align: left; padding: 10px 12px; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--card); color: var(--text); cursor: pointer; font: inherit; transition: border-color .15s var(--ease), background .15s var(--ease); }
.sc-seg button b { font-weight: 600; font-size: 13.5px; }
.sc-seg button span { font-size: 12.5px; color: var(--text-muted); }
.sc-seg button:hover { background: var(--hover); }
.sc-seg button[aria-checked='true'] { border-color: var(--primary); background: var(--primary-tint); }
.sc-color { display: flex; align-items: center; gap: 10px; }
.sc-color input[type=color] { width: 48px; height: 36px; padding: 2px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--card); cursor: pointer; }

.sc-detail { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 28px; }
.sc-detail-side { display: grid; gap: 14px; align-content: start; }
.sc-detail-main { display: grid; gap: 14px; align-content: start; }
.sc-dl { display: grid; grid-template-columns: auto 1fr; gap: 8px 14px; margin: 0; font-size: 13px; }
.sc-dl dt { color: var(--text-muted); }
.sc-dl dd { margin: 0; color: var(--text); }
@media (max-width: 760px) { .sc-detail { grid-template-columns: 1fr; } }

.sc-turnout { display: grid; gap: 12px; padding: 16px; border: 1px solid var(--border); border-radius: var(--radius); }
.sc-turnout-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; }
.sc-turnout-pct { font-size: 28px; font-weight: 600; letter-spacing: -0.02em; color: var(--text); }
.sc-results { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 12px; }
.sc-result-line { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; margin-bottom: 6px; }
`;
