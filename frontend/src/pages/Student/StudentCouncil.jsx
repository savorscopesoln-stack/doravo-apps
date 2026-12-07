import React, { useEffect, useState, useCallback } from "react";
import API, { resolvePhotoUrl } from "../../api";
import {
  Vote, FileText, CheckCircle2, ChevronRight, Award, Landmark, AlertTriangle, Info, Send, Radio, ShieldBan,
} from "lucide-react";
import {
  Screen, PageHeader, Panel, Tabs, Badge, Button, EmptyState, Toast, PageOverlay, ProgressBar,
} from "../../components/dashboard/DashboardKit";

const TABS = [
  { key: "elections", label: "Elections", Icon: Landmark },
  { key: "apply", label: "Apply", Icon: FileText },
  { key: "vote", label: "Vote", Icon: Vote },
];

const SCP_CSS = `
.scp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 360px), 1fr)); gap: 16px; }
.scp-card { background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); padding: 18px 20px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.scp-card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.scp-card-title { font-size: 15px; font-weight: 600; color: var(--text); }
.scp-card-desc { font-size: 13px; line-height: 1.5; color: var(--text-secondary); }
.scp-avatar { border-radius: 50%; object-fit: cover; border: 1px solid var(--border); flex: none; }
.scp-avatar-fallback { border-radius: 50%; background: var(--primary-tint); color: var(--primary); display: grid; place-items: center; font-weight: 600; flex: none; }
.scp-ballot-post + .scp-ballot-post { margin-top: 20px; }
.scp-post-head { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 12px; }
.scp-post-num { width: 26px; height: 26px; border-radius: 50%; background: var(--primary-tint); color: var(--primary); display: grid; place-items: center; font-size: 12.5px; font-weight: 600; flex: none; }
.scp-post-title { font-size: 14.5px; font-weight: 600; color: var(--text); }
.scp-post-desc { font-size: 12.5px; color: var(--text-muted); margin-top: 2px; }
.scp-cands { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 10px; }
.scp-cand { display: flex; flex-direction: column; justify-content: flex-start; text-align: left; font: inherit; color: inherit; background: var(--card); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 12px 14px; cursor: pointer; transition: border-color .15s ease, background .15s ease; }
.scp-cand:hover { border-color: var(--border-strong); }
.scp-cand[aria-checked="true"] { border-color: var(--primary); background: var(--primary-tint); }
.scp-cand-row { display: flex; align-items: center; gap: 12px; }
.scp-radio { width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid var(--border-strong); display: grid; place-items: center; flex: none; background: var(--card); }
.scp-cand[aria-checked="true"] .scp-radio { border-color: var(--primary); }
.scp-cand[aria-checked="true"] .scp-radio::after { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--primary); }
.scp-cand-name { font-weight: 600; font-size: 14px; }
.scp-cand-meta { font-size: 12px; color: var(--text-muted); }
.scp-cand-party { font-size: 12px; color: var(--primary); font-weight: 500; margin-top: 2px; }
.scp-cand-extra { margin-top: 10px; font-size: 12.5px; color: var(--text-secondary); line-height: 1.5; }
.scp-manifesto { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.scp-vote-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--border); }
.scp-review-row { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--border); }
.scp-review-row:last-of-type { border-bottom: 0; }
.scp-res-post + .scp-res-post { margin-top: 18px; padding-top: 18px; border-top: 1px solid var(--border); }
.scp-res-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 10px; }
.scp-res-row { display: grid; grid-template-columns: 20px 36px minmax(0, 1fr); gap: 10px; align-items: center; padding: 8px 10px; border-radius: var(--radius-sm); }
.scp-res-row[data-winner="true"] { background: var(--success-tint); }
.scp-res-rank { font-size: 12.5px; color: var(--text-muted); text-align: center; font-variant-numeric: tabular-nums; }
.scp-res-name { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13.5px; font-weight: 500; margin-bottom: 6px; }
.scp-res-count { font-size: 12px; color: var(--text-muted); margin-top: 4px; font-variant-numeric: tabular-nums; }
.scp-live { margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--border); }
.scp-live-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
.scp-live-turnout { display: flex; align-items: baseline; gap: 10px; margin-bottom: 6px; }
.scp-live-turnout b { font-size: 22px; font-variant-numeric: tabular-nums; }
.scp-live-row { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(60px, 1fr) 74px; gap: 10px; align-items: center; font-size: 13px; padding: 3px 0; }
.scp-barred { display: grid; gap: 8px; padding: 14px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--danger-tint, var(--primary-tint)); }
.scp-barred ul { margin: 0; padding-left: 18px; font-size: 13.5px; line-height: 1.5; }
.scp-me { display: flex; gap: 14px; align-items: center; padding: 14px; border: 1px solid var(--border); border-radius: var(--radius-sm); margin-bottom: 18px; }
`;

