import React, { useEffect, useMemo, useState } from "react";
import { ClipboardList, AlertTriangle, CheckCircle2, Save, Plus, Trash2, Wand2, Send, Download, CalendarPlus } from "lucide-react";
import API from "../../api";
import { Screen, PageHeader, Panel, Button, EmptyState, Skeleton, Tabs } from "../../components/dashboard/DashboardKit";
import { downloadCsv } from "../../utils/tableExport";
import { downloadTablesPdf } from "../../utils/pdfExport";

/* =========================================================================
   PAPER EXAMINATION TIMETABLE  (/exam-timetable, page "Timetable")
   Multi-course institutions. Papers come from the course bulletin and its
   registrations, so the timetable is built from who actually sits what
   (backend utils/examTimetable.js):
     Sittings      the exam dates and sessions (a helper fills a date range)
     Venues        halls and rooms with seats
     Invigilators  staff, and sittings each cannot do
     Papers        which courses sit a paper and for how long
     Timetable     generate, review rooms and invigilators, publish
   Rules: nobody sits two papers at once; at most N papers a day per student;
   seats are never overbooked; an invigilator is in one room per sitting.
========================================================================= */

const CSS = `
.et-row { display: flex; gap: 12px; flex-wrap: wrap; align-items: flex-end; }
.et-row .dc-field { flex: 1 1 150px; }
.et-row .dc-field.et-narrow { flex: 0 1 120px; }
.et-ok { display: inline-flex; gap: 8px; align-items: center; padding: 8px 12px; border-radius: 10px; background: var(--success-tint); color: var(--success); font-size: 13px; }
.et-bar { display: flex; gap: 10px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
.et-note { font-size: 12.5px; color: var(--text-muted); margin: 8px 0 0; line-height: 1.5; }
.et-days { display: flex; gap: 6px; flex-wrap: wrap; }
.et-chip { border: 1px solid var(--border); background: var(--card); color: var(--text-secondary); border-radius: 999px; padding: 5px 11px; font: inherit; font-size: 12.5px; cursor: pointer; }
.et-chip[aria-pressed="true"] { border-color: var(--primary); background: var(--primary-tint); color: var(--primary); font-weight: 600; }
.et-sess { display: grid; grid-template-columns: 110px 110px auto; gap: 8px; align-items: center; margin-top: 6px; }
.et-in { width: 100%; }
.et-warn { font-size: 12px; padding: 3px 8px; border-radius: 999px; background: var(--warning-tint); color: var(--warning); white-space: nowrap; }
.et-in-xs { width: 90px; }
.dc-table td.et-wrap { white-space: normal; min-width: 200px; }
.et-list { display: flex; flex-direction: column; gap: 6px; margin: 10px 0 0; padding: 0; list-style: none; }
.et-list li { font-size: 13px; padding: 8px 10px; border-radius: 8px; background: var(--warning-tint); color: var(--warning); }
.et-stat { display: flex; gap: 18px; flex-wrap: wrap; font-size: 13px; color: var(--text-secondary); }
.et-stat b { color: var(--text); font-size: 15px; margin-right: 4px; }
.et-off { display: flex; gap: 4px; flex-wrap: wrap; }
.et-off button { border: 1px solid var(--border); background: var(--success-tint); border-radius: 6px; font: inherit; font-size: 11px; padding: 3px 6px; cursor: pointer; color: var(--text-secondary); }
.et-off button[aria-pressed="true"] { background: var(--destructive-tint); border-color: var(--destructive); color: var(--destructive); }
`;

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const dayName = (iso) => WEEKDAYS[(new Date(`${iso}T00:00:00`).getDay() + 6) % 7];
const sessionId = (s) => `${s.date} ${s.start}`;
const fmtSession = (s) => `${dayName(s.date).slice(0, 3)} ${s.date} ${s.start}–${s.end}`;

