import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import API from "../../api";
import UpgradePrompt from "../../components/UpgradePrompt";
import { errText, isModuleNotLicensed, useCourseLabel, useDebounced } from "./lmsUtil";
import { Building2, GraduationCap, Lock } from "lucide-react";
import { EmptyState } from "../../components/dashboard/DashboardKit";
import { C, LmsPage, Notice, Pager, Skeleton, StatusBadge, Tabs, useAsk, withConfirm } from "./lmsKit";
import useLmsLicence from "../../hooks/useLmsLicence";

/* Staff side of the LMS (L2.6): "My courses", create (optionally from a template), publish / archive,
   submit for approval, and (for reviewers) the approval queue.
   Backend: GET/POST /lms/courses, PATCH/DELETE /lms/courses/:id, POST /lms/courses/from-template,
   GET /lms/course-templates, POST /lms/courses/:id/{submit,withdraw-submission,approve,return},
   GET /lms/course-approvals, GET /lms/me/permissions.
   The server enforces every rule; buttons here only offer what the course's current status allows.
   The school's "approval required" setting is not exposed to teachers, so a Publish that the server
   answers with APPROVAL_REQUIRED switches that course to "Submit for approval". */

const PAGE_SIZE = 10;

/* Declared at module level so the button keeps focus when the list re-renders. */
function B({ onClick, children, primary, danger, disabled }) {
  return <button type="button" className={`dc-btn ${primary ? "dc-btn-primary" : "dc-btn-secondary"}${danger ? " lms-btn-danger" : ""}`} disabled={disabled} onClick={onClick}>{children}</button>;
}
const thisYear = new Date().getFullYear();

/* Per-course links, grouped. Same conditions as before: licence flags and course status decide what shows. */
const courseLinks = (c, on) => [
  [c.status !== "archived", "Teach", "lessons", "Lessons"],
  [c.status !== "archived", "Teach", "enrolments", "Students"],
  [c.status !== "archived", "Teach", "assignments", "Assignments"],
  [c.status !== "archived", "Teach", "marking", "Marking"],
  [c.status !== "archived", "Teach", "quizzes", "Quizzes"],
  [c.status !== "archived", "Teach", "questions", "Questions"],
  [c.status !== "archived", "Teach", "rubrics", "Rubrics"],
  [c.status !== "archived", "Teach", "gradebook", "Gradebook"],
  [c.status !== "archived", "Engage", "announcements", "Announcements"],
  [c.status === "published", "Engage", "help", "Help requests"],
  [on.discussions && c.status !== "archived", "Engage", "discussions", "Discussions"],
  [on.discussions && c.status !== "archived", "Engage", "groups", "Groups"],
  [on.discussions && c.status !== "archived", "Engage", "peer-review", "Peer review"],
  [on.paths && c.status !== "archived", "Engage", "paths", "Learning paths"],
  [on.outcomes && c.status !== "archived", "Insight", "outcomes", "Outcome mastery"],
  [on.analytics && c.status !== "archived", "Insight", "attention", "Attention"],
  [c.status !== "archived", "Insight", "reports", "Reports"],
].filter((x) => x[0]);
const LINK_GROUPS = ["Teach", "Engage", "Insight"];

function CourseLinks({ c, on }) {
  const all = courseLinks(c, on);
  if (!all.length) return null;
  return (
    <div className="lms-course-links">
      {LINK_GROUPS.map((g) => {
        const xs = all.filter((x) => x[1] === g);
        return xs.length ? (
          <div key={g} className="lms-course-linkrow">
            <span className="lms-course-linkgroup">{g}</span>
            <span className="lms-course-chips">{xs.map(([, , k, t]) => <Link key={k} className="lms-chip-link" to={`/teacher/courses/${c.id}/${k}`}>{t}</Link>)}</span>
          </div>
        ) : null;
      })}
    </div>
  );
}


