import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api";
import UpgradePrompt, { isModuleNotLicensed } from "../components/UpgradePrompt";
import { ensureThemeTokens } from "../utils/themeTokens";
import {
  BookOpen, Save, Users, ShieldCheck, Type, ClipboardCheck, HardDrive, Library, AlertTriangle, CheckCircle2, Lock, Download,
} from "lucide-react";
import { Screen, PageHeader, Panel, Button, Skeleton, EmptyState } from "../components/dashboard/DashboardKit";

ensureThemeTokens();

/* LMS administration (L1.4): terminology, late policy, file limits, enrolment default,
   course approval, grading-scale reference, and HOD permission grants.
   Backend: /api/lms/* (protect -> requireModule('lms') -> requireLmsPermission). */

const TERMS = ["course", "section", "lesson", "assignment", "quiz", "student", "teacher"];
const GRANTABLE = [
  ["lms.course.approve", "Approve / return courses (HOD)"],
  ["lms.analytics.department", "View department analytics (HOD)"],
  ["lms.enrolment.manage", "Manage enrolment"],
  ["lms.gradebook.view", "View gradebooks"],
  ["lms.course.delete", "Delete courses"],
];
export default function LmsAdmin() {
  const navigate = useNavigate();
  const [state, setState] = useState("loading"); // loading | ready | unlicensed | forbidden | error
  const [refusal, setRefusal] = useState("");
  const [s, setS] = useState(null);
  const [scales, setScales] = useState([]);
  const [msg, setMsg] = useState(null); // { ok, text }
  const [saving, setSaving] = useState(false);
  const [grant, setGrant] = useState({ userSource: "Teachers", userId: "", codes: [] });

  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([API.get("/lms/settings"), API.get("/lms/grading-systems")]);
      setS(a.data.settings); setScales(b.data.gradingSystems || []); setState("ready");
    } catch (e) {
      if (isModuleNotLicensed(e)) setState("unlicensed");
      else if (e?.response?.status === 403) { setRefusal(e?.response?.data?.message || ""); setState("forbidden"); }
      else setState("error");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    setSaving(true); setMsg(null);
    try {
      const body = {
        terminology: s.terminology, gradingSystemId: s.gradingSystemId, lateSubmission: s.lateSubmission,
        latePenaltyPercent: Number(s.latePenaltyPercent), storageQuotaMb: Number(s.storageQuotaMb),
        files: { maxFileMb: Number(s.files.maxFileMb), allowedExtensions: s.files.allowedExtensions },
        enrolment: s.enrolment, courseApprovalRequired: !!s.courseApprovalRequired,
      };
      const r = await API.put("/lms/settings", body);
      setS(r.data.settings); setMsg({ ok: true, text: "Settings saved." });
    } catch (e) { setMsg({ ok: false, text: e?.response?.data?.message || "Could not save. Please try again." }); }
    finally { setSaving(false); }
  };

  const loadGrant = async () => {
    setMsg(null);
    try {
      const r = await API.get("/lms/grants", { params: { userSource: grant.userSource, userId: grant.userId } });
      setGrant((g) => ({ ...g, codes: r.data.permissionCodes }));
    } catch (e) { setMsg({ ok: false, text: e?.response?.data?.message || "Could not load permissions." }); }
  };
  const saveGrant = async () => {
    setMsg(null);
    try {
      await API.put("/lms/grants", { userSource: grant.userSource, userId: Number(grant.userId), permissionCodes: grant.codes });
      setMsg({ ok: true, text: "Permissions saved." });
    } catch (e) { setMsg({ ok: false, text: e?.response?.data?.message || "Could not save permissions." }); }
  };

  if (state === "loading") {
    return (
      <Screen>
        <PageHeader title="LMS settings" Icon={BookOpen} />
        <div className="dc-grid dc-grid-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="dc-panel"><div className="dc-panel-body" style={{ display: "grid", gap: 14 }}>
              <Skeleton w="40%" h={16} /><Skeleton h={38} /><Skeleton h={38} />
            </div></div>
          ))}
        </div>
      </Screen>
    );
  }
  if (state === "unlicensed") return <UpgradePrompt module="lms" onBack={() => navigate(-1)} />;
  if (state === "forbidden") {
    return (
      <Screen>
        <PageHeader title="LMS settings" Icon={BookOpen} />
        <Panel>
          <EmptyState Icon={Lock} title="You don't have permission to manage LMS settings"
            hint={`${refusal ? refusal + " " : ""}Platform (master) logins can't open school LMS settings. Sign in with the school's own admin account.`} />
        </Panel>
      </Screen>
    );
  }
  if (state === "error") {
    return (
      <Screen>
        <PageHeader title="LMS settings" Icon={BookOpen} />
        <div className="dc-alert" role="alert">
          <AlertTriangle size={16} />
          <span style={{ flex: 1 }}>Couldn't load LMS settings.</span>
          <Button size="sm" onClick={load}>Retry</Button>
        </div>
      </Screen>
    );
  }

  const set = (path, v) => setS((x) => { const n = JSON.parse(JSON.stringify(x)); let o = n; path.slice(0, -1).forEach((k) => { o = o[k]; }); o[path.at(-1)] = v; return n; });

  return (
    <Screen>
      <PageHeader
        title="LMS settings"
        Icon={BookOpen}
        desc="Terminology, grading, file limits and course rules for your learning platform."
        actions={
          <>
            <Button Icon={Library} onClick={() => navigate("/lms/department")}>Department dashboards</Button>
            <Button Icon={Users} onClick={() => navigate("/lms/guardian")}>Guardian links</Button>
            <Button variant="primary" Icon={Save} onClick={save} loading={saving} disabled={saving}>{saving ? "Saving…" : "Save settings"}</Button>
          </>
        }
      />

      <div aria-live="polite">
        {msg && (
          <div className={msg.ok ? "dc-inline" : "dc-alert"} role="status" style={{ marginBottom: 20, ...(msg.ok ? { background: "var(--success-tint)", borderColor: "color-mix(in srgb, var(--success) 35%, transparent)" } : null) }}>
            {msg.ok ? <CheckCircle2 size={16} color="var(--success)" /> : <AlertTriangle size={16} />}
            <span>{msg.text}</span>
          </div>
        )}
      </div>

      <div className="dc-grid dc-grid-2" style={{ marginBottom: 20 }}>
        <Panel title="Names used in your institution" Icon={Type} desc="What the LMS calls each thing across every screen." delay={0}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14 }}>
            {TERMS.map((k) => (
              <label key={k} className="dc-field" htmlFor={`t-${k}`}>
                <span className="dc-field-label">{k[0].toUpperCase() + k.slice(1)}</span>
                <input id={`t-${k}`} className="dc-input" maxLength={40} value={s.terminology[k]} onChange={(e) => set(["terminology", k], e.target.value)} />
              </label>
            ))}
          </div>
        </Panel>

        <Panel title="Assessment and grading" Icon={ClipboardCheck} delay={1}>
          <div style={{ display: "grid", gap: 14 }}>
            <label className="dc-field" htmlFor="gs">
              <span className="dc-field-label">Grading scale</span>
              <select id="gs" className="dc-select" value={s.gradingSystemId ?? ""} onChange={(e) => set(["gradingSystemId"], e.target.value ? Number(e.target.value) : null)}>
                <option value="">Not set</option>
                {scales.map((g) => <option key={g.id} value={g.id}>{g.systemName}</option>)}
              </select>
            </label>
            <label className="dc-field" htmlFor="late">
              <span className="dc-field-label">Late submissions</span>
              <select id="late" className="dc-select" value={s.lateSubmission} onChange={(e) => set(["lateSubmission"], e.target.value)}>
                <option value="accept">Accept</option><option value="penalise">Accept with a penalty</option><option value="block">Block</option>
              </select>
            </label>
            {s.lateSubmission === "penalise" && (
              <label className="dc-field" htmlFor="pen">
                <span className="dc-field-label">Penalty (%)</span>
                <input id="pen" type="number" min="0" max="100" className="dc-input" value={s.latePenaltyPercent} onChange={(e) => set(["latePenaltyPercent"], e.target.value)} />
              </label>
            )}
          </div>
        </Panel>

        <Panel title="Files and storage" Icon={HardDrive} delay={2}>
          <div className="dc-form-2">
            <label className="dc-field" htmlFor="mf">
              <span className="dc-field-label">Largest file (MB)</span>
              <input id="mf" type="number" min="1" max="200" className="dc-input" value={s.files.maxFileMb} onChange={(e) => set(["files", "maxFileMb"], e.target.value)} />
            </label>
            <label className="dc-field" htmlFor="q">
              <span className="dc-field-label">Storage quota (MB)</span>
              <input id="q" type="number" min="1" className="dc-input" value={s.storageQuotaMb} onChange={(e) => set(["storageQuotaMb"], e.target.value)} />
            </label>
            <label className="dc-field" htmlFor="ext" style={{ gridColumn: "1 / -1" }}>
              <span className="dc-field-label">Allowed file types</span>
              <input id="ext" className="dc-input" value={s.files.allowedExtensions.join(", ")} onChange={(e) => set(["files", "allowedExtensions"], e.target.value.split(",").map((x) => x.trim()).filter(Boolean))} />
              <span className="dc-field-hint">Comma separated, e.g. pdf, docx, png</span>
            </label>
          </div>
        </Panel>

        <Panel title="Courses" Icon={BookOpen} delay={3}>
          <div style={{ display: "grid", gap: 14 }}>
            <label className="dc-field" htmlFor="em">
              <span className="dc-field-label">Default enrolment</span>
              <select id="em" className="dc-select" value={s.enrolment.defaultMode} onChange={(e) => set(["enrolment", "defaultMode"], e.target.value)}>
                <option value="closed">Closed (staff enrol learners)</option><option value="approval">Needs approval</option><option value="open">Open</option>
              </select>
            </label>
            <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14, cursor: "pointer" }}>
              <input type="checkbox" checked={!!s.courseApprovalRequired} onChange={(e) => set(["courseApprovalRequired"], e.target.checked)} style={{ marginTop: 3 }} />
              <span>Courses must be approved by a head of department before publishing</span>
            </label>
          </div>
        </Panel>
      </div>

      <Panel
        title="Extra permissions"
        Icon={ShieldCheck}
        desc="Teachers can already create and manage their own courses. Grant more here, for example to heads of department. Saving replaces the person's whole list."
        delay={4}
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14, alignItems: "end" }}>
          <label className="dc-field" htmlFor="gsrc">
            <span className="dc-field-label">Account type</span>
            <select id="gsrc" className="dc-select" value={grant.userSource} onChange={(e) => setGrant({ userSource: e.target.value, userId: "", codes: [] })}>
              <option value="Teachers">Teacher</option><option value="Users">Staff / admin user</option>
            </select>
          </label>
          <label className="dc-field" htmlFor="gid">
            <span className="dc-field-label">Account ID</span>
            <input id="gid" type="number" min="1" className="dc-input" value={grant.userId} onChange={(e) => setGrant({ ...grant, userId: e.target.value })} placeholder="From the Teachers or Users page" />
          </label>
          <div><Button Icon={Download} onClick={loadGrant} disabled={!grant.userId}>Load current permissions</Button></div>
        </div>

        <hr className="dc-divider" />

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 10 }}>
          {GRANTABLE.map(([code, text]) => (
            <label key={code} className="dc-inline" style={{ cursor: "pointer", gap: 10 }}>
              <input type="checkbox" checked={grant.codes.includes(code)} onChange={(e) => setGrant((g) => ({ ...g, codes: e.target.checked ? [...g.codes, code] : g.codes.filter((c) => c !== code) }))} />
              <span style={{ fontSize: 13.5 }}>{text}</span>
            </label>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
          <Button variant="primary" Icon={Save} onClick={saveGrant} disabled={!grant.userId}>Save permissions</Button>
        </div>
      </Panel>
    </Screen>
  );
}
