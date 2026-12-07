/* =========================================================================
   GRADUATION CEREMONIES — Students → Graduation → Ceremonies.

   One ceremony = one graduating group. Final-year students join the pool of
   prospective graduates automatically; others can be added by hand.
   Each prospect is checked against the requirements the admin switched on:
     final year · active record · fees cleared · marks complete and passed ·
     clearance (library, property, gown deposit) · no hold
   The admin can include or exclude anyone by hand (with a reason), place
   holds, record clearance, issue and receive gowns, then publish a tentative
   list, a final list, and finally write the graduate records.

   API: /api/graduation  (backend routes/graduation.js)
========================================================================= */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  GraduationCap, Plus, Users, CheckCircle2, XCircle, Shirt, ListChecks, History, Settings2,
  Search, Save, Trash2, Send, RotateCcw, Flag, ChevronDown, ChevronUp, UserPlus, Printer, X,
} from "lucide-react";
import API, { resolveFileUrl } from "../../api";
import { Panel, Button, Badge, EmptyState, MetricStrip, Tabs, Switch, Skeleton } from "../dashboard/DashboardKit";
import { downloadPdf, downloadCsv } from "../../utils/tableExport";
import { renderDocumentStrict } from "../../utils/serverPdf";

const STEPS = [
  { key: "draft", label: "Preparing" },
  { key: "tentative", label: "Tentative list out" },
  { key: "final", label: "Final list out" },
  { key: "completed", label: "Completed" },
];
const SIZES = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];
const CLEAR_ITEMS = [
  { key: "library", field: "clear_library", label: "Library" },
  { key: "property", field: "clear_property", label: "School property" },
  { key: "deposit", field: "clear_deposit", label: "Gown deposit" },
];
const errMsg = (err, fb) => err?.response?.data?.message || fb;
const money = (n) => (n == null ? "—" : `KSh ${Number(n).toLocaleString()}`);
const when = (d) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—");
const day = (d) => (d ? new Date(d).toLocaleDateString(undefined, { dateStyle: "medium" }) : "—");

