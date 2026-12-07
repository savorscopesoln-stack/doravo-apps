import React, { useEffect, useState } from "react";
import { CalendarClock, AlertTriangle, ClipboardList, Download } from "lucide-react";
import API from "../../api";
import { Screen, PageHeader, Panel, EmptyState, Skeleton, Button } from "../../components/dashboard/DashboardKit";
import { downloadTimetablePdf } from "../../utils/timetablePdf";
import TimetableGrid, { TT_CSS, WeekAgenda, PeriodCounts } from "../../components/timetable/TimetableGrid";

/* =========================================================================
   MY TIMETABLE (teacher)  (/teacher/timetable)
   GET /api/timetable/teacher/me:
     teaching  the published class timetable, viewed for this teacher
     courses   meetings of bulletin courses this lecturer teaches
     duties    invigilation duties from the published paper exam timetable
========================================================================= */

export default function TeacherTimetable() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    API.get("/timetable/teacher/me").then((r) => setData(r.data)).catch((e) => setError(e.response?.data?.message || "Could not load your timetable."));
  }, []);
  const t = data?.teaching;
  const download = async () => {
    setPrinting(true);
    try { await downloadTimetablePdf({ project: t.project, placements: t.placements, versionName: t.name, sheets: [{ kind: "teacher", id: t.teacherId }], filename: "my-teaching-timetable.pdf" }); }
    catch (e) { setError(e?.message || "Could not create the PDF."); }
    setPrinting(false);
  };
  const fixed = data && (data.mode === "fixed" || data.mode === "both");
  const reg = data && (data.mode === "registration" || data.mode === "both");

  return (
    <Screen>
      <style>{TT_CSS}</style>
      <PageHeader title="My timetable" desc="Your teaching week and invigilation duties." Icon={CalendarClock} />
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}
      {!data && !error && <Panel><Skeleton h={220} /></Panel>}
      {data && (fixed || t) && (
        <Panel title="Teaching timetable" desc={t ? t.name : undefined} actions={t ? <Button size="sm" Icon={Download} loading={printing} onClick={download}>Download PDF</Button> : null}>
          {t ? <><TimetableGrid project={t.project} placements={t.placements} kind="teacher" id={t.teacherId} label="My teaching timetable" /><PeriodCounts project={t.project} placements={t.placements} kind="teacher" id={t.teacherId} title="My lessons a week per class" /></>
            : <EmptyState Icon={CalendarClock} title="No timetable yet" hint="Your lessons appear here once the office publishes the class timetable." />}
        </Panel>
      )}
      {data && (reg || data.courses.length > 0) && (
        <Panel title="My courses">
          {data.courses.length ? <WeekAgenda rows={data.courses} /> : <EmptyState Icon={CalendarClock} title="No courses" hint="Courses in the bulletin with you as lecturer appear here." />}
        </Panel>
      )}
      {data && data.duties.length > 0 && (
        <Panel title="Invigilation duties">
          <div style={{ overflowX: "auto" }}>
            <table className="dc-table" aria-label="My invigilation duties">
              <thead><tr><th>Date</th><th>Time</th><th>Venue</th><th>Papers (candidates)</th></tr></thead>
              <tbody>{data.duties.map((d, i) => <tr key={i}><td>{d.date}</td><td>{d.start}–{d.end}</td><td>{d.venue}</td><td>{d.papers}</td></tr>)}</tbody>
            </table>
          </div>
        </Panel>
      )}
      {data && reg && data.duties.length === 0 && (
        <Panel title="Invigilation duties"><EmptyState Icon={ClipboardList} title="No duties" hint="Duties appear here when the exam timetable is published." /></Panel>
      )}
    </Screen>
  );
}
