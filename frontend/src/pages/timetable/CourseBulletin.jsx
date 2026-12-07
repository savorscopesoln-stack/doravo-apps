import React, { useCallback, useEffect, useState } from "react";
import { BookMarked, AlertTriangle, CheckCircle2, Save, Plus, Trash2, Pencil, Users, X } from "lucide-react";
import API from "../../api";
import { Screen, PageHeader, Panel, Button, EmptyState, Skeleton, Tabs } from "../../components/dashboard/DashboardKit";
import { TT_CSS, WeekAgenda } from "../../components/timetable/TimetableGrid";
import { DAY_NAMES } from "../../utils/timetableView";

/* =========================================================================
   COURSE BULLETIN  (/course-bulletin, page "Timetable")
   Multi-course institutions: the academic bulletin of course offerings, each
   with fixed weekly meetings (day, time, venue), capacity, credits and
   optionally the classes / programmes it is open to. Students register from
   their portal (Course registration); the server refuses a course that is
   full, closed, not for their class, over the credit limit, or that clashes
   with one already taken (backend utils/courseRegistration.js).
     Courses        add / edit / close courses; the week at a glance
     Registration   open or close registration, dates, credit and course limits
     Registrations  who registered for a course; add or remove by hand
     Clashes        overlapping meetings that share a lecturer, venue or students
========================================================================= */

const CSS = `
${TT_CSS}
.cb-row { display: flex; gap: 12px; flex-wrap: wrap; align-items: flex-end; }
.cb-row .dc-field { flex: 1 1 160px; }
.cb-row .dc-field.cb-narrow { flex: 0 1 120px; }
.cb-meet { display: grid; grid-template-columns: 150px 110px 110px minmax(120px,1fr) 130px auto; gap: 8px; align-items: center; margin-top: 8px; }
@media (max-width: 900px) { .cb-meet { grid-template-columns: 1fr 1fr; } }
.cb-ok { display: inline-flex; gap: 8px; align-items: center; padding: 8px 12px; border-radius: 10px; background: var(--success-tint); color: var(--success); font-size: 13px; }
.cb-bar { display: flex; gap: 10px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
.cb-note { font-size: 12.5px; color: var(--text-muted); margin: 8px 0 0; line-height: 1.5; }
.dc-table td.cb-wrap { white-space: normal; min-width: 200px; }
.cb-chip { display: inline-block; font-size: 11.5px; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--border); color: var(--text-secondary); margin: 1px 4px 1px 0; }
.cb-chip[data-tone="off"] { background: var(--hover); color: var(--text-muted); }
.cb-chip[data-tone="full"] { background: var(--warning-tint); color: var(--warning); border-color: transparent; }
.cb-classes { display: flex; gap: 6px; flex-wrap: wrap; }
.cb-pick { border: 1px solid var(--border); background: var(--card); color: var(--text-secondary); border-radius: 999px; padding: 4px 10px; font: inherit; font-size: 12.5px; cursor: pointer; }
.cb-pick[aria-pressed="true"] { border-color: var(--primary); background: var(--primary-tint); color: var(--primary); font-weight: 600; }
`;

const blankCourse = () => ({ id: null, code: "", title: "", credits: 3, capacity: "", teacherId: "", period: "", description: "", classes: [], active: true, meetings: [{ day: "Monday", start: "08:00", end: "10:00", venue: "", kind: "Lecture" }] });
const meetText = (m) => `${m.day.slice(0, 3)} ${m.start}–${m.end}${m.venue ? ` ${m.venue}` : ""}`;

