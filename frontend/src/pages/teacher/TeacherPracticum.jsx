import React, { useEffect, useMemo, useState } from "react";
import API from "../../api";
import {
  Wrench, Users, School, MapPin, CalendarDays, ClipboardCheck,
  ChevronDown, ChevronUp, Save, Inbox,
} from "lucide-react";
import { Screen, PageHeader, Panel, MetricStrip, Button, EmptyState, Toast, Badge } from "../../components/dashboard/DashboardKit";

const TP_CSS = `
.tpr-cell { text-align: center; font-variant-numeric: tabular-nums; color: var(--text-secondary); }
.tpr-cell[data-done="true"] { color: var(--text); font-weight: 600; }
.tpr-expand > td { background: var(--hover); }
.tpr-assess { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr)); gap: 12px; padding: 6px 0; }
.tpr-card { background: var(--card); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 12px; display: grid; gap: 10px; }
.tpr-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; font-weight: 600; color: var(--text); }
.tpr-pair { display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 8px; }
.tpr-card .dc-input { height: 32px; }
.tpr-card .dc-textarea { min-height: 60px; }
.tpr-card .dc-field-label { font-size: 11.5px; }
`;

const ASSESSMENT_NUMBERS = [1, 2, 3, 4, 5, 6];

export default function TeacherPracticum() {
  const user = JSON.parse(localStorage.getItem("user") || "{}");

  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState("");
  const [teacherInfo, setTeacherInfo] = useState(null);
  const [rows, setRows] = useState([]);

  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingRows, setLoadingRows] = useState(false);

  const [expandedId, setExpandedId] = useState(null);
  const [drafts, setDrafts] = useState({}); // { [assessmentRowId]: { score, remarks, assessedDate } }
  const [savingId, setSavingId] = useState(null);
  const [toast, setToast] = useState(null); // { msg, type, id }

  /* ================= LOAD SESSIONS ================= */
  useEffect(() => {
    const load = async () => {
      try {
        setLoadingSessions(true);
        const res = await API.get(`/practicum/teacher/${user.id}/sessions`);
        const list = res.data || [];
        setSessions(list);
        if (list.length) setSessionId(String(list[0].id));
      } catch (err) {
        console.error("Error fetching practicum sessions:", err);
      } finally {
        setLoadingSessions(false);
      }
    };
    if (user.id) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ================= LOAD ASSIGNMENTS ================= */
  const loadAssignments = async (sid) => {
    if (!sid) return;
    try {
      setLoadingRows(true);
      const res = await API.get(`/practicum/teacher/${user.id}/assignments`, {
        params: { sessionId: sid },
      });
      setTeacherInfo(res.data?.teacher || null);
      setRows(res.data?.rows || []);
    } catch (err) {
      console.error("Error fetching practicum assignments:", err);
      setRows([]);
    } finally {
      setLoadingRows(false);
    }
  };

  useEffect(() => {
    loadAssignments(sessionId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  /* ================= GROUP BY DAY ================= */
  const groupedByDay = useMemo(() => {
    const days = [...new Set(rows.map((r) => r.day || "Unscheduled"))];
    return days.map((day) => ({
      day,
      rows: rows.filter((r) => (r.day || "Unscheduled") === day),
    }));
  }, [rows]);

  /* ================= STATS ================= */
  const stats = useMemo(() => {
    const students = rows.length;
    const schools = new Set(rows.map((r) => r.schoolName).filter(Boolean)).size;
    const regions = new Set(rows.map((r) => r.regionName).filter(Boolean)).size;
    const totalAssessments = students * 6;
    const completed = rows.reduce(
      (sum, r) => sum + r.assessments.filter((a) => a.score !== null && a.score !== undefined).length,
      0
    );
    return { students, schools, regions, totalAssessments, completed };
  }, [rows]);

  const currentSession = sessions.find((s) => String(s.id) === String(sessionId));

  /* ================= ASSESSMENT DRAFTS ================= */
  const draftFor = (row) => {
    if (drafts[row.id]) return drafts[row.id];
    return {
      score: row.score ?? "",
      remarks: row.remarks ?? "",
      assessedDate: row.assessedDate ? String(row.assessedDate).slice(0, 10) : "",
    };
  };

  const setDraftField = (rowId, field, value) => {
    setDrafts((prev) => ({
      ...prev,
      [rowId]: { ...(prev[rowId] || draftFor({ id: rowId, score: "", remarks: "", assessedDate: "" })), [field]: value },
    }));
  };

  const saveAssessment = async (assignmentId, assessmentRow) => {
    const draft = draftFor(assessmentRow);
    setSavingId(assessmentRow.id);
    try {
      await API.put(`/practicum/assessments/${assessmentRow.id}`, {
        score: draft.score === "" ? null : Number(draft.score),
        remarks: draft.remarks || "",
        assessedDate: draft.assessedDate || new Date().toISOString().slice(0, 10),
      });
      setToast({ msg: "Assessment saved.", type: "success", id: Date.now() });
      loadAssignments(sessionId);
    } catch (err) {
      setToast({ msg: err.response?.data?.error || "The assessment could not be saved.", type: "error", id: Date.now() });
    } finally {
      setSavingId(null);
    }
  };

  const sessionDesc = [
    teacherInfo?.researchDay ? `Standing research day: ${teacherInfo.researchDay}` : null,
    currentSession ? `${currentSession.term || ""}${currentSession.date ? ` · ${new Date(currentSession.date).toLocaleDateString()}` : ""}` : null,
  ].filter(Boolean).join(" · ");

  return (
    <Screen>
      <style>{TP_CSS}</style>
      <Toast toast={toast} />
      <PageHeader
        title="Practicum"
        desc={sessionDesc ? `Your assigned trainees. ${sessionDesc}` : "Your assigned trainees."}
        Icon={Wrench}
        actions={sessions.length > 0 && (
          <select className="dc-select" aria-label="Practicum session" value={sessionId} onChange={(e) => setSessionId(e.target.value)} style={{ width: "auto", minWidth: 240 }}>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>{s.title} ({s.studentCount} student{s.studentCount === 1 ? "" : "s"})</option>
            ))}
          </select>
        )}
      />

      {loadingSessions ? (
        <Panel><p className="dc-muted" role="status" style={{ margin: 0, fontSize: 13.5 }}>Loading practicum sessions…</p></Panel>
      ) : sessions.length === 0 ? (
        <Panel><EmptyState Icon={Inbox} title="No practicum assignments yet" hint="You have not been assigned any practicum trainees to supervise." /></Panel>
      ) : (
        <>
          <MetricStrip
            loading={loadingRows && !rows.length}
            items={[
              { label: "Students", value: stats.students, Icon: Users, foot: "Assigned to you" },
              { label: "Schools", value: stats.schools, Icon: School, foot: "Placement schools" },
              { label: "Regions", value: stats.regions, Icon: MapPin, foot: "Across placements" },
              { label: "Assessments done", value: stats.completed, suffix: ` / ${stats.totalAssessments}`, Icon: ClipboardCheck, foot: "Six per student" },
            ]}
          />

          {loadingRows ? (
            <Panel><p className="dc-muted" role="status" style={{ margin: 0, fontSize: 13.5 }}>Loading trainees…</p></Panel>
          ) : rows.length === 0 ? (
            <Panel><EmptyState Icon={Inbox} title="No students in this session" /></Panel>
          ) : (
            <div style={{ display: "grid", gap: 20 }}>
              {groupedByDay.map((group) => (
                <Panel
                  key={group.day}
                  title={group.day}
                  Icon={CalendarDays}
                  actions={<Badge>{group.rows.length} student{group.rows.length === 1 ? "" : "s"}</Badge>}
                >
                  <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
                    <table className="dc-table" aria-label={`Practicum trainees, ${group.day}`}>
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>School</th>
                          <th>Region</th>
                          <th>Deployed</th>
                          {ASSESSMENT_NUMBERS.map((n) => <th key={n} style={{ textAlign: "center" }} title={`Assessment ${n}`}>A{n}</th>)}
                          <th aria-label="Actions" />
                        </tr>
                      </thead>
                      <tbody>
                        {group.rows.map((r) => {
                          const isOpen = expandedId === r.assignmentId;
                          return (
                            <React.Fragment key={r.assignmentId}>
                              <tr>
                                <td style={{ fontWeight: 500 }}>{r.studentName}</td>
                                <td>{r.schoolName || "—"}</td>
                                <td>{r.regionName || "—"}</td>
                                <td style={{ whiteSpace: "nowrap" }}>{r.deployDate ? new Date(r.deployDate).toLocaleDateString() : "—"}</td>
                                {ASSESSMENT_NUMBERS.map((n) => {
                                  const cell = r.assessments.find((a) => a.assessmentNumber === n);
                                  const hasScore = cell && cell.score !== null && cell.score !== undefined;
                                  return <td key={n} className="tpr-cell" data-done={hasScore ? "true" : undefined}>{hasScore ? cell.score : "—"}</td>;
                                })}
                                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                                  <Button size="sm" Icon={isOpen ? ChevronUp : ChevronDown} aria-expanded={isOpen} onClick={() => setExpandedId(isOpen ? null : r.assignmentId)}>
                                    {isOpen ? "Close" : "Assess"}
                                  </Button>
                                </td>
                              </tr>
                              {isOpen && (
                                <tr className="tpr-expand">
                                  <td colSpan={5 + ASSESSMENT_NUMBERS.length}>
                                    <div className="tpr-assess">
                                      {r.assessments.map((a) => {
                                        const draft = draftFor(a);
                                        const done = a.score !== null && a.score !== undefined;
                                        return (
                                          <div key={a.id} className="tpr-card">
                                            <div className="tpr-card-head">
                                              Assessment {a.assessmentNumber}
                                              <Badge tone={done ? "success" : undefined}>{done ? "Scored" : "Pending"}</Badge>
                                            </div>
                                            <div className="tpr-pair">
                                              <label className="dc-field">
                                                <span className="dc-field-label">Score</span>
                                                <input className="dc-input" type="number" min="0" max="100" value={draft.score} onChange={(e) => setDraftField(a.id, "score", e.target.value)} />
                                              </label>
                                              <label className="dc-field">
                                                <span className="dc-field-label">Date</span>
                                                <input className="dc-input" type="date" value={draft.assessedDate} onChange={(e) => setDraftField(a.id, "assessedDate", e.target.value)} />
                                              </label>
                                            </div>
                                            <label className="dc-field">
                                              <span className="dc-field-label">Remarks</span>
                                              <textarea className="dc-input dc-textarea" placeholder="Remarks" value={draft.remarks} onChange={(e) => setDraftField(a.id, "remarks", e.target.value)} />
                                            </label>
                                            <Button size="sm" variant="primary" Icon={Save} loading={savingId === a.id} disabled={savingId === a.id} onClick={() => saveAssessment(r.assignmentId, a)}>
                                              Save
                                            </Button>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </Panel>
              ))}
            </div>
          )}
        </>
      )}
    </Screen>
  );
}
