import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../../api";
import { CalendarDays, Inbox, LogIn, MapPin } from "lucide-react";
import { Screen, PageHeader, Panel, Badge, Button, EmptyState } from "../../components/dashboard/DashboardKit";

const STATUS_TONE = {
  active: { tone: "success", label: "In progress" },
  completed: { tone: "info", label: "Completed" },
  absent: { tone: "danger", label: "Absent" },
  upcoming: { tone: undefined, label: "Upcoming" },
};

/* ═══════════════════════════════════════════════════════════
   STUDENT MAIN-EXAM TIMETABLE (§40, Phase 14)
   Backed by:
     GET /student/main-exams/dashboard            (which main examinations
       this student has a stake in; used to build the picker)
     GET /student/main-exams/:mainExamId/timetable (ordered schedule)
═══════════════════════════════════════════════════════════ */
export default function StudentMainExamTimetable() {
  const navigate = useNavigate();

  const [examOptions, setExamOptions] = useState([]); // [{id, name}]
  const [mainExamId, setMainExamId] = useState("");
  const [timetable, setTimetable] = useState([]);
  const [examName, setExamName] = useState("");
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingTimetable, setLoadingTimetable] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        setLoadingOptions(true);
        setError("");
        const res = await API.get("/student/main-exams/dashboard");
        const all = [...(res.data?.active || []), ...(res.data?.upcoming || []), ...(res.data?.completed || [])];
        const seen = new Map();
        all.forEach((s) => {
          if (s.main_examination_id && !seen.has(s.main_examination_id)) {
            seen.set(s.main_examination_id, s.main_examination_name);
          }
        });
        const options = [...seen.entries()].map(([id, name]) => ({ id, name }));
        setExamOptions(options);
        if (options.length > 0) setMainExamId(String(options[0].id));
      } catch (err) {
        console.error(err);
        setError(err?.response?.data?.message || "Your examinations could not be loaded.");
      } finally {
        setLoadingOptions(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!mainExamId) return;
    (async () => {
      try {
        setLoadingTimetable(true);
        setError("");
        const res = await API.get(`/student/main-exams/${mainExamId}/timetable`);
        setTimetable(res.data?.timetable || []);
        setExamName(res.data?.examination?.name || "");
      } catch (err) {
        console.error(err);
        setError(err?.response?.data?.message || "The timetable could not be loaded.");
        setTimetable([]);
      } finally {
        setLoadingTimetable(false);
      }
    })();
  }, [mainExamId]);

  // timeZone "UTC": times are stored as wall-clock values (see fmtTime/fmtDate
  // in components/mainExams/shared.jsx); without it the student's device
  // timezone would shift them.
  const fmtDate = (v) => {
    if (!v) return "—";
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString(undefined, { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
  };
  const fmtTime = (v) => {
    if (!v) return "—";
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  };

  const picker = examOptions.length > 1 && (
    <select className="dc-select" aria-label="Examination" value={mainExamId} onChange={(e) => setMainExamId(e.target.value)} style={{ width: 280 }}>
      {examOptions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
  );

  return (
    <Screen>
      <PageHeader
        title="Exam timetable"
        desc="Your schedule for each main examination you are sitting."
        Icon={CalendarDays}
        actions={picker}
      />

      {loadingOptions ? (
        <Panel><p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>Loading your examinations…</p></Panel>
      ) : error && examOptions.length === 0 ? (
        <Panel><div className="dc-inline" style={{ marginTop: 0 }} data-tone="danger">{error}</div></Panel>
      ) : examOptions.length === 0 ? (
        <Panel>
          <EmptyState Icon={Inbox} title="No timetable yet" hint="Your main examination timetable appears here once it is published." />
        </Panel>
      ) : (
        <Panel title={examName || "Timetable"} Icon={CalendarDays} desc={timetable.length ? `${timetable.length} paper${timetable.length === 1 ? "" : "s"}` : undefined}>
          {loadingTimetable ? (
            <p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>Loading timetable…</p>
          ) : error ? (
            <div className="dc-inline" style={{ marginTop: 0 }} data-tone="danger">{error}</div>
          ) : timetable.length === 0 ? (
            <EmptyState Icon={Inbox} title="Nothing scheduled" hint="No papers are scheduled for you in this examination yet." />
          ) : (
            <div className="dc-table-wrap">
              <table className="dc-table" aria-label={`${examName || "Examination"} timetable`}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Time</th>
                    <th>Subject</th>
                    <th>Venue</th>
                    <th>Status</th>
                    <th aria-label="Action" />
                  </tr>
                </thead>
                <tbody>
                  {timetable.map((s) => {
                    const tone = STATUS_TONE[s.status] || STATUS_TONE.upcoming;
                    return (
                      <tr key={s.session_id}>
                        <td style={{ whiteSpace: "nowrap" }}>{fmtDate(s.exam_date)}</td>
                        <td className="dc-num" style={{ whiteSpace: "nowrap" }}>{fmtTime(s.start_time)}–{fmtTime(s.end_time)}</td>
                        <td style={{ fontWeight: 500 }}>{s.subject}</td>
                        <td className="dc-muted">
                          {s.venue ? <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><MapPin size={12} /> {s.venue}</span> : "—"}
                        </td>
                        <td><Badge tone={tone.tone}>{tone.label}</Badge></td>
                        <td style={{ textAlign: "right" }}>
                          {s.status === "active" && s.e_assessment_id && (
                            <Button size="sm" variant="primary" Icon={LogIn} onClick={() => navigate(`/take-assessment/${s.e_assessment_id}`)}>
                              Enter
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </Screen>
  );
}
