import React, { useEffect, useMemo, useState } from "react";
import { renderDocumentStrict as renderDocument } from "../utils/serverPdf";
import {
  ClipboardCheck, LayoutDashboard, Database, Shuffle, Send, CalendarDays, UserCheck, FileText, History,
  Mail, Search, Plus, Pencil, Trash2, Save, X, Check, Download, FileDown, Printer, RotateCcw, Wand2,
  MapPin, School, Users, GraduationCap, AlertTriangle, Inbox,
} from "lucide-react";
import API from "../api";
import useSchoolSettings from "../hooks/useSchoolSettings";
import { schoolInfoFromSettings, schoolHeaderHtml } from "../utils/schoolInfo";
import { getStoredUser } from "../permissions";
import { downloadCsv as downloadLetterheadCsv } from "../utils/tableExport";
import ExportButtons from "../components/ExportButtons";
import { useTheme } from "../context/ThemeContext";
import {
  Screen, PageHeader, Panel, Button, Badge, EmptyState, MetricStrip, ProgressBar, Toast, Tabs,
  PageOverlay, ThemeToggle, ConfirmProvider, useConfirm,
} from "../components/dashboard/DashboardKit";

const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "manage", label: "Manage" },
  { id: "placement", label: "Placement" },
  { id: "deploy", label: "Deploy" },
  { id: "sessions", label: "Sessions" },
  { id: "assignments", label: "Assignments" },
  { id: "assess", label: "Assessments" },
  { id: "reports", label: "Reports" },
  { id: "logs", label: "Logs" },
];

const MANAGE_SUBTABS = [
  { id: "regions", label: "Regions" },
  { id: "schools", label: "Schools" },
  { id: "teachers", label: "Teachers" },
  { id: "students", label: "Students" },
];

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Mirrors MAX_PER_TEACHER in backend/routes/practicum.js — used only to
// flag/disable full teachers in the manual-reassign dropdown. The real
// enforcement happens server-side; this is just for a clearer UI.
const MAX_PER_TEACHER_CLIENT = 7;

/* ================= DATE HELPERS =================
   The backend only stores a weekday NAME per deployment (e.g. "Monday"),
   never a real calendar date — a research day is a standing weekly slot,
   not a one-time event. These helpers compute a real date for DISPLAY
   only, on the frontend, without needing any database change:
     - nextDateForWeekday: the next upcoming calendar date that falls on
       a given weekday (used to show "Monday (25 Aug 2026)" next to a
       teacher's research day).
     - weekdayNameForDate: the reverse — given a calendar date picked in
       the Reports tab, what weekday name to match assignments against.
   NOTE: because no exact date is persisted, an "extra" one-off
   deployment on a given weekday will match every future date that
   falls on that same weekday in the date-based report below. There is
   no way to tell a one-off Monday deployment from a recurring research
   day apart after the fact without adding a date column. */
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function nextDateForWeekday(weekdayName, fromDate = new Date()) {
  const targetIndex = WEEKDAY_NAMES.indexOf(weekdayName);
  if (targetIndex === -1) return null;
  const from = new Date(fromDate);
  from.setHours(0, 0, 0, 0);
  const diff = (targetIndex - from.getDay() + 7) % 7;
  const result = new Date(from);
  result.setDate(from.getDate() + diff);
  return result;
}

function weekdayNameForDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  return WEEKDAY_NAMES[d.getDay()];
}