export default function CourseBulletin() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("courses");
  const [form, setForm] = useState(null);
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [regCourse, setRegCourse] = useState("");
  const [regs, setRegs] = useState(null);
  const [classes, setClasses] = useState([]);
  const [addClass, setAddClass] = useState("");
  const [addStudents, setAddStudents] = useState([]);
  const [addStudent, setAddStudent] = useState("");

  const flash = (m) => { setNotice(m); setError(""); };
  const fail = (e, m) => { setError(e?.response?.data?.message || m); setNotice(""); };

  const load = useCallback(async () => {
    try {
      const r = await API.get("/timetable/bulletin");
      setData(r.data);
      setSettings(r.data.settings);
    } catch (e) { fail(e, "Could not load the course bulletin."); }
  }, []);
  useEffect(() => { load(); API.get("/student-classes").then((r) => setClasses((r.data || []).map((x) => x.studentClass).filter(Boolean))).catch(() => {}); }, [load]);

  const loadRegs = useCallback(async (id) => {
    if (!id) { setRegs(null); return; }
    try { const r = await API.get(`/timetable/offerings/${id}/registrations`); setRegs(r.data.registrations || []); } catch (e) { fail(e, "Could not load the registrations."); }
  }, []);
  useEffect(() => { loadRegs(regCourse); }, [regCourse, loadRegs]);
  useEffect(() => {
    if (!addClass) { setAddStudents([]); return; }
    API.get("/students", { params: { classLevel: addClass } }).then((r) => setAddStudents(Array.isArray(r.data) ? r.data : r.data?.students || [])).catch(() => setAddStudents([]));
  }, [addClass]);

  const saveCourse = async () => {
    setBusy(true);
    try {
      const body = { ...form, capacity: form.capacity === "" ? null : Number(form.capacity), teacherId: form.teacherId ? Number(form.teacherId) : null };
      if (form.id) await API.put(`/timetable/offerings/${form.id}`, body); else await API.post("/timetable/offerings", body);
      flash(`${form.code.toUpperCase()} saved.`);
      setForm(null);
      await load();
    } catch (e) { fail(e, "Could not save the course."); } finally { setBusy(false); }
  };
  const deleteCourse = async (o) => {
    try { await API.delete(`/timetable/offerings/${o.id}`); flash(`${o.code} deleted.`); load(); } catch (e) { fail(e, "Could not delete the course."); }
  };
  const saveSettings = async () => {
    setBusy(true);
    try { const r = await API.put("/timetable/bulletin/settings", settings); setSettings(r.data.settings); flash("Registration settings saved."); load(); } catch (e) { fail(e, "Could not save the settings."); } finally { setBusy(false); }
  };
  const addReg = async (override = false) => {
    try {
      const r = await API.post(`/timetable/offerings/${regCourse}/registrations`, { studentId: Number(addStudent), override });
      flash(r.data.overridden ? `Registered despite: ${r.data.overridden}` : "Registered.");
      setAddStudent(""); loadRegs(regCourse); load();
    } catch (e) {
      if (e?.response?.status === 409 && !override) setError(`${e.response.data.message} Use "Register anyway" to override.`);
      else fail(e, "Could not register the student.");
    }
  };
  const setM = (i, patch) => setForm((f) => ({ ...f, meetings: f.meetings.map((m, j) => (j === i ? { ...m, ...patch } : m)) }));

  if (!data) return <Screen><style>{CSS}</style><PageHeader title="Course bulletin" Icon={BookMarked} />{error ? <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div> : <Panel><Skeleton h={200} /></Panel>}</Screen>;

  const offerings = data.offerings || [];
  const teachers = data.catalog?.teachers || [];
  const week = offerings.filter((o) => o.active).flatMap((o) => o.meetings.map((m) => ({ ...m, code: o.code, title: o.title })));

  return (
    <Screen>
      <style>{CSS}</style>
      <PageHeader title="Course bulletin" desc="Courses on offer with their weekly meeting times. Students register from their portal; clashes, full courses and limits are refused automatically." Icon={BookMarked}
        actions={<span className="cb-chip" data-tone={settings?.registrationOpen ? undefined : "off"}>{settings?.registrationOpen ? "Registration open" : "Registration closed"}</span>} />
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
      {notice && <div className="cb-ok" role="status" style={{ marginBottom: 12 }}><CheckCircle2 size={15} />{notice}</div>}

      <Tabs value={tab} onChange={setTab} tabs={[{ key: "courses", label: `Courses (${offerings.length})` }, { key: "settings", label: "Registration" }, { key: "regs", label: "Registrations" }, { key: "clashes", label: `Clashes (${(data.clashes || []).length})` }]} />
      <div style={{ height: 14 }} />

      {tab === "courses" && (
        <>
          {form && (
            <Panel title={form.id ? `Edit ${form.code}` : "New course"}>
              <div className="cb-row">
                <label className="dc-field cb-narrow" htmlFor="cb-code"><span className="dc-field-label">Code</span><input id="cb-code" className="dc-input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="EDU 201" /></label>
                <label className="dc-field" htmlFor="cb-title"><span className="dc-field-label">Title</span><input id="cb-title" className="dc-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
                <label className="dc-field cb-narrow" htmlFor="cb-credits"><span className="dc-field-label">Credits</span><input id="cb-credits" className="dc-input" type="number" min="0" max="60" step="0.5" value={form.credits} onChange={(e) => setForm({ ...form, credits: e.target.value })} /></label>
                <label className="dc-field cb-narrow" htmlFor="cb-cap"><span className="dc-field-label">Capacity</span><input id="cb-cap" className="dc-input" type="number" min="1" placeholder="No limit" value={form.capacity ?? ""} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></label>
              </div>
              <div className="cb-row" style={{ marginTop: 12 }}>
                <label className="dc-field" htmlFor="cb-teacher"><span className="dc-field-label">Lecturer</span>
                  <select id="cb-teacher" className="dc-select" value={form.teacherId || ""} onChange={(e) => setForm({ ...form, teacherId: e.target.value })}>
                    <option value="">Not set</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </label>
                <label className="dc-field" htmlFor="cb-period"><span className="dc-field-label">Semester / term</span><input id="cb-period" className="dc-input" placeholder="e.g. Semester 1 2027" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} /></label>
                <label className="dc-field cb-narrow" htmlFor="cb-active"><span className="dc-field-label">Status</span>
                  <select id="cb-active" className="dc-select" value={form.active ? "1" : "0"} onChange={(e) => setForm({ ...form, active: e.target.value === "1" })}><option value="1">Open</option><option value="0">Closed</option></select>
                </label>
              </div>
              <div style={{ marginTop: 14 }}>
                <span className="dc-field-label">Open to (leave empty for every class)</span>
                <div className="cb-classes" style={{ marginTop: 6 }}>
                  {classes.map((c) => { const on = form.classes.includes(c); return <button key={c} type="button" className="cb-pick" aria-pressed={on} onClick={() => setForm({ ...form, classes: on ? form.classes.filter((x) => x !== c) : [...form.classes, c] })}>{c}</button>; })}
                </div>
              </div>
              <div style={{ marginTop: 14 }}>
                <span className="dc-field-label">Weekly meetings</span>
                {form.meetings.map((m, i) => (
                  <div key={i} className="cb-meet">
                    <select className="dc-select" aria-label="Day" value={m.day} onChange={(e) => setM(i, { day: e.target.value })}>{DAY_NAMES.map((d) => <option key={d}>{d}</option>)}</select>
                    <input className="dc-input" type="time" aria-label="Starts" value={m.start} onChange={(e) => setM(i, { start: e.target.value })} />
                    <input className="dc-input" type="time" aria-label="Ends" value={m.end} onChange={(e) => setM(i, { end: e.target.value })} />
                    <input className="dc-input" aria-label="Venue" placeholder="Venue" value={m.venue} onChange={(e) => setM(i, { venue: e.target.value })} />
                    <select className="dc-select" aria-label="Type" value={m.kind} onChange={(e) => setM(i, { kind: e.target.value })}>{["Lecture", "Tutorial", "Practical", "Seminar", "Lab"].map((k) => <option key={k}>{k}</option>)}</select>
                    <Button size="sm" variant="ghost" Icon={Trash2} aria-label="Remove meeting" disabled={form.meetings.length === 1} onClick={() => setForm({ ...form, meetings: form.meetings.filter((_, j) => j !== i) })} />
                  </div>
                ))}
                <div style={{ marginTop: 8 }}><Button size="sm" Icon={Plus} onClick={() => setForm({ ...form, meetings: [...form.meetings, { day: "Wednesday", start: "08:00", end: "09:00", venue: "", kind: "Tutorial" }] })}>Add meeting</Button></div>
              </div>
              <div className="cb-bar" style={{ marginTop: 16 }}>
                <span className="cb-note">Two meetings of one course may not overlap.</span>
                <div className="cb-row"><Button variant="ghost" Icon={X} onClick={() => setForm(null)}>Cancel</Button><Button variant="primary" Icon={Save} loading={busy} onClick={saveCourse}>Save course</Button></div>
              </div>
            </Panel>
          )}
          <Panel title="Courses" actions={!form && <Button variant="primary" Icon={Plus} onClick={() => setForm(blankCourse())}>New course</Button>}>
            {offerings.length === 0 ? <EmptyState Icon={BookMarked} title="No courses yet" hint="Add the courses on offer this semester with their weekly meeting times." /> : (
              <div style={{ overflowX: "auto" }}>
                <table className="dc-table" aria-label="Course bulletin">
                  <thead><tr><th>Code</th><th>Title</th><th>Credits</th><th>Meetings</th><th>Lecturer</th><th>Registered</th><th>Status</th><th /></tr></thead>
                  <tbody>{offerings.map((o) => (
                    <tr key={o.id}>
                      <td>{o.code}</td>
                      <td className="cb-wrap">{o.title}{o.classes.length > 0 && <div>{o.classes.map((c) => <span key={c} className="cb-chip">{c}</span>)}</div>}</td>
                      <td>{o.credits}</td>
                      <td className="cb-wrap">{o.meetings.map(meetText).join("; ")}</td>
                      <td>{o.teacherName || "—"}</td>
                      <td>{o.registered}{o.capacity ? ` / ${o.capacity}` : ""}</td>
                      <td>{!o.active ? <span className="cb-chip" data-tone="off">Closed</span> : o.capacity && o.registered >= o.capacity ? <span className="cb-chip" data-tone="full">Full</span> : <span className="cb-chip">Open</span>}</td>
                      <td><div className="cb-row" style={{ flexWrap: "nowrap" }}>
                        <Button size="sm" variant="ghost" Icon={Pencil} aria-label={`Edit ${o.code}`} onClick={() => setForm({ ...o, capacity: o.capacity ?? "", teacherId: o.teacherId ? String(o.teacherId) : "" })} />
                        <Button size="sm" variant="ghost" Icon={Users} aria-label={`Registrations for ${o.code}`} onClick={() => { setRegCourse(String(o.id)); setTab("regs"); }} />
                        <Button size="sm" variant="ghost" Icon={Trash2} aria-label={`Delete ${o.code}`} onClick={() => deleteCourse(o)} />
                      </div></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </Panel>
          {week.length > 0 && <Panel title="The week at a glance" desc="Every open course meeting."><WeekAgenda rows={week} /></Panel>}
        </>
      )}

      {tab === "settings" && settings && (
        <Panel title="Registration" desc="Students can register only while registration is open and between the dates (if set).">
          <div className="cb-row">
            <label className="dc-field" htmlFor="cb-open"><span className="dc-field-label">Registration</span>
              <select id="cb-open" className="dc-select" value={settings.registrationOpen ? "1" : "0"} onChange={(e) => setSettings({ ...settings, registrationOpen: e.target.value === "1" })}><option value="1">Open</option><option value="0">Closed</option></select>
            </label>
            <label className="dc-field" htmlFor="cb-from"><span className="dc-field-label">Opens on</span><input id="cb-from" className="dc-input" type="date" value={settings.opensOn || ""} onChange={(e) => setSettings({ ...settings, opensOn: e.target.value || null })} /></label>
            <label className="dc-field" htmlFor="cb-to"><span className="dc-field-label">Closes on</span><input id="cb-to" className="dc-input" type="date" value={settings.closesOn || ""} onChange={(e) => setSettings({ ...settings, closesOn: e.target.value || null })} /></label>
          </div>
          <div className="cb-row" style={{ marginTop: 12 }}>
            <label className="dc-field" htmlFor="cb-mc"><span className="dc-field-label">Most credits per student</span><input id="cb-mc" className="dc-input" type="number" min="0" placeholder="No limit" value={settings.maxCredits || ""} onChange={(e) => setSettings({ ...settings, maxCredits: Number(e.target.value) || 0 })} /></label>
            <label className="dc-field" htmlFor="cb-mn"><span className="dc-field-label">Most courses per student</span><input id="cb-mn" className="dc-input" type="number" min="0" placeholder="No limit" value={settings.maxCourses || ""} onChange={(e) => setSettings({ ...settings, maxCourses: Number(e.target.value) || 0 })} /></label>
            <label className="dc-field" htmlFor="cb-drop"><span className="dc-field-label">Students may drop a course</span>
              <select id="cb-drop" className="dc-select" value={settings.allowDrop ? "1" : "0"} onChange={(e) => setSettings({ ...settings, allowDrop: e.target.value === "1" })}><option value="1">Yes, while registration is open</option><option value="0">No, only the office</option></select>
            </label>
            <label className="dc-field" htmlFor="cb-per"><span className="dc-field-label">Semester / term label</span><input id="cb-per" className="dc-input" value={settings.period || ""} onChange={(e) => setSettings({ ...settings, period: e.target.value })} placeholder="Semester 1 2027" /></label>
          </div>
          <div className="cb-bar" style={{ marginTop: 16 }}><span /><Button variant="primary" Icon={Save} loading={busy} onClick={saveSettings}>Save settings</Button></div>
        </Panel>
      )}

      {tab === "regs" && (
        <Panel title="Registrations">
          <div className="cb-row">
            <label className="dc-field" htmlFor="cb-rc"><span className="dc-field-label">Course</span>
              <select id="cb-rc" className="dc-select" value={regCourse} onChange={(e) => setRegCourse(e.target.value)}>
                <option value="">Choose a course</option>{offerings.map((o) => <option key={o.id} value={o.id}>{o.code} {o.title} ({o.registered}{o.capacity ? `/${o.capacity}` : ""})</option>)}
              </select>
            </label>
          </div>
          {regCourse && (
            <>
              <div className="cb-row" style={{ marginTop: 12 }}>
                <label className="dc-field" htmlFor="cb-ac"><span className="dc-field-label">Add a student: class</span>
                  <select id="cb-ac" className="dc-select" value={addClass} onChange={(e) => { setAddClass(e.target.value); setAddStudent(""); }}><option value="">Choose</option>{classes.map((c) => <option key={c}>{c}</option>)}</select>
                </label>
                <label className="dc-field" htmlFor="cb-as"><span className="dc-field-label">Student</span>
                  <select id="cb-as" className="dc-select" value={addStudent} disabled={!addClass} onChange={(e) => setAddStudent(e.target.value)}><option value="">Choose</option>{addStudents.map((s) => <option key={s.id} value={s.id}>{s.name}{s.admissionNo ? ` (${s.admissionNo})` : ""}</option>)}</select>
                </label>
                <Button variant="primary" Icon={Plus} disabled={!addStudent} onClick={() => addReg(false)}>Register</Button>
                <Button variant="ghost" disabled={!addStudent} onClick={() => addReg(true)}>Register anyway</Button>
              </div>
              <div style={{ marginTop: 14, overflowX: "auto" }}>
                {regs === null ? <Skeleton h={60} /> : regs.length === 0 ? <EmptyState Icon={Users} title="Nobody registered yet" /> : (
                  <table className="dc-table" aria-label={`Registrations for ${(offerings.find((o) => String(o.id) === regCourse) || {}).code || "course"}`}>
                    <thead><tr><th>Student</th><th>Admission no</th><th>Class</th><th>Registered</th><th>By</th><th /></tr></thead>
                    <tbody>{regs.map((r) => (
                      <tr key={r.id}>
                        <td>{r.name || `#${r.student_id}`}</td><td>{r.admissionNo || "—"}</td><td>{r.studentClass || "—"}</td>
                        <td>{new Date(r.registered_at).toLocaleString()}</td><td>{r.registered_by === "self" ? "Student" : r.registered_by || "—"}</td>
                        <td><Button size="sm" variant="ghost" Icon={Trash2} aria-label={`Remove ${r.name}`} onClick={async () => { try { await API.delete(`/timetable/registrations/${r.id}`); loadRegs(regCourse); load(); } catch (e) { fail(e, "Could not remove."); } }} /></td>
                      </tr>
                    ))}</tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </Panel>
      )}

      {tab === "clashes" && (
        <Panel title="Clashes in the bulletin" desc="Open courses whose meetings overlap and share a lecturer, a venue or registered students. Students cannot register for two overlapping courses, but a shared lecturer or venue must be fixed here.">
          {(data.clashes || []).length === 0 ? <EmptyState Icon={CheckCircle2} title="No clashes" hint="No overlapping meetings share a lecturer, venue or students." /> : (
            <table className="dc-table" aria-label="Bulletin clashes">
              <thead><tr><th>Course</th><th>With</th><th>When</th><th>Why</th></tr></thead>
              <tbody>{data.clashes.map((c, i) => <tr key={i}><td>{c.a}</td><td>{c.b}</td><td>{c.day} {c.start}</td><td>{c.why}</td></tr>)}</tbody>
            </table>
          )}
        </Panel>
      )}
    </Screen>
  );
}
