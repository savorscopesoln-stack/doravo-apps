/* =========================================================================
   VOTING — officer controls (Voting page, admin side).

   VotingSettingsTab  live mode per election + automatic voter conditions
   BlacklistTab       bar named students from voting and/or viewing, with
                      reason and optional end date; lift entries; history;
                      and the full "who is barred and why" list
   LiveCount          officer live count (always visible to officers)

   API: /api/student-council  (routes/votingExtras.js)
========================================================================= */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Radio, ShieldBan, Save, Search, Trash2, History, UserX, RefreshCw, Landmark, Plus } from "lucide-react";
import API from "../../api";
import { Button, Badge, Switch, ProgressBar, EmptyState } from "../dashboard/DashboardKit";

const errMsg = (err, fallback) => err?.response?.data?.message || fallback;
const fmtWhen = (d) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—");

const LIVE_MODES = [
  { key: "off", label: "Nothing until published", hint: "Students and candidates see no figures until you publish the results." },
  { key: "turnout", label: "Turnout only", hint: "Students see how many have voted, but not who is leading." },
  { key: "counts", label: "Live counts", hint: "Students and candidates see each candidate's votes update as ballots come in." },
];

const CONDITION_INFO = {
  fees: { label: "Fee balance", hint: "Bar students whose fee balance is above the amount you set (Student Fees)." },
  leave_out: { label: "On leave-out", hint: "Bar students with an approved leave-out who have not yet returned." },
  off_campus: { label: "Signed out at the gate", hint: "Bar students the gate has signed out and not signed back in." },
  inactive: { label: "Record not active", hint: "Bar students whose record is suspended, withdrawn or otherwise not active." },
};