export default function StudentCouncilPortal() {
  const [tab, setTab] = useState("elections");
  const [elections, setElections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await API.get("/student-council/student/elections");
      setElections(res.data || []);
    } catch (err) {
      console.log(err);
      setError("Elections could not be loaded. Try again in a moment.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const counts = {
    apply: elections.filter((e) => e.status === "APPLICATIONS_OPEN").length,
    vote: elections.filter((e) => e.status === "VOTING_OPEN").length,
  };

  return (
    <Screen>
      <style>{SCP_CSS}</style>
      <Toast toast={toast} />
      <PageHeader title="Voting" desc="Elections, applications, your ballot and results." Icon={Vote} />

      <Tabs
        tabs={TABS.map((t) => ({ ...t, count: counts[t.key] || undefined }))}
        value={tab}
        onChange={setTab}
      />

      {loading ? (
        <Panel><p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>Loading elections…</p></Panel>
      ) : error ? (
        <Panel>
          <div className="dc-inline" data-tone="danger" style={{ marginTop: 0, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <span>{error}</span>
            <Button size="sm" onClick={load}>Retry</Button>
          </div>
        </Panel>
      ) : tab === "elections" ? (
        <ElectionsList elections={elections} />
      ) : tab === "apply" ? (
        <ApplyPanel elections={elections} showToast={showToast} />
      ) : (
        <VotePanel elections={elections} showToast={showToast} refreshElections={load} />
      )}
    </Screen>
  );
}

/* ═══════════════════════ SHARED BITS ═══════════════════════ */

function Avatar({ photoUrl, name, size = 40 }) {
  const url = resolvePhotoUrl(photoUrl);
  if (url) return <img className="scp-avatar" src={url} alt={name} style={{ width: size, height: size }} />;
  const initials = (name || "?").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="scp-avatar-fallback" style={{ width: size, height: size, fontSize: Math.max(10, size * 0.36) }} aria-hidden="true">
      {initials}
    </div>
  );
}

const STAGE_LABELS = {
  DRAFT: "Draft", APPLICATIONS_OPEN: "Applications open", APPLICATIONS_CLOSED: "Applications closed",
  CANDIDATES_FINALIZED: "Candidates final", VOTING_OPEN: "Voting open",
  VOTING_CLOSED: "Voting closed", RESULTS: "Results out",
};
const STAGE_TONES = {
  APPLICATIONS_OPEN: "success",
  APPLICATIONS_CLOSED: "warning",
  CANDIDATES_FINALIZED: undefined,
  VOTING_OPEN: "success",
  VOTING_CLOSED: "warning",
  RESULTS: "info",
};

const StageBadge = ({ status }) => <Badge tone={STAGE_TONES[status]}>{STAGE_LABELS[status] || status}</Badge>;

const panelEmpty = (Icon, title, hint) => (
  <Panel><EmptyState Icon={Icon} title={title} hint={hint} /></Panel>
);

/* ═══════════════════════ ELECTIONS LIST ═══════════════════════ */

function ElectionsList({ elections }) {
  // Every RESULTS-stage election gets an expandable results section on its
  // card, so results are reachable from the first tab a student sees.
  const [openId, setOpenId] = useState(null);
  const [resultsById, setResultsById] = useState({});
  const [loadingId, setLoadingId] = useState(null);
  const [errorId, setErrorId] = useState(null);

  const toggleResults = async (e) => {
    if (openId === e.id) {
      setOpenId(null);
      return;
    }
    setOpenId(e.id);
    if (resultsById[e.id]) return;
    setLoadingId(e.id);
    setErrorId(null);
    try {
      const res = await API.get(`/student-council/student/elections/${e.id}/results`);
      setResultsById((prev) => ({ ...prev, [e.id]: res.data }));
    } catch (err) {
      if (err?.response?.status === 403) setResultsById((prev) => ({ ...prev, [e.id]: { blocked: err.response.data?.message || "You are not allowed to view these results." } }));
      else setErrorId(e.id);
    } finally {
      setLoadingId(null);
    }
  };

  if (!elections.length) {
    return panelEmpty(Landmark, "No elections yet", "Elections appear here once the college announces them.");
  }

  return (
    <div className="scp-grid">
      {elections.map((e) => (
        <article key={e.id} className="scp-card">
          <div className="scp-card-top">
            <div className="scp-card-title">{e.title}</div>
            <StageBadge status={e.status} />
          </div>
          {e.description && <div className="scp-card-desc">{e.description}</div>}

          {e.status === "RESULTS" && (
            <>
              <div>
                <Button size="sm" Icon={Award} onClick={() => toggleResults(e)} aria-expanded={openId === e.id}>
                  {openId === e.id ? "Hide results" : "View results"}
                </Button>
              </div>
              {openId === e.id && (
                loadingId === e.id ? (
                  <p className="dc-muted" style={{ margin: 0, fontSize: 13 }}>Loading results…</p>
                ) : errorId === e.id ? (
                  <div className="dc-inline" style={{ marginTop: 0 }} data-tone="danger">Results could not be loaded. Try again shortly.</div>
                ) : resultsById[e.id]?.blocked ? (
                  <div className="dc-inline" style={{ marginTop: 0 }} data-tone="warning">{resultsById[e.id].blocked}</div>
                ) : resultsById[e.id] ? (
                  <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14, marginTop: 4 }}>
                    <ResultsView results={resultsById[e.id]} />
                  </div>
                ) : null
              )}
            </>
          )}
        </article>
      ))}
    </div>
  );
}

