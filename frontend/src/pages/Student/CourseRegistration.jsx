import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BookMarked, AlertTriangle, CheckCircle2, Plus, Minus, Search } from "lucide-react";
import API from "../../api";
import { Screen, PageHeader, Panel, Button, EmptyState, Skeleton } from "../../components/dashboard/DashboardKit";
import { TT_CSS, WeekAgenda } from "../../components/timetable/TimetableGrid";
import { minutes } from "../../utils/timetableView";

/* =========================================================================
   COURSE REGISTRATION  (/student/course-registration)
   The academic bulletin for the student's class. Register adds a course; the
   server refuses it when registration is closed, the course is full, it is
   over the credit or course limit, or a meeting clashes with a course
   already taken (backend utils/courseRegistration.js). The list marks clashes
   before the student even tries. "My week" is built from the courses taken.
========================================================================= */

const CSS = `
${TT_CSS}
.crg-head { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; justify-content: space-between; }
.crg-stat { display: flex; gap: 18px; flex-wrap: wrap; font-size: 13px; color: var(--text-secondary); }
.crg-stat b { color: var(--text); font-size: 15px; margin-right: 4px; }
.crg-search { display: flex; align-items: center; gap: 8px; min-width: 240px; }
.crg-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; }
.crg-card { border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; background: var(--card); display: flex; flex-direction: column; gap: 6px; }
.crg-card[data-state="mine"] { border-color: var(--primary); background: var(--primary-tint); }
.crg-card h3 { margin: 0; font-size: 14px; font-weight: 600; }
.crg-card h3 small { color: var(--text-muted); font-weight: 500; margin-left: 6px; }
.crg-meta { font-size: 12.5px; color: var(--text-secondary); line-height: 1.5; }
.crg-tag { display: inline-block; font-size: 11.5px; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--border); color: var(--text-secondary); margin-right: 4px; }
.crg-tag[data-tone="warn"] { background: var(--warning-tint); color: var(--warning); border-color: transparent; }
.crg-tag[data-tone="bad"] { background: var(--destructive-tint); color: var(--destructive); border-color: transparent; }
.crg-tag[data-tone="ok"] { background: var(--success-tint); color: var(--success); border-color: transparent; }
.crg-foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 4px; }
.crg-ok { display: inline-flex; gap: 8px; align-items: center; padding: 8px 12px; border-radius: 10px; background: var(--success-tint); color: var(--success); font-size: 13px; margin-bottom: 12px; }
`;

const overlap = (a, b) => a.day === b.day && minutes(a.start) < minutes(b.end) && minutes(b.start) < minutes(a.end);

export default function CourseRegistration() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(0);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    try { const r = await API.get("/timetable/student/bulletin"); setData(r.data); } catch (e) { setError(e.response?.data?.message || "Could not load the course bulletin."); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const mine = useMemo(() => new Set(data?.mine || []), [data]);
  const taken = useMemo(() => (data?.offerings || []).filter((o) => mine.has(o.id)), [data, mine]);
  const credits = taken.reduce((a, o) => a + (Number(o.credits) || 0), 0);
  const s = data?.settings || {};
  const feeLocked = !!data?.feeLock; // Fees ▸ Locks: the notice above the page (FeeLockGate) explains why

  const clashWith = (o) => {
    for (const t of taken) for (const a of o.meetings) for (const b of t.meetings) if (overlap(a, b)) return t;
    return null;
  };

  const act = async (o, add) => {
    setBusy(o.id); setError(""); setNotice("");
    try {
      if (add) await API.post("/timetable/student/register", { offeringId: o.id });
      else await API.delete(`/timetable/student/register/${o.id}`);
      setNotice(add ? `Registered for ${o.code}.` : `Dropped ${o.code}.`);
      await load();
    } catch (e) { setError(e.response?.data?.message || "That did not work."); } finally { setBusy(0); }
  };

  const shown = (data?.offerings || []).filter((o) => !q || `${o.code} ${o.title} ${o.teacherName || ""}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <Screen>
      <style>{CSS}</style>
      <PageHeader title="Course registration" desc={s.period ? `Academic bulletin, ${s.period}` : "Choose your courses from the academic bulletin. Courses that clash in time cannot both be taken."} Icon={BookMarked} />
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
      {notice && <div className="crg-ok" role="status"><CheckCircle2 size={15} />{notice}</div>}
      {!data && !error && <Panel><Skeleton h={220} /></Panel>}

      {data && (
        <>
          <Panel>
            <div className="crg-head">
              <div className="crg-stat">
                <span><b>{taken.length}</b>{s.maxCourses ? `of ${s.maxCourses} ` : ""}courses</span>
                <span><b>{credits}</b>{s.maxCredits ? `of ${s.maxCredits} ` : ""}credits</span>
                {feeLocked && <span className="crg-tag" data-tone="warn">Fees: registration paused</span>}
                <span className="crg-tag" data-tone={s.registrationOpen ? "ok" : "bad"}>{s.registrationOpen ? `Registration open${s.closesOn ? ` until ${s.closesOn}` : ""}` : "Registration closed"}</span>
              </div>
              <label className="crg-search" htmlFor="crg-q"><Search size={15} aria-hidden="true" /><input id="crg-q" className="dc-input" placeholder="Search courses" value={q} onChange={(e) => setQ(e.target.value)} /></label>
            </div>
          </Panel>

          <Panel title="Bulletin">
            {shown.length === 0 ? <EmptyState Icon={BookMarked} title="No courses" hint="Courses open to your class appear here." /> : (
              <div className="crg-list">
                {shown.map((o) => {
                  const isMine = mine.has(o.id);
                  const clash = !isMine && clashWith(o);
                  const full = !isMine && o.capacity && o.registered >= o.capacity;
                  return (
                    <article key={o.id} className="crg-card" data-state={isMine ? "mine" : undefined}>
                      <h3>{o.code}<small>{o.credits} credits</small></h3>
                      <div className="crg-meta">{o.title}</div>
                      <div className="crg-meta">{o.meetings.map((m) => `${m.day.slice(0, 3)} ${m.start}–${m.end}${m.venue ? `, ${m.venue}` : ""}`).join(" · ")}</div>
                      {o.teacherName && <div className="crg-meta">Lecturer: {o.teacherName}</div>}
                      <div className="crg-foot">
                        <span>
                          {isMine && <span className="crg-tag" data-tone="ok">Registered</span>}
                          {clash && <span className="crg-tag" data-tone="bad">Clashes with {clash.code}</span>}
                          {full && <span className="crg-tag" data-tone="warn">Full</span>}
                          {o.capacity ? <span className="crg-tag">{o.registered}/{o.capacity}</span> : null}
                        </span>
                        {isMine
                          ? <Button size="sm" variant="ghost" Icon={Minus} loading={busy === o.id} disabled={!s.registrationOpen || !s.allowDrop || !!busy} onClick={() => act(o, false)}>Drop</Button>
                          : <Button size="sm" variant="primary" Icon={Plus} loading={busy === o.id} disabled={!s.registrationOpen || feeLocked || !!clash || !!full || !!busy} onClick={() => act(o, true)}>Register</Button>}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </Panel>

          <Panel title="My week">
            {data.timetable.length ? <WeekAgenda rows={data.timetable} /> : <EmptyState Icon={BookMarked} title="No courses yet" hint="Your weekly timetable builds itself as you register." />}
          </Panel>
        </>
      )}
    </Screen>
  );
}
