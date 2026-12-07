import React, { useEffect, useState, useMemo } from "react";
import API from "../../api";
import { ClipboardCheck, RefreshCw, Save, Users, UserCheck, UserX, Clock, Search } from "lucide-react";
import { Screen, PageHeader, Panel, MetricStrip, Button, EmptyState, Toast } from "../../components/dashboard/DashboardKit";

const STATUS = ["Present", "Absent", "Late"];
const TONE = { Present: "success", Absent: "danger", Late: "warning" };

const TA_CSS = `
.tat-row { display: grid; grid-template-columns: 36px minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--border); }
.tat-row:last-child { border-bottom: 0; }
.tat-avatar { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--hover); color: var(--text-secondary); font-size: 12px; font-weight: 600; }
.tat-name { font-size: 13.5px; font-weight: 500; color: var(--text); }
.tat-adm { font-size: 12px; color: var(--text-muted); margin-top: 1px; font-variant-numeric: tabular-nums; }
.tat-seg { display: inline-flex; padding: 3px; gap: 2px; border: 1px solid var(--border); border-radius: 10px; background: var(--hover); }
.tat-seg button { height: 28px; padding: 0 12px; border: 1px solid transparent; border-radius: 7px; background: transparent; color: var(--text-secondary); font: 500 12.5px/1 inherit; font-family: inherit; cursor: pointer; transition: background-color .15s ease, color .15s ease; }
.tat-seg button:hover { color: var(--text); }
.tat-seg button[aria-checked="true"] { background: var(--card); border-color: var(--border); box-shadow: var(--shadow-sm); }
.tat-seg button[aria-checked="true"][data-tone="success"] { color: var(--success); }
.tat-seg button[aria-checked="true"][data-tone="danger"] { color: var(--destructive); }
.tat-seg button[aria-checked="true"][data-tone="warning"] { color: var(--warning); }
.tat-tools { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.tat-tools .dc-input, .tat-tools .dc-select { height: 34px; width: auto; }
.tat-search { position: relative; }
.tat-search svg { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--text-muted); pointer-events: none; }
.tat-search .dc-input { padding-left: 32px; width: 220px; }
@media (max-width: 640px) { .tat-row { grid-template-columns: minmax(0, 1fr); } .tat-avatar { display: none; } .tat-search .dc-input { width: 100%; } }
`;

const initials = (n = "") => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

export default function AttendanceRegister() {
  const [students, setStudents] = useState([]);
  const [attendance, setAttendance] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [query, setQuery] = useState("");

  const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [session, setSession] = useState("Morning");

  const notify = (msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  };

  const initAttendance = (studentsData, savedData = []) => {
    const map = {};
    savedData.forEach((a) => { map[String(a.studentId)] = a.status; });
    const init = {};
    studentsData.forEach((s) => { init[String(s.id)] = map[String(s.id)] || "Present"; });
    setAttendance(init);
  };

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const [studentsRes, attendanceRes] = await Promise.all([
          API.get("/students"),
          API.get(`/attendance?date=${date}&session=${session}`),
        ]);
        const studentsData = studentsRes.data || [];
        setStudents(studentsData);
        initAttendance(studentsData, attendanceRes.data || []);
      } catch (err) {
        console.error("LOAD ERROR:", err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [date, session]);

  // Reloads the class list and marks everyone present again.
  const forceLoadStudents = async () => {
    try {
      setLoading(true);
      const res = await API.get("/students");
      const studentsData = res.data || [];
      setStudents(studentsData);
      const init = {};
      studentsData.forEach((s) => { init[String(s.id)] = "Present"; });
      setAttendance(init);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const setStatus = (studentId, status) => {
    setAttendance((prev) => ({ ...prev, [String(studentId)]: status }));
  };

  const summary = useMemo(() => {
    const values = Object.values(attendance);
    return {
      present: values.filter((v) => v === "Present").length,
      absent: values.filter((v) => v === "Absent").length,
      late: values.filter((v) => v === "Late").length,
      total: students.length,
    };
  }, [attendance, students]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => `${s.name || ""} ${s.admissionNo || ""}`.toLowerCase().includes(q));
  }, [students, query]);

  const saveAttendance = async () => {
    try {
      setSaving(true);
      await API.post("/attendance/save", {
        date,
        session,
        records: Object.entries(attendance).map(([studentId, status]) => ({ studentId: Number(studentId), status })),
      });
      notify("Attendance saved.");
    } catch (err) {
      console.error(err);
      notify("Attendance could not be saved. Try again.", "error");
    } finally {
      setSaving(false);
    }
  };

  const niceDate = (() => {
    const d = new Date(`${date}T00:00:00`);
    return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  })();

  return (
    <Screen>
      <style>{TA_CSS}</style>
      <Toast toast={toast} />
      <PageHeader
        title="Attendance register"
        desc={`${niceDate} · ${session} session`}
        Icon={ClipboardCheck}
        actions={<Button variant="primary" Icon={Save} loading={saving} disabled={saving || loading || !students.length} onClick={saveAttendance}>{saving ? "Saving…" : "Save attendance"}</Button>}
      />

      <MetricStrip
        loading={loading}
        items={[
          { label: "Present", value: summary.present, Icon: UserCheck, foot: summary.total ? `${Math.round((summary.present / summary.total) * 100)}% of the class` : "—" },
          { label: "Absent", value: summary.absent, Icon: UserX, foot: "Marked absent" },
          { label: "Late", value: summary.late, Icon: Clock, foot: "Arrived late" },
          { label: "Students", value: summary.total, Icon: Users, foot: "On the register" },
        ]}
      />

      <Panel
        title="Register"
        desc="Everyone starts as present. Change only the students who are absent or late."
        Icon={Users}
        actions={
          <div className="tat-tools">
            <label className="tat-search">
              <Search size={14} aria-hidden="true" />
              <input className="dc-input" type="search" placeholder="Search name or number" aria-label="Search students" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <input className="dc-input" type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} />
            <select className="dc-select" aria-label="Session" value={session} onChange={(e) => setSession(e.target.value)}>
              <option>Morning</option>
              <option>Afternoon</option>
            </select>
            <Button Icon={RefreshCw} onClick={forceLoadStudents} title="Reload the class list and mark everyone present">Reload</Button>
          </div>
        }
      >
        {loading ? (
          <p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>Loading students…</p>
        ) : !students.length ? (
          <EmptyState Icon={Users} title="No students on this register" hint="Select Reload to fetch the class list." />
        ) : !visible.length ? (
          <EmptyState Icon={Search} title="No matches" hint="Try another name or admission number." />
        ) : (
          <div role="list" aria-label="Students">
            {visible.map((s) => (
              <div key={s.id} className="tat-row" role="listitem">
                <span className="tat-avatar" aria-hidden="true">{initials(s.name)}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="tat-name">{s.name}</div>
                  <div className="tat-adm">{s.admissionNo}</div>
                </div>
                <div className="tat-seg" role="radiogroup" aria-label={`Attendance for ${s.name}`}>
                  {STATUS.map((st) => (
                    <button
                      key={st}
                      type="button"
                      role="radio"
                      aria-checked={attendance[String(s.id)] === st}
                      data-tone={TONE[st]}
                      onClick={() => setStatus(s.id, st)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </Screen>
  );
}