function formatDateShort(date) {
  if (!date) return "";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

const TAB_ICONS = {
  dashboard: LayoutDashboard, manage: Database, placement: Shuffle, deploy: Send, sessions: CalendarDays,
  assignments: UserCheck, assess: ClipboardCheck, reports: FileText, logs: History,
};

export default function Practicum() {
  return (
    <ConfirmProvider>
      <PracticumInner />
    </ConfirmProvider>
  );
}

function PracticumInner() {
  const askConfirm = useConfirm();
  const { settings: school } = useSchoolSettings();
  const schoolName = school?.schoolName || "";
  const schoolShort = school?.shortName || schoolName;
  const schoolContact = [school?.address, school?.phone && `Tel: ${school.phone}`, school?.email].filter(Boolean).join(" | ");
  const currentUser = useMemo(() => getStoredUser(), []);
  const isAdmin = String(currentUser?.role || "").toLowerCase().trim() === "admin";

  const [meta, setMeta] = useState({ regions: [], schools: [], teachers: [], students: [] });
  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [reportRows, setReportRows] = useState([]);
  const [reportSession, setReportSession] = useState(null);
  const [reportPickDate, setReportPickDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [activeTab, setActiveTab] = useState("dashboard");
  const [manageTab, setManageTab] = useState("regions");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [showLetters, setShowLetters] = useState(false);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ title: "", date: "", term: "Term 1" });
  const [editingSessionId, setEditingSessionId] = useState(null);
  const [editSessionForm, setEditSessionForm] = useState({ title: "", date: "", term: "" });

  const [regionForm, setRegionForm] = useState({ name: "" });
  const [schoolForm, setSchoolForm] = useState({ name: "", regionId: "" });
  const [teacherForm, setTeacherForm] = useState({ name: "", email: "", phone: "", regionId: "", researchDay: "Monday" });
  const [studentForm, setStudentForm] = useState({ name: "", admissionNo: "", schoolId: "" });
  const [editing, setEditing] = useState({ type: null, id: null, data: {} });

  const [assessDrafts, setAssessDrafts] = useState({});

  const { theme, toggleTheme } = useTheme();

  const [logs, setLogs] = useState(() => {
    try {
      const saved = localStorage.getItem("pz_logs");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [logsView, setLogsView] = useState("summary");
  const [logFilter, setLogFilter] = useState("");

  const addLog = (action, details, level = "info") => {
    setLogs((prev) => {
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ts: new Date().toISOString(),
        action,
        details: details || "",
        level,
      };
      const next = [entry, ...prev].slice(0, 1000);
      try {
        localStorage.setItem("pz_logs", JSON.stringify(next));
      } catch {
        /* ignore storage errors */
      }
      return next;
    });
  };

  const clearLogs = () => {
    confirmThen("Clear all activity logs? This cannot be undone.", () => {
      setLogs([]);
      try {
        localStorage.removeItem("pz_logs");
      } catch {
        /* ignore */
      }
    });
  };


  const [schoolTargets, setSchoolTargets] = useState({});

  const [deployRegionId, setDeployRegionId] = useState("");
  const [deployDayMode, setDeployDayMode] = useState("research");
  const [deployExtraDay, setDeployExtraDay] = useState("");
  const [deployExtraDate, setDeployExtraDate] = useState("");
  const [selectedTeacherIds, setSelectedTeacherIds] = useState([]);

  const notify = (msg, isError = false) => {
    setToast({ msg, type: isError ? "error" : "success", id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  };

  const safeGet = async (url) => {
    try {
      const res = await API.get(url);
      return res.data;
    } catch {
      return null;
    }
  };
  const safePost = async (url, data) => {
    try {
      return (await API.post(url, data)).data;
    } catch (err) {
      return { error: err?.response?.data?.error || "Request failed" };
    }
  };
  const safePut = async (url, data) => {
    try {
      return (await API.put(url, data)).data;
    } catch (err) {
      return { error: err?.response?.data?.error || "Request failed" };
    }
  };
  const safeDelete = async (url) => {
    try {
      return (await API.delete(url)).data;
    } catch (err) {
      return { error: err?.response?.data?.error || "Request failed" };
    }
  };
  /* In-page confirm (no browser dialog). Every caller is destructive. */
  const confirmThen = async (msg, fn, opts = {}) => {
    if (await askConfirm(msg, { confirmLabel: "Continue", danger: true, ...opts })) fn();
  };

  const loadAll = async () => {
    setLoading(true);
    const [metaData, sessionList] = await Promise.all([
      safeGet("/practicum/meta"),
      safeGet("/practicum"),
    ]);
    if (metaData) setMeta(metaData);
    if (sessionList) {
      setSessions(sessionList);
      if (!sessionId && sessionList.length) setSessionId(sessionList[0].id);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (sessionId) {
      loadAssignments(sessionId);
      loadReport(sessionId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  const loadAssignments = async (id) => {
    const data = await safeGet(`/practicum/assign/${id}`);
    setAssignments(data || []);
  };

  const loadReport = async (id) => {
    const data = await safeGet(`/practicum/report/${id}`);
    if (data) {
      setReportSession(data.session);
      setReportRows(data.rows || []);
    }
  };

  const refreshSessionData = () => {
    loadAssignments(sessionId);
    loadReport(sessionId);
  };

  const createSession = async () => {
    if (!form.title || !form.date) return notify("Fill in title and date", true);
    setLoading(true);
    const session = await safePost("/practicum", form);
    setLoading(false);
    if (!session || session.error) {
      addLog("Session create failed", session?.error || "Failed to create session", "error");
      return notify(session?.error || "Failed to create session", true);
    }

    setSessions((prev) => [session, ...prev]);
    setSessionId(session.id);
    setForm({ title: "", date: "", term: "Term 1" });
    notify(`Session "${session.title}" created`);
    addLog("Session created", `Created session "${session.title}" (${session.term}).`, "success");
    setActiveTab("assignments");
  };

  const startEditSession = (s) => {
    setEditingSessionId(s.id);
    setEditSessionForm({ title: s.title, date: s.date?.slice(0, 10), term: s.term });
  };

  const saveEditSession = async (id) => {
    const result = await safePut(`/practicum/${id}`, editSessionForm);
    if (result?.error) {
      addLog("Session update failed", result.error, "error");
      return notify(result.error, true);
    }
    notify("Session updated");
    addLog("Session updated", `Updated session "${editSessionForm.title}".`, "success");
    setEditingSessionId(null);
    loadAll();
    if (id === sessionId) loadReport(id);
  };

  const deleteSession = (id, title) => {
    confirmThen(`Delete session "${title}" and all of its assignments and assessments? This cannot be undone.`, async () => {
      const result = await safeDelete(`/practicum/${id}`);
      if (result?.error) {
        addLog("Session delete failed", result.error, "error");
        return notify(result.error, true);
      }
      notify("Session deleted");
      addLog("Session deleted", `Deleted session "${title}" and its assignments/assessments.`, "warn");
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (sessionId === id) {
        setSessionId(null);
        setAssignments([]);
        setReportRows([]);
        setReportSession(null);
      }
    });
  };

  const autoAssign = async () => {
    if (!sessionId) return notify("Create or select a session first", true);
    setLoading(true);
    const result = await safePost(`/practicum/auto-assign/${sessionId}`, {});
    setLoading(false);
    if (!result || result.error) {
      addLog("Auto-assign failed", result?.error || "Auto-assign failed", "error");
      return notify(result?.error || "Auto-assign failed", true);
    }

    notify(`Assigned ${result.studentsAssigned} students in ${result.groups} groups across ${result.days} day(s)`);
    addLog(
      "Auto-assign (teachers)",
      `Assigned ${result.studentsAssigned} students to teachers in ${result.groups} groups across ${result.days} day(s).`,
      "success"
    );
    refreshSessionData();
  };

  const resetAssignments = () => {
    if (!sessionId) return;
    confirmThen("Remove every assignment in this session so auto-assign can start again from scratch?", async () => {
      const result = await safeDelete(`/practicum/assign/session/${sessionId}`);
      if (result?.error) {
        addLog("Reset assignments failed", result.error, "error");
        return notify(result.error, true);
      }
      notify("Assignments cleared");
      addLog("Assignments reset", `Cleared all teacher assignments for session ${sessionId}.`, "warn");
      refreshSessionData();
    });
  };

  const reassign = async (assignmentId, teacherId) => {
    const current = assignments.find((a) => a.assignmentId === assignmentId);
    if (current && String(current.teacherId) !== String(teacherId)) {
      const destinationCount = assignments.filter(
        (a) => a.day === current.day && String(a.teacherId) === String(teacherId)
      ).length;
      if (destinationCount >= MAX_PER_TEACHER_CLIENT && !isAdmin) {
        return notify(
          `That teacher already has ${destinationCount}/${MAX_PER_TEACHER_CLIENT} trainees for this day. Only an admin can manually add beyond the cap.`,
          true
        );
      }
    }

    const result = await safePut(`/practicum/assign/${assignmentId}`, { teacherId });
    if (result?.error) {
      addLog("Reassign failed", result.error, "error");
      return notify(result.error, true);
    }
    const teacherName = meta.teachers.find((t) => t.id === teacherId)?.name || `teacher #${teacherId}`;
    addLog("Reassigned", `Moved assignment #${assignmentId} to ${teacherName}.`, "success");
    refreshSessionData();
  };

  const removeAssignment = (assignmentId, studentName) => {
    confirmThen(`Remove ${studentName} from this session's assignments?`, async () => {
      const result = await safeDelete(`/practicum/assign/${assignmentId}`);
      if (result?.error) {
        addLog("Remove assignment failed", result.error, "error");
        return notify(result.error, true);
      }
      notify("Removed");
      addLog("Assignment removed", `Removed ${studentName} from the session's assignments.`, "warn");
      refreshSessionData();
    });
  };

  const regionTeachers = useMemo(
    () => meta.teachers.filter((t) => !deployRegionId || String(t.regionId) === String(deployRegionId)),
    [meta.teachers, deployRegionId]
  );

  const effectiveDeployDay = deployDayMode === "extra" ? deployExtraDay : null;

  const toggleTeacherSelected = (id) => {
    setSelectedTeacherIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllRegionTeachers = () => setSelectedTeacherIds(regionTeachers.map((t) => t.id));
  const clearSelectedTeachers = () => setSelectedTeacherIds([]);

  const deployTeachers = async () => {
    if (!sessionId) return notify("Select a session first", true);
    if (!deployRegionId) return notify("Select a region", true);
    if (!selectedTeacherIds.length) return notify("Pick at least one teacher to deploy", true);
    if (deployDayMode === "extra" && !deployExtraDay) return notify("Choose a day for this extra deployment", true);

    setLoading(true);
    const payload = {
      sessionId,
      regionId: deployRegionId,
      isExtra: deployDayMode === "extra",
      day: deployDayMode === "extra" ? deployExtraDay : null,
      date: deployDayMode === "extra" ? deployExtraDate || null : null,
      teacherIds: selectedTeacherIds,
    };
    const result = await safePost("/practicum/deploy", payload);
    setLoading(false);
    if (!result || result.error) {
      addLog("Deployment failed", result?.error || "Deploy request failed", "error");
      return notify(result?.error || "Deploy failed", true);
    }

    const regionName = meta.regions.find((r) => String(r.id) === String(deployRegionId))?.name || "region";
    const dayLabel = deployDayMode === "extra"
      ? `extra day (${deployExtraDay}, ${
          deployExtraDate
            ? formatDateShort(new Date(`${deployExtraDate}T00:00:00`))
            : formatDateShort(nextDateForWeekday(deployExtraDay))
        })`
      : "their own research day (dates shown per teacher above)";
    notify(`Deployed ${selectedTeacherIds.length} teacher(s) for ${regionName} — ${dayLabel}`);
    addLog(
      "Teachers deployed",
      `Deployed ${selectedTeacherIds.length} teacher(s) in ${regionName} on ${dayLabel}.`,
      "success"
    );
    setSelectedTeacherIds([]);
    refreshSessionData();
  };

  const draftFor = (assessmentRowId, fallback) =>
    assessDrafts[assessmentRowId] !== undefined ? assessDrafts[assessmentRowId] : fallback;

  const setDraft = (assessmentRowId, value) =>
    setAssessDrafts((prev) => ({ ...prev, [assessmentRowId]: value }));

  const saveAssessment = async (assessmentRowId, score) => {
    if (!assessmentRowId) return;
    const result = await safePut(`/practicum/assessments/${assessmentRowId}`, {
      score: score === "" || score === null ? null : Number(score),
      remarks: "",
      assessedDate: new Date().toISOString().slice(0, 10),
    });
    if (result?.error) {
      addLog("Assessment save failed", result.error, "error");
      return notify(result.error, true);
    }
    notify("Saved");
    addLog("Assessment saved", `Saved score ${score === "" ? "(cleared)" : score} for assessment row #${assessmentRowId}.`, "success");
    loadReport(sessionId);
  };

  const createRegion = async () => {
    if (!regionForm.name) return notify("Region name required", true);
    const result = await safePost("/practicum/regions", regionForm);
    if (result?.error) {
      addLog("Region create failed", result.error, "error");
      return notify(result.error, true);
    }
    notify("Region added");
    addLog("Region created", `Added region "${regionForm.name}".`, "success");
    setRegionForm({ name: "" });
    loadAll();
  };
  const createSchool = async () => {
    if (!schoolForm.name || !schoolForm.regionId) return notify("School name and region required", true);
    const result = await safePost("/practicum/schools", schoolForm);
    if (result?.error) {
      addLog("School create failed", result.error, "error");
      return notify(result.error, true);
    }
    notify("School added");
    addLog("School created", `Added school "${schoolForm.name}".`, "success");
    setSchoolForm({ name: "", regionId: "" });
    loadAll();
  };
  const createTeacher = async () => {
    if (!teacherForm.name) return notify("Teacher name required", true);
    const result = await safePost("/practicum/teachers", teacherForm);
    if (result?.error) {
      addLog("Teacher create failed", result.error, "error");
      return notify(result.error, true);
    }
    notify("Teacher added");
    addLog("Teacher created", `Added teacher "${teacherForm.name}" (research day: ${teacherForm.researchDay}).`, "success");
    setTeacherForm({ name: "", email: "", phone: "", regionId: "", researchDay: "Monday" });
    loadAll();
  };
  const createStudent = async () => {
    if (!studentForm.name) return notify("Student name required", true);
    const result = await safePost("/practicum/students", studentForm);
    if (result?.error) {
      addLog("Student create failed", result.error, "error");
      return notify(result.error, true);
    }
    notify("Student added");
    addLog("Student created", `Added student "${studentForm.name}".`, "success");
    setStudentForm({ name: "", admissionNo: "", schoolId: "" });
    loadAll();
  };

  const startEdit = (type, item) => setEditing({ type, id: item.id, data: { ...item } });
  const cancelEdit = () => setEditing({ type: null, id: null, data: {} });

  const saveEdit = async () => {
    const { type, id, data } = editing;
    const urlMap = { regions: "regions", schools: "schools", teachers: "teachers", students: "students" };
    const result = await safePut(`/practicum/${urlMap[type]}/${id}`, data);
    if (result?.error) {
      addLog(`${labelForType(type)} update failed`, result.error, "error");
      return notify(result.error, true);
    }
    notify("Updated");
    addLog(`${labelForType(type)} updated`, `Updated "${data.name || `#${id}`}".`, "success");
    cancelEdit();
    loadAll();
  };

  const deleteItem = (type, id, label) => {
    const urlMap = { regions: "regions", schools: "schools", teachers: "teachers", students: "students" };
    confirmThen(`Delete "${label}"? This cannot be undone.`, async () => {
      const result = await safeDelete(`/practicum/${urlMap[type]}/${id}`);
      if (result?.error) {
        addLog(`${labelForType(type)} delete failed`, result.error, "error");
        return notify(result.error, true);
      }
      notify("Deleted");
      addLog(`${labelForType(type)} deleted`, `Deleted "${label}".`, "warn");
      loadAll();
    });
  };

  const labelForType = (type) =>
    ({ regions: "Region", schools: "School", teachers: "Teacher", students: "Student" }[type] || type);

  const unassignedStudents = useMemo(() => meta.students.filter((s) => !s.schoolId), [meta.students]);

  const schoolCounts = useMemo(() => {
    const map = {};
    meta.students.forEach((s) => {
      if (s.schoolId) map[s.schoolId] = (map[s.schoolId] || 0) + 1;
    });
    return map;
  }, [meta.students]);

  const totalTargeted = useMemo(
    () => Object.values(schoolTargets).reduce((sum, v) => sum + (parseInt(v, 10) || 0), 0),
    [schoolTargets]
  );

  const setTarget = (schoolId, value) => {
    const clean = value.replace(/[^0-9]/g, "");
    setSchoolTargets((prev) => ({ ...prev, [schoolId]: clean }));
  };

  const clearTargets = () => setSchoolTargets({});

  /* Places students by updating each one's schoolId. Previously this fired
     one PUT /practicum/students/:id per student in parallel (Promise.all),
     which — for any real batch size — opened dozens of concurrent
     transactions against the Students table at once. Each of those updates
     fires trg_UpdateClassesFromStudents on the backend, and that many
     overlapping writes collided on the trigger's own updates, producing
     repeated SQL Server deadlocks ("Transaction ... was deadlocked on lock
     resources ... chosen as the deadlock victim", error 1205) in the
     server logs.

     Fixed by sending the whole batch in a single call to the new
     PUT /practicum/students/bulk endpoint, which applies every update
     inside ONE transaction on the backend — no concurrent connections
     racing each other, no deadlocks. */
  const randomizePlacement = async () => {
    const targets = meta.schools
      .map((s) => ({ schoolId: s.id, name: s.name, count: parseInt(schoolTargets[s.id], 10) || 0 }))
      .filter((t) => t.count > 0);

    if (!targets.length) return notify("Set a target number of students for at least one school", true);
    if (!unassignedStudents.length) return notify("There are no unassigned students to place", true);

    const totalRequested = targets.reduce((sum, t) => sum + t.count, 0);
    if (totalRequested > unassignedStudents.length) {
      const proceed = await askConfirm(
        `You requested ${totalRequested} placements but only ${unassignedStudents.length} unassigned students are available. Continue and fill as many as possible?`,
        { confirmLabel: "Place what is available" }
      );
      if (!proceed) return;
    }

    // Fisher–Yates style shuffle of the unassigned pool
    const shuffled = [...unassignedStudents];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    const placements = [];
    let idx = 0;
    for (const t of targets) {
      for (let i = 0; i < t.count && idx < shuffled.length; i++, idx++) {
        placements.push({ student: shuffled[idx], schoolId: t.schoolId, schoolName: t.name });
      }
    }

    if (!placements.length) return notify("Nothing to place", true);

    setLoading(true);
    const bulkResult = await safePut("/practicum/students/bulk", {
      updates: placements.map((p) => ({
        id: p.student.id,
        name: p.student.name,
        admissionNo: p.student.admissionNo,
        schoolId: p.schoolId,
      })),
    });
    setLoading(false);

    const failed = bulkResult?.error ? placements.length : 0;
    const placedCount = placements.length - failed;
    const bySchool = targets
      .map((t) => `${placements.filter((p) => p.schoolId === t.schoolId).length} → ${t.name}`)
      .join(", ");

    notify(
      failed
        ? `Placement failed: ${bulkResult.error}`
        : `Placed ${placedCount} students across ${targets.length} school(s)`,
      !!failed
    );
    addLog(
      "Automatic placement",
      failed
        ? `Bulk placement of ${placements.length} student(s) failed: ${bulkResult.error}`
        : `Randomly placed ${placedCount} student(s): ${bySchool}.`,
      failed ? "error" : "success"
    );

    setSchoolTargets({});
    loadAll();
  };

  const pivoted = useMemo(() => {
    const map = new Map();
    reportRows.forEach((r) => {
      if (!map.has(r.assignmentId)) {
        map.set(r.assignmentId, {
          assignmentId: r.assignmentId,
          day: r.day,
          teacherName: r.teacherName,
          studentName: r.studentName,
          schoolName: r.schoolName,
          regionName: r.regionName,
          assessments: [],
        });
      }
      if (r.assessmentNumber) {
        map.get(r.assignmentId).assessments.push({
          id: r.assessmentRowId,
          number: r.assessmentNumber,
          score: r.score,
          remarks: r.remarks,
        });
      }
    });

    return Array.from(map.values()).map((a) => {
      a.assessments.sort((x, y) => x.number - y.number);
      const scored = a.assessments.filter((x) => x.score !== null && x.score !== undefined);
      const average = scored.length
        ? Math.floor(scored.reduce((sum, x) => sum + Number(x.score), 0) / scored.length + 1e-9)
        : null;
      return { ...a, average, completed: scored.length };
    });
  }, [reportRows]);

  const filteredPivoted = useMemo(() => {
    if (!search) return pivoted;
    const q = search.toLowerCase();
    return pivoted.filter(
      (a) =>
        a.studentName?.toLowerCase().includes(q) ||
        a.teacherName?.toLowerCase().includes(q) ||
        a.schoolName?.toLowerCase().includes(q) ||
        a.regionName?.toLowerCase().includes(q)
    );
  }, [pivoted, search]);

  const toDateOnly = (value) => {
    if (!value) return "";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    return d.toISOString().slice(0, 10);
  };

  const dateDeployRegions = useMemo(() => {
    const weekday = weekdayNameForDate(reportPickDate);
    if (!weekday) return [];

    const byRegion = new Map();
    assignments
      .filter((a) =>
        a.isExtra ? toDateOnly(a.deployDate) === reportPickDate : a.day === weekday
      )
      .forEach((a) => {
        const regionName = a.regionName || "Unassigned region";
        if (!byRegion.has(regionName)) byRegion.set(regionName, new Map());
        const teacherMap = byRegion.get(regionName);
        const teacherName = a.teacherName || "Unknown teacher";
        if (!teacherMap.has(teacherName)) teacherMap.set(teacherName, []);
        teacherMap.get(teacherName).push(`${a.studentName}${a.schoolName ? ` — ${a.schoolName}` : ""}`);
      });

    return [...byRegion.entries()].map(([regionName, teacherMap]) => [
      regionName,
      Object.fromEntries(teacherMap),
    ]);
  }, [assignments, reportPickDate]);

  const groupedLetters = useMemo(
    () =>
      meta.teachers.map((t) => ({
        teacher: t,
        students: assignments.filter((a) => a.teacherId === t.id),
      })),
    [meta.teachers, assignments]
  );

  const fullRoster = useMemo(
    () =>
      meta.teachers.map((t) => {
        const rows = assignments.filter((a) => a.teacherId === t.id);
        const region = meta.regions.find((r) => r.id === t.regionId);
        return {
          teacherId: t.id,
          teacherName: t.name,
          phone: t.phone || "",
          regionName: region?.name || t.regionName || "",
          researchDay: t.researchDay || "—",
          students: rows.map((a) => ({ name: a.studentName, school: a.schoolName, day: a.day })),
        };
      }),
    [meta.teachers, meta.regions, assignments]
  );

  const stats = useMemo(() => {
    const totalScored = pivoted.reduce((sum, a) => sum + a.completed, 0);
    const totalSlots = pivoted.length * 6;
    return {
      regions: meta.regions.length,
      schools: meta.schools.length,
      teachers: meta.teachers.length,
      students: meta.students.length,
      sessions: sessions.length,
      unassigned: meta.students.filter((s) => s.schoolId && !assignments.some((a) => a.studentId === s.id)).length,
      noSchool: meta.students.filter((s) => !s.schoolId).length,
      completion: totalSlots ? Math.round((totalScored / totalSlots) * 100) : 0,
    };
  }, [meta, sessions, assignments, pivoted]);

  const logSummary = useMemo(() => {
    const byAction = {};
    const byLevel = { success: 0, warn: 0, error: 0, info: 0 };
    const todayStr = new Date().toDateString();
    let today = 0;
    logs.forEach((l) => {
      byAction[l.action] = (byAction[l.action] || 0) + 1;
      byLevel[l.level] = (byLevel[l.level] || 0) + 1;
      if (new Date(l.ts).toDateString() === todayStr) today++;
    });
    return {
      total: logs.length,
      today,
      byLevel,
      byAction: Object.entries(byAction).sort((a, b) => b[1] - a[1]),
    };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    if (!logFilter) return logs;
    const q = logFilter.toLowerCase();
    return logs.filter((l) => l.action.toLowerCase().includes(q) || l.details.toLowerCase().includes(q));
  }, [logs, logFilter]);

  const printSection = (elementId, logLabel) => {
    const printContent = document.getElementById(elementId);
    if (!printContent) return;
    // letters carry their own letterhead; every other report gets the school details on top
    const headerHtml = printContent.querySelector(".letter") ? "" : schoolHeaderHtml(schoolInfoFromSettings(school));
    const win = window.open("", "", "width=1000,height=750");
    win.document.write(`
      <html>
        <head>
          <title>Practicum Report</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; color: #000; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th, td { border: 1px solid #999; padding: 6px 8px; font-size: 12px; text-align: left; }
            th { background: #f2f2f2; color: #111; font-weight: 600; }
            .letter { margin-bottom: 30px; }
            .letter + .letter { page-break-before: always; } /* no blank page after the last letter */
            .letter { border: 0 !important; border-radius: 0 !important; padding: 0 !important; }
          </style>
        </head>
        <body>${headerHtml}${printContent.innerHTML}</body>
      </html>
    `);
    win.document.close();
    win.print();
    addLog("Print", `Printed: ${logLabel || elementId}.`, "info");
  };

  /* Update 18: both PDFs are drawn by the server in the house style (seal, QR code and a
     registered TP- code) instead of a screenshot of the page. */
  const downloadPDF = async (kind, filename, logLabel) => {
    notify("Generating PDF…");
    try {
      const session = reportSession?.title || "";
      let spec;
      if (kind === "report") {
        spec = {
          type: "practicum", title: "Practicum session report", examinationName: session, landscape: true,
          subtitle: [reportSession?.term, reportSession?.date?.slice(0, 10)].filter(Boolean).join(" · "),
          lines: [["Session", session || null], ["Learners", String(filteredPivoted.length)]],
          sections: [{
            columns: [
              { key: "region", header: "Region" }, { key: "school", header: "School" }, { key: "student", header: "Student" }, { key: "teacher", header: "Teacher" },
              ...[1, 2, 3, 4, 5, 6].map((n) => ({ key: `a${n}`, header: `A${n}`, align: "center" })),
              { key: "avg", header: "Average", align: "right" }, { key: "done", header: "Done", align: "right" },
            ],
            rows: filteredPivoted.map((x) => {
              const r = { region: x.regionName, school: x.schoolName, student: x.studentName, teacher: x.teacherName, avg: x.average ?? "–", done: `${x.completed}/6` };
              [1, 2, 3, 4, 5, 6].forEach((n) => { r[`a${n}`] = x.assessments.find((y) => y.number === n)?.score ?? "–"; });
              return r;
            }),
          }, { signatures: ["Practicum coordinator", "Dean of studies"] }],
        };
      } else {
        const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
        const sections = [];
        groupedLetters.filter((g) => g.students.length).forEach((g) => {
          sections.push({ pageBreakBefore: true, heading: `RE: Practicum student assignment${session ? `: ${session}` : ""}`,
            fields: [["To", g.teacher.name], ["Date", today], ["Research day", g.teacher.researchDay || "—"], ["Students", String(g.students.length)]], fieldColumns: 2 });
          sections.push({ text: `Dear ${g.teacher.name},\n\nYou have been officially assigned the following students for practicum supervision under ${schoolName || "the institution"}${g.teacher.researchDay ? `. Your standing research day is ${g.teacher.researchDay}` : ""}. Assessments 1 to 6 are due across the course of the term.`,
            columns: [{ key: "no", header: "No.", align: "right" }, { key: "student", header: "Student" }, { key: "school", header: "School" }, { key: "region", header: "Region" }],
            rows: g.students.map((x, i) => ({ no: i + 1, student: x.studentName, school: x.schoolName, region: x.regionName })) });
          sections.push({ text: "You are expected to supervise, mentor and assess the students professionally throughout the practicum period, in line with institutional guidelines.\n\nYours faithfully,", signatures: [`Practicum coordinator, ${schoolShort || "the institution"}`] });
        });
        if (!sections.length) return;
        spec = { type: "practicum", title: "Practicum letters", examinationName: session, landscape: false,
          subtitle: `${sections.length / 3} letter(s)`, lines: [["Session", session || null], ["Letters", String(sections.length / 3)]], sections };
      }
      await renderDocument({ ...spec, filename: filename || "practicum-report" });
      addLog("Export", `Downloaded PDF: ${logLabel || filename || "practicum-report"}.`, "info");
    } catch (e) {
      notify(e?.message || "The PDF could not be created.", "error");
    }
  };

  const exportCSV = () => {
    const header = ["Region", "School", "Teacher", "Student", "A1", "A2", "A3", "A4", "A5", "A6", "Average"];
    const body = pivoted.map((a) => {
      const scores = [1, 2, 3, 4, 5, 6].map((n) => a.assessments.find((x) => x.number === n)?.score ?? "");
      return [a.regionName, a.schoolName, a.teacherName, a.studentName, ...scores, a.average ?? ""];
    });
    downloadLetterheadCsv({ title: `Practicum Report — ${reportSession?.title || ""}`.trim(), head: header, body, filename: reportSession?.title || "practicum-report" });
    addLog("Export", `Exported CSV report for session "${reportSession?.title || "—"}".`, "info");
  };

  const exportFullRosterCSV = () => {
    const header = ["Teacher", "Phone", "Region", "Research day", "Student", "School", "Deployment day"];
    const body = [];
    fullRoster.forEach((t) => {
      if (!t.students.length) {
        body.push([t.teacherName, t.phone, t.regionName, t.researchDay, "", "", ""]);
      } else {
        t.students.forEach((s) => {
          body.push([t.teacherName, t.phone, t.regionName, t.researchDay, s.name, s.school, s.day ?? ""]);
        });
      }
    });
    downloadLetterheadCsv({ title: `Practicum Full Roster — ${reportSession?.title || ""}`.trim(), head: header, body, filename: `${reportSession?.title || "practicum"}-full-roster` });
    addLog("Export", `Downloaded full teacher/student/school roster for "${reportSession?.title || "—"}".`, "info");
  };


  const sessionTitle = reportSession?.title || sessions.find((s) => s.id === sessionId)?.title || "";
  const lettersCount = groupedLetters.filter((g) => g.students.length).length;
  const noSession = (
    <EmptyState Icon={CalendarDays} title="No session selected" hint="Choose a session at the top of the page, or create one under Sessions.">
      <Button size="sm" onClick={() => setActiveTab("sessions")}>Go to sessions</Button>
    </EmptyState>
  );
  const searchBox = (
    <div className="dc-input-wrap" style={{ flex: "0 1 240px", minWidth: 200 }}>
      <Search size={15} />
      <input
        className="dc-input"
        placeholder="Search trainees"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        aria-label="Search assignments"
      />
    </div>
  );
  const scoreTone = (v) => (v === null || v === undefined ? undefined : v >= 70 ? "success" : v >= 50 ? "info" : v >= 40 ? "warning" : "danger");

  return (
    <Screen className="pz-app">
      <style>{PZ_CSS}</style>
      <Toast toast={toast} />

      <PageHeader
        title="Practicum"
        Icon={ClipboardCheck}
        desc={loading ? "Working…" : "Teaching practice: placement, supervision, assessments and letters."}
        actions={
          <>
            <select
              className="dc-select"
              style={{ width: 280, maxWidth: "100%" }}
              value={sessionId || ""}
              onChange={(e) => setSessionId(Number(e.target.value))}
              aria-label="Practicum session"
            >
              <option value="">Select session…</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} ({s.term})
                </option>
              ))}
            </select>
            <Button Icon={Mail} onClick={() => setShowLetters(true)} disabled={!sessionId}>Letters</Button>
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
          </>
        }
      />

      <div className="pz-layout">
        <nav className="dc-panel pz-rail" aria-label="Practicum sections">
          {TABS.map((tab) => {
            const TabIcon = TAB_ICONS[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                className="pz-rail-item"
                aria-current={activeTab === tab.id ? "page" : undefined}
                onClick={() => setActiveTab(tab.id)}
              >
                {TabIcon && <TabIcon size={16} />}
                <span>{tab.label}</span>
                {tab.id === "logs" && logs.length > 0 && <span className="pz-rail-count">{logs.length}</span>}
              </button>
            );
          })}
        </nav>

        <div className="pz-main">
          {activeTab === "dashboard" && (
            <>
              <MetricStrip
                loading={loading && !meta.students.length}
                items={[
                  { label: "Students", value: stats.students, Icon: GraduationCap, foot: `${stats.noSchool} without a school` },
                  { label: "Teachers", value: stats.teachers, Icon: Users, foot: `${stats.regions} region${stats.regions === 1 ? "" : "s"}` },
                  { label: "Schools", value: stats.schools, Icon: School, foot: `${stats.sessions} session${stats.sessions === 1 ? "" : "s"}` },
                  { label: "Assessment completion", value: stats.completion, suffix: "%", Icon: ClipboardCheck, foot: sessionTitle || "No session selected" },
                ]}
              />
              <div className="dc-grid dc-grid-main">
                <Panel title="Students per region" Icon={MapPin} desc="Placed students and partner schools in each region.">
                  {meta.regions.length === 0 ? (
                    <EmptyState Icon={MapPin} title="No regions yet" hint="Add regions under Manage to group schools and teachers.">
                      <Button size="sm" onClick={() => { setActiveTab("manage"); setManageTab("regions"); }}>Add a region</Button>
                    </EmptyState>
                  ) : (
                    <div className="dc-list">
                      {meta.regions.map((r) => {
                        const count = meta.students.filter((s) => s.regionId === r.id).length;
                        const schoolCount = meta.schools.filter((sc) => sc.regionId === r.id).length;
                        return (
                          <div key={r.id} className="dc-list-row" style={{ alignItems: "center" }}>
                            <div style={{ flex: "0 0 38%", minWidth: 0 }}>
                              <div className="dc-list-title">{r.name}</div>
                              <div className="dc-list-sub">{schoolCount} school{schoolCount === 1 ? "" : "s"}</div>
                            </div>
                            <div style={{ flex: 1 }}>
                              <ProgressBar value={count} max={Math.max(1, meta.students.length)} />
                            </div>
                            <div className="dc-num" style={{ width: 90, textAlign: "right", fontSize: 13 }}>{count} student{count === 1 ? "" : "s"}</div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Panel>
                <Panel title="Needs attention" Icon={AlertTriangle}>
                  <div className="dc-list">
                    <button type="button" className="dc-list-row pz-link-row" onClick={() => setActiveTab("placement")}>
                      <div style={{ flex: 1 }}>
                        <div className="dc-list-title">Students without a school</div>
                        <div className="dc-list-sub">Place them from the Placement section</div>
                      </div>
                      <Badge tone={stats.noSchool ? "warning" : "success"}>{stats.noSchool}</Badge>
                    </button>
                    <button type="button" className="dc-list-row pz-link-row" onClick={() => setActiveTab("assignments")}>
                      <div style={{ flex: 1 }}>
                        <div className="dc-list-title">Not assigned to a teacher</div>
                        <div className="dc-list-sub">{sessionTitle ? `In ${sessionTitle}` : "Select a session"}</div>
                      </div>
                      <Badge tone={stats.unassigned ? "warning" : "success"}>{stats.unassigned}</Badge>
                    </button>
                    <button type="button" className="dc-list-row pz-link-row" onClick={() => setActiveTab("assess")}>
                      <div style={{ flex: 1 }}>
                        <div className="dc-list-title">Assessments recorded</div>
                        <div className="dc-list-sub">Six per trainee</div>
                      </div>
                      <Badge tone={stats.completion >= 100 ? "success" : "info"}>{stats.completion}%</Badge>
                    </button>
                  </div>
                </Panel>
              </div>
            </>
          )}

          {activeTab === "manage" && (
            <Panel title="Manage data" Icon={Database} desc="Regions, partner schools, supervising teachers and trainees." bodyStyle={{ paddingTop: 0 }}>
              <Tabs
                value={manageTab}
                onChange={(k) => { setManageTab(k); cancelEdit(); }}
                tabs={MANAGE_SUBTABS.map((t) => ({ key: t.id, label: t.label, count: meta[t.id]?.length ?? 0 }))}
              />

              {manageTab === "regions" && (
                <>
                  <form className="pz-addrow" onSubmit={(e) => { e.preventDefault(); createRegion(); }}>
                    <label className="dc-field" style={{ flex: "1 1 260px" }}>
                      <span className="dc-field-label">Region name</span>
                      <input className="dc-input" placeholder="e.g. Kisumu West" value={regionForm.name} onChange={(e) => setRegionForm({ name: e.target.value })} />
                    </label>
                    <Button type="submit" variant="primary" Icon={Plus}>Add region</Button>
                  </form>
                  {meta.regions.length === 0 ? (
                    <EmptyState Icon={MapPin} title="No regions yet" />
                  ) : (
                    <div className="dc-table-wrap">
                      <table className="dc-table" aria-label="Regions">
                        <thead><tr><th>Region</th><th>Schools</th><th>Teachers</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
                        <tbody>
                          {meta.regions.map((r) => {
                            const isEd = editing.type === "regions" && editing.id === r.id;
                            return (
                              <tr key={r.id}>
                                <td>
                                  {isEd ? (
                                    <input className="dc-input pz-cell-input" value={editing.data.name} onChange={(e) => setEditing({ ...editing, data: { name: e.target.value } })} aria-label="Region name" autoFocus />
                                  ) : <span className="pz-strong">{r.name}</span>}
                                </td>
                                <td className="dc-num">{meta.schools.filter((s) => s.regionId === r.id).length}</td>
                                <td className="dc-num">{meta.teachers.filter((t) => t.regionId === r.id).length}</td>
                                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                                  <RowActions isEditing={isEd} onSave={saveEdit} onCancel={cancelEdit} onEdit={() => startEdit("regions", r)} onDelete={() => deleteItem("regions", r.id, r.name)} label={r.name} />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}

              {manageTab === "schools" && (
                <>
                  <form className="pz-addrow" onSubmit={(e) => { e.preventDefault(); createSchool(); }}>
                    <label className="dc-field" style={{ flex: "2 1 260px" }}>
                      <span className="dc-field-label">School name</span>
                      <input className="dc-input" placeholder="e.g. Kibos Primary School" value={schoolForm.name} onChange={(e) => setSchoolForm({ ...schoolForm, name: e.target.value })} />
                    </label>
                    <label className="dc-field" style={{ flex: "1 1 200px" }}>
                      <span className="dc-field-label">Region</span>
                      <select className="dc-select" value={schoolForm.regionId} onChange={(e) => setSchoolForm({ ...schoolForm, regionId: e.target.value })}>
                        <option value="">Select region…</option>
                        {meta.regions.map((r) => (
                          <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                      </select>
                    </label>
                    <Button type="submit" variant="primary" Icon={Plus}>Add school</Button>
                  </form>
                  {meta.schools.length === 0 ? (
                    <EmptyState Icon={School} title="No schools yet" hint={meta.regions.length ? undefined : "Add a region first."} />
                  ) : (
                    <div className="dc-table-wrap">
                      <table className="dc-table" aria-label="Schools">
                        <thead><tr><th>School</th><th>Region</th><th>Students</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
                        <tbody>
                          {meta.schools.map((s) => {
                            const isEd = editing.type === "schools" && editing.id === s.id;
                            return (
                              <tr key={s.id}>
                                <td>
                                  {isEd ? (
                                    <input className="dc-input pz-cell-input" value={editing.data.name} onChange={(e) => setEditing({ ...editing, data: { ...editing.data, name: e.target.value } })} aria-label="School name" autoFocus />
                                  ) : <span className="pz-strong">{s.name}</span>}
                                </td>
                                <td>
                                  {isEd ? (
                                    <select className="dc-select pz-cell-input" value={editing.data.regionId} onChange={(e) => setEditing({ ...editing, data: { ...editing.data, regionId: e.target.value } })} aria-label="Region">
                                      {meta.regions.map((r) => (
                                        <option key={r.id} value={r.id}>{r.name}</option>
                                      ))}
                                    </select>
                                  ) : s.regionName}
                                </td>
                                <td className="dc-num">{schoolCounts[s.id] || 0}</td>
                                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                                  <RowActions isEditing={isEd} onSave={saveEdit} onCancel={cancelEdit} onEdit={() => startEdit("schools", s)} onDelete={() => deleteItem("schools", s.id, s.name)} label={s.name} />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}

              {manageTab === "teachers" && (
                <>
                  <form className="pz-addrow" onSubmit={(e) => { e.preventDefault(); createTeacher(); }}>
                    <label className="dc-field" style={{ flex: "2 1 220px" }}>
                      <span className="dc-field-label">Teacher name</span>
                      <input className="dc-input" value={teacherForm.name} onChange={(e) => setTeacherForm({ ...teacherForm, name: e.target.value })} />
                    </label>
                    <label className="dc-field" style={{ flex: "1 1 160px" }}>
                      <span className="dc-field-label">Phone</span>
                      <input className="dc-input" placeholder="Optional" value={teacherForm.phone} onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })} />
                    </label>
                    <label className="dc-field" style={{ flex: "1 1 170px" }}>
                      <span className="dc-field-label">Home region</span>
                      <select className="dc-select" value={teacherForm.regionId} onChange={(e) => setTeacherForm({ ...teacherForm, regionId: e.target.value })}>
                        <option value="">Optional</option>
                        {meta.regions.map((r) => (
                          <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="dc-field" style={{ flex: "1 1 150px" }}>
                      <span className="dc-field-label">Research day</span>
                      <select className="dc-select" value={teacherForm.researchDay} onChange={(e) => setTeacherForm({ ...teacherForm, researchDay: e.target.value })} title="The day this teacher regularly goes out for practicum supervision">
                        {WEEKDAYS.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </label>
                    <Button type="submit" variant="primary" Icon={Plus}>Add teacher</Button>
                  </form>
                  <p className="pz-hint">
                    Each teacher has a standing research day. Use Deploy to send teachers out on that day, or on a one-off extra day, by region.
                  </p>
                  {meta.teachers.length === 0 ? (
                    <EmptyState Icon={Users} title="No teachers yet" />
                  ) : (
                    <div className="dc-table-wrap">
                      <table className="dc-table" aria-label="Supervising teachers">
                        <thead><tr><th>Teacher</th><th>Phone</th><th>Region</th><th>Research day</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
                        <tbody>
                          {meta.teachers.map((t) => {
                            const isEd = editing.type === "teachers" && editing.id === t.id;
                            return (
                              <tr key={t.id}>
                                <td>
                                  {isEd ? (
                                    <input className="dc-input pz-cell-input" value={editing.data.name} onChange={(e) => setEditing({ ...editing, data: { ...editing.data, name: e.target.value } })} aria-label="Teacher name" autoFocus />
                                  ) : <span className="pz-strong">{t.name}</span>}
                                </td>
                                <td className="dc-num">
                                  {isEd ? (
                                    <input className="dc-input pz-cell-input" placeholder="Phone" value={editing.data.phone || ""} onChange={(e) => setEditing({ ...editing, data: { ...editing.data, phone: e.target.value } })} aria-label="Phone" />
                                  ) : (t.phone || <span className="dc-muted">—</span>)}
                                </td>
                                <td>{t.regionName || <span className="dc-muted">—</span>}</td>
                                <td>
                                  {isEd ? (
                                    <select className="dc-select pz-cell-input" value={editing.data.researchDay || "Monday"} onChange={(e) => setEditing({ ...editing, data: { ...editing.data, researchDay: e.target.value } })} aria-label="Research day">
                                      {WEEKDAYS.map((d) => (
                                        <option key={d} value={d}>{d}</option>
                                      ))}
                                    </select>
                                  ) : t.researchDay ? <Badge>{t.researchDay}</Badge> : <span className="dc-muted">Not set</span>}
                                </td>
                                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                                  <RowActions isEditing={isEd} onSave={saveEdit} onCancel={cancelEdit} onEdit={() => startEdit("teachers", t)} onDelete={() => deleteItem("teachers", t.id, t.name)} label={t.name} />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}

              {manageTab === "students" && (
                <>
                  <form className="pz-addrow" onSubmit={(e) => { e.preventDefault(); createStudent(); }}>
                    <label className="dc-field" style={{ flex: "2 1 220px" }}>
                      <span className="dc-field-label">Student name</span>
                      <input className="dc-input" value={studentForm.name} onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })} />
                    </label>
                    <label className="dc-field" style={{ flex: "1 1 170px" }}>
                      <span className="dc-field-label">Admission no.</span>
                      <input className="dc-input" placeholder="Optional" value={studentForm.admissionNo} onChange={(e) => setStudentForm({ ...studentForm, admissionNo: e.target.value })} />
                    </label>
                    <label className="dc-field" style={{ flex: "2 1 220px" }}>
                      <span className="dc-field-label">School</span>
                      <select className="dc-select" value={studentForm.schoolId} onChange={(e) => setStudentForm({ ...studentForm, schoolId: e.target.value })}>
                        <option value="">Not placed yet</option>
                        {meta.schools.map((s) => (
                          <option key={s.id} value={s.id}>{s.name} ({s.regionName})</option>
                        ))}
                      </select>
                    </label>
                    <Button type="submit" variant="primary" Icon={Plus}>Add student</Button>
                  </form>
                  <p className="pz-hint">
                    Leave the school unset to place several students across schools at once from Placement.
                  </p>
                  {meta.students.length === 0 ? (
                    <EmptyState Icon={GraduationCap} title="No students yet" />
                  ) : (
                    <div className="dc-table-wrap">
                      <table className="dc-table" aria-label="Practicum students">
                        <thead><tr><th>Student</th><th>Admission no.</th><th>School</th><th>Region</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
                        <tbody>
                          {meta.students.map((s) => {
                            const isEd = editing.type === "students" && editing.id === s.id;
                            return (
                              <tr key={s.id}>
                                <td>
                                  {isEd ? (
                                    <input className="dc-input pz-cell-input" value={editing.data.name} onChange={(e) => setEditing({ ...editing, data: { ...editing.data, name: e.target.value } })} aria-label="Student name" autoFocus />
                                  ) : <span className="pz-strong">{s.name}</span>}
                                </td>
                                <td className="dc-num">{s.admissionNo || <span className="dc-muted">—</span>}</td>
                                <td>
                                  {isEd ? (
                                    <select className="dc-select pz-cell-input" value={editing.data.schoolId || ""} onChange={(e) => setEditing({ ...editing, data: { ...editing.data, schoolId: e.target.value } })} aria-label="School">
                                      <option value="">No school</option>
                                      {meta.schools.map((sc) => (
                                        <option key={sc.id} value={sc.id}>{sc.name}</option>
                                      ))}
                                    </select>
                                  ) : s.schoolName || <Badge tone="warning">Not placed</Badge>}
                                </td>
                                <td>{s.regionName || <span className="dc-muted">—</span>}</td>
                                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                                  <RowActions isEditing={isEd} onSave={saveEdit} onCancel={cancelEdit} onEdit={() => startEdit("students", s)} onDelete={() => deleteItem("students", s.id, s.name)} label={s.name} />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </Panel>
          )}

          {activeTab === "placement" && (
            <Panel
              title="School placement"
              Icon={Shuffle}
              desc="Set how many students each school should receive, then place them at random from the unplaced pool. Students who already have a school, and teacher assignments, are not changed."
              actions={
                <>
                  <Button variant="ghost" onClick={clearTargets} disabled={!totalTargeted}>Clear targets</Button>
                  <Button variant="primary" Icon={Shuffle} loading={loading} disabled={loading} onClick={randomizePlacement}>Place students</Button>
                </>
              }
            >
              <div className="pz-summary">
                <div className="pz-summary-item">
                  <span className="pz-summary-value dc-num">{unassignedStudents.length}</span>
                  <span className="dc-muted">Not yet placed</span>
                </div>
                <div className="pz-summary-item">
                  <span className="pz-summary-value dc-num" style={{ color: totalTargeted > unassignedStudents.length ? "var(--warning)" : undefined }}>{totalTargeted}</span>
                  <span className="dc-muted">Targeted</span>
                </div>
                {totalTargeted > unassignedStudents.length && (
                  <div className="dc-inline" data-tone="warning" style={{ alignSelf: "center" }}>
                    Targets exceed the students available. Schools are filled in order until the pool runs out.
                  </div>
                )}
              </div>

              {!meta.schools.length ? (
                <EmptyState Icon={School} title="No schools yet" hint="Add schools under Manage first.">
                  <Button size="sm" onClick={() => { setActiveTab("manage"); setManageTab("schools"); }}>Add a school</Button>
                </EmptyState>
              ) : (
                <div className="dc-table-wrap">
                  <table className="dc-table" aria-label="Placement targets by school">
                    <thead>
                      <tr>
                        <th>School</th>
                        <th>Region</th>
                        <th>Current students</th>
                        <th style={{ width: 160 }}>Students to add</th>
                      </tr>
                    </thead>
                    <tbody>
                      {meta.schools.map((s) => (
                        <tr key={s.id}>
                          <td className="pz-strong">{s.name}</td>
                          <td>{s.regionName}</td>
                          <td className="dc-num">{schoolCounts[s.id] || 0}</td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              inputMode="numeric"
                              className="dc-input pz-num-input"
                              value={schoolTargets[s.id] || ""}
                              placeholder="0"
                              onChange={(e) => setTarget(s.id, e.target.value)}
                              aria-label={`Students to add to ${s.name}`}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          )}

          {activeTab === "deploy" && (
            <Panel
              title="Deploy teachers by region"
              Icon={Send}
              desc="By default each teacher goes out on their own research day. Choose an extra day to send selected teachers out once, without changing their research day."
            >
              {!sessionId ? (
                noSession
              ) : (
                <div style={{ display: "grid", gap: 18 }}>
                  <div className="pz-deploy-controls">
                    <label className="dc-field">
                      <span className="dc-field-label">Region</span>
                      <select
                        className="dc-select"
                        value={deployRegionId}
                        onChange={(e) => {
                          setDeployRegionId(e.target.value);
                          setSelectedTeacherIds([]);
                        }}
                      >
                        <option value="">Select region…</option>
                        {meta.regions.map((r) => (
                          <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                      </select>
                    </label>
                    <div className="dc-field">
                      <span className="dc-field-label">When</span>
                      <div className="pz-seg" role="radiogroup" aria-label="Deployment day">
                        <button type="button" role="radio" aria-checked={deployDayMode === "research"} onClick={() => setDeployDayMode("research")}>
                          <b>Research day</b><span>Each teacher's own day</span>
                        </button>
                        <button type="button" role="radio" aria-checked={deployDayMode === "extra"} onClick={() => setDeployDayMode("extra")}>
                          <b>Extra day</b><span>One-off, same day for all</span>
                        </button>
                      </div>
                    </div>
                    {deployDayMode === "extra" && (
                      <>
                        <label className="dc-field">
                          <span className="dc-field-label">Day</span>
                          <select className="dc-select" value={deployExtraDay} onChange={(e) => setDeployExtraDay(e.target.value)}>
                            <option value="">Select day…</option>
                            {WEEKDAYS.map((d) => (
                              <option key={d} value={d}>{d}</option>
                            ))}
                          </select>
                        </label>
                        <label className="dc-field">
                          <span className="dc-field-label">Date</span>
                          <input className="dc-input" type="date" value={deployExtraDate} onChange={(e) => setDeployExtraDate(e.target.value)} />
                          <span className="dc-field-hint">Optional. Defaults to the next matching day.</span>
                        </label>
                      </>
                    )}
                  </div>

                  {!deployRegionId ? (
                    <EmptyState Icon={MapPin} title="Choose a region" hint="Teachers whose home region matches will be listed here." />
                  ) : (
                    <div>
                      <div className="pz-section-head">
                        <h4 className="pz-h4">
                          Teachers in {meta.regions.find((r) => String(r.id) === String(deployRegionId))?.name}
                          <span className="dc-muted" style={{ fontWeight: 400 }}> · {selectedTeacherIds.length} of {regionTeachers.length} selected</span>
                        </h4>
                        <div className="pz-btn-row">
                          <Button size="sm" variant="ghost" onClick={selectAllRegionTeachers} disabled={!regionTeachers.length}>Select all</Button>
                          <Button size="sm" variant="ghost" onClick={clearSelectedTeachers} disabled={!selectedTeacherIds.length}>Clear</Button>
                        </div>
                      </div>

                      {!regionTeachers.length ? (
                        <EmptyState Icon={Users} title="No teachers in this region" hint="Set a home region for teachers under Manage." />
                      ) : (
                        <div className="pz-pick-list">
                          {regionTeachers.map((t) => {
                            const checked = selectedTeacherIds.includes(t.id);
                            const goesOutToday = deployDayMode === "research" ? t.researchDay : deployExtraDay;
                            const previewDate =
                              deployDayMode === "extra" && deployExtraDate
                                ? formatDateShort(new Date(`${deployExtraDate}T00:00:00`))
                                : formatDateShort(nextDateForWeekday(goesOutToday));
                            return (
                              <label key={t.id} className="pz-pick" data-checked={checked || undefined}>
                                <input type="checkbox" checked={checked} onChange={() => toggleTeacherSelected(t.id)} />
                                <span style={{ flex: 1, minWidth: 0 }}>
                                  <span className="pz-strong">{t.name}</span>
                                  {t.phone && <span className="dc-muted dc-num"> · {t.phone}</span>}
                                </span>
                                <span className="dc-muted" style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>
                                  {goesOutToday ? <>{goesOutToday} · {previewDate}</> : "No day set"}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}

                      <div style={{ marginTop: 16 }}>
                        <Button variant="primary" Icon={Send} loading={loading} disabled={loading || !selectedTeacherIds.length} onClick={deployTeachers}>
                          Deploy {selectedTeacherIds.length || ""} teacher{selectedTeacherIds.length === 1 ? "" : "s"}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </Panel>
          )}

          {activeTab === "sessions" && (
            <div style={{ display: "grid", gap: 20 }}>
              <Panel title="New session" Icon={Plus} desc="A session groups one round of practicum assignments and assessments.">
                <form className="pz-addrow" onSubmit={(e) => { e.preventDefault(); createSession(); }}>
                  <label className="dc-field" style={{ flex: "2 1 280px" }}>
                    <span className="dc-field-label">Title</span>
                    <input className="dc-input" placeholder="e.g. Term 2 2026 practicum" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                  </label>
                  <label className="dc-field" style={{ flex: "1 1 140px" }}>
                    <span className="dc-field-label">Term</span>
                    <select className="dc-select" value={form.term} onChange={(e) => setForm({ ...form, term: e.target.value })}>
                      <option>Term 1</option>
                      <option>Term 2</option>
                      <option>Term 3</option>
                    </select>
                  </label>
                  <label className="dc-field" style={{ flex: "1 1 170px" }}>
                    <span className="dc-field-label">Start date</span>
                    <input className="dc-input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
                  </label>
                  <Button type="submit" variant="primary" Icon={Plus} loading={loading} disabled={loading}>Create session</Button>
                </form>
              </Panel>

              <Panel title="All sessions" Icon={CalendarDays} desc={`${sessions.length} session${sessions.length === 1 ? "" : "s"}`}>
                {sessions.length === 0 ? (
                  <EmptyState Icon={CalendarDays} title="No sessions yet" hint="Create the first session above." />
                ) : (
                  <div className="dc-table-wrap">
                    <table className="dc-table" aria-label="Practicum sessions">
                      <thead><tr><th>Session</th><th>Term</th><th>Start date</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
                      <tbody>
                        {sessions.map((s) => {
                          const isEd = editingSessionId === s.id;
                          return (
                            <tr key={s.id}>
                              <td>
                                {isEd ? (
                                  <input className="dc-input pz-cell-input" value={editSessionForm.title} onChange={(e) => setEditSessionForm({ ...editSessionForm, title: e.target.value })} aria-label="Session title" autoFocus />
                                ) : (
                                  <span className="pz-strong">
                                    {s.title} {sessionId === s.id && <Badge tone="primary" style={{ marginLeft: 6 }}>Current</Badge>}
                                  </span>
                                )}
                              </td>
                              <td>
                                {isEd ? (
                                  <select className="dc-select pz-cell-input" value={editSessionForm.term} onChange={(e) => setEditSessionForm({ ...editSessionForm, term: e.target.value })} aria-label="Term">
                                    <option>Term 1</option>
                                    <option>Term 2</option>
                                    <option>Term 3</option>
                                  </select>
                                ) : s.term}
                              </td>
                              <td className="dc-num">
                                {isEd ? (
                                  <input className="dc-input pz-cell-input" type="date" value={editSessionForm.date} onChange={(e) => setEditSessionForm({ ...editSessionForm, date: e.target.value })} aria-label="Start date" />
                                ) : s.date?.slice(0, 10)}
                              </td>
                              <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                                {isEd ? (
                                  <div className="pz-row-actions">
                                    <Button size="sm" variant="primary" Icon={Save} onClick={() => saveEditSession(s.id)}>Save</Button>
                                    <Button size="sm" variant="ghost" onClick={() => setEditingSessionId(null)}>Cancel</Button>
                                  </div>
                                ) : (
                                  <div className="pz-row-actions">
                                    {sessionId !== s.id && <Button size="sm" onClick={() => setSessionId(s.id)}>Make current</Button>}
                                    <Button size="sm" variant="ghost" Icon={Pencil} onClick={() => startEditSession(s)} title="Edit" aria-label={`Edit ${s.title}`} />
                                    <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => deleteSession(s.id, s.title)} title="Delete" aria-label={`Delete ${s.title}`} />
                                  </div>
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
            </div>
          )}

          {activeTab === "assignments" && (
            <Panel
              title="Assignments"
              Icon={UserCheck}
              desc={`${sessionTitle ? `${sessionTitle} · ` : ""}Up to ${MAX_PER_TEACHER_CLIENT} trainees per teacher per day. Same school first, then the next school in the region.`}
              actions={sessionId && (
                <>
                  <Button variant="ghost" Icon={RotateCcw} onClick={resetAssignments} disabled={!assignments.length}>Reset all</Button>
                  <Button variant="primary" Icon={Wand2} loading={loading} disabled={loading} onClick={autoAssign}>Auto-assign</Button>
                </>
              )}
            >
              {!sessionId ? (
                noSession
              ) : assignments.length === 0 ? (
                <EmptyState Icon={UserCheck} title="No assignments yet" hint="Run auto-assign to group trainees under teachers, or deploy teachers by region and research day." />
              ) : (
                <div style={{ display: "grid", gap: 24 }}>
                  {[...new Set(assignments.map((a) => a.day))].sort().map((day) => {
                    const dayRows = assignments.filter((a) => a.day === day);
                    const extraRow = dayRows.find((a) => a.isExtra && a.deployDate);
                    const headerDate = extraRow
                      ? formatDateShort(new Date(extraRow.deployDate))
                      : (WEEKDAY_NAMES.includes(day) ? formatDateShort(nextDateForWeekday(day)) : null);
                    const teacherDayCounts = {};
                    dayRows.forEach((r) => {
                      teacherDayCounts[r.teacherId] = (teacherDayCounts[r.teacherId] || 0) + 1;
                    });
                    return (
                      <section key={day}>
                        <h4 className="pz-h4" style={{ marginBottom: 12 }}>
                          {WEEKDAY_NAMES.includes(day) ? day : `Day ${day}`}
                          {headerDate && <span className="dc-muted" style={{ fontWeight: 400 }}> · {extraRow ? "" : "next "}{headerDate}</span>}
                          <span className="dc-muted" style={{ fontWeight: 400 }}> · {dayRows.length} trainee{dayRows.length === 1 ? "" : "s"}</span>
                        </h4>
                        <div className="pz-teacher-grid">
                          {[...new Set(dayRows.map((a) => a.teacherId))].map((teacherId) => {
                            const teacherRows = dayRows.filter((a) => a.teacherId === teacherId);
                            const teacherName = teacherRows[0]?.teacherName;
                            const overCap = teacherRows.length > MAX_PER_TEACHER_CLIENT;
                            return (
                              <div key={teacherId} className="pz-teacher-card">
                                <div className="pz-teacher-head">
                                  <span className="pz-strong">{teacherName}</span>
                                  {overCap
                                    ? <Badge tone="warning" style={{ whiteSpace: "nowrap" }}>{teacherRows.length}/{MAX_PER_TEACHER_CLIENT} · over cap</Badge>
                                    : <span className="dc-muted dc-num" style={{ fontSize: 12.5 }}>{teacherRows.length}/{MAX_PER_TEACHER_CLIENT}</span>}
                                </div>
                                <ProgressBar value={Math.min(teacherRows.length, MAX_PER_TEACHER_CLIENT)} max={MAX_PER_TEACHER_CLIENT} tone={overCap ? "warning" : undefined} />
                                <div className="pz-trainees">
                                  {teacherRows.map((a) => (
                                    <div key={a.assignmentId} className="pz-trainee">
                                      <div style={{ flex: 1, minWidth: 0 }}>
                                        <div className="pz-strong pz-ellipsis">{a.studentName}</div>
                                        <div className="dc-muted pz-ellipsis" style={{ fontSize: 12.5 }}>{a.schoolName} · {a.regionName}</div>
                                      </div>
                                      <select
                                        className="dc-select pz-mini-select"
                                        value={a.teacherId}
                                        onChange={(e) => reassign(a.assignmentId, Number(e.target.value))}
                                        title={isAdmin ? "Move to another teacher" : `Teachers at ${MAX_PER_TEACHER_CLIENT}/${MAX_PER_TEACHER_CLIENT} are disabled. Only an admin can add beyond the cap.`}
                                        aria-label={`Teacher for ${a.studentName}`}
                                      >
                                        {meta.teachers.map((t) => {
                                          const isFull = (teacherDayCounts[t.id] || 0) >= MAX_PER_TEACHER_CLIENT && t.id !== a.teacherId;
                                          return (
                                            <option key={t.id} value={t.id} disabled={isFull && !isAdmin}>
                                              {t.name}{isFull ? " (full)" : ""}
                                            </option>
                                          );
                                        })}
                                      </select>
                                      <Button size="sm" variant="ghost" Icon={X} onClick={() => removeAssignment(a.assignmentId, a.studentName)} title="Remove from session" aria-label={`Remove ${a.studentName}`} />
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </Panel>
          )}

          {activeTab === "assess" && (
            <Panel
              title="Assessment entry"
              Icon={ClipboardCheck}
              desc="Six assessments per trainee, scored out of 100. Save each score after entering it."
              actions={sessionId && searchBox}
            >
              {!sessionId ? (
                noSession
              ) : filteredPivoted.length === 0 ? (
                <EmptyState Icon={Inbox} title={search ? "No matching trainees" : "No trainees assigned"} hint={search ? "Try a different search." : "Assign trainees to teachers first."} />
              ) : (
                <div className="dc-table-wrap">
                  <table className="dc-table pz-assess" aria-label="Assessment entry">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Teacher</th>
                        <th>School</th>
                        {[1, 2, 3, 4, 5, 6].map((n) => (
                          <th key={n} style={{ textAlign: "center" }}>A{n}</th>
                        ))}
                        <th style={{ textAlign: "right" }}>Average</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPivoted.map((a) => (
                        <tr key={a.assignmentId}>
                          <td className="pz-strong">{a.studentName}</td>
                          <td>{a.teacherName}</td>
                          <td>{a.schoolName}</td>
                          {[1, 2, 3, 4, 5, 6].map((n) => {
                            const cell = a.assessments.find((x) => x.number === n);
                            const draft = draftFor(cell?.id, cell?.score ?? "");
                            const dirty = String(draft) !== String(cell?.score ?? "");
                            return (
                              <td key={n} style={{ textAlign: "center" }}>
                                <div className="pz-score">
                                  <input
                                    className="dc-input pz-score-input"
                                    type="number"
                                    min="0"
                                    max="100"
                                    value={draft}
                                    disabled={!cell?.id}
                                    onChange={(e) => setDraft(cell?.id, e.target.value)}
                                    onKeyDown={(e) => { if (e.key === "Enter") saveAssessment(cell?.id, draft); }}
                                    aria-label={`Assessment ${n} for ${a.studentName}`}
                                  />
                                  <button
                                    type="button"
                                    className="pz-save"
                                    data-dirty={dirty || undefined}
                                    disabled={!cell?.id || !dirty}
                                    title={dirty ? "Save score" : "Saved"}
                                    aria-label={`Save assessment ${n} for ${a.studentName}`}
                                    onClick={() => saveAssessment(cell?.id, draft)}
                                  >
                                    <Check size={13} strokeWidth={2.5} />
                                  </button>
                                </div>
                              </td>
                            );
                          })}
                          <td style={{ textAlign: "right" }}>
                            {a.average !== null && a.average !== undefined ? <Badge tone={scoreTone(a.average)}>{a.average}</Badge> : <span className="dc-muted">—</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          )}

          {activeTab === "reports" && (
            <div style={{ display: "grid", gap: 20 }}>
              <Panel
                title="Deployments on a date"
                Icon={CalendarDays}
                desc="Pick a date to see which teachers are out that day, by region, with their trainees. Research days repeat weekly; extra days only appear on their saved date."
                actions={
                  <input
                    className="dc-input"
                    style={{ width: 180 }}
                    type="date"
                    value={reportPickDate}
                    onChange={(e) => setReportPickDate(e.target.value)}
                    aria-label="Deployment date"
                  />
                }
              >
                {reportPickDate && (
                  <p className="pz-hint" style={{ marginTop: 0 }}>
                    {weekdayNameForDate(reportPickDate)}
                    {WEEKDAY_NAMES.includes(weekdayNameForDate(reportPickDate))
                      ? `, ${formatDateShort(new Date(`${reportPickDate}T00:00:00`))}`
                      : ". Practicum deployments do not run on Sundays."}
                  </p>
                )}
                {!sessionId ? (
                  noSession
                ) : dateDeployRegions.length === 0 ? (
                  <EmptyState Icon={CalendarDays} title="Nobody deployed on this day" hint="No teachers in the current session go out on this weekday." />
                ) : (
                  <div className="pz-teacher-grid">
                    {dateDeployRegions.map(([regionName, teacherMap]) => (
                      <div key={regionName} className="pz-teacher-card">
                        <div className="pz-teacher-head">
                          <span className="pz-strong"><MapPin size={14} style={{ verticalAlign: -2, marginRight: 6, color: "var(--text-muted)" }} />{regionName || "Unassigned region"}</span>
                          <span className="dc-muted" style={{ fontSize: 12.5 }}>{Object.keys(teacherMap).length} teacher{Object.keys(teacherMap).length === 1 ? "" : "s"}</span>
                        </div>
                        {Object.entries(teacherMap).map(([teacherName, students]) => (
                          <div key={teacherName} className="pz-date-teacher">
                            <div className="pz-strong" style={{ fontSize: 13.5 }}>
                              {teacherName} <span className="dc-muted" style={{ fontWeight: 400 }}>· {students.length} student{students.length === 1 ? "" : "s"}</span>
                            </div>
                            <ul>
                              {students.map((s, i) => (
                                <li key={i}>{s}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </Panel>

              <Panel
                title="Session report"
                Icon={FileText}
                desc={reportSession ? `${reportSession.title} · ${reportSession.term} · ${reportSession.date?.slice(0, 10) || ""}` : "Select a session"}
                actions={reportSession && (
                  <>
                    {searchBox}
                    <Button Icon={Download} onClick={exportCSV} disabled={!pivoted.length}>CSV</Button>
                    <Button Icon={Download} onClick={exportFullRosterCSV} title="Every teacher with their trainees and schools">Full roster</Button>
                    <Button Icon={FileDown} onClick={() => downloadPDF("report", reportSession?.title, "session report")} disabled={!pivoted.length}>PDF</Button>
                    <Button Icon={Printer} onClick={() => printSection("report-print-area", "session report")} disabled={!pivoted.length}>Print</Button>
                  </>
                )}
              >
                {!sessionId ? (
                  noSession
                ) : filteredPivoted.length === 0 ? (
                  <EmptyState Icon={Inbox} title={search ? "No matching trainees" : "Nothing to report yet"} hint={search ? "Try a different search." : "Assign trainees and record assessments first."} />
                ) : (
                  <div id="report-print-area" className="dc-table-wrap" data-no-export>
                    <h3 className="pz-print-only">{reportSession?.title}</h3>
                    <p className="pz-print-only">{reportSession?.term} · {reportSession?.date?.slice(0, 10)}</p>
                    <table className="dc-table" aria-label="Session report">
                      <thead>
                        <tr>
                          <th>Region</th>
                          <th>School</th>
                          <th>Student</th>
                          <th>Teacher</th>
                          {[1, 2, 3, 4, 5, 6].map((n) => (
                            <th key={n} style={{ textAlign: "center" }}>A{n}</th>
                          ))}
                          <th style={{ textAlign: "right" }}>Average</th>
                          <th style={{ textAlign: "right" }}>Done</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPivoted.map((a) => (
                          <tr key={a.assignmentId}>
                            <td>{a.regionName}</td>
                            <td>{a.schoolName}</td>
                            <td className="pz-strong">{a.studentName}</td>
                            <td>{a.teacherName}</td>
                            {[1, 2, 3, 4, 5, 6].map((n) => (
                              <td key={n} className="dc-num" style={{ textAlign: "center" }}>
                                {a.assessments.find((x) => x.number === n)?.score ?? "–"}
                              </td>
                            ))}
                            <td className="dc-num" style={{ textAlign: "right", fontWeight: 600 }}>{a.average ?? "–"}</td>
                            <td className="dc-num" style={{ textAlign: "right" }}>{a.completed}/6</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
            </div>
          )}

          {activeTab === "logs" && (
            <Panel
              title="Activity log"
              Icon={History}
              desc="Actions taken on this device. Kept in this browser only, up to the last 1,000 events."
              bodyStyle={{ paddingTop: 0 }}
              actions={
                <>
                  <ExportButtons title="Practicum Activity Log" subtitle={`${logs.length} event(s)`} filename="practicum-activity-log" orientation="landscape"
                    head={["Timestamp", "Level", "Action", "Details"]}
                    rows={logs.map((l) => [new Date(l.ts).toLocaleString(), l.level, l.action, l.details || ""])} disabled={!logs.length} />
                  <Button Icon={Printer} onClick={() => { setLogsView("full"); setTimeout(() => printSection("logs-print-area", "activity log"), 0); }} disabled={!logs.length}>Print</Button>
                  <Button variant="ghost" Icon={Trash2} onClick={clearLogs} disabled={!logs.length}>Clear</Button>
                </>
              }
            >
              <Tabs
                value={logsView}
                onChange={setLogsView}
                tabs={[{ key: "summary", label: "Summary" }, { key: "full", label: "Full log", count: logs.length }]}
              />

              {logsView === "summary" && (
                <div style={{ display: "grid", gap: 20 }}>
                  <div className="pz-summary">
                    {[
                      ["Total events", logSummary.total],
                      ["Today", logSummary.today],
                      ["Successful", logSummary.byLevel.success || 0, "success"],
                      ["Warnings", logSummary.byLevel.warn || 0, "warning"],
                      ["Errors", logSummary.byLevel.error || 0, "danger"],
                    ].map(([label, value, tone]) => (
                      <div key={label} className="pz-summary-item">
                        <span className="pz-summary-value dc-num">{value}</span>
                        <span className="dc-muted" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          {tone && <span className="pz-dot" data-tone={tone} />}{label}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div>
                    <h4 className="pz-h4" style={{ marginBottom: 8 }}>By action</h4>
                    {logSummary.byAction.length === 0 ? (
                      <EmptyState Icon={History} title="No activity recorded yet" />
                    ) : (
                      <div className="dc-list">
                        {logSummary.byAction.map(([action, count]) => (
                          <div key={action} className="dc-list-row" style={{ alignItems: "center" }}>
                            <div className="dc-list-title" style={{ flex: 1 }}>{action}</div>
                            <span className="dc-num dc-muted">{count}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {logsView === "full" && (
                <>
                  <div className="dc-input-wrap" style={{ maxWidth: 380, marginBottom: 14 }}>
                    <Search size={15} />
                    <input
                      className="dc-input"
                      placeholder="Filter by action or details"
                      value={logFilter}
                      onChange={(e) => setLogFilter(e.target.value)}
                      aria-label="Filter log"
                    />
                  </div>
                  {filteredLogs.length === 0 ? (
                    <EmptyState Icon={History} title={logFilter ? "No matching entries" : "No activity recorded yet"} />
                  ) : (
                    <div id="logs-print-area" className="dc-table-wrap" data-no-export>
                      <table className="dc-table" aria-label="Activity log">
                        <thead><tr><th style={{ width: 190 }}>Time</th><th style={{ width: 110 }}>Level</th><th style={{ width: 200 }}>Action</th><th>Details</th></tr></thead>
                        <tbody>
                          {filteredLogs.map((l) => (
                            <tr key={l.id}>
                              <td className="dc-num dc-muted" style={{ whiteSpace: "nowrap" }}>{new Date(l.ts).toLocaleString()}</td>
                              <td><Badge tone={LEVEL_TONES[l.level]}>{LEVEL_LABELS[l.level] || l.level}</Badge></td>
                              <td className="pz-strong">{l.action}</td>
                              <td style={{ color: "var(--text-secondary)" }}>{l.details}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </Panel>
          )}
        </div>
      </div>

      {showLetters && (
        <PageOverlay
          title="Practicum letters"
          Icon={Mail}
          desc={`${lettersCount} letter${lettersCount === 1 ? "" : "s"}${sessionTitle ? ` · ${sessionTitle}` : ""}. One per teacher with assigned trainees.`}
          onClose={() => setShowLetters(false)}
          backLabel="Close"
          actions={
            <>
              <Button variant="primary" Icon={FileDown} onClick={() => downloadPDF("letters", "practicum-letters", "practicum letters")} disabled={!lettersCount}>Download PDF</Button>
              <Button Icon={Printer} onClick={() => printSection("letter-print-area", "practicum letters")} disabled={!lettersCount}>Quick print</Button>
            </>
          }
        >
          {!lettersCount ? (
            <EmptyState Icon={Mail} title="No letters to generate" hint="Letters are produced for teachers who have trainees assigned in the current session." />
          ) : (
            <div id="letter-print-area" className="pz-letters" data-no-export>
              {groupedLetters
                .filter((g) => g.students.length)
                .map((g, i) => (
                  <div key={i} className="letter" style={letterStyles.letter}>
                    <div style={letterStyles.head}>
                      <h2 style={letterStyles.institution}>{schoolName.toUpperCase()}</h2>
                      <p style={letterStyles.sub}>{[schoolContact, "Practicum office"].filter(Boolean).join(" | ")}</p>
                      <div style={letterStyles.rule}></div>
                    </div>
                    <div style={letterStyles.date}>Date: {new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</div>
                    <p style={letterStyles.text}><b>To:</b> {g.teacher.name}</p>
                    <p style={letterStyles.subject}><b>RE: PRACTICUM STUDENT ASSIGNMENT{reportSession?.title ? ` — ${reportSession.title}` : ""}</b></p>
                    <p style={letterStyles.text}>Dear {g.teacher.name},</p>
                    <p style={letterStyles.text}>
                      You have been officially assigned the following students for practicum
                      supervision under {schoolName || "the institution"}
                      {g.teacher.researchDay ? `. Your standing research day is ${g.teacher.researchDay}` : ""}.
                      Please note assessments 1–6 are due across the course of the term.
                    </p>
                    <ol style={letterStyles.list}>
                      {g.students.map((s, idx) => (
                        <li key={idx}>{s.studentName} — {s.schoolName} ({s.regionName})</li>
                      ))}
                    </ol>
                    <p style={letterStyles.text}>
                      You are expected to supervise, mentor, and assess the students professionally
                      throughout the practicum period in accordance with institutional guidelines.
                    </p>
                    <div style={letterStyles.footer}>
                      <p>Yours faithfully,</p>
                      <p><b>________________________</b><br />Practicum Coordinator<br />{schoolShort}</p>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </PageOverlay>
      )}
    </Screen>
  );
}

function RowActions({ isEditing, onSave, onCancel, onEdit, onDelete, label }) {
  if (isEditing) {
    return (
      <div className="pz-row-actions">
        <Button size="sm" variant="primary" Icon={Save} onClick={onSave}>Save</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    );
  }
  return (
    <div className="pz-row-actions">
      <Button size="sm" Icon={Pencil} onClick={onEdit}>Edit</Button>
      <Button size="sm" variant="ghost" Icon={Trash2} onClick={onDelete} title="Delete" aria-label={`Delete ${label}`} />
    </div>
  );
}

const LEVEL_TONES = { success: "success", warn: "warning", error: "danger", info: undefined };
const LEVEL_LABELS = { success: "Success", warn: "Warning", error: "Error", info: "Info" };

/* Printed letters: neutral black on white so they print and photocopy cleanly. */
const letterStyles = {
  letter: { background: "#fff", color: "#111", padding: "40px 48px", border: "1px solid #ddd", borderRadius: 4, fontFamily: "Georgia, 'Times New Roman', serif" },
  head: { textAlign: "center", marginBottom: 18 },
  institution: { margin: 0, fontSize: 18, color: "#111", fontWeight: 600, letterSpacing: 0.5, fontFamily: "inherit" },
  sub: { margin: "4px 0 0", fontSize: 12, color: "#444" },
  rule: { height: 1, background: "#999", marginTop: 12 },
  date: { textAlign: "right", marginBottom: 14, fontSize: 13 },
  subject: { margin: "14px 0", fontSize: 14 },
  text: { fontSize: 13.5, lineHeight: 1.65, margin: "0 0 10px" },
  list: { margin: "4px 0 14px 20px", fontSize: 13.5, lineHeight: 1.7 },
  footer: { marginTop: 32, fontSize: 13.5, lineHeight: 1.6 },
};

const PZ_CSS = `
.pz-layout { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 20px; align-items: start; }
.pz-rail { padding: 8px; position: sticky; top: calc(var(--sticky-top, var(--navbar-h, 0px)) + 16px); display: flex; flex-direction: column; gap: 2px; }
.pz-rail-item { display: flex; align-items: center; gap: 10px; text-align: left; padding: 8px 10px; border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--text-secondary); font: inherit; font-size: 13.5px; cursor: pointer; transition: background .15s var(--ease), color .15s var(--ease); }
.pz-rail-item svg { color: var(--text-muted); flex-shrink: 0; }
.pz-rail-item span:not(.pz-rail-count) { flex: 1; }
.pz-rail-item:hover { background: var(--hover); color: var(--text); }
.pz-rail-item[aria-current='page'] { background: var(--primary-tint); color: var(--primary); font-weight: 500; }
.pz-rail-item[aria-current='page'] svg { color: var(--primary); }
.pz-rail-count { font-size: 11.5px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.pz-main { min-width: 0; display: grid; gap: 20px; align-content: start; }
.pz-main > .dc-metrics { margin-bottom: 0; }
@media (max-width: 900px) {
  .pz-layout { grid-template-columns: minmax(0, 1fr); }
  .pz-rail { position: static; flex-direction: row; overflow-x: auto; }
  .pz-rail-item { flex: 0 0 auto; white-space: nowrap; }
}

.pz-strong { font-weight: 500; color: var(--text); }
.pz-ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pz-hint { font-size: 13px; color: var(--text-muted); margin: 0 0 14px; line-height: 1.5; }
.pz-h4 { margin: 0; font-size: 14px; font-weight: 600; color: var(--text); }
.pz-section-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.pz-btn-row { display: flex; gap: 6px; flex-wrap: wrap; }
.pz-row-actions { display: inline-flex; gap: 6px; align-items: center; }
.pz-link-row { width: 100%; border-left: 0; border-right: 0; border-bottom: 0; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; align-items: center; }
.pz-link-row:hover .dc-list-title { color: var(--primary); }

.pz-addrow { display: flex; gap: 12px; flex-wrap: wrap; align-items: flex-end; margin-bottom: 16px; }
.pz-cell-input { height: 32px; min-width: 140px; }
.pz-num-input { width: 110px; height: 34px; }

.pz-summary { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
.pz-summary-item { display: grid; gap: 2px; padding: 12px 16px; border: 1px solid var(--border); border-radius: var(--radius-sm); min-width: 140px; font-size: 12.5px; }
.pz-summary-value { font-size: 22px; font-weight: 600; color: var(--text); letter-spacing: -0.01em; }
.pz-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--text-muted); }
.pz-dot[data-tone='success'] { background: var(--success); }
.pz-dot[data-tone='warning'] { background: var(--warning); }
.pz-dot[data-tone='danger'] { background: var(--destructive); }

.pz-deploy-controls { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; align-items: start; }
.pz-seg { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.pz-seg button { display: grid; gap: 2px; text-align: left; padding: 8px 12px; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--card); color: var(--text); cursor: pointer; font: inherit; transition: border-color .15s var(--ease), background .15s var(--ease); }
.pz-seg button b { font-weight: 500; font-size: 13.5px; }
.pz-seg button span { font-size: 12px; color: var(--text-muted); }
.pz-seg button:hover { background: var(--hover); }
.pz-seg button[aria-checked='true'] { border-color: var(--primary); background: var(--primary-tint); }
.pz-pick-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 8px; }
.pz-pick { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; font-size: 13.5px; transition: border-color .15s var(--ease), background .15s var(--ease); }
.pz-pick:hover { background: var(--hover); }
.pz-pick[data-checked] { border-color: var(--primary); background: var(--primary-tint); }
.pz-pick input { accent-color: var(--primary); width: 15px; height: 15px; }

.pz-teacher-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 400px), 1fr)); gap: 12px; }
.pz-teacher-card { border: 1px solid var(--border); border-radius: var(--radius); padding: 14px 16px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; align-content: start; min-width: 0; font-size: 13.5px; }
.pz-teacher-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.pz-trainees { display: grid; }
.pz-trainee { display: flex; align-items: center; gap: 8px; padding: 8px 0; border-top: 1px solid var(--border); font-size: 13.5px; }
.pz-mini-select { height: 30px; width: 150px; font-size: 12.5px; padding-top: 0; padding-bottom: 0; }
.pz-date-teacher { padding-top: 10px; border-top: 1px solid var(--border); }
.pz-date-teacher ul { margin: 6px 0 0; padding-left: 18px; font-size: 13px; color: var(--text-secondary); line-height: 1.6; }

.pz-score { display: inline-flex; align-items: center; gap: 4px; }
.pz-score-input { width: 50px; height: 30px; padding: 0 6px; text-align: center; font-variant-numeric: tabular-nums; }
.pz-score-input::-webkit-inner-spin-button { display: none; }
.pz-save { width: 24px; height: 24px; display: grid; place-items: center; border-radius: 6px; border: 1px solid transparent; background: transparent; color: var(--text-muted); cursor: pointer; opacity: .35; }
.pz-save[data-dirty] { opacity: 1; background: var(--primary); color: #fff; }
.pz-save:disabled { cursor: default; }
.pz-print-only { display: none; }
.pz-assess th, .pz-assess td { padding-left: 8px; padding-right: 8px; }
.pz-assess td:first-child, .pz-assess th:first-child { padding-left: 14px; }

.pz-letters { display: grid; gap: 20px; }
`;
