import React, { useEffect, useState } from "react";
import { CalendarClock, AlertTriangle, ClipboardList, BookMarked, Download } from "lucide-react";
import { Link } from "react-router-dom";
import API from "../../api";
import { Screen, PageHeader, Panel, EmptyState, Skeleton, Button } from "../../components/dashboard/DashboardKit";
import { downloadTimetablePdf } from "../../utils/timetablePdf";
import TimetableGrid, { TT_CSS, WeekAgenda, PeriodCounts } from "../../components/timetable/TimetableGrid";

/* =========================================================================
   MY TIMETABLE  (/student/my-timetable)
   GET /api/timetable/student/me:
     classTimetable  the published class timetable for the student's class
     courses         the weekly meetings of the courses the student registered
     exams           the published paper exam timetable: own papers and rooms
   Each block shows only when the school uses it.
========================================================================= */

const CSS = `
${TT_CSS}
.st-exams { width: 100%; }
.st-note { font-size: 12.5px; color: var(--text-muted); margin: 8px 0 0; }
`;

export default function StudentTimetable() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    API.get("/timetable/student/me").then((r) => setData(r.data)).catch((e) => setError(e.response?.data?.message || "Could not load your timetable."));
  }, []);

  const ct = data?.classTimetable;
  const download = async () => {
    setPrinting(true);
    try { await downloadTimetablePdf({ project: ct.project, placements: ct.placements, versionName: ct.name, sheets: [{ kind: "class", id: ct.classId }], filename: "my-class-timetable.pdf" }); }
    catch (e) { setError(e?.message || "Could not create the PDF."); }
    setPrinting(false);
  };
  const usesRegistration = data && (data.mode === "registration" || data.mode === "both");
  const usesFixed = data && (data.mode === "fixed" || data.mode === "both");

  return (
    <Screen>
      <style>{CSS}</style>
      <PageHeader title="My timetable" desc={data?.className ? `Class: ${data.className}` : "Your lessons and examinations for the week."} Icon={CalendarClock} />
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
      {!data && !error && <Panel><Skeleton h={220} /></Panel>}

      {data && (usesFixed || ct) && (
        <Panel title="Class timetable" desc={ct ? ct.name : undefined} actions={ct ? <Button size="sm" Icon={Download} loading={printing} onClick={download}>Download PDF</Button> : null}>
          {ct ? <><TimetableGrid project={ct.project} placements={ct.placements} kind="class" id={ct.classId} label={`Class timetable for ${data.className}`} /><PeriodCounts project={ct.project} placements={ct.placements} kind="class" id={ct.classId} title="Lessons a week per subject" /></>
            : <EmptyState Icon={CalendarClock} title="No class timetable yet" hint="Your class timetable appears here once the school publishes it." />}
        </Panel>
      )}

      {data && (usesRegistration || data.courses.length > 0) && (
        <Panel title="My courses this week">
          {data.courses.length ? <WeekAgenda rows={data.courses} />
            : <EmptyState Icon={BookMarked} title="No registered courses" hint={<span>Register for courses on the <Link to="/student/course-registration">Course registration</Link> page.</span>} />}
        </Panel>
      )}

      {data && data.exams.length > 0 && (
        <Panel title="My examinations">
          <div style={{ overflowX: "auto" }}>
            <table className="dc-table st-exams" aria-label="My examination timetable">
              <thead><tr><th>Date</th><th>Time</th><th>Code</th><th>Paper</th><th>Venue</th></tr></thead>
              <tbody>{data.exams.map((e) => <tr key={e.paperId}><td>{e.date}</td><td>{e.start}–{e.end}</td><td>{e.code}</td><td>{e.title}</td><td>{e.venue || "—"}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="st-note">Be at the venue 15 minutes before the start with your student ID.</p>
        </Panel>
      )}
      {data && usesRegistration && data.exams.length === 0 && (
        <Panel title="My examinations"><EmptyState Icon={ClipboardList} title="No exam timetable yet" hint="Your papers and rooms appear here once the examination timetable is published." /></Panel>
      )}
    </Screen>
  );
}