function CreateForm({ label, canTemplate, onCreated, onCancel }) {
  const [f, setF] = useState({ code: "", title: "", academicYear: String(thisYear), className: "", visibility: "enrolled_only", templateId: "" });
  const [templates, setTemplates] = useState([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState(null);
  useEffect(() => {
    if (!canTemplate) return undefined;
    let alive = true;
    API.get("/lms/course-templates", { params: { pageSize: 50 } }).then((r) => { if (alive) setTemplates(r.data.items || []); }).catch(() => {});
    return () => { alive = false; };
  }, [canTemplate]);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault(); setSaving(true); setErr(null);
    const body = { code: f.code, title: f.title, academicYear: Number(f.academicYear), visibility: f.visibility };
    if (f.className.trim()) body.className = f.className.trim();
    try {
      if (f.templateId) await API.post("/lms/courses/from-template", { ...body, templateId: Number(f.templateId) });
      else await API.post("/lms/courses", body);
      onCreated();
    } catch (ex) { setErr(errText(ex)); } finally { setSaving(false); }
  };

  return (
    <form onSubmit={submit} className="lms-box" style={{ marginBottom: 16 }} aria-label={`New ${label.one.toLowerCase()}`}>
      <h2 style={{ margin: "0 0 4px" }}>New {label.one.toLowerCase()}</h2>
      <div className="dc-form-2" style={{ gap: 12 }}>
        <div><label className="lms-label" htmlFor="c-code">Code</label><input id="c-code" required maxLength={30} value={f.code} onChange={set("code")} placeholder="e.g. BIO101" className="dc-input" style={{ width: "100%" }} /></div>
        <div><label className="lms-label" htmlFor="c-title">Title</label><input id="c-title" required minLength={3} maxLength={200} value={f.title} onChange={set("title")} className="dc-input" style={{ width: "100%" }} /></div>
        <div><label className="lms-label" htmlFor="c-year">Academic year</label><input id="c-year" required type="number" min={2000} max={2100} value={f.academicYear} onChange={set("academicYear")} className="dc-input" style={{ width: "100%" }} /></div>
        <div><label className="lms-label" htmlFor="c-class">Class (optional)</label><input id="c-class" maxLength={100} value={f.className} onChange={set("className")} placeholder="e.g. Form 3 North" className="dc-input" style={{ width: "100%" }} /></div>
        <div>
          <label className="lms-label" htmlFor="c-vis">Who can find it</label>
          <select id="c-vis" value={f.visibility} onChange={set("visibility")} className="dc-select" style={{ width: "100%" }}>
            <option value="enrolled_only">Only people I enrol</option>
            <option value="listed">Listed: students can browse and join</option>
          </select>
        </div>
        {templates.length > 0 && (
          <div>
            <label className="lms-label" htmlFor="c-tpl">Start from a template</label>
            <select id="c-tpl" value={f.templateId} onChange={set("templateId")} className="dc-select" style={{ width: "100%" }}>
              <option value="">Blank</option>
              {templates.map((t) => <option key={t.id} value={t.id}>{t.name}{t.shared ? " (school)" : ""}</option>)}
            </select>
          </div>
        )}
      </div>
      {err && <p role="alert" style={{ color: C.bad, fontSize: 14, margin: "10px 0 0" }}>{err}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
        <button type="submit" className="dc-btn dc-btn-primary" disabled={saving}>{saving ? "Saving…" : "Create draft"}</button>
        <button type="button" className="dc-btn dc-btn-secondary" onClick={onCancel} disabled={saving}>Cancel</button>
      </div>
    </form>
  );
}

function MyCourses({ label, perms, setMsg }) {
  const analyticsOn = useLmsLicence().flags.includes("lms_analytics"); // Attention list (S112); the server enforces the flag anyway
  const outcomesOn = useLmsLicence().flags.includes("lms_competency"); // Outcome mastery link (S115); the server enforces flag + permission anyway
  const pathsOn = useLmsLicence().flags.includes("lms_paths"); // Learning paths link (S114); the server enforces the flag anyway
  const discussionsOn = useLmsLicence().flags.includes("lms_discussions"); // Discussions + Groups belong to the Standard tier (A241); the server enforces it anyway
  const on = { analytics: analyticsOn, outcomes: outcomesOn, paths: pathsOn, discussions: discussionsOn };
  const ask = useAsk();
  const [q, setQ] = useState(""); const dq = useDebounced(q);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, pageSize: PAGE_SIZE });
  const [state, setState] = useState("loading");
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [needsApproval, setNeedsApproval] = useState(() => new Set()); // course ids the server said must go through approval
  useEffect(() => { setPage(1); }, [dq, status]);

  const load = useCallback(async () => {
    setState((s) => (s === "ready" ? s : "loading"));
    try {
      const r = await API.get("/lms/courses", { params: { q: dq || undefined, status: status || undefined, page, pageSize: PAGE_SIZE } });
      setData({ items: r.data.items || [], total: r.data.total || 0, pageSize: r.data.pageSize || PAGE_SIZE }); setState("ready");
    } catch (e) {
      if (isModuleNotLicensed(e)) setState("unlicensed");
      else { setMsg({ ok: false, text: errText(e, `Could not load ${label.many.toLowerCase()}.`) }); setState("error"); }
    }
  }, [dq, status, page, label.many, setMsg]);
  useEffect(() => { load(); }, [load]);

  const run = async (c, fn, okText) => {
    setBusyId(c.id); setMsg(null);
    try { await fn(); setMsg({ ok: true, text: okText }); await load(); }
    catch (e) {
      if (e?.response?.data?.code === "APPROVAL_REQUIRED") {
        setNeedsApproval((s) => new Set(s).add(c.id));
        setMsg({ ok: false, text: "Your school needs this to be approved first. Use “Submit for approval”." });
      } else setMsg({ ok: false, text: errText(e) });
    } finally { setBusyId(null); }
  };
  const setStatusTo = (c, to, okText) => run(c, () => API.patch(`/lms/courses/${c.id}`, { status: to }), okText);
  const post = (c, path, okText) => run(c, () => API.post(`/lms/courses/${c.id}/${path}`), okText);

  if (state === "unlicensed") return <UpgradePrompt module="lms" />;

  return (
    <>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 14 }}>
        <div style={{ flex: "1 1 220px" }}>
          <label htmlFor="lms-t-q" className="lms-label" style={{ margin: "0 0 4px" }}>Search</label>
          <input id="lms-t-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} placeholder="Title or code" className="dc-input" style={{ width: "100%" }} />
        </div>
        <div>
          <label htmlFor="lms-t-st" className="lms-label" style={{ margin: "0 0 4px" }}>Status</label>
          <select id="lms-t-st" value={status} onChange={(e) => setStatus(e.target.value)} className="dc-select">
            <option value="">All</option><option value="draft">Draft</option><option value="pending">Waiting for approval</option><option value="published">Published</option><option value="archived">Archived</option>
          </select>
        </div>
        {analyticsOn && perms.has("lms.analytics.department") && <Link to="/teacher/department" className="dc-btn dc-btn-secondary"><Building2 size={15} />Department view</Link>}
        {perms.has("lms.course.create") && !creating && <button type="button" className="dc-btn dc-btn-primary" onClick={() => setCreating(true)}>New {label.one.toLowerCase()}</button>}
      </div>
      {creating && <CreateForm label={label} canTemplate={perms.has("lms.course.create")} onCancel={() => setCreating(false)} onCreated={() => { setCreating(false); setMsg({ ok: true, text: "Draft created." }); load(); }} />}
      {state === "loading" ? <Skeleton /> : state === "error" ? <button type="button" className="dc-btn dc-btn-secondary" onClick={load}>Try again</button> : data.items.length === 0 ? (
        <p style={{ color: C.muted }}>{dq || status ? "Nothing matches." : `You have no ${label.many.toLowerCase()} yet.`}</p>
      ) : (
        <ul style={{ padding: 0, margin: 0, display: "grid", gap: 10 }}>
          {data.items.map((c) => (
            <li key={c.id} className="lms-box" style={{ listStyle: "none" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
                <div style={{ minWidth: 0 }}>
                  <h3 className="lms-course-title">{c.title}</h3>
                  <div className="lms-course-meta">{c.code} · {c.academicYear}{c.className ? ` · ${c.className}` : ""}{c.myRole === "co_teacher" ? " · co-teacher" : ""}</div>
                </div>
                <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  {c.visibility && <span style={{ fontSize: 12, color: C.muted }}>{c.visibility === "listed" ? "Students can browse and join" : "Only people you enrol"}</span>}
                  <StatusBadge status={c.status} />
                </span>
              </div>
              <CourseLinks c={c} on={on} />
              <div className="lms-course-actions">
                {c.status !== "archived" && c.visibility && <button type="button" className="dc-btn dc-btn-secondary" disabled={busyId === c.id}
                  onClick={() => run(c, () => API.patch(`/lms/courses/${c.id}`, { visibility: c.visibility === "listed" ? "enrolled_only" : "listed" }), c.visibility === "listed" ? "Students can no longer browse this course." : "Students can now find this course under Browse.")}>
                  {c.visibility === "listed" ? "Hide from Browse" : "Show in Browse"}</button>}
                {c.status === "draft" && (needsApproval.has(c.id)
                  ? <B disabled={busyId === c.id} primary onClick={() => post(c, "submit", "Submitted for approval.")}>Submit for approval</B>
                  : <B disabled={busyId === c.id} primary onClick={() => setStatusTo(c, "published", "Published.")}>Publish</B>)}
                {c.status === "pending" && <B disabled={busyId === c.id} onClick={() => post(c, "withdraw-submission", "Submission withdrawn.")}>Withdraw submission</B>}
                {c.status === "published" && <B disabled={busyId === c.id} onClick={() => setStatusTo(c, "draft", "Moved back to draft.")}>Unpublish</B>}
                {(c.status === "draft" || c.status === "published") && <B disabled={busyId === c.id} onClick={() => setStatusTo(c, "archived", "Archived.")}>Archive</B>}
                {c.status === "archived" && <B disabled={busyId === c.id} onClick={() => setStatusTo(c, "draft", "Restored as a draft.")}>Restore</B>}
                {(c.status === "draft" || c.status === "archived") && c.myRole !== "co_teacher" &&
                  <B danger disabled={busyId === c.id} onClick={async () => { if (await ask(`Delete “${c.title}”? This cannot be undone from here.`)) run(c, () => API.delete(`/lms/courses/${c.id}`), "Deleted."); }}>Delete</B>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} pageSize={data.pageSize} total={data.total} onPage={setPage} busy={state === "loading"} />
    </>
  );
}

function Approvals({ label, setMsg }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, pageSize: 20 });
  const [state, setState] = useState("loading");
  const [busyId, setBusyId] = useState(null);
  const [returning, setReturning] = useState(null); // { id, reason }
  const load = useCallback(async () => {
    setState((s) => (s === "ready" ? s : "loading"));
    try { const r = await API.get("/lms/course-approvals", { params: { page } }); setData({ items: r.data.items || [], total: r.data.total || 0, pageSize: r.data.pageSize || 20 }); setState("ready"); }
    catch (e) { setMsg({ ok: false, text: errText(e) }); setState("error"); }
  }, [page, setMsg]);
  useEffect(() => { load(); }, [load]);

  const decide = async (id, path, body, okText) => {
    setBusyId(id); setMsg(null);
    try { await API.post(`/lms/courses/${id}/${path}`, body); setMsg({ ok: true, text: okText }); setReturning(null); await load(); }
    catch (e) { setMsg({ ok: false, text: errText(e) }); } finally { setBusyId(null); }
  };

  if (state === "loading") return <Skeleton rows={2} />;
  if (state === "error") return <button type="button" className="dc-btn dc-btn-secondary" onClick={load}>Try again</button>;
  if (data.items.length === 0) return <p style={{ color: C.muted }}>No {label.many.toLowerCase()} are waiting for approval.</p>;
  return (
    <>
      <ul style={{ padding: 0, margin: 0, display: "grid", gap: 10 }}>
        {data.items.map((c) => (
          <li key={c.id} className="lms-box" style={{ listStyle: "none" }}>
            <h3 className="lms-course-title">{c.title}</h3>
            <div className="lms-course-meta" style={{ marginBottom: 12 }}>{c.code} · {c.academicYear}{c.className ? ` · ${c.className}` : ""}</div>
            {returning?.id === c.id ? (
              <div>
                <label htmlFor={`rr-${c.id}`} className="lms-label" style={{ margin: "0 0 4px" }}>Why is it being returned? The teacher will see this.</label>
                <textarea id={`rr-${c.id}`} rows={2} maxLength={500} value={returning.reason} onChange={(e) => setReturning({ id: c.id, reason: e.target.value })} className="dc-input dc-textarea" style={{ width: "100%" }} />
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button type="button" className="dc-btn dc-btn-primary" disabled={busyId === c.id || !returning.reason.trim()} onClick={() => decide(c.id, "return", { reason: returning.reason.trim() }, "Returned to the teacher.")}>Return</button>
                  <button type="button" className="dc-btn dc-btn-secondary" onClick={() => setReturning(null)}>Cancel</button>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="dc-btn dc-btn-primary" disabled={busyId === c.id} onClick={() => decide(c.id, "approve", {}, "Approved and published.")}>Approve</button>
                <button type="button" className="dc-btn dc-btn-secondary" disabled={busyId === c.id} onClick={() => setReturning({ id: c.id, reason: "" })}>Return…</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <Pager page={page} pageSize={data.pageSize} total={data.total} onPage={setPage} busy={false} />
    </>
  );
}

function TeacherCourses() {
  const label = useCourseLabel();
  const [tab, setTab] = useState("mine");
  const [perms, setPerms] = useState(new Set());
  const [permState, setPermState] = useState("loading"); // loading | ready | unlicensed | error
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    let alive = true;
    API.get("/lms/me/permissions")
      .then((r) => { if (alive) { setPerms(new Set(r.data.permissions || [])); setPermState("ready"); } })
      .catch((e) => { if (alive) setPermState(isModuleNotLicensed(e) ? "unlicensed" : "error"); });
    return () => { alive = false; };
  }, []);

  if (permState === "unlicensed") return <UpgradePrompt module="lms" />;
  if (permState === "loading") return <LmsPage back={null} title={label.many} Icon={GraduationCap}><Skeleton rows={2} /></LmsPage>;
  if (permState === "error") return <LmsPage back={null} title={label.many} Icon={GraduationCap}><Notice msg={{ ok: false, text: "Could not load. Please refresh the page." }} /></LmsPage>;
  if (!perms.has("lms.course.create") && !perms.has("lms.course.manage")) {
    return <LmsPage back={null} title={label.many} Icon={GraduationCap}><EmptyState Icon={Lock} title="No access" desc={`You do not have access to manage ${label.many.toLowerCase()}. Please ask your LMS administrator.`} /></LmsPage>;
  }
  const tabs = [["mine", `My ${label.many.toLowerCase()}`], ...(perms.has("lms.course.approve") ? [["approvals", "Approvals"]] : [])];
  return (
    <LmsPage back={null} title={label.many} desc={`Create, publish and manage your ${label.many.toLowerCase()}.`} Icon={GraduationCap}>
      {tabs.length > 1 && <Tabs tabs={tabs} value={tab} onChange={(t) => { setMsg(null); setTab(t); }} />}
      <Notice msg={msg} />
      {tab === "approvals" ? <Approvals label={label} setMsg={setMsg} /> : <MyCourses label={label} perms={perms} setMsg={setMsg} />}
    </LmsPage>
  );
}

export default withConfirm(TeacherCourses);
