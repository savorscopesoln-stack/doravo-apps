import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Radio, Users, Clock, CalendarClock, ClipboardList, Eye, Play, BarChart3 } from "lucide-react";
import API from "../../api";
import { Screen, PageHeader, Panel, MetricStrip, Tabs, EmptyState, StatusCard, PageOverlay, Button, Badge } from "../../components/dashboard/DashboardKit";
import { LiveUiStyles, SessionBadge, RoomBadge, AttendanceView } from "../../components/live/LiveParts";
import { errText, fmtWhen, fmtDay } from "../../components/live/liveUtil";

/* /live — the school office's view of Live Classes (update 35, module "live").
   Every school classroom, the lessons of the last 60 days with attendance, and "Observe" to sit in on a
   live lesson (office staff join as silent observers). Tables export as PDF / CSV with the letterhead
   automatically (AutoTableExport). */
export default function AdminLive() {
  const navigate = useNavigate();
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("lessons");
  const [att, setAtt] = useState(null);
  const [filter, setFilter] = useState("");
  const load = useCallback(() => API.get("/live/school/overview").then((r) => { setD(r.data); setError(""); }).catch((e) => setError(errText(e))), []);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  if (att) {
    return (
      <PageOverlay title="Lesson attendance" Icon={ClipboardList} onClose={() => setAtt(null)} desc={`${att.roomTitle} — ${att.teacher} · ${fmtWhen(att.startsAt)}`}>
        <LiveUiStyles />
        <AttendanceView api={API} url={`/live/school/sessions/${att.id}/attendance`} title={`${att.roomTitle} (${att.teacher})`} />
      </PageOverlay>
    );
  }
  const t = d?.totals;
  const q = filter.trim().toLowerCase();
  const sessions = (d?.sessions || []).filter((s) => !q || `${s.roomTitle} ${s.teacher} ${s.subject} ${s.title}`.toLowerCase().includes(q));
  const rooms = (d?.rooms || []).filter((r) => !q || `${r.title} ${r.ownerName} ${r.subject}`.toLowerCase().includes(q));
  return (
    <Screen>
      <LiveUiStyles />
      <PageHeader title="Live Classes" Icon={Radio} desc="Your teachers' live classrooms, lessons and attendance. Office staff can sit in on any live lesson as an observer." />
      {error ? <StatusCard error title="Could not load Live Classes" message={error}><Button onClick={load}>Try again</Button></StatusCard> : !d ? <StatusCard loading title="Loading…" /> : (
        <>
          <MetricStrip items={[
            { label: "Live now", value: t.liveNow, Icon: Play },
            { label: "Classrooms", value: t.rooms, Icon: Radio },
            { label: "Lessons taught (60 days)", value: t.lessons60d, Icon: CalendarClock },
            { label: "Coming up", value: t.upcoming, Icon: Clock },
            { label: "Learner hours (60 days)", value: t.learnerHours, Icon: BarChart3 },
            { label: "Average students per lesson", value: t.avgAttendees, Icon: Users },
          ]} />
          <div className="lc-spread" style={{ margin: "16px 0 12px" }}>
            <Tabs value={tab} onChange={setTab} tabs={[{ key: "lessons", label: "Lessons", Icon: CalendarClock, count: d.sessions.length }, { key: "rooms", label: "Classrooms", Icon: Radio, count: d.rooms.length }]} />
            <input className="dc-input" style={{ maxWidth: 280 }} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by class, teacher or subject" aria-label="Filter" />
          </div>
          {tab === "lessons" && (
            <Panel title="Lessons in the last 60 days and coming up">
              {!sessions.length ? <EmptyState Icon={CalendarClock} title="No lessons yet" hint="Teachers create classrooms and schedule lessons under Live Classes in the teacher portal." /> : (
                <div className="dc-table-wrap">
                  <table className="dc-table" aria-label="Live lessons">
                    <thead><tr><th>Date</th><th>Classroom</th><th>Teacher</th><th>Subject</th><th>Topic</th><th>Status</th><th>Students</th><th>Learner minutes</th><th>Most at once</th><th>Actions</th></tr></thead>
                    <tbody>{sessions.map((s) => (
                      <tr key={s.id}>
                        <td>{fmtWhen(s.startsAt)}</td><td>{s.roomTitle}</td><td>{s.teacher}</td><td>{s.subject}</td><td>{s.title || "—"}</td><td><SessionBadge status={s.status} /></td>
                        <td>{s.attendees}</td><td>{s.minutes}</td><td>{s.peak}</td>
                        <td>
                          {s.status === "live" && <Button size="sm" Icon={Eye} onClick={() => navigate(`/live/room/${s.id}`)}>Observe</Button>}
                          {(s.status === "ended" || s.status === "live") && <Button size="sm" variant="ghost" Icon={ClipboardList} onClick={() => setAtt(s)}>Attendance</Button>}
                        </td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </Panel>
          )}
          {tab === "rooms" && (
            <Panel title="School classrooms">
              {!rooms.length ? <EmptyState Icon={Radio} title="No classrooms yet" /> : (
                <div className="dc-table-wrap">
                  <table className="dc-table" aria-label="Live classrooms">
                    <thead><tr><th>Classroom</th><th>Teacher</th><th>Subject</th><th>Level</th><th>Who may join</th><th>Status</th><th>Lessons taught</th><th>Coming up</th><th>Created</th></tr></thead>
                    <tbody>{rooms.map((r) => (
                      <tr key={r.id}>
                        <td>{r.title}</td><td>{r.ownerName}</td><td>{r.subject}</td><td>{r.level || "—"}</td>
                        <td>{[...(r.audience?.classes || []), ...((r.audience?.studentIds || []).length ? [`${r.audience.studentIds.length} student(s)`] : [])].join(", ") || "—"}</td>
                        <td><RoomBadge status={r.status} /></td><td>{r.lessonsDone}</td><td>{r.upcoming}</td><td>{fmtDay(r.createdAt)}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </Panel>
          )}
          <p className="lc-muted lc-small" style={{ marginTop: 12 }}><Badge tone="info">Privacy</Badge> Lessons are not recorded. Doravo keeps notes, attendance and the lesson recap (board pages, chat and polls) only.</p>
        </>
      )}
    </Screen>
  );
}
