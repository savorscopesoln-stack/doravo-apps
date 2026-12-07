import React, { useEffect, useState, useMemo } from "react";
import API from "../api";
import { downloadTablesPdf } from "../utils/pdfExport";
import { CalendarCheck, RefreshCw, Download, Search, CheckCircle2, XCircle, Clock, Users } from "lucide-react";
import {
  Screen, PageHeader, MetricStrip, Panel, Button, Badge, EmptyState, Skeleton,
} from "../components/dashboard/DashboardKit";

const statusTone = (s) => (s === "Present" ? "success" : s === "Late" ? "warning" : "danger");

export default function AttendanceReport() {
  const [attendance, setAttendance] = useState([]);
  const [students, setStudents] = useState([]);
  const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [session, setSession] = useState("Morning");
  const [classFilter, setClassFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const [stuRes, attRes] = await Promise.all([
        API.get("/students"),
        API.get(`/attendance?date=${date}&session=${session}`),
      ]);
      setStudents(stuRes.data || []);
      setAttendance(attRes.data || []);
    } catch (err) {
      console.error("Error loading register:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, session]);

  const attendanceMap = useMemo(() => {
    const map = new Map();
    attendance.forEach((a) => map.set(String(a.studentId), a.status));
    return map;
  }, [attendance]);

  // Anyone without a mark for this date/session counts as absent.
  const getStatus = (id) => attendanceMap.get(String(id)) || "Absent";

  const filteredStudents = useMemo(() => {
    const q = search.toLowerCase();
    return students.filter((s) => {
      const matchClass = classFilter === "ALL" || s.studentClass === classFilter;
      const matchSearch =
        String(s.name || "").toLowerCase().includes(q) ||
        String(s.admissionNo || "").toLowerCase().includes(q);
      return matchClass && matchSearch;
    });
  }, [students, classFilter, search]);

  const summary = useMemo(() => {
    let present = 0, absent = 0, late = 0;
    filteredStudents.forEach((s) => {
      const status = getStatus(s.id);
      if (status === "Present") present++;
      else if (status === "Late") late++;
      else absent++;
    });
    return { present, absent, late, total: filteredStudents.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredStudents, attendanceMap]);

  const classes = ["ALL", ...new Set(students.map((s) => s.studentClass).filter(Boolean))];
  const pct = (n) => (summary.total ? `${Math.round((n / summary.total) * 100)}% of class` : "—");

  // Update 19: the house-style register (server-drawn, registered LS-); browser copy when offline.
  const downloadPDF = async () => {
    try {
      await downloadTablesPdf({
        title: "Attendance register", orientation: "portrait", filename: `Attendance_${date}_${session}.pdf`,
        subtitle: `${date} · ${session} session · ${classFilter === "ALL" ? "All classes" : classFilter} · ${summary.present} present, ${summary.absent} absent, ${summary.late} late of ${summary.total}`,
        sections: [{ head: ["#", "Name", "Admission no.", "Class", "Status"], body: filteredStudents.map((s, i) => [i + 1, s.name, s.admissionNo, s.studentClass, getStatus(s.id)]) }],
      });
    } catch { /* already fell back to the browser copy */ }
  };

  return (
    <Screen>
      <PageHeader
        title="Attendance register"
        Icon={CalendarCheck}
        desc="Who was present, late or absent for a given date and session."
        actions={
          <>
            <Button Icon={RefreshCw} onClick={loadData} loading={loading} disabled={loading}>Refresh</Button>
            <Button variant="primary" Icon={Download} onClick={downloadPDF} disabled={!filteredStudents.length}>Download register</Button>
          </>
        }
      />

      <div className="dc-rise" style={{ "--d": 1, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 20 }}>
        <label className="dc-field">
          <span className="dc-field-label">Date</span>
          <input type="date" className="dc-input" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="dc-field">
          <span className="dc-field-label">Session</span>
          <select className="dc-select" value={session} onChange={(e) => setSession(e.target.value)}>
            <option>Morning</option>
            <option>Afternoon</option>
          </select>
        </label>
        <label className="dc-field">
          <span className="dc-field-label">Class</span>
          <select className="dc-select" value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
            {classes.map((c) => <option key={c} value={c}>{c === "ALL" ? "All classes" : c}</option>)}
          </select>
        </label>
        <label className="dc-field">
          <span className="dc-field-label">Search</span>
          <div className="dc-input-wrap">
            <Search size={15} />
            <input className="dc-input" placeholder="Name or admission no." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </label>
      </div>

      <MetricStrip
        delay={2}
        loading={loading && !students.length}
        items={[
          { label: "Present", value: summary.present, Icon: CheckCircle2, foot: pct(summary.present) },
          { label: "Late", value: summary.late, Icon: Clock, foot: pct(summary.late) },
          { label: "Absent", value: summary.absent, Icon: XCircle, foot: pct(summary.absent) },
          { label: "Students", value: summary.total, Icon: Users, foot: classFilter === "ALL" ? "All classes" : classFilter },
        ]}
      />

      <Panel title="Register" desc={`${date} · ${session}`} delay={3}>
        {loading ? (
          <div style={{ display: "grid", gap: 12 }}>
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} h={22} />)}
          </div>
        ) : filteredStudents.length === 0 ? (
          <EmptyState Icon={Users} title="No students match these filters" />
        ) : (
          <div className="dc-table-wrap" style={{ maxHeight: 560 }}>
            <table className="dc-table" aria-label={`Attendance register ${date} ${session}`}>
              <thead>
                <tr>
                  <th style={{ width: 56 }}>#</th>
                  <th>Student</th>
                  <th>Admission no.</th>
                  <th>Class</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((s, i) => {
                  const status = getStatus(s.id);
                  return (
                    <tr key={s.id}>
                      <td className="dc-num dc-muted">{i + 1}</td>
                      <td style={{ fontWeight: 500 }}>{s.name}</td>
                      <td className="dc-num dc-muted">{s.admissionNo}</td>
                      <td>{s.studentClass}</td>
                      <td><Badge tone={statusTone(status)}>{status}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </Screen>
  );
}