/* ═══════════════════════ APPLY PANEL ═══════════════════════ */

function ApplyPanel({ elections, showToast }) {
  const applyable = elections.filter((e) => e.status === "APPLICATIONS_OPEN");
  const [electionId, setElectionId] = useState(applyable[0]?.id || "");
  const [posts, setPosts] = useState([]);
  const [myApplications, setMyApplications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [applyingTo, setApplyingTo] = useState(null);

  const load = useCallback(async (id) => {
    if (!id) return;
    setLoading(true);
    try {
      const [postsRes, appsRes] = await Promise.all([
        API.get(`/student-council/student/elections/${id}/posts`),
        API.get(`/student-council/student/elections/${id}/my-applications`),
      ]);
      setPosts(postsRes.data || []);
      setMyApplications(appsRes.data || []);
    } catch (err) {
      console.log(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (electionId) load(electionId); }, [electionId, load]);

  if (!applyable.length) {
    return panelEmpty(FileText, "Applications are closed", "When an election opens for applications you can apply for a post here.");
  }

  const election = applyable.find((e) => e.id === Number(electionId));

  return (
    <>
      <Panel
        title={election?.title || "Posts"}
        Icon={FileText}
        desc={myApplications.length ? `You have applied for ${myApplications.length} post${myApplications.length === 1 ? "" : "s"}.` : "Choose a post to apply for."}
        actions={applyable.length > 1 && (
          <select className="dc-select" aria-label="Election" value={electionId} onChange={(e) => setElectionId(Number(e.target.value))} style={{ width: 260 }}>
            {applyable.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
          </select>
        )}
      >
        {loading ? (
          <p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>Loading posts…</p>
        ) : posts.length === 0 ? (
          <EmptyState Icon={FileText} title="No posts for you" hint="There are no posts you can apply for in this election." />
        ) : (
          <div className="scp-grid">
            {posts.map((p) => (
              <div key={p.id} className="scp-card" style={{ padding: "14px 16px" }}>
                <div className="scp-card-top">
                  <div className="scp-card-title" style={{ fontSize: 14 }}>{p.title}</div>
                  {p.scope === "CLASS_BASED" ? <Badge tone="info">Class: {p.studentClass}</Badge> : <Badge>College-wide</Badge>}
                </div>
                {p.description && <div className="scp-card-desc">{p.description}</div>}
                <div style={{ marginTop: "auto" }}>
                  {p.myApplicationStatus ? (
                    <Badge tone="success">Applied · {String(p.myApplicationStatus).toLowerCase()}</Badge>
                  ) : (
                    <Button size="sm" variant="primary" onClick={() => setApplyingTo(p)}>Apply</Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {applyingTo && (
        <ApplyPage
          post={applyingTo}
          electionId={electionId}
          onClose={() => setApplyingTo(null)}
          onSubmitted={() => { setApplyingTo(null); load(electionId); }}
          showToast={showToast}
        />
      )}
    </>
  );
}

function ApplyPage({ post, electionId, onClose, onSubmitted, showToast }) {
  const [me, setMe] = useState(null);
  const [manifesto, setManifesto] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    API.get("/student/profile").then((res) => setMe(res.data)).catch(() => {});
  }, []);

  const submit = async () => {
    setSaving(true);
    try {
      await API.post(`/student-council/student/elections/${electionId}/apply`, { postId: post.id, manifesto });
      showToast("Application submitted");
      onSubmitted();
    } catch (err) {
      showToast(err.response?.data?.message || "The application could not be submitted.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageOverlay
      title={`Apply for ${post.title}`}
      desc={post.description || "Write a short manifesto for voters."}
      Icon={FileText}
      onClose={onClose}
      backLabel="Cancel"
      actions={<Button variant="primary" Icon={Send} loading={saving} disabled={saving} onClick={submit}>Submit application</Button>}
    >
      {me && (
        <div className="scp-me">
          <Avatar photoUrl={me.photoUrl} name={me.name} size={56} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>{me.name}</div>
            <div className="dc-muted" style={{ fontSize: 12.5 }}>{me.admissionNo} · {me.studentClass}</div>
            <div className="dc-muted" style={{ fontSize: 12, marginTop: 4, display: "flex", alignItems: "center", gap: 5 }}>
              <Info size={12} /> Your details and photo come from your profile.
            </div>
          </div>
        </div>
      )}
      <div className="dc-field">
        <label className="dc-field-label" htmlFor="scp-manifesto">Manifesto</label>
        <textarea
          id="scp-manifesto"
          className="dc-input dc-textarea"
          style={{ minHeight: 220 }}
          placeholder="Tell voters why they should elect you"
          value={manifesto}
          onChange={(e) => setManifesto(e.target.value)}
        />
        <span className="dc-field-hint">{manifesto.trim().length} characters</span>
      </div>
    </PageOverlay>
  );
}

/* ═══════════════════════ VOTE PANEL ═══════════════════════ */

function VotePanel({ elections, showToast, refreshElections }) {
  const votable = elections.filter((e) => ["VOTING_OPEN", "VOTING_CLOSED", "RESULTS"].includes(e.status));
  const [electionId, setElectionId] = useState(votable[0]?.id || "");
  const [ballot, setBallot] = useState(null);
  const [voteStatus, setVoteStatus] = useState(null);
  const [selections, setSelections] = useState({});
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [results, setResults] = useState(null);
  const [resultsBlocked, setResultsBlocked] = useState("");

  const load = useCallback(async (id) => {
    if (!id) return;
    setLoading(true);
    setResultsBlocked("");
    try {
      const statusRes = await API.get(`/student-council/student/elections/${id}/vote-status`);
      setVoteStatus(statusRes.data);

      const election = elections.find((e) => e.id === Number(id));
      if (election?.status === "RESULTS") {
        const resultsRes = await API.get(`/student-council/student/elections/${id}/results`).catch((err) => {
          if (err?.response?.status === 403) setResultsBlocked(err.response.data?.message || "You are not allowed to view these results.");
          return null;
        });
        setResults(resultsRes?.data || null);
      } else {
        setResults(null);
      }

      if (!statusRes.data.hasVoted && election?.status === "VOTING_OPEN") {
        const ballotRes = await API.get(`/student-council/student/elections/${id}/ballot`);
        setBallot(ballotRes.data);
      } else {
        setBallot(null);
      }
    } catch (err) {
      console.log(err);
    } finally {
      setLoading(false);
    }
  }, [elections]);

  useEffect(() => { if (electionId) load(electionId); }, [electionId, load]);

  if (!votable.length) {
    return panelEmpty(Vote, "Voting is not open", "When voting opens for an election, your ballot appears here.");
  }

  const select = (postId, candidateId) => setSelections((prev) => ({ ...prev, [postId]: candidateId }));
  const allSelected = ballot && ballot.posts.every((p) => selections[p.post.id]);

  const submitVote = async () => {
    setSubmitting(true);
    try {
      const payload = { selections: Object.entries(selections).map(([postId, candidateId]) => ({ postId: Number(postId), candidateId })) };
      await API.post(`/student-council/student/elections/${electionId}/vote`, payload);
      setSubmitted(true);
      setConfirming(false);
      showToast("Your vote has been submitted");
      refreshElections();
      load(electionId);
    } catch (err) {
      showToast(err.response?.data?.message || "Your vote could not be submitted.", "error");
      setConfirming(false);
    } finally {
      setSubmitting(false);
    }
  };

  const election = votable.find((e) => e.id === Number(electionId));
  const picker = votable.length > 1 && (
    <select
      className="dc-select"
      aria-label="Election"
      value={electionId}
      onChange={(e) => { setElectionId(Number(e.target.value)); setSelections({}); setSubmitted(false); }}
      style={{ width: 260 }}
    >
      {votable.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
    </select>
  );

  let body;
  if (loading) {
    body = <p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>Loading…</p>;
  } else if (submitted || voteStatus?.hasVoted) {
    body = (
      <>
        <div className="dc-inline" data-tone="success" style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 10 }}>
          <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
          <span>
            You have voted in this election.
            {voteStatus?.submittedAt ? ` Submitted ${new Date(voteStatus.submittedAt).toLocaleString()}.` : ""}
          </span>
        </div>
        {results && <div style={{ marginTop: 20 }}><ResultsView results={results} /></div>}
      </>
    );
  } else if (results) {
    body = <ResultsView results={results} />;
  } else if (resultsBlocked) {
    body = <div className="dc-inline" data-tone="warning" style={{ marginTop: 0 }}>{resultsBlocked}</div>;
  } else if (ballot && ballot.eligibility && !ballot.eligibility.canVote) {
    const why = (ballot.eligibility.reasons || []).filter((r) => r.vote);
    body = (
      <div className="scp-barred" role="alert">
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}><ShieldBan size={16} />You cannot vote in this election</div>
        {why.length > 0 && <ul>{why.map((r) => <li key={r.text}>{r.text}</li>)}</ul>}
        <div className="dc-muted" style={{ fontSize: 12.5 }}>If you think this is a mistake, speak to the election officer before voting closes.</div>
      </div>
    );
  } else if (!ballot) {
    body = <EmptyState Icon={AlertTriangle} title="Ballot not available" hint="The ballot for this election is not available right now." />;
  } else {
    body = (
      <>
        <div className="dc-inline" data-tone="info" style={{ marginTop: 0, marginBottom: 20 }}>
          Choose one candidate for each post. Your vote is final once submitted and cannot be changed.
        </div>

        {ballot.posts.map(({ post, candidates }, postIdx) => (
          <section key={post.id} className="scp-ballot-post" aria-labelledby={`post-${post.id}`}>
            <div className="scp-post-head">
              <span className="scp-post-num">{postIdx + 1}</span>
              <div>
                <div className="scp-post-title" id={`post-${post.id}`}>{post.title}</div>
                {post.description && <div className="scp-post-desc">{post.description}</div>}
              </div>
            </div>
            <div className="scp-cands" role="radiogroup" aria-labelledby={`post-${post.id}`}>
              {candidates.map((c) => {
                const isSelected = selections[post.id] === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    className="scp-cand"
                    onClick={() => select(post.id, c.id)}
                    role="radio"
                    aria-checked={isSelected}
                  >
                    <div className="scp-cand-row">
                      <span className="scp-radio" />
                      <Avatar photoUrl={c.photoUrl} name={c.name} size={48} />
                      <div style={{ minWidth: 0 }}>
                        <div className="scp-cand-name">{c.name}</div>
                        <div className="scp-cand-meta">{c.admissionNo} · {c.studentClass}</div>
                        {c.partyName && <div className="scp-cand-party">{c.partyName}</div>}
                      </div>
                    </div>
                    {c.runningMateName && (
                      <div className="scp-cand-extra" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Avatar photoUrl={c.runningMatePhotoUrl} name={c.runningMateName} size={22} />
                        Running mate: {c.runningMateName}
                      </div>
                    )}
                    {c.manifesto && <div className="scp-cand-extra scp-manifesto">{c.manifesto}</div>}
                  </button>
                );
              })}
              {candidates.length === 0 && <div className="dc-muted" style={{ fontSize: 13 }}>No candidates for this post.</div>}
            </div>
          </section>
        ))}

        <div className="scp-vote-bar">
          <span className="dc-muted" style={{ fontSize: 13 }}>
            {Object.keys(selections).length} of {ballot.posts.length} posts chosen
          </span>
          <Button variant="primary" disabled={!allSelected} onClick={() => setConfirming(true)}>
            Review vote <ChevronRight size={15} />
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <Panel
        title={ballot ? "Ballot" : election?.title || "Vote"}
        Icon={ballot ? Landmark : Vote}
        desc={ballot ? ballot.election?.title || election?.title : election ? STAGE_LABELS[election.status] : undefined}
        actions={picker}
      >
        {body}
        {election && ["VOTING_OPEN", "VOTING_CLOSED"].includes(election.status) && !loading && (
          <StudentLiveView electionId={election.id} live={election.status === "VOTING_OPEN"} />
        )}
      </Panel>

      {confirming && ballot && (
        <PageOverlay
          title="Confirm your vote"
          desc="Check your choices. Once submitted, your vote cannot be changed."
          Icon={Vote}
          onClose={() => setConfirming(false)}
          backLabel="Change choices"
          actions={<Button variant="primary" Icon={CheckCircle2} loading={submitting} disabled={submitting} onClick={submitVote}>Submit vote</Button>}
        >
          {ballot.posts.map(({ post, candidates }) => {
            const chosen = candidates.find((c) => c.id === selections[post.id]);
            return (
              <div key={post.id} className="scp-review-row">
                <Avatar photoUrl={chosen?.photoUrl} name={chosen?.name} size={40} />
                <div style={{ minWidth: 0 }}>
                  <div className="dc-muted" style={{ fontSize: 12 }}>{post.title}</div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{chosen?.name}</div>
                  {chosen?.partyName && <div className="scp-cand-party">{chosen.partyName}</div>}
                </div>
              </div>
            );
          })}
        </PageOverlay>
      )}
    </>
  );
}

/* What the election officer chose to show while voting is open:
   nothing, turnout only, or live counts. Barred students get the reason. */
function StudentLiveView({ electionId, live }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let alive = true; let timer;
    const load = () => API.get(`/student-council/student/elections/${electionId}/live`)
      .then((r) => { if (alive) setData(r.data); })
      .catch((err) => { if (alive) setData(err?.response?.data?.show ? err.response.data : { show: "none", message: err?.response?.data?.message || "The live count is not available." }); });
    load();
    if (live) timer = setInterval(load, 8000);
    return () => { alive = false; if (timer) clearInterval(timer); };
  }, [electionId, live]);

  if (!data) return null;
  if (data.show === "none") {
    if (data.why === "not_started") return null;
    return (
      <div className="scp-live">
        <div className="dc-inline" data-tone={data.why === "barred" ? "warning" : "info"} style={{ marginTop: 0 }}>
          {data.message}
          {data.why === "barred" && data.reasons?.length > 0 && <> Reason: {data.reasons.map((r) => r.text).join("; ")}.</>}
        </div>
      </div>
    );
  }
  const t = data.turnout || {};
  return (
    <div className="scp-live">
      <div className="scp-live-head">
        <div className="scp-post-title" style={{ display: "flex", alignItems: "center", gap: 6 }}><Radio size={15} />{live ? "Live" : "Count before results are published"}</div>
        {data.at && <span className="dc-muted" style={{ fontSize: 12 }}>Updated {new Date(data.at).toLocaleTimeString()}</span>}
      </div>
      <div className="scp-live-turnout"><b>{t.pct ?? 0}%</b><span className="dc-muted" style={{ fontSize: 13 }}>turnout · {t.voted ?? 0} of {t.registered ?? 0} have voted</span></div>
      <ProgressBar value={t.pct || 0} max={100} height={6} />
      {data.show === "counts" && (data.posts || []).map((p) => (
        <div key={p.postId} style={{ marginTop: 14 }}>
          <div className="scp-res-head" style={{ marginBottom: 4 }}><span className="scp-post-title">{p.title}</span><span className="dc-muted" style={{ fontSize: 12 }}>{p.total} vote{p.total === 1 ? "" : "s"}</span></div>
          {p.candidates.map((c) => (
            <div key={c.candidateId} className="scp-live-row">
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}{c.leading && <Badge tone="success" style={{ marginLeft: 6 }}>Leading</Badge>}</span>
              <ProgressBar value={c.pct} max={100} tone={c.leading ? "success" : undefined} height={6} />
              <span className="dc-num" style={{ textAlign: "right", fontSize: 12.5 }}>{c.votes} · {c.pct}%</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function ResultsView({ results }) {
  return (
    <div>
      {results.posts.map(({ post, results: postResults }) => {
        const total = postResults.reduce((sum, x) => sum + x.votes, 0);
        const top = postResults[0];
        const isTie = postResults.length > 1 && postResults[1]?.votes === top?.votes && (top?.votes || 0) > 0;

        return (
          <div key={post.id} className="scp-res-post">
            <div className="scp-res-head">
              <div className="scp-post-title">{post.title}</div>
              <div className="dc-muted" style={{ fontSize: 12.5 }}>{total} vote{total === 1 ? "" : "s"} cast</div>
            </div>

            {postResults.map((r, i) => {
              const pct = total ? Math.round((r.votes / total) * 100) : 0;
              const isWinner = i === 0 && (r.votes || 0) > 0 && !isTie;
              return (
                <div key={r.candidate?.studentId || i} className="scp-res-row" data-winner={isWinner ? "true" : undefined}>
                  <div className="scp-res-rank">{i + 1}</div>
                  <Avatar photoUrl={r.candidate?.photoUrl} name={r.candidate?.name} size={36} />
                  <div style={{ minWidth: 0 }}>
                    <div className="scp-res-name">
                      <span style={{ minWidth: 0 }}>
                        {r.candidate?.name || "Unknown"}
                        {r.candidate?.partyName && <span className="dc-muted" style={{ fontWeight: 400 }}> · {r.candidate.partyName}</span>}
                      </span>
                      {isWinner && <Badge tone="success">Elected</Badge>}
                    </div>
                    <ProgressBar value={pct} max={100} tone={isWinner ? "success" : undefined} height={6} />
                    <div className="scp-res-count">{r.votes || 0} vote{(r.votes || 0) === 1 ? "" : "s"} · {pct}%</div>
                  </div>
                </div>
              );
            })}

            {isTie && (
              <div className="dc-inline" data-tone="warning" style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 8 }}>
                <AlertTriangle size={13} /> Tied for first place. Waiting for the official tiebreak.
              </div>
            )}
            {postResults.length === 0 && <div className="dc-muted" style={{ fontSize: 12.5 }}>No candidates for this post.</div>}
          </div>
        );
      })}
    </div>
  );
}