export default function CeremonyWorkspace({ notify, askConfirm, school, onCompleted }) {
  const [ceremonies, setCeremonies] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [view, setView] = useState(null);
  const [loadingView, setLoadingView] = useState(false);
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState("prospects");

  const loadList = useCallback(async () => {
    try {
      const r = await API.get("/graduation/ceremonies");
      const list = (r.data?.ceremonies || []).filter((x) => x && x.id != null);
      setCeremonies(list);
      setSelectedId((cur) => (cur && list.some((c) => c.id === cur) ? cur : list[0]?.id || null));
    } catch (err) {
      setCeremonies([]);
      notify(errMsg(err, "Could not load the ceremonies"), "error");
    }
  }, [notify]);

  const loadView = useCallback(async (id = selectedId) => {
    if (!id) { setView(null); return; }
    setLoadingView(true);
    try {
      const r = await API.get(`/graduation/ceremonies/${id}`);
      setView(r.data);
    } catch (err) {
      notify(errMsg(err, "Could not load the ceremony"), "error");
    } finally { setLoadingView(false); }
  }, [selectedId, notify]);

  useEffect(() => { loadList(); }, [loadList]);
  useEffect(() => { loadView(selectedId); }, [selectedId, loadView]);

  const refresh = async () => { await Promise.all([loadList(), loadView()]); };

  const act = async (fn, ok, after) => {
    try {
      const r = await fn();
      notify(typeof ok === "function" ? ok(r?.data) : ok);
      await refresh();
      after?.(r?.data);
      return true;
    } catch (err) {
      notify(errMsg(err, "That did not work"), "error");
      return false;
    }
  };

  if (ceremonies == null) return <div style={{ display: "grid", gap: 12 }}><Skeleton h={90} /><Skeleton h={260} /></div>;

  if (creating || ceremonies.length === 0) {
    return (
      <NewCeremony
        first={ceremonies.length === 0}
        onCancel={ceremonies.length ? () => setCreating(false) : null}
        onCreated={async (id) => { setCreating(false); await loadList(); setSelectedId(id); setTab("requirements"); }}
        notify={notify}
      />
    );
  }

  const c = view?.ceremony;
  const status = c?.status;
  const stepIdx = STEPS.findIndex((s) => s.key === status);
  const open = status === "draft" || status === "tentative";
  const counts = view?.counts || {};

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <style>{GW_CSS}</style>
      <Panel
        title={c ? c.name : "Ceremony"}
        Icon={GraduationCap}
        desc={c ? [`Class of ${c.graduation_year}`, c.ceremony_date && day(c.ceremony_date), c.venue].filter(Boolean).join(" · ") : "Loading…"}
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <select className="dc-select" aria-label="Ceremony" value={selectedId || ""} onChange={(e) => { setSelectedId(Number(e.target.value)); setTab("prospects"); }} style={{ width: 280 }}>
              {ceremonies.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.status_label}</option>)}
            </select>
            <Button Icon={Plus} onClick={() => setCreating(true)}>New ceremony</Button>
          </div>
        }
      >
        {c && (
          <>
            <ol className="gw-steps" aria-label="Ceremony stages">
              {STEPS.map((s, i) => {
                const st = i < stepIdx ? "done" : i === stepIdx ? "current" : "todo";
                return (
                  <li key={s.key} className="gw-step" data-state={st} aria-current={st === "current" ? "step" : undefined}>
                    <span className="gw-step-dot">{st === "done" ? <CheckCircle2 size={13} /> : i + 1}</span>
                    <span>{s.label}</span>
                  </li>
                );
              })}
            </ol>
            <div className="gw-stage-actions">
              {open && (
                <>
                  <Button Icon={Send} onClick={async () => {
                    if (!(await askConfirm(`Publish the tentative list? ${counts.included} student(s) are on it now. You can still change it before the final list.`, { confirmLabel: "Publish tentative list" }))) return;
                    act(() => API.post(`/graduation/ceremonies/${c.id}/publish`, { list: "tentative" }), (d) => `Tentative list published: ${d?.on_list ?? counts.included} student(s)`, () => setTab("lists"));
                  }}>{status === "tentative" ? "Republish tentative list" : "Publish tentative list"}</Button>
                  <Button variant="primary" Icon={Flag} onClick={async () => {
                    if (!(await askConfirm(`Publish the FINAL list with ${counts.included} student(s)? Requirements and decisions lock until you reopen it.`, { confirmLabel: "Publish final list" }))) return;
                    act(() => API.post(`/graduation/ceremonies/${c.id}/publish`, { list: "final" }), (d) => `Final list published: ${d?.on_list ?? counts.included} student(s)`, () => setTab("lists"));
                  }}>Publish final list</Button>
                </>
              )}
              {status === "final" && (
                <>
                  <Button Icon={RotateCcw} onClick={async () => {
                    if (!(await askConfirm("Reopen the lists? The final list is withdrawn and goes back to tentative.", { confirmLabel: "Reopen" }))) return;
                    act(() => API.post(`/graduation/ceremonies/${c.id}/reopen`, {}), "Lists reopened");
                  }}>Reopen lists</Button>
                  <Button variant="primary" Icon={GraduationCap} onClick={() => setTab("lists")}>Complete ceremony…</Button>
                </>
              )}
              {status === "draft" && (
                <Button Icon={Trash2} onClick={async () => {
                  if (!(await askConfirm(`Delete "${c.name}"? Nothing has been published, so nothing else changes.`, { confirmLabel: "Delete", danger: true }))) return;
                  act(() => API.delete(`/graduation/ceremonies/${c.id}`), "Ceremony deleted", () => setSelectedId(null));
                }}>Delete</Button>
              )}
            </div>
          </>
        )}
      </Panel>

      {loadingView && !view ? <Skeleton h={260} /> : view && (
        <>
          <MetricStrip items={[
            { label: "Prospective graduates", value: counts.prospective, Icon: Users, foot: `Year ${view.final_year} and anyone added` },
            { label: "Meet every requirement", value: counts.eligible, Icon: CheckCircle2, foot: `${counts.prospective ? Math.round((counts.eligible / counts.prospective) * 100) : 0}% of prospects` },
            { label: "On the list now", value: counts.included, Icon: ListChecks, foot: counts.overridden ? `${counts.overridden} decided by hand` : "Automatic" },
            { label: "Not on the list", value: counts.blocked, Icon: XCircle, foot: topBlock(counts.by_check, view.rule_labels) },
            { label: "Gowns out", value: counts.gowns_issued, Icon: Shirt, foot: `${counts.gowns_returned} returned` },
          ]} />

          <Panel bodyStyle={{ paddingTop: 0 }}>
            <Tabs value={tab} onChange={setTab} tabs={[
              { key: "prospects", label: "Prospective graduates", Icon: Users, count: counts.prospective },
              { key: "requirements", label: "Requirements", Icon: Settings2 },
              { key: "clearance", label: "Clearance and gowns", Icon: Shirt },
              { key: "lists", label: "Lists", Icon: ListChecks },
              { key: "activity", label: "Activity", Icon: History },
            ]} />
            <div style={{ paddingTop: 16 }}>
              {tab === "prospects" && <Prospects view={view} open={open} act={act} notify={notify} />}
              {tab === "requirements" && <Requirements key={`${c.id}:${JSON.stringify(c.rules)}:${c.marks_exam_id || ""}`} view={view} act={act} />}
              {tab === "clearance" && <Clearance view={view} act={act} />}
              {tab === "lists" && <Lists view={view} act={act} askConfirm={askConfirm} school={school} onCompleted={onCompleted} />}
              {tab === "activity" && <Activity ceremonyId={c.id} stamp={JSON.stringify(counts)} />}
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}

const topBlock = (byCheck = {}, labels = {}) => {
  const top = Object.entries(byCheck).sort((a, b) => b[1] - a[1])[0];
  return top && top[1] > 0 ? `Most often: ${labels[top[0]] || top[0]} (${top[1]})` : "Nobody blocked";
};

/* ---------------------------------------------------------------- */
function NewCeremony({ first, onCancel, onCreated, notify }) {
  const year = new Date().getFullYear();
  const [f, setF] = useState({ name: `Graduation ${year}`, graduation_year: year, ceremony_date: "", venue: "" });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!f.name.trim()) return notify("Give the ceremony a name", "error");
    setSaving(true);
    try {
      const r = await API.post("/graduation/ceremonies", f);
      notify("Ceremony created. Final-year students have been added as prospective graduates.");
      onCreated(r.data?.id);
    } catch (err) { notify(errMsg(err, "Could not create the ceremony"), "error"); } finally { setSaving(false); }
  };
  return (
    <Panel title={first ? "Set up your first graduation ceremony" : "New ceremony"} Icon={GraduationCap}
      desc="Final-year students join automatically as prospective graduates. You then choose the requirements, track clearance and gowns, and publish the tentative and final lists.">
      <div className="gw-form">
        <label><span className="dc-field-label">Name</span><input className="dc-input" value={f.name} maxLength={150} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label><span className="dc-field-label">Graduation year</span><input className="dc-input" type="number" min={2000} max={2100} value={f.graduation_year} onChange={(e) => setF({ ...f, graduation_year: Number(e.target.value) })} /></label>
        <label><span className="dc-field-label">Ceremony date (optional)</span><input className="dc-input" type="date" value={f.ceremony_date} onChange={(e) => setF({ ...f, ceremony_date: e.target.value })} /></label>
        <label><span className="dc-field-label">Venue (optional)</span><input className="dc-input" value={f.venue} maxLength={200} onChange={(e) => setF({ ...f, venue: e.target.value })} /></label>
      </div>
      <div className="gw-actions">
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
        <Button variant="primary" Icon={Save} onClick={save} loading={saving}>Create ceremony</Button>
      </div>
    </Panel>
  );
}