export default function ExamTimetable() {
  const [data, setData] = useState(null);
  const [project, setProject] = useState(null);
  const [savedJson, setSavedJson] = useState("");
  const [tab, setTab] = useState("sittings");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [range, setRange] = useState({ from: "", to: "", days: WEEKDAYS.slice(0, 5), sessions: [{ start: "08:30", end: "10:30" }, { start: "11:00", end: "13:00" }, { start: "14:00", end: "16:00" }] });

  const flash = (m) => { setNotice(m); setError(""); };
  const fail = (e, m) => { setError(e?.response?.data?.message || m); setNotice(""); };
  const load = async () => {
    try {
      const r = await API.get("/timetable/exams");
      setData(r.data);
      const p = { sessions: [], venues: [], invigilators: [], papers: [], options: {}, ...(r.data.project || {}) };
      setProject(p);
      setSavedJson(JSON.stringify(p));
    } catch (e) { fail(e, "Could not load the exam timetable."); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = project && JSON.stringify(project) !== savedJson;
  const up = (patch) => { setNotice(""); setProject((p) => ({ ...p, ...patch })); };
  const save = async () => {
    setBusy(true);
    try { const r = await API.put("/timetable/exams/project", { project }); const p = r.data.project; setProject(p); setSavedJson(JSON.stringify(p)); flash("Saved."); return true; } catch (e) { fail(e, "Could not save."); return false; } finally { setBusy(false); }
  };

  const offerings = useMemo(() => (data?.offerings || []).filter((o) => o.registered > 0), [data]);
  const paperOf = (id) => (project?.papers || []).find((p) => p.offeringId === id) || { offeringId: id, duration: 120, include: true };
  const setPaper = (id, patch) => { const cur = paperOf(id); up({ papers: [...project.papers.filter((p) => p.offeringId !== id), { ...cur, ...patch }] }); };

  const fillRange = () => {
    if (!range.from || !range.to || range.to < range.from) { setError("Choose the first and last exam day."); return; }
    const out = [];
    for (let d = new Date(`${range.from}T00:00:00`); d <= new Date(`${range.to}T00:00:00`); d.setDate(d.getDate() + 1)) {
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      if (!range.days.includes(dayName(iso))) continue;
      range.sessions.forEach((s) => out.push({ date: iso, start: s.start, end: s.end, label: "" }));
    }
    const have = new Set(project.sessions.map(sessionId));
    const add = out.filter((s) => !have.has(sessionId(s)));
    up({ sessions: [...project.sessions, ...add].sort((a, b) => sessionId(a).localeCompare(sessionId(b))) });
    flash(`${add.length} sittings added.`);
  };

  const generate = async () => {
    if (dirty && !(await save())) return;
    setBusy(true);
    try {
      const r = await API.post("/timetable/exams/generate");
      setData((d) => ({ ...d, result: r.data.result }));
      const s = r.data.result.stats;
      flash(`${s.placed} of ${s.papers} papers placed for ${s.students} students in ${s.sittingsUsed} sittings.`);
      setTab("timetable");
    } catch (e) { fail(e, "Could not generate the exam timetable."); } finally { setBusy(false); }
  };

  const result = data?.result;
  const rows = useMemo(() => {
    if (!result) return [];
    const papers = new Map((result.papers || []).map((p) => [String(p.id), p]));
    const venues = new Map((result.venues || []).map((v) => [v.id, v.name]));
    const inv = new Map((result.invigilators || []).map((v) => [v.id, v.name]));
    const sessions = new Map((result.sessions || []).map((s) => [s.id, s]));
    const out = [];
    for (const slot of result.slots || []) {
      const s = sessions.get(slot.sessionId) || {};
      for (const p of slot.papers) {
        const paper = papers.get(String(p.paperId)) || {};
        const rooms = p.rooms.map((r) => `${venues.get(r.venueId) || r.venueId} (${r.seats})`).join(", ");
        const invig = [...new Set(slot.rooms.filter((r) => r.papers.some((x) => String(x.paperId) === String(p.paperId))).flatMap((r) => r.invigilators))].map((i) => inv.get(i) || i).join(", ");
        out.push({ when: s.date ? fmtSession(s) : slot.sessionId, code: paper.code, title: paper.title, students: p.seats, rooms, invig });
      }
    }
    return out;
  }, [result]);
  const exportRows = async (fmt) => {
    const head = ["Sitting", "Code", "Paper", "Candidates", "Venue (seats)", "Invigilators"];
    const body = rows.map((r) => [r.when, r.code, r.title, r.students, r.rooms, r.invig]);
    if (fmt === "csv") await downloadCsv({ title: "Examination timetable", head, body });
    else await downloadTablesPdf({ title: "Examination timetable", sections: [{ head, body }], orientation: "landscape" });
  };

  if (!project) return <Screen><style>{CSS}</style><PageHeader title="Exam timetable" Icon={ClipboardList} />{error ? <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div> : <Panel><Skeleton h={200} /></Panel>}</Screen>;

  const teachers = data?.catalog?.teachers || [];
  const longest = project.sessions.reduce((a, x) => { const [h1, m1] = x.start.split(":").map(Number); const [h2, m2] = x.end.split(":").map(Number); return Math.max(a, h2 * 60 + m2 - (h1 * 60 + m1)); }, 0);
  const opt = project.options || {};

  return (
    <Screen>
      <style>{CSS}</style>
      <PageHeader title="Exam timetable" desc="Paper examinations scheduled from course registrations: no student has two papers at once, seats are never overbooked and every room gets invigilators." Icon={ClipboardList}
        actions={tab !== "timetable" ? <Button variant="primary" Icon={Save} loading={busy} disabled={!dirty || busy} onClick={save}>{dirty ? "Save" : "Saved"}</Button> : null} />
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
      {notice && <div className="et-ok" role="status" style={{ marginBottom: 12 }}><CheckCircle2 size={15} />{notice}</div>}
      <Tabs value={tab} onChange={setTab} tabs={[{ key: "sittings", label: `Sittings (${project.sessions.length})` }, { key: "venues", label: `Venues (${project.venues.length})` }, { key: "invigilators", label: `Invigilators (${project.invigilators.length})` }, { key: "papers", label: `Papers (${offerings.length})` }, { key: "timetable", label: "Timetable" }]} />
      <div style={{ height: 14 }} />

      {tab === "sittings" && (
        <>
          <Panel title="Add sittings for a date range" desc="Every chosen weekday between the two dates gets the sessions below.">
            <div className="et-row">
              <label className="dc-field et-narrow" htmlFor="et-from"><span className="dc-field-label">First day</span><input id="et-from" className="dc-input" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></label>
              <label className="dc-field et-narrow" htmlFor="et-to"><span className="dc-field-label">Last day</span><input id="et-to" className="dc-input" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></label>
              <div className="dc-field"><span className="dc-field-label">Days</span>
                <div className="et-days">{WEEKDAYS.map((d) => { const on = range.days.includes(d); return <button key={d} type="button" className="et-chip" aria-pressed={on} onClick={() => setRange({ ...range, days: on ? range.days.filter((x) => x !== d) : [...range.days, d] })}>{d.slice(0, 3)}</button>; })}</div>
              </div>
            </div>
            <div style={{ marginTop: 12 }}>
              <span className="dc-field-label">Sessions each day</span>
              {range.sessions.map((s, i) => (
                <div key={i} className="et-sess">
                  <input className="dc-input" type="time" aria-label="Starts" value={s.start} onChange={(e) => setRange({ ...range, sessions: range.sessions.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)) })} />
                  <input className="dc-input" type="time" aria-label="Ends" value={s.end} onChange={(e) => setRange({ ...range, sessions: range.sessions.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)) })} />
                  <Button size="sm" variant="ghost" Icon={Trash2} aria-label="Remove session" disabled={range.sessions.length === 1} onClick={() => setRange({ ...range, sessions: range.sessions.filter((_, j) => j !== i) })} />
                </div>
              ))}
              <div className="et-row" style={{ marginTop: 10 }}>
                <Button size="sm" Icon={Plus} onClick={() => setRange({ ...range, sessions: [...range.sessions, { start: "16:30", end: "18:00" }] })}>Add session</Button>
                <Button variant="primary" Icon={CalendarPlus} onClick={fillRange}>Add sittings</Button>
              </div>
            </div>
          </Panel>
          <Panel title="Sittings" actions={project.sessions.length > 0 && <Button variant="ghost" Icon={Trash2} onClick={() => up({ sessions: [] })}>Clear all</Button>}>
            {project.sessions.length === 0 ? <EmptyState Icon={ClipboardList} title="No sittings yet" hint="Add a date range above." /> : (
              <table className="dc-table" data-no-export aria-label="Exam sittings">
                <thead><tr><th>Day</th><th>Date</th><th>Starts</th><th>Ends</th><th /></tr></thead>
                <tbody>{project.sessions.map((s, i) => (
                  <tr key={sessionId(s)}>
                    <td>{dayName(s.date)}</td><td>{s.date}</td><td>{s.start}</td><td>{s.end}</td>
                    <td><Button size="sm" variant="ghost" Icon={Trash2} aria-label="Remove sitting" onClick={() => up({ sessions: project.sessions.filter((_, j) => j !== i) })} /></td>
                  </tr>
                ))}</tbody>
              </table>
            )}
          </Panel>
          <Panel title="Rules">
            <div className="et-row">
              <label className="dc-field" htmlFor="et-mpd"><span className="dc-field-label">Most papers a day per student</span><select id="et-mpd" className="dc-select" value={opt.maxPerDay || 2} onChange={(e) => up({ options: { ...opt, maxPerDay: Number(e.target.value) } })}>{[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
              <label className="dc-field" htmlFor="et-spi"><span className="dc-field-label">Candidates per invigilator</span><input id="et-spi" className="dc-input" type="number" min="5" max="200" value={opt.studentsPerInvigilator || 30} onChange={(e) => up({ options: { ...opt, studentsPerInvigilator: Number(e.target.value) } })} /></label>
              <label className="dc-field" htmlFor="et-min"><span className="dc-field-label">Invigilators per room, at least</span><input id="et-min" className="dc-input" type="number" min="1" max="5" value={opt.minInvigilators || 1} onChange={(e) => up({ options: { ...opt, minInvigilators: Number(e.target.value) } })} /></label>
              <label className="dc-field" htmlFor="et-b2b"><span className="dc-field-label">Back-to-back papers</span><select id="et-b2b" className="dc-select" value={opt.avoidBackToBack === false ? "0" : "1"} onChange={(e) => up({ options: { ...opt, avoidBackToBack: e.target.value === "1" } })}><option value="1">Avoid where possible</option><option value="0">Allow</option></select></label>
            </div>
          </Panel>
        </>
      )}

      {tab === "venues" && (
        <Panel title="Venues" desc="Halls and rooms with exam seating. A large paper can be split across rooms; a room can seat more than one paper." actions={<Button Icon={Plus} onClick={() => up({ venues: [...project.venues, { id: "", name: "", capacity: 40 }] })}>Add venue</Button>}>
          {project.venues.length === 0 ? <EmptyState Icon={ClipboardList} title="No venues yet" hint="Add the exam halls and rooms." /> : (
            <table className="dc-table" data-no-export aria-label="Exam venues">
              <thead><tr><th>Venue</th><th>Seats</th><th /></tr></thead>
              <tbody>{project.venues.map((v, i) => (
                <tr key={i}>
                  <td><input className="dc-cell-input et-in" aria-label="Venue name" placeholder="Main hall" value={v.name} onChange={(e) => up({ venues: project.venues.map((x, j) => (j === i ? { ...x, name: e.target.value, id: e.target.value } : x)) })} /></td>
                  <td><input className="dc-cell-input et-in-xs" type="number" min="1" aria-label="Seats" value={v.capacity} onChange={(e) => up({ venues: project.venues.map((x, j) => (j === i ? { ...x, capacity: Number(e.target.value) } : x)) })} /></td>
                  <td><Button size="sm" variant="ghost" Icon={Trash2} aria-label={`Remove ${v.name}`} onClick={() => up({ venues: project.venues.filter((_, j) => j !== i) })} /></td>
                </tr>
              ))}</tbody>
            </table>
          )}
          <p className="et-note">Total seats: {project.venues.reduce((a, v) => a + (Number(v.capacity) || 0), 0)}.</p>
        </Panel>
      )}

      {tab === "invigilators" && (
        <Panel title="Invigilators" desc="Tap a sitting to mark it as one the person cannot do (red). Duties are shared out evenly, and a lecturer is not put in the room of their own paper when someone else is free."
          actions={<Button Icon={Plus} onClick={() => { const have = new Set(project.invigilators.map((x) => x.id)); up({ invigilators: [...project.invigilators, ...teachers.filter((t) => !have.has(t.id)).map((t) => ({ id: t.id, name: t.name, unavailable: [] }))] }); }}>Add all staff</Button>}>
          {project.invigilators.length === 0 ? <EmptyState Icon={ClipboardList} title="No invigilators yet" hint="Add staff who may invigilate." /> : (
            <div style={{ overflowX: "auto" }}>
              <table className="dc-table" data-no-export aria-label="Invigilators">
                <thead><tr><th>Name</th><th>Cannot do</th><th /></tr></thead>
                <tbody>{project.invigilators.map((x, i) => (
                  <tr key={x.id}>
                    <td>{x.name}</td>
                    <td className="et-wrap">
                      <div className="et-off">{project.sessions.map((s) => { const k = sessionId(s); const off = (x.unavailable || []).includes(k); return <button key={k} type="button" aria-pressed={off} title={fmtSession(s)} onClick={() => up({ invigilators: project.invigilators.map((y, j) => (j === i ? { ...y, unavailable: off ? y.unavailable.filter((u) => u !== k) : [...(y.unavailable || []), k] } : y)) })}>{s.date.slice(5)} {s.start}</button>; })}</div>
                    </td>
                    <td><Button size="sm" variant="ghost" Icon={Trash2} aria-label={`Remove ${x.name}`} onClick={() => up({ invigilators: project.invigilators.filter((_, j) => j !== i) })} /></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {tab === "papers" && (
        <Panel title="Papers" desc="Every course in the bulletin with registered students sits a paper unless you untick it.">
          {offerings.length === 0 ? <EmptyState Icon={ClipboardList} title="No courses with registered students" hint="Papers come from the course bulletin and its registrations." /> : (
            <table className="dc-table" data-no-export aria-label="Exam papers">
              <thead><tr><th>Sits a paper</th><th>Code</th><th>Course</th><th>Candidates</th><th>Length (minutes)</th></tr></thead>
              <tbody>{offerings.map((o) => { const p = paperOf(o.id); return (
                <tr key={o.id}>
                  <td><input type="checkbox" aria-label={`${o.code} sits a paper`} checked={p.include !== false} onChange={(e) => setPaper(o.id, { include: e.target.checked })} /></td>
                  <td>{o.code}</td><td>{o.title}</td><td>{o.registered}</td>
                  <td><div className="et-row" style={{ flexWrap: "nowrap", alignItems: "center" }}><select className="dc-select" aria-label={`Length of ${o.code}`} value={p.duration} onChange={(e) => setPaper(o.id, { duration: Number(e.target.value) })}>{[60, 90, 120, 150, 180].map((m) => <option key={m} value={m}>{m}</option>)}</select>{longest > 0 && p.include !== false && p.duration > longest && <span className="et-warn">Longer than every sitting ({longest} min)</span>}</div></td>
                </tr>
              ); })}</tbody>
            </table>
          )}
        </Panel>
      )}

      {tab === "timetable" && (
        <>
          <Panel>
            <div className="et-bar">
              <div className="et-stat">
                {result ? <>
                  <span><b>{result.stats.placed}</b>of {result.stats.papers} papers</span>
                  <span><b>{result.stats.students}</b>candidates</span>
                  <span><b>{result.stats.sittingsUsed}</b>sittings used</span>
                  <span><b>{result.stats.backToBack}</b>back-to-back</span>
                  <span>{result.published ? "Published to students and invigilators" : "Draft"}</span>
                </> : <span>Not generated yet.</span>}
              </div>
              <div className="et-row">
                {result && <><Button size="sm" Icon={Download} onClick={() => exportRows("pdf")}>PDF</Button><Button size="sm" variant="ghost" Icon={Download} onClick={() => exportRows("csv")}>CSV</Button></>}
                {result && <Button variant="secondary" Icon={Send} loading={busy} onClick={async () => { try { const r = await API.post("/timetable/exams/publish", { published: !result.published }); setData((d) => ({ ...d, result: { ...d.result, published: r.data.published } })); flash(r.data.published ? "Published. Students see their papers and rooms; staff see their duties." : "Unpublished."); } catch (e) { fail(e, "Could not publish."); } }}>{result.published ? "Unpublish" : "Publish"}</Button>}
                <Button variant="primary" Icon={Wand2} loading={busy} onClick={generate}>{result ? "Generate again" : "Generate"}</Button>
              </div>
            </div>
            {result && (result.relaxed || []).length > 0 && <p className="et-note">Relaxed to fit every paper: {result.relaxed.join("; ")}.</p>}
            {result && ((result.warnings || []).length > 0 || (result.unplaced || []).length > 0) && (
              <ul className="et-list">
                {(result.unplaced || []).map((u) => <li key={u.paperId}>{((result.papers || []).find((p) => String(p.id) === String(u.paperId)) || {}).code || u.paperId}: not placed, {u.reason}.</li>)}
                {(result.warnings || []).map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            )}
          </Panel>
          {result && (
            <Panel title="Examination timetable">
              <div style={{ overflowX: "auto" }}>
                <table className="dc-table" data-no-export aria-label="Examination timetable">
                  <thead><tr><th>Sitting</th><th>Code</th><th>Paper</th><th>Candidates</th><th>Venue (seats)</th><th>Invigilators</th></tr></thead>
                  <tbody>{rows.map((r, i) => <tr key={i}><td>{r.when}</td><td>{r.code}</td><td className="et-wrap">{r.title}</td><td>{r.students}</td><td className="et-wrap">{r.rooms}</td><td className="et-wrap">{r.invig || "—"}</td></tr>)}</tbody>
                </table>
              </div>
            </Panel>
          )}
        </>
      )}
    </Screen>
  );
}