/* ---------------------------------------------------------------- */
export function VotingSettingsTab({ election, settings, onSaved, showToast }) {
  const [mode, setMode] = useState(settings?.live_mode || "off");
  const [rules, setRules] = useState(settings?.rules || {});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMode(settings?.live_mode || "off");
    setRules(settings?.rules || {});
  }, [settings, election.id]);

  const dirty = mode !== (settings?.live_mode || "off") || JSON.stringify(rules) !== JSON.stringify(settings?.rules || {});
  const setRule = (key, patch) => setRules((r) => ({ ...r, [key]: { ...(r[key] || {}), ...patch } }));

  const save = async () => {
    setSaving(true);
    try {
      await API.put(`/student-council/elections/${election.id}/voting-settings`, { live_mode: mode, rules });
      showToast("Voting settings saved");
      await onSaved?.();
    } catch (err) {
      showToast(errMsg(err, "Could not save the voting settings"), "error");
    } finally { setSaving(false); }
  };

  return (
    <div className="vt-stack">
      <style>{VT_CSS}</style>
      <section className="sc-card">
        <h4 className="sc-group-title"><Radio size={15} />What students see while voting is open</h4>
        <div className="vt-choices" role="radiogroup" aria-label="Live results">
          {LIVE_MODES.map((m) => (
            <label key={m.key} className={`vt-choice${mode === m.key ? " is-on" : ""}`}>
              <input type="radio" name="live_mode" value={m.key} checked={mode === m.key} onChange={() => setMode(m.key)} />
              <span>
                <b>{m.label}</b>
                <small>{m.hint}</small>
              </span>
            </label>
          ))}
        </div>
        <p className="dc-muted vt-note">Officers always see the live count below. Once results are published everyone who may view sees the final count.</p>
      </section>

      <section className="sc-card">
        <h4 className="sc-group-title"><ShieldBan size={15} />Who may vote</h4>
        <p className="dc-muted vt-note" style={{ marginTop: 0 }}>Turn on the conditions that apply. They are checked when a student opens the ballot and again when they submit.</p>
        <div className="vt-rules">
          {Object.entries(CONDITION_INFO).map(([key, info]) => {
            const r = rules[key] || {};
            return (
              <div key={key} className="vt-rule" data-on={r.enabled ? "1" : "0"}>
                <div className="vt-rule-head">
                  <div>
                    <div className="sc-card-title">{info.label}</div>
                    <div className="sc-card-text">{info.hint}</div>
                  </div>
                  <Switch checked={!!r.enabled} onChange={(v) => setRule(key, { enabled: v })} label={`${info.label} condition`} />
                </div>
                {r.enabled && (
                  <div className="vt-rule-body">
                    {key === "fees" && (
                      <label className="vt-inline-field">
                        <span className="dc-field-label">Allowed balance (KSh)</span>
                        <input className="dc-input" type="number" min={0} step={100} value={r.max_balance ?? 0}
                          onChange={(e) => setRule(key, { max_balance: Math.max(0, Number(e.target.value) || 0) })} style={{ width: 160 }} />
                      </label>
                    )}
                    <label className="vt-check">
                      <input type="checkbox" checked={!!r.bar_view} onChange={(e) => setRule(key, { bar_view: e.target.checked })} />
                      Also hide the count from these students
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="vt-actions">
        {dirty && <span className="dc-muted" style={{ fontSize: 13 }}>Unsaved changes</span>}
        <Button variant="primary" Icon={Save} onClick={save} loading={saving} disabled={!dirty || saving}>Save settings</Button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- */
export function BlacklistTab({ election, elections, showToast, askConfirm }) {
  const [entries, setEntries] = useState([]);
  const [history, setHistory] = useState(null);
  const [barred, setBarred] = useState(null);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("entries"); // entries | barred | history
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [b, br] = await Promise.all([
        API.get("/student-council/blacklist", { params: { election_id: election.id } }),
        API.get(`/student-council/elections/${election.id}/barred`),
      ]);
      setEntries(b.data?.entries || []);
      setBarred(br.data || null);
    } catch (err) {
      showToast(errMsg(err, "Could not load the blacklist"), "error");
    } finally { setLoading(false); }
  }, [election.id, showToast]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { API.get("/students").then((r) => setStudents(r.data || [])).catch(() => setStudents([])); }, []);

  const loadHistory = async () => {
    try {
      const r = await API.get("/student-council/blacklist", { params: { all: 1 } });
      setHistory(r.data?.entries || []);
    } catch (err) { showToast(errMsg(err, "Could not load the history"), "error"); }
  };

  const lift = async (e) => {
    if (askConfirm && !(await askConfirm(`Lift the bar on ${e.name}? It stays in the history.`, { confirmLabel: "Lift" }))) return;
    try {
      await API.delete(`/student-council/blacklist/${e.id}`);
      showToast("Entry lifted");
      await load();
      if (history) loadHistory();
    } catch (err) { showToast(errMsg(err, "Could not lift the entry"), "error"); }
  };

  return (
    <div className="vt-stack">
      <style>{VT_CSS}</style>
      <div className="sc-section-head">
        <div className="vt-seg" role="tablist" aria-label="Blacklist view">
          {[["entries", `Blacklist · ${entries.length}`], ["barred", `Everyone barred · ${barred?.barred?.length ?? "…"}`], ["history", "History"]].map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={view === k} className={`vt-seg-btn${view === k ? " is-on" : ""}`}
              onClick={() => { setView(k); if (k === "history" && !history) loadHistory(); }}>{l}</button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Button Icon={RefreshCw} onClick={load} aria-label="Refresh" title="Refresh" />
          {!adding && <Button variant="primary" Icon={Plus} onClick={() => setAdding(true)}>Add students</Button>}
        </div>
      </div>

      {adding && (
        <AddToBlacklist election={election} elections={elections} students={students} showToast={showToast}
          onDone={async () => { setAdding(false); await load(); }} onCancel={() => setAdding(false)} />
      )}

      {loading ? <p className="dc-muted">Loading…</p> : view === "entries" ? (
        entries.length === 0 ? <EmptyState Icon={ShieldBan} title="Nobody is on the blacklist" hint="Add students who must not vote or view the count in this election, or in every election." /> : (
          <div className="vt-table-wrap">
            <table className="dc-table" aria-label="Voting blacklist">
              <thead><tr><th>Student</th><th>Class</th><th>Applies to</th><th>Bars</th><th>Reason</th><th>Ends</th><th>Added</th><th /></tr></thead>
              <tbody>{entries.map((e) => (
                <tr key={e.id}>
                  <td><b>{e.name}</b><div className="dc-muted" style={{ fontSize: 12 }}>{e.admissionNo || ""}</div></td>
                  <td>{e.studentClass || "—"}</td>
                  <td>{e.election_id ? (e.election_title || "This election") : <Badge tone="warning">All elections</Badge>}</td>
                  <td><BarChips vote={e.bar_vote} view={e.bar_view} /></td>
                  <td className="vt-reason">{e.reason}</td>
                  <td>{e.expires_at ? fmtWhen(e.expires_at) : "No end date"}</td>
                  <td>{fmtWhen(e.created_at)}<div className="dc-muted" style={{ fontSize: 12 }}>{e.added_by || ""}</div></td>
                  <td><Button size="sm" Icon={Trash2} onClick={() => lift(e)}>Lift</Button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )
      ) : view === "barred" ? (
        !barred?.barred?.length ? <EmptyState Icon={UserX} title="Every student may vote" hint="No conditions or blacklist entries bar anyone in this election right now." /> : (
          <>
            {!barred.feesKnown && barred.rules?.fees?.enabled && <div className="dc-inline" data-tone="warning">The fee condition is on, but Student Fees has no records yet, so it is skipped.</div>}
            <div className="vt-table-wrap">
              <table className="dc-table" aria-label="Students barred in this election">
                <thead><tr><th>Student</th><th>Class</th><th>May vote</th><th>May view</th><th>Why</th></tr></thead>
                <tbody>{barred.barred.map((b) => (
                  <tr key={b.studentId}>
                    <td><b>{b.name}</b><div className="dc-muted" style={{ fontSize: 12 }}>{b.admissionNo || ""}</div></td>
                    <td>{b.studentClass || "—"}</td>
                    <td>{b.canVote ? <Badge tone="success">Yes</Badge> : <Badge tone="danger">No</Badge>}</td>
                    <td>{b.canView ? <Badge tone="success">Yes</Badge> : <Badge tone="danger">No</Badge>}</td>
                    <td className="vt-reason">{(b.reasons || []).map((r) => r.text).join("; ")}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </>
        )
      ) : (
        history == null ? <p className="dc-muted">Loading history…</p> : history.length === 0 ? <p className="dc-muted">No blacklist entries have been made yet.</p> : (
          <div className="vt-table-wrap">
            <table className="dc-table" aria-label="Blacklist history">
              <thead><tr><th>Student</th><th>Applies to</th><th>Bars</th><th>Reason</th><th>Added</th><th>Status</th></tr></thead>
              <tbody>{history.map((e) => {
                const expired = e.active && e.expires_at && new Date(e.expires_at) < new Date();
                return (
                  <tr key={e.id}>
                    <td>{e.name}<div className="dc-muted" style={{ fontSize: 12 }}>{e.studentClass || ""}</div></td>
                    <td>{e.election_id ? (e.election_title || `Election ${e.election_id}`) : "All elections"}</td>
                    <td><BarChips vote={e.bar_vote} view={e.bar_view} /></td>
                    <td className="vt-reason">{e.reason}</td>
                    <td>{fmtWhen(e.created_at)}<div className="dc-muted" style={{ fontSize: 12 }}>{e.added_by || ""}</div></td>
                    <td>{!e.active ? <span>Lifted {fmtWhen(e.removed_at)}<div className="dc-muted" style={{ fontSize: 12 }}>{e.removed_by || ""}</div></span> : expired ? <Badge>Ended</Badge> : <Badge tone="danger">Active</Badge>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
}

function BarChips({ vote, view }) {
  return (
    <span style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
      {vote ? <Badge tone="danger">Voting</Badge> : null}
      {view ? <Badge tone="warning">Viewing</Badge> : null}
    </span>
  );
}

function AddToBlacklist({ election, elections, students, showToast, onDone, onCancel }) {
  const [q, setQ] = useState("");
  const [cls, setCls] = useState("");
  const [picked, setPicked] = useState([]);
  const [scope, setScope] = useState("this");
  const [barVote, setBarVote] = useState(true);
  const [barView, setBarView] = useState(false);
  const [reason, setReason] = useState("");
  const [expires, setExpires] = useState("");
  const [saving, setSaving] = useState(false);

  const classes = useMemo(() => [...new Set(students.map((s) => s.studentClass).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true })), [students]);
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    return students.filter((s) => (!cls || s.studentClass === cls) && (!t || String(s.name || "").toLowerCase().includes(t) || String(s.admissionNo || "").toLowerCase().includes(t))).slice(0, 60);
  }, [students, q, cls]);
  const pickedSet = new Set(picked.map(String));
  const byId = useMemo(() => new Map(students.map((s) => [String(s.id), s])), [students]);
  const toggle = (id) => setPicked((p) => (pickedSet.has(String(id)) ? p.filter((x) => String(x) !== String(id)) : [...p, id]));

  const submit = async () => {
    if (!picked.length) return showToast("Pick at least one student", "error");
    if (!barVote && !barView) return showToast("Choose what to bar: voting, viewing, or both", "error");
    if (!reason.trim()) return showToast("Give the reason; the student sees it", "error");
    setSaving(true);
    try {
      const r = await API.post("/student-council/blacklist", {
        student_ids: picked, election_id: scope === "this" ? election.id : null,
        bar_vote: barVote, bar_view: barView, reason: reason.trim(), expires_at: expires || null,
      });
      showToast(`${r.data?.added ?? picked.length} student(s) added to the blacklist`);
      await onDone();
    } catch (err) {
      showToast(errMsg(err, "Could not add to the blacklist"), "error");
    } finally { setSaving(false); }
  };

  return (
    <section className="sc-card vt-add">
      <h4 className="sc-group-title"><ShieldBan size={15} />Add students to the blacklist</h4>
      <div className="vt-add-grid">
        <div>
          <div className="vt-search">
            <Search size={14} />
            <input className="dc-input" placeholder="Search name or admission number" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" />
            <select className="dc-select" value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Class" style={{ width: 160 }}>
              <option value="">All classes</option>
              {classes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="vt-pick-list" role="listbox" aria-multiselectable="true" aria-label="Students">
            {matches.length === 0 ? <div className="dc-muted" style={{ padding: 12 }}>No students match.</div> : matches.map((s) => (
              <label key={s.id} className={`vt-pick${pickedSet.has(String(s.id)) ? " is-on" : ""}`}>
                <input type="checkbox" checked={pickedSet.has(String(s.id))} onChange={() => toggle(s.id)} />
                <span className="sc-ellipsis"><b>{s.name}</b> <span className="dc-muted">· {s.admissionNo || "—"} · {s.studentClass || "—"}</span></span>
              </label>
            ))}
          </div>
          {picked.length > 0 && (
            <div className="vt-picked">
              {picked.map((id) => (
                <button key={id} type="button" className="vt-tag" onClick={() => toggle(id)} title="Remove">{byId.get(String(id))?.name || `#${id}`} ×</button>
              ))}
            </div>
          )}
        </div>
        <div className="vt-add-form">
          <div>
            <span className="dc-field-label">Applies to</span>
            <label className="vt-check"><input type="radio" name="bl-scope" checked={scope === "this"} onChange={() => setScope("this")} />This election ({election.title})</label>
            <label className="vt-check"><input type="radio" name="bl-scope" checked={scope === "all"} onChange={() => setScope("all")} />Every election{elections?.length > 1 ? ` (${elections.length} so far, and future ones)` : ""}</label>
          </div>
          <div>
            <span className="dc-field-label">Bar from</span>
            <label className="vt-check"><input type="checkbox" checked={barVote} onChange={(e) => setBarVote(e.target.checked)} />Voting</label>
            <label className="vt-check"><input type="checkbox" checked={barView} onChange={(e) => setBarView(e.target.checked)} />Viewing the count and results</label>
          </div>
          <label>
            <span className="dc-field-label">Reason (shown to the student)</span>
            <textarea className="dc-input" rows={3} maxLength={400} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: Campaign misconduct, disciplinary committee 12 Nov" style={{ width: "100%", resize: "vertical", font: "inherit" }} />
          </label>
          <label>
            <span className="dc-field-label">Ends (optional)</span>
            <input className="dc-input" type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} />
          </label>
          <div className="vt-actions">
            <Button onClick={onCancel}>Cancel</Button>
            <Button variant="primary" Icon={ShieldBan} onClick={submit} loading={saving}>Add {picked.length || ""} to blacklist</Button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- */
export function LiveCount({ electionId, live }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let timer; let alive = true;
    const load = () => API.get(`/student-council/elections/${electionId}/live`)
      .then((r) => { if (alive) { setData(r.data); setError(""); } })
      .catch((err) => { if (alive) setError(errMsg(err, "Could not load the live count")); });
    load();
    if (live) timer = setInterval(load, 5000);
    return () => { alive = false; if (timer) clearInterval(timer); };
  }, [electionId, live]);

  if (error) return <div className="dc-inline" data-tone="warning">{error}</div>;
  if (!data) return <p className="dc-muted">Loading the live count…</p>;
  const modeLabel = LIVE_MODES.find((m) => m.key === data.live_mode)?.label || "Nothing until published";
  return (
    <section className="sc-card">
      <style>{VT_CSS}</style>
      <div className="sc-section-head" style={{ marginBottom: 8 }}>
        <h4 className="sc-group-title" style={{ margin: 0 }}><Radio size={15} />Live count {live && <Badge tone="success">Updating every 5 s</Badge>}</h4>
        <span className="dc-muted" style={{ fontSize: 12 }}>Students see: {modeLabel} · as at {new Date(data.at).toLocaleTimeString()}</span>
      </div>
      {data.posts.length === 0 ? <p className="dc-muted" style={{ margin: 0 }}>No posts on the ballot.</p> : (
        <div className="vt-live-grid">
          {data.posts.map((p) => (
            <div key={p.postId} className="vt-live-post">
              <div className="vt-live-title"><Landmark size={14} />{p.title}<span className="dc-muted dc-num">{p.total} vote{p.total === 1 ? "" : "s"}</span></div>
              {p.candidates.map((c) => (
                <div key={c.candidateId} className="vt-live-row">
                  <span className="sc-ellipsis">{c.name}{c.leading && <Badge tone="success" style={{ marginLeft: 6 }}>Leading</Badge>}</span>
                  <ProgressBar value={c.pct} max={100} tone={c.leading ? undefined : "muted"} height={6} />
                  <span className="dc-num" style={{ textAlign: "right" }}>{c.votes} · {c.pct}%</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

const VT_CSS = `
.vt-stack{display:grid;gap:16px}
.vt-note{font-size:13px;margin:10px 0 0}
.vt-choices{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr))}
.vt-choice{display:flex;gap:10px;align-items:flex-start;padding:12px;border:1px solid var(--border);border-radius:var(--radius);cursor:pointer;background:var(--card)}
.vt-choice.is-on{border-color:var(--primary);background:var(--primary-tint)}
.vt-choice b{display:block;font-size:14px;color:var(--text)}
.vt-choice small{display:block;font-size:12.5px;color:var(--text-secondary);margin-top:2px;line-height:1.4}
.vt-choice input{margin-top:3px;accent-color:var(--primary)}
.vt-rules{display:grid;gap:10px}
.vt-rule{border:1px solid var(--border);border-radius:var(--radius);padding:12px 14px}
.vt-rule[data-on='1']{background:var(--primary-tint)}
.vt-rule-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
.vt-rule-body{display:flex;gap:16px;align-items:flex-end;flex-wrap:wrap;margin-top:10px}
.vt-inline-field{display:grid;gap:4px}
.vt-check{display:flex;align-items:center;gap:8px;font-size:13.5px;color:var(--text);padding:3px 0;cursor:pointer}
.vt-check input{accent-color:var(--primary)}
.vt-actions{display:flex;justify-content:flex-end;align-items:center;gap:10px;flex-wrap:wrap}
.vt-table-wrap{overflow-x:auto}
.dc-table td.vt-reason{min-width:220px;max-width:320px;white-space:normal;line-height:1.4}
.vt-seg{display:inline-flex;border:1px solid var(--border);border-radius:999px;padding:3px;gap:2px;flex-wrap:wrap}
.vt-seg-btn{border:0;background:transparent;color:var(--text-secondary);font:inherit;font-size:13px;padding:5px 12px;border-radius:999px;cursor:pointer}
.vt-seg-btn.is-on{background:var(--primary-tint);color:var(--primary);font-weight:600}
.vt-add-grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))}
.vt-search{display:flex;gap:8px;align-items:center;margin-bottom:8px}
.vt-search svg{color:var(--text-muted);flex-shrink:0}
.vt-search .dc-input{flex:1;min-width:0}
.vt-pick-list{border:1px solid var(--border);border-radius:var(--radius);max-height:260px;overflow:auto}
.vt-pick{display:flex;gap:8px;align-items:center;padding:7px 10px;border-bottom:1px solid var(--border);font-size:13.5px;cursor:pointer;min-width:0}
.vt-pick:last-child{border-bottom:0}
.vt-pick.is-on{background:var(--primary-tint)}
.vt-pick input{accent-color:var(--primary)}
.vt-picked{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.vt-tag{border:1px solid var(--border);background:var(--card);border-radius:999px;padding:3px 10px;font:inherit;font-size:12.5px;cursor:pointer;color:var(--text)}
.vt-add-form{display:grid;gap:12px;align-content:start}
.vt-live-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr))}
.vt-live-post{border:1px solid var(--border);border-radius:var(--radius);padding:10px 12px}
.vt-live-title{display:flex;align-items:center;gap:6px;font-weight:600;font-size:13.5px;margin-bottom:8px}
.vt-live-title .dc-muted{margin-left:auto;font-weight:400;font-size:12px}
.vt-live-row{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(60px,1fr) 80px;gap:10px;align-items:center;font-size:13px;padding:3px 0}
`;