/* ---------------------------------------------------------------- */
function Prospects({ view, open, act, notify }) {
  const [q, setQ] = useState("");
  const [cls, setCls] = useState("");
  const [show, setShow] = useState("all");
  const [expanded, setExpanded] = useState(null);
  const [adding, setAdding] = useState(false);
  const c = view.ceremony;
  const labels = view.rule_labels || {};
  const completed = c.status === "completed";

  const classes = useMemo(() => [...new Set(view.candidates.map((x) => x.student_class).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true })), [view.candidates]);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return view.candidates.filter((x) => {
      if (cls && x.student_class !== cls) return false;
      if (t && !`${x.name} ${x.admission_no || ""}`.toLowerCase().includes(t)) return false;
      if (show === "on") return x.included;
      if (show === "off") return !x.included;
      if (show === "manual") return x.decision !== "auto";
      if (show === "hold") return x.hold;
      if (show.startsWith("fail:")) return x.failing.includes(show.slice(5));
      return true;
    });
  }, [view.candidates, q, cls, show]);

  const failingOptions = Object.entries(view.counts.by_check || {}).filter(([, n]) => n > 0);

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {!open && !completed && <div className="dc-inline" data-tone="info" style={{ marginTop: 0 }}>The final list is published. Reopen the lists to change decisions or holds. Clearance and gowns can still be recorded.</div>}
      {completed && <div className="dc-inline" data-tone="success" style={{ marginTop: 0 }}>This ceremony is completed. Records are read-only.</div>}

      <div className="gw-filters">
        <div className="gw-search"><Search size={14} /><input className="dc-input" placeholder="Name or admission no." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search prospects" /></div>
        <select className="dc-select" value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Class" style={{ width: 170 }}>
          <option value="">All classes</option>{classes.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
        <select className="dc-select" value={show} onChange={(e) => setShow(e.target.value)} aria-label="Show" style={{ width: 240 }}>
          <option value="all">Everyone ({view.counts.prospective})</option>
          <option value="on">On the list ({view.counts.included})</option>
          <option value="off">Not on the list ({view.counts.blocked})</option>
          <option value="manual">Decided by hand ({view.counts.overridden})</option>
          <option value="hold">On hold ({view.candidates.filter((x) => x.hold).length})</option>
          {failingOptions.map(([k, n]) => <option key={k} value={`fail:${k}`}>Missing: {labels[k]} ({n})</option>)}
        </select>
        {open && <Button Icon={UserPlus} onClick={() => setAdding((v) => !v)}>{adding ? "Close" : "Add a student"}</Button>}
      </div>

      {adding && <AddStudents ceremony={c} existing={view.candidates} act={act} notify={notify} onDone={() => setAdding(false)} />}

      {list.length === 0 ? <EmptyState Icon={Users} title="No prospective graduates here" hint={view.candidates.length ? "Change the filters above." : `No students are in year ${view.final_year}. Add students by hand, or check the final year in School Settings.`} /> : (
        <div className="gw-table-wrap">
          <table className="dc-table" aria-label="Prospective graduates">
            <thead><tr><th>Student</th><th>Class</th><th className="gw-n">Mean</th><th>Grade</th><th>Marks</th><th className="gw-n">Balance</th><th>Requirements</th><th>List</th><th /></tr></thead>
            <tbody>
              {list.map((x) => {
                const isOpen = expanded === x.student_id;
                return (
                  <React.Fragment key={x.student_id}>
                    <tr className="is-clickable" onClick={() => setExpanded(isOpen ? null : x.student_id)}>
                      <td><b>{x.name}</b><div className="dc-muted" style={{ fontSize: 12 }}>{x.admission_no || "—"}{x.added_manually ? " · added by hand" : ""}</div></td>
                      <td>{x.student_class || "—"}<div className="dc-muted" style={{ fontSize: 12 }}>Year {x.year_of_study ?? "—"}</div></td>
                      <td className="gw-n">{x.marks?.mean != null ? `${x.marks.mean}%` : "—"}</td>
                      <td>{x.marks?.grade || "—"}</td>
                      <td>{!x.marks ? <span className="dc-muted">No marks</span> : x.marks.failed.length || x.marks.missing.length ? (
                        <span className="gw-small">{x.marks.failed.length > 0 && <span>{x.marks.failed.length} failed</span>}{x.marks.failed.length > 0 && x.marks.missing.length > 0 && " · "}{x.marks.missing.length > 0 && <span>{x.marks.missing.length} missing</span>}</span>
                      ) : <span className="gw-small">{x.marks.subjects.length} passed</span>}</td>
                      <td className="gw-n">{x.balance == null ? "—" : x.balance > 0 ? <span className="gw-owe">{money(x.balance)}</span> : "Cleared"}</td>
                      <td>{x.failing.length === 0 ? <Badge tone="success">All met</Badge> : <span className="gw-chips">{x.failing.map((k) => <Badge key={k} tone="danger">{shortLabel(k)}</Badge>)}</span>}{x.hold && !x.failing.includes("no_hold") && <Badge tone="warning" style={{ marginLeft: 4 }}>Hold</Badge>}</td>
                      <td>{x.included ? <Badge tone="success">On list</Badge> : <Badge>Not on list</Badge>}{x.decision !== "auto" && <div className="dc-muted" style={{ fontSize: 11.5, marginTop: 2 }}>{x.decision === "include" ? "Included by hand" : "Excluded by hand"}</div>}</td>
                      <td>{isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</td>
                    </tr>
                    {isOpen && (
                      <tr className="gw-detail-row"><td colSpan={9}><ProspectDetail x={x} ceremony={c} open={open} completed={completed} act={act} passMark={view.pass_mark} /></td></tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const SHORT = { final_year: "Not final year", active_status: "Record not active", fees_cleared: "Fees", marks_complete: "Marks", clearance: "Clearance", no_hold: "Hold" };
const shortLabel = (k) => SHORT[k] || k;

function ProspectDetail({ x, ceremony, open, completed, act, passMark }) {
  const [decision, setDecision] = useState(x.decision);
  const [reason, setReason] = useState(x.decision_reason || "");
  const [hold, setHold] = useState(x.hold);
  const [holdReason, setHoldReason] = useState(x.hold_reason || "");
  const base = `/graduation/ceremonies/${ceremony.id}/candidates/${x.student_id}`;
  const decisionDirty = decision !== x.decision || (decision !== "auto" && reason !== (x.decision_reason || ""));
  const holdDirty = hold !== x.hold || (hold && holdReason !== (x.hold_reason || ""));

  return (
    <div className="gw-detail">
      <div>
        <h5 className="gw-h">Requirements</h5>
        <ul className="gw-checks">
          {x.checks.map((ch) => (
            <li key={ch.key} data-ok={ch.ok ? "1" : "0"}>
              {ch.ok ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
              <span><b>{ch.label}</b>{ch.detail && <span className="dc-muted"> · {ch.detail}</span>}{ch.skipped && <span className="dc-muted"> (skipped)</span>}</span>
            </li>
          ))}
          {x.checks.length === 0 && <li className="dc-muted">No requirements are switched on.</li>}
        </ul>
      </div>
      <div>
        <h5 className="gw-h">Marks {x.marks?.mean != null && <span className="dc-muted" style={{ fontWeight: 400 }}>· mean {x.marks.mean}% · {x.marks.grade_label || x.marks.grade || ""} {x.marks.result ? `· ${x.marks.result}` : ""}</span>}</h5>
        {!x.marks ? <p className="dc-muted" style={{ margin: 0 }}>No marks recorded.</p> : (
          <div className="gw-marks">
            {x.marks.subjects.map((s) => (
              <div key={s.subject} className="gw-mark" data-state={s.pct == null ? "missing" : s.pct < passMark ? "fail" : "pass"}>
                <span className="sc-ellipsis">{s.subject}</span><b className="dc-num">{s.pct == null ? "No mark" : `${s.pct}%`}</b>
              </div>
            ))}
          </div>
        )}
      </div>
      {!completed && (
        <div className="gw-detail-forms">
          <div className="gw-box">
            <h5 className="gw-h">Decision</h5>
            <div className="gw-radio">
              {[["auto", "Follow the requirements"], ["include", "Include by hand"], ["exclude", "Exclude by hand"]].map(([k, l]) => (
                <label key={k}><input type="radio" name={`dec-${x.student_id}`} checked={decision === k} disabled={!open} onChange={() => setDecision(k)} />{l}</label>
              ))}
            </div>
            {decision !== "auto" && <input className="dc-input" placeholder="Reason (required)" maxLength={400} value={reason} disabled={!open} onChange={(e) => setReason(e.target.value)} />}
            <Button size="sm" variant="primary" Icon={Save} disabled={!open || !decisionDirty || (decision !== "auto" && !reason.trim())}
              onClick={() => act(() => API.put(base, { decision, decision_reason: reason }), "Decision saved")}>Save decision</Button>
          </div>
          <div className="gw-box">
            <h5 className="gw-h">Hold</h5>
            <label className="gw-inline"><Switch checked={hold} disabled={!open} onChange={setHold} label="Hold" />{hold ? "On hold (blocks graduation)" : "No hold"}</label>
            {hold && <input className="dc-input" placeholder="Reason, e.g. Discipline case pending" maxLength={400} value={holdReason} disabled={!open} onChange={(e) => setHoldReason(e.target.value)} />}
            <Button size="sm" variant="primary" Icon={Save} disabled={!open || !holdDirty || (hold && !holdReason.trim())}
              onClick={() => act(() => API.put(base, { hold, hold_reason: holdReason }), hold ? "Hold placed" : "Hold lifted")}>Save hold</Button>
          </div>
          <div className="gw-box">
            <h5 className="gw-h">Clearance</h5>
            {CLEAR_ITEMS.map((it) => (
              <label key={it.key} className="gw-inline">
                <Switch checked={!!x[it.field]} onChange={(v) => act(() => API.put(base, { [it.field]: v }), `${it.label} ${v ? "cleared" : "not cleared"}`)} label={`${it.label} cleared`} />
                {it.label}
              </label>
            ))}
            {x.added_manually && open && (
              <Button size="sm" Icon={Trash2} onClick={() => act(() => API.delete(base), "Student removed from the ceremony")}>Remove from ceremony</Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function AddStudents({ ceremony, existing, act, notify, onDone }) {
  const [students, setStudents] = useState(null);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState([]);
  useEffect(() => { API.get("/students").then((r) => setStudents(Array.isArray(r.data) ? r.data : r.data?.data || [])).catch(() => setStudents([])); }, []);
  const inIds = useMemo(() => new Set(existing.map((x) => String(x.student_id))), [existing]);
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!students || !t) return [];
    return students.filter((s) => !inIds.has(String(s.id)) && `${s.name} ${s.admissionNo || ""} ${s.studentClass || ""}`.toLowerCase().includes(t)).slice(0, 12);
  }, [students, q, inIds]);
  const byId = new Map((students || []).map((s) => [String(s.id), s]));
  return (
    <div className="gw-box">
      <h5 className="gw-h">Add students who are not in the final year (repeaters, transfers, late completers)</h5>
      <input className="dc-input" placeholder={students == null ? "Loading students…" : "Type a name or admission number"} value={q} disabled={students == null} onChange={(e) => setQ(e.target.value)} aria-label="Find students" />
      {matches.length > 0 && (
        <div className="gw-picklist">
          {matches.map((s) => (
            <label key={s.id} className="gw-pick">
              <input type="checkbox" checked={picked.includes(s.id)} onChange={() => setPicked((p) => (p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id]))} />
              <span><b>{s.name}</b> <span className="dc-muted">· {s.admissionNo || "—"} · {s.studentClass || "—"} · Year {s.yearOfStudy ?? "—"}</span></span>
            </label>
          ))}
        </div>
      )}
      {picked.length > 0 && <div className="gw-chips">{picked.map((id) => <button key={id} type="button" className="gw-tag" onClick={() => setPicked((p) => p.filter((x) => x !== id))}>{byId.get(String(id))?.name || id} <X size={11} /></button>)}</div>}
      <div className="gw-actions">
        <Button onClick={onDone}>Cancel</Button>
        <Button variant="primary" Icon={UserPlus} disabled={!picked.length} onClick={async () => {
          if (!picked.length) return notify("Pick at least one student", "error");
          const ok = await act(() => API.post(`/graduation/ceremonies/${ceremony.id}/candidates`, { student_ids: picked }), (d) => `${d?.added ?? picked.length} student(s) added`);
          if (ok) onDone();
        }}>Add {picked.length || ""}</Button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- */
function Requirements({ view, act }) {
  const c = view.ceremony;
  const locked = c.status === "final" || c.status === "completed";
  const [rules, setRules] = useState(c.rules);
  const [examId, setExamId] = useState(c.marks_exam_id || "");
  const [details, setDetails] = useState({ name: c.name, graduation_year: c.graduation_year, ceremony_date: c.ceremony_date ? String(c.ceremony_date).slice(0, 10) : "", venue: c.venue || "" });
  const [exams, setExams] = useState([]);
  useEffect(() => { API.get("/combined-results/exams").then((r) => setExams(r.data?.exams || [])).catch(() => setExams([])); }, []);
  const set = (k, patch) => setRules((r) => ({ ...r, [k]: { ...r[k], ...patch } }));
  const dirty = JSON.stringify(rules) !== JSON.stringify(c.rules) || String(examId || "") !== String(c.marks_exam_id || "");
  const labels = view.rule_labels || {};

  const HINTS = {
    final_year: `Year of study must be ${view.final_year} or more (School Settings → final year).`,
    active_status: "The student record must be active (not suspended, withdrawn or deferred).",
    fees_cleared: view.fees_known ? "Fee balance (Student Fees) must not be above the amount allowed." : "Student Fees has no records yet, so this check is skipped.",
    marks_complete: `Every subject needs a mark${rules.marks_complete?.require_all_passed ? `, each at least the pass mark (${view.pass_mark}%)` : ""}.`,
    clearance: "Record each item in Clearance and gowns.",
    no_hold: "Students on hold (discipline or administrative) are left off.",
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {locked && <div className="dc-inline" data-tone="info" style={{ marginTop: 0 }}>The final list is published, so the requirements are locked. Reopen the lists to change them.</div>}
      <div className="gw-rules">
        {Object.keys(labels).map((k) => {
          const r = rules[k] || {};
          return (
            <div key={k} className="gw-rule" data-on={r.enabled ? "1" : "0"}>
              <div className="gw-rule-head">
                <div><b>{labels[k]}</b><div className="dc-muted gw-small">{HINTS[k]}</div></div>
                <Switch checked={!!r.enabled} disabled={locked} onChange={(v) => set(k, { enabled: v })} label={labels[k]} />
              </div>
              {r.enabled && k === "fees_cleared" && (
                <label className="gw-inline-field"><span className="dc-field-label">Allowed balance (KSh)</span>
                  <input className="dc-input" type="number" min={0} step={100} value={r.max_balance ?? 0} disabled={locked} onChange={(e) => set(k, { max_balance: Math.max(0, Number(e.target.value) || 0) })} style={{ width: 160 }} /></label>
              )}
              {r.enabled && k === "marks_complete" && (
                <div className="gw-rule-body">
                  <label className="gw-inline"><input type="checkbox" checked={!!r.require_all_passed} disabled={locked} onChange={(e) => set(k, { require_all_passed: e.target.checked })} />No failed subject</label>
                  <label className="gw-inline-field"><span className="dc-field-label">Minimum mean (optional)</span>
                    <input className="dc-input" type="number" min={0} max={100} value={r.min_average ?? ""} disabled={locked} placeholder="None" onChange={(e) => set(k, { min_average: e.target.value === "" ? null : Number(e.target.value) })} style={{ width: 120 }} /></label>
                  <label className="gw-inline-field"><span className="dc-field-label">Marks from</span>
                    <select className="dc-select" value={examId} disabled={locked} onChange={(e) => setExamId(e.target.value)} style={{ width: 280 }}>
                      <option value="">Every mark recorded for the student</option>
                      {exams.map((e) => <option key={e.id} value={e.id}>{e.name}{e.academic_year ? ` · ${e.academic_year}` : ""} (main examination)</option>)}
                    </select></label>
                </div>
              )}
              {r.enabled && k === "clearance" && (
                <div className="gw-rule-body">
                  {CLEAR_ITEMS.map((it) => (
                    <label key={it.key} className="gw-inline"><input type="checkbox" checked={!!r[it.key]} disabled={locked} onChange={(e) => set(k, { [it.key]: e.target.checked })} />{it.label}</label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="gw-actions">
        {dirty && <span className="dc-muted" style={{ fontSize: 13 }}>Unsaved changes. The list updates as soon as you save.</span>}
        <Button variant="primary" Icon={Save} disabled={locked || !dirty} onClick={() => act(() => API.put(`/graduation/ceremonies/${c.id}`, { rules, marks_exam_id: examId || null }), "Requirements saved")}>Save requirements</Button>
      </div>

      <div className="gw-box">
        <h5 className="gw-h">Ceremony details</h5>
        <div className="gw-form">
          <label><span className="dc-field-label">Name</span><input className="dc-input" value={details.name} maxLength={150} disabled={c.status === "completed"} onChange={(e) => setDetails({ ...details, name: e.target.value })} /></label>
          <label><span className="dc-field-label">Graduation year</span><input className="dc-input" type="number" value={details.graduation_year} disabled={c.status === "completed"} onChange={(e) => setDetails({ ...details, graduation_year: Number(e.target.value) })} /></label>
          <label><span className="dc-field-label">Date</span><input className="dc-input" type="date" value={details.ceremony_date} disabled={c.status === "completed"} onChange={(e) => setDetails({ ...details, ceremony_date: e.target.value })} /></label>
          <label><span className="dc-field-label">Venue</span><input className="dc-input" value={details.venue} maxLength={200} disabled={c.status === "completed"} onChange={(e) => setDetails({ ...details, venue: e.target.value })} /></label>
        </div>
        <div className="gw-actions"><Button Icon={Save} disabled={c.status === "completed"} onClick={() => act(() => API.put(`/graduation/ceremonies/${c.id}`, details), "Details saved")}>Save details</Button></div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- */
function Clearance({ view, act }) {
  const c = view.ceremony;
  const completed = c.status === "completed";
  const [sel, setSel] = useState([]);
  const [q, setQ] = useState("");
  const [gownFor, setGownFor] = useState(null);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return view.candidates.filter((x) => !t || `${x.name} ${x.admission_no || ""} ${x.student_class || ""}`.toLowerCase().includes(t));
  }, [view.candidates, q]);
  const allOn = list.length > 0 && list.every((x) => sel.includes(x.student_id));
  const bulk = (item, value) => act(() => API.post(`/graduation/ceremonies/${c.id}/clearance`, { item, student_ids: sel, value }), (d) => `${d?.updated ?? sel.length} updated`);
  const g = view.counts;

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="gw-filters">
        <div className="gw-search"><Search size={14} /><input className="dc-input" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" /></div>
        <span className="dc-muted gw-small">Gowns: {g.gowns_issued} out · {g.gowns_returned} returned · {view.candidates.filter((x) => x.gown.state === "not_issued").length} not issued</span>
      </div>
      {!completed && sel.length > 0 && (
        <div className="gw-bulk">
          <b>{sel.length} selected</b>
          {CLEAR_ITEMS.map((it) => (
            <span key={it.key} className="gw-bulk-item">
              {it.label}: <Button size="sm" onClick={() => bulk(it.key, true)}>Cleared</Button><Button size="sm" variant="ghost" onClick={() => bulk(it.key, false)}>Not cleared</Button>
            </span>
          ))}
          <Button size="sm" variant="ghost" Icon={X} onClick={() => setSel([])}>Clear selection</Button>
        </div>
      )}
      <div className="gw-table-wrap">
        <table className="dc-table" aria-label="Clearance and gowns">
          <thead><tr>
            <th style={{ width: 36 }}><input type="checkbox" checked={allOn} disabled={completed} onChange={() => setSel(allOn ? [] : list.map((x) => x.student_id))} aria-label="Select all" /></th>
            <th>Student</th>{CLEAR_ITEMS.map((it) => <th key={it.key}>{it.label}</th>)}<th>Gown</th><th />
          </tr></thead>
          <tbody>
            {list.map((x) => (
              <React.Fragment key={x.student_id}>
                <tr>
                  <td><input type="checkbox" checked={sel.includes(x.student_id)} disabled={completed} onChange={() => setSel((p) => (p.includes(x.student_id) ? p.filter((v) => v !== x.student_id) : [...p, x.student_id]))} aria-label={`Select ${x.name}`} /></td>
                  <td><b>{x.name}</b><div className="dc-muted" style={{ fontSize: 12 }}>{x.admission_no || "—"} · {x.student_class || "—"}</div></td>
                  {CLEAR_ITEMS.map((it) => (
                    <td key={it.key}><Switch checked={!!x[it.field]} disabled={completed} label={`${it.label} cleared for ${x.name}`}
                      onChange={(v) => act(() => API.put(`/graduation/ceremonies/${c.id}/candidates/${x.student_id}`, { [it.field]: v }), `${it.label} ${v ? "cleared" : "not cleared"}`)} /></td>
                  ))}
                  <td>
                    {x.gown.state === "not_issued" ? <span className="dc-muted">Not issued</span> : (
                      <span>
                        <Badge tone={x.gown.state === "issued" ? "warning" : "success"}>{x.gown.state === "issued" ? "Out" : "Returned"}</Badge>
                        <span className="gw-small"> {x.gown.size}{x.gown.number ? ` #${x.gown.number}` : ""}{x.gown.deposit ? ` · ${money(x.gown.deposit)}` : ""}</span>
                        <div className="dc-muted" style={{ fontSize: 11.5 }}>{x.gown.state === "issued" ? `Issued ${day(x.gown.issued_at)}` : `Returned ${day(x.gown.returned_at)} · ${x.gown.condition || ""}${x.gown.deposit_refunded ? " · refunded" : ""}`}</div>
                      </span>
                    )}
                  </td>
                  <td>{!completed && <Button size="sm" Icon={Shirt} onClick={() => setGownFor(gownFor === x.student_id ? null : x.student_id)}>{x.gown.state === "issued" ? "Receive" : x.gown.state === "returned" ? "Gown" : "Issue"}</Button>}</td>
                </tr>
                {gownFor === x.student_id && (
                  <tr className="gw-detail-row"><td colSpan={7}><GownForm x={x} ceremony={c} act={act} onDone={() => setGownFor(null)} /></td></tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function GownForm({ x, ceremony, act, onDone }) {
  const [size, setSize] = useState(x.gown.size || "M");
  const [number, setNumber] = useState(x.gown.number || "");
  const [deposit, setDeposit] = useState(x.gown.deposit ?? "");
  const [condition, setCondition] = useState("Good");
  const [refunded, setRefunded] = useState(true);
  const url = `/graduation/ceremonies/${ceremony.id}/candidates/${x.student_id}/gown`;
  const run = async (body, ok) => { if (await act(() => API.put(url, body), ok)) onDone(); };
  return (
    <div className="gw-gown">
      {x.gown.state !== "issued" ? (
        <>
          <label><span className="dc-field-label">Size</span><select className="dc-select" value={size} onChange={(e) => setSize(e.target.value)} style={{ width: 100 }}>{SIZES.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label><span className="dc-field-label">Gown number</span><input className="dc-input" value={number} maxLength={30} onChange={(e) => setNumber(e.target.value)} style={{ width: 130 }} /></label>
          <label><span className="dc-field-label">Deposit paid (KSh)</span><input className="dc-input" type="number" min={0} value={deposit} onChange={(e) => setDeposit(e.target.value)} style={{ width: 140 }} /></label>
          <Button variant="primary" Icon={Shirt} onClick={() => run({ action: "issue", size, number, deposit }, "Gown issued")}>Issue gown</Button>
        </>
      ) : (
        <>
          <label><span className="dc-field-label">Condition</span><select className="dc-select" value={condition} onChange={(e) => setCondition(e.target.value)} style={{ width: 160 }}>{["Good", "Minor damage", "Damaged", "Lost"].map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="gw-inline" style={{ alignSelf: "end" }}><input type="checkbox" checked={refunded} onChange={(e) => setRefunded(e.target.checked)} />Deposit refunded</label>
          <Button variant="primary" Icon={CheckCircle2} onClick={() => run({ action: "return", condition, deposit_refunded: refunded }, "Gown received back")}>Receive gown</Button>
        </>
      )}
      {x.gown.state !== "not_issued" && <Button variant="ghost" Icon={RotateCcw} onClick={() => run({ action: "reset" }, "Gown record cleared")}>Clear record</Button>}
      <Button variant="ghost" onClick={onDone}>Cancel</Button>
    </div>
  );
}

/* ---------------------------------------------------------------- */
function Lists({ view, act, askConfirm, school, onCompleted }) {
  const c = view.ceremony;
  const [which, setWhich] = useState(c.final_published_at ? "final" : c.tentative_published_at ? "tentative" : "current");
  const [markGraduated, setMarkGraduated] = useState(true);
  const rows = view.candidates.filter((x) => (which === "final" ? x.on_final : which === "tentative" ? x.on_tentative : x.included))
    .sort((a, b) => String(a.student_class || "").localeCompare(String(b.student_class || ""), undefined, { numeric: true }) || String(a.name).localeCompare(String(b.name)));
  const title = which === "final" ? "Final graduation list" : which === "tentative" ? "Tentative graduation list" : "Current list (not published)";
  const sub = `${c.name} · Class of ${c.graduation_year}${which === "final" ? ` · published ${day(c.final_published_at)}` : which === "tentative" ? ` · published ${day(c.tentative_published_at)}` : ""} · ${rows.length} student(s)`;
  const table = { head: ["#", "Name", "Admission no.", "Class", "Mean", "Grade"], body: rows.map((x, i) => [i + 1, x.name, x.admission_no || "", x.student_class || "", x.marks?.mean != null ? `${x.marks.mean}%` : "", x.marks?.grade || ""]) };

  /* Update 19: the official list is a house-style PDF drawn by the server (seal, QR code,
     registered LS- number, registrar and principal signature lines; tentative lists carry the
     notice). The old browser printout is kept only for when the server cannot be reached. */
  const [printing, setPrinting] = useState(false);
  const printList = async () => {
    setPrinting(true);
    try {
      await renderDocumentStrict({
        type: "list", title, subtitle: sub, examinationName: c.name, landscape: false, filename: title,
        lines: [["Ceremony", c.name], ["Class of", String(c.graduation_year || "")], ["List", which], ["Students", String(rows.length)]],
        sections: [
          ...(which === "tentative" ? [{ text: "TENTATIVE: subject to change before the final list. Report any error to the registrar." }] : []),
          { columns: table.head.map((h, i) => ({ key: `c${i}`, header: h, ...(i === 0 || i === 4 ? { align: "right" } : {}) })), rows: table.body.map((r) => Object.fromEntries(r.map((v, i) => [`c${i}`, v]))) },
          { signatures: ["Registrar", "Principal"] },
        ],
      });
    } catch (e) {
      if (!e?.result?.offline) { window.alert(e.message || "The PDF could not be created."); return; }
      printListLocal();
    } finally { setPrinting(false); }
  };
  const printListLocal = () => {
    const win = window.open("", "_blank");
    if (!win) return;
    const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
    win.document.write(`<html><head><title>${esc(title)}</title><style>
      @page{size:A4 portrait;margin:16mm} body{font-family:Inter,Arial,sans-serif;color:#111;font-size:11pt}
      .lh{display:flex;align-items:center;gap:14px;border-bottom:1px solid #bbb;padding-bottom:10px;margin-bottom:14px}
      .lh img{width:56px;height:56px;object-fit:contain} .lh h1{margin:0;font-size:16pt} .lh p{margin:2px 0;color:#555;font-size:9.5pt}
      h2{font-size:12.5pt;margin:0 0 2px;color:#8B1E2D;text-transform:uppercase;letter-spacing:.05em} .sub{color:#555;font-size:9.5pt;margin-bottom:10px}
      table{width:100%;border-collapse:collapse} th,td{border-bottom:1px solid #ddd;padding:5px 6px;text-align:left;font-size:10pt} th{background:#f4f4f4}
      .sig{margin-top:40px;display:flex;justify-content:space-between;font-size:10pt} .sig div{width:45%;border-top:1px solid #777;padding-top:4px}
      ${which === "tentative" ? ".mark{margin:8px 0;padding:6px 8px;border:1px solid #bbb;font-size:9.5pt}" : ""}
    </style></head><body>
      <div class="lh">${school?.logoUrl ? `<img src="${esc(resolveFileUrl(school.logoUrl))}" alt="">` : ""}<div><h1>${esc(school?.schoolName || "")}</h1><p>${esc([school?.address, school?.phone && `Tel: ${school.phone}`, school?.email].filter(Boolean).join(" | "))}</p></div></div>
      <h2>${esc(title)}</h2><div class="sub">${esc(sub)}</div>
      ${which === "tentative" ? `<div class="mark">TENTATIVE: subject to change before the final list. Report any error to the registrar.</div>` : ""}
      <table><thead><tr>${table.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${table.body.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>
      <div class="sig"><div>Registrar</div><div>Principal</div></div>
    </body></html>`);
    win.document.close();
    win.print();
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="gw-filters">
        <div className="gw-seg" role="tablist" aria-label="Which list">
          {[["current", `Current (${view.counts.included})`], ["tentative", `Tentative (${view.counts.on_tentative})`], ["final", `Final (${view.counts.on_final})`]].map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={which === k} className={`gw-seg-btn${which === k ? " is-on" : ""}`} onClick={() => setWhich(k)}>{l}</button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button Icon={Printer} disabled={!rows.length} loading={printing} onClick={printList}>Signed list (PDF)</Button>
          <Button disabled={!rows.length} onClick={() => downloadPdf({ title, subtitle: sub, ...table, filename: title })}>PDF</Button>
          <Button disabled={!rows.length} onClick={() => downloadCsv({ title, subtitle: sub, ...table, filename: title })}>CSV</Button>
        </div>
      </div>
      {which !== "current" && !(which === "final" ? c.final_published_at : c.tentative_published_at) ? (
        <EmptyState Icon={ListChecks} title={`The ${which} list has not been published`} hint="Use the buttons at the top of the ceremony to publish it." />
      ) : rows.length === 0 ? <EmptyState Icon={ListChecks} title="Nobody on this list" /> : (
        <div className="gw-table-wrap">
          <table className="dc-table" aria-label={title} data-no-export>
            <thead><tr>{table.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{table.body.map((r, i) => <tr key={rows[i].student_id}>{r.map((v, j) => <td key={j} className={j === 0 || j === 4 ? "gw-n" : undefined}>{j === 1 ? <b>{v}</b> : v}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}

      {c.status === "final" && (
        <div className="gw-box">
          <h5 className="gw-h"><GraduationCap size={15} /> Complete the ceremony</h5>
          <p className="gw-small" style={{ margin: 0 }}>Writes a graduate record for each of the {view.counts.on_final} student(s) on the final list (Graduates tab, completion letters). This cannot be undone from here.</p>
          <label className="gw-inline"><input type="checkbox" checked={markGraduated} onChange={(e) => setMarkGraduated(e.target.checked)} />Also mark their student records as graduated</label>
          <div className="gw-actions">
            <Button variant="primary" Icon={GraduationCap} onClick={async () => {
              if (!(await askConfirm(`Complete "${c.name}" and write ${view.counts.on_final} graduate record(s)?`, { confirmLabel: "Complete ceremony" }))) return;
              act(() => API.post(`/graduation/ceremonies/${c.id}/complete`, { mark_graduated: markGraduated }), (d) => `${d?.graduated ?? 0} graduate record(s) written`, () => onCompleted?.());
            }}>Complete ceremony</Button>
          </div>
        </div>
      )}
      {c.status === "completed" && <div className="dc-inline" data-tone="success">Completed {when(c.completed_at)}. The graduates appear in the Graduates tab, where completion letters can be printed.</div>}
    </div>
  );
}

/* ---------------------------------------------------------------- */
function Activity({ ceremonyId, stamp }) {
  const [events, setEvents] = useState(null);
  useEffect(() => {
    API.get(`/graduation/ceremonies/${ceremonyId}/events`).then((r) => setEvents(r.data?.events || [])).catch(() => setEvents([]));
  }, [ceremonyId, stamp]);
  if (events == null) return <p className="dc-muted">Loading…</p>;
  if (!events.length) return <EmptyState Icon={History} title="No activity yet" />;
  return (
    <div className="gw-table-wrap">
      <table className="dc-table" aria-label="Ceremony activity">
        <thead><tr><th>When</th><th>By</th><th>Action</th><th>Student</th><th>Detail</th></tr></thead>
        <tbody>{events.map((e) => (
          <tr key={e.id}><td>{when(e.at)}</td><td>{e.by_name || "—"}</td><td>{ACTION[e.action] || e.action}</td><td>{e.student_name || ""}</td><td className="gw-small">{e.detail || ""}</td></tr>
        ))}</tbody>
      </table>
    </div>
  );
}
const ACTION = {
  created: "Ceremony created", requirements: "Requirements changed", added: "Students added", removed: "Student removed",
  updated: "Student updated", clearance: "Clearance (bulk)", gown: "Gown", publish_tentative: "Tentative list published",
  publish_final: "Final list published", reopen: "Lists reopened", completed: "Ceremony completed",
};

const GW_CSS = `
.gw-steps{list-style:none;margin:0 0 14px;padding:0;display:flex;gap:8px;flex-wrap:wrap}
.gw-step{display:flex;align-items:center;gap:8px;padding:6px 12px;border:1px solid var(--border);border-radius:999px;font-size:13px;color:var(--text-muted)}
.gw-step-dot{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-size:11.5px;font-weight:600;border:1px solid var(--border)}
.gw-step[data-state='done']{color:var(--text-secondary)}
.gw-step[data-state='done'] .gw-step-dot{background:var(--primary);border-color:var(--primary);color:#fff}
.gw-step[data-state='current']{border-color:var(--primary);background:var(--primary-tint);color:var(--text);font-weight:600}
.gw-step[data-state='current'] .gw-step-dot{border-color:var(--primary);color:var(--primary)}
.gw-stage-actions{display:flex;gap:8px;flex-wrap:wrap}
.gw-form{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))}
.gw-form label{display:grid;gap:5px}
.gw-actions{display:flex;justify-content:flex-end;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px}
.gw-filters{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.gw-search{display:flex;align-items:center;gap:6px;flex:1;min-width:min(100%,220px)}
.gw-search svg{color:var(--text-muted)}
.gw-search .dc-input{flex:1}
.gw-table-wrap{overflow-x:auto}
.gw-n{text-align:right;font-variant-numeric:tabular-nums}
.gw-small{font-size:12.5px;color:var(--text-secondary)}
.gw-owe{color:var(--danger,#b91c1c);font-weight:600}
.gw-chips{display:inline-flex;gap:4px;flex-wrap:wrap}
.gw-detail-row>td{background:var(--hover);padding:0!important}
.gw-detail{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));padding:14px 16px}
.gw-detail-forms{display:grid;gap:12px;grid-column:1/-1;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))}
.gw-h{display:flex;align-items:center;gap:6px;margin:0 0 8px;font-size:13px;font-weight:600;color:var(--text)}
.gw-checks{list-style:none;margin:0;padding:0;display:grid;gap:6px;font-size:13px}
.gw-checks li{display:flex;gap:8px;align-items:flex-start}
.gw-checks li[data-ok='1'] svg{color:var(--success,#15803d)}
.gw-checks li[data-ok='0'] svg{color:var(--danger,#b91c1c)}
.gw-checks svg{flex-shrink:0;margin-top:2px}
.gw-marks{display:grid;gap:4px;grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}
.gw-mark{display:flex;justify-content:space-between;gap:6px;padding:4px 8px;border:1px solid var(--border);border-radius:6px;font-size:12.5px;background:var(--card);min-width:0}
.gw-mark[data-state='fail']{background:color-mix(in srgb,var(--danger,#b91c1c) 10%,var(--card))}
.gw-mark[data-state='missing']{background:color-mix(in srgb,var(--warning,#b45309) 10%,var(--card))}
.gw-box{display:grid;gap:10px;align-content:start;padding:12px 14px;border:1px solid var(--border);border-radius:var(--radius);background:var(--card)}
.gw-radio{display:grid;gap:4px;font-size:13px}
.gw-radio label,.gw-inline{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text);cursor:pointer}
.gw-radio input,.gw-inline input{accent-color:var(--primary)}
.gw-picklist{border:1px solid var(--border);border-radius:var(--radius-sm);max-height:240px;overflow:auto}
.gw-pick{display:flex;gap:8px;align-items:center;padding:7px 10px;border-bottom:1px solid var(--border);font-size:13px;cursor:pointer}
.gw-pick:last-child{border-bottom:0}
.gw-tag{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--border);background:var(--card);border-radius:999px;padding:3px 10px;font:inherit;font-size:12.5px;cursor:pointer;color:var(--text)}
.gw-rules{display:grid;gap:10px}
.gw-rule{border:1px solid var(--border);border-radius:var(--radius);padding:12px 14px}
.gw-rule[data-on='1']{background:var(--primary-tint)}
.gw-rule-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
.gw-rule-body{display:flex;gap:16px;align-items:flex-end;flex-wrap:wrap;margin-top:10px}
.gw-inline-field{display:grid;gap:4px;margin-top:10px}
.gw-rule-body .gw-inline-field{margin-top:0}
.gw-bulk{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:10px 12px;border:1px solid var(--border);border-radius:var(--radius);background:var(--primary-tint);font-size:13px}
.gw-bulk-item{display:inline-flex;align-items:center;gap:4px}
.gw-gown{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap;padding:12px 16px}
.gw-gown label{display:grid;gap:4px}
.gw-seg{display:inline-flex;border:1px solid var(--border);border-radius:999px;padding:3px;gap:2px;flex-wrap:wrap}
.gw-seg-btn{border:0;background:transparent;color:var(--text-secondary);font:inherit;font-size:13px;padding:5px 12px;border-radius:999px;cursor:pointer}
.gw-seg-btn.is-on{background:var(--primary-tint);color:var(--primary);font-weight:600}
`;

