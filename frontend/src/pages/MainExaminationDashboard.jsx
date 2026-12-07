import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import API, { resolveFileUrl } from "../api";
import { downloadServerGet } from "../utils/serverPdf";
import { useTheme } from "../context/ThemeContext";
import {
  ArrowLeft, RefreshCw, Plus, Pencil, Trash2, Link2, CalendarRange, Users,
  BookOpenCheck, CheckCircle2, Clock, TrendingUp, LayoutGrid, ListChecks,
  BarChart3, FileText, Settings as IconSettings, History, ClipboardList,
  Table2, PlayCircle, CalendarDays, ChevronLeft, ChevronRight, Printer,
  ChevronDown, Search, UserCircle2, HelpCircle, Gauge, Timer, ClipboardCheck,
  AlertCircle, Target, Download, FileSpreadsheet, Building2, Eye, X,
  Key, Copy, RotateCw, Undo2, TimerReset,
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  Cell, Legend,
} from "recharts";
import {
  injectStyles, useC, extract, ThemeToggle, EmptyState, ActionButton, MiniBtn,
  ModalInput, ModalSelect, ModalTextarea, SaveButton, FieldLabel,
  Chip, LifecycleBadge, CountdownToActive, Th, Td, DetailRow, pageSx, fmtDate, fmtTime,
  fmtDateTime, fmtDayName, dateKeyOf, globalStyles, SectionHeader, TabErrorBoundary,
} from "../components/mainExams/shared";
import useSchoolSettings from "../hooks/useSchoolSettings";
import ExamInsights from "../components/mainExams/ExamInsights";
import {
  Screen, PageHeader, Tabs, MetricStrip, Panel, Button, Badge, Skeleton, Toast,
  ThemeToggle as KitThemeToggle, PageOverlay, ConfirmProvider, useConfirm,
} from "../components/dashboard/DashboardKit";

/* ═══════════════════════════════════════════════════════════
   MAIN EXAMINATION DASHBOARD (§10-§13, Phase 7)
   The parent-examination view: top summary cards (§10) + the nine
   tabs from §11. Overview/Subjects/Timetable/Settings/Audit Log are
   fully wired to the Phase 2-6 backend + the new Phase 7 dashboard/
   audit-log endpoints. Candidates/Results/Analytics/Reports show real
   numbers where the existing data already supports them and an honest
   "not built yet" placeholder otherwise (§50 — never fabricate).
═══════════════════════════════════════════════════════════ */
const TABS = [
  { key: "overview", label: "Overview", icon: LayoutGrid },
  { key: "subjects", label: "Subjects", icon: BookOpenCheck },
  { key: "timetable", label: "Timetable", icon: Table2 },
  { key: "candidates", label: "Candidates", icon: Users },
  { key: "results", label: "Results", icon: ListChecks },
  { key: "analytics", label: "Analytics", icon: BarChart3 },
  { key: "reports", label: "Reports", icon: FileText },
  { key: "settings", label: "Settings", icon: IconSettings },
  { key: "audit", label: "Audit log", icon: History },
];

export default function MainExaminationDashboard() {
  injectStyles();
  const C = useC();
  const navigate = useNavigate();
  const { id } = useParams();
  const { theme, toggleTheme } = useTheme();

  const [activeTab, setActiveTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [examination, setExamination] = useState(null);
  const [summary, setSummary] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [auditEvents, setAuditEvents] = useState([]);
  const [auditLoaded, setAuditLoaded] = useState(false);
  const [assessments, setAssessments] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjectCatalog, setSubjectCatalog] = useState([]); // master Subjects list, for the "Subject / Learning Area" dropdown
  const [toast, setToast] = useState(null);
  // Why the last dashboard load failed: { notFound: true } only for a real 404; any other failure keeps the
  // message so the page never claims an examination was deleted when the server just failed to answer.
  const [loadError, setLoadError] = useState(null);

  const showToast = useCallback((msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true);
      const res = await API.get(`/main-exams/${id}/dashboard`);
      setLoadError(null);
      setExamination(res.data.examination);
      setSummary(res.data.summary);
      setSubjects(res.data.subjects || []);
    } catch (err) {
      console.error(err);
      const status = err?.response?.status;
      const message = err?.response?.data?.message || (status ? "The server could not load this examination." : "No connection to the server.");
      setLoadError({ notFound: status === 404, message });
      showToast(message, "error");
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  const loadAuditLog = useCallback(async () => {
    try {
      const res = await API.get(`/main-exams/${id}/audit-log`);
      setAuditEvents(res.data.events || []);
      setAuditLoaded(true);
    } catch (err) {
      console.error(err);
      showToast("Failed to load audit log", "error");
    }
  }, [id, showToast]);

  const loadPickerData = useCallback(async () => {
    try {
      const [a, c, s] = await Promise.all([
        API.get("/e-assessments").catch(() => ({ data: [] })),
        API.get("/e-assessments/classes").catch(() => ({ data: [] })),
        API.get("/e-assessments/subjects").catch(() => ({ data: [] })),
      ]);
      setAssessments(extract(a));
      setClasses(extract(c));
      setSubjectCatalog(extract(s));
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => { loadDashboard(); loadPickerData(); }, [loadDashboard, loadPickerData]);
  useEffect(() => { if (activeTab === "audit" && !auditLoaded) loadAuditLog(); }, [activeTab, auditLoaded, loadAuditLog]);

  const STATUS_TONE = { draft: undefined, published: "info", ongoing: "success", completed: undefined, archived: undefined };
  const headerActions = (
    <>
      <Button variant="ghost" Icon={ArrowLeft} onClick={() => navigate("/main-exams")}>All examinations</Button>
      <Button Icon={RefreshCw} onClick={loadDashboard} loading={loading} disabled={loading} aria-label="Refresh" title="Refresh" />
      <KitThemeToggle theme={theme} onToggle={toggleTheme} />
    </>
  );

  if (loading && !examination) {
    return (
      <Screen>
        <div style={{ marginBottom: 24 }}><Skeleton w={280} h={26} /><Skeleton w={420} h={14} style={{ marginTop: 10 }} /></div>
        <MetricStrip loading items={[{ label: "" }, { label: "" }, { label: "" }, { label: "" }]} />
        <Skeleton h={300} r={12} />
      </Screen>
    );
  }

  if (!examination && loadError && !loadError.notFound) {
    return (
      <Screen>
        <PageHeader title="Examination could not be loaded" Icon={CalendarRange} actions={headerActions} />
        <Panel>
          <EmptyState icon={<AlertCircle size={26} />} text={`${loadError.message} The examination has not been deleted. Try again in a moment.`} />
          <div style={{ display: "flex", justifyContent: "center", marginTop: 12 }}>
            <Button Icon={RefreshCw} onClick={loadDashboard} loading={loading} disabled={loading}>Try again</Button>
          </div>
        </Panel>
      </Screen>
    );
  }

  if (!examination) {
    return (
      <Screen>
        <PageHeader title="Examination not found" Icon={CalendarRange} actions={headerActions} />
        <Panel>
          <EmptyState icon={<CalendarRange size={26} />} text="This examination could not be found. It may have been deleted." />
        </Panel>
      </Screen>
    );
  }

  return (
    <ConfirmProvider>
    <Screen data-theme={theme}>
      <style>{globalStyles}</style>
      <div className="no-print"><Toast toast={toast} /></div>

      <div className="no-print">
        <PageHeader
          title={examination.name}
          Icon={CalendarRange}
          desc={
            <>
              {[examination.academic_year, examination.programme, examination.department, examination.term].filter(Boolean).join(" · ") || "—"}
              <span className="dc-num"> · {fmtDate(examination.start_date)} – {fmtDate(examination.end_date)}</span>
            </>
          }
          actions={headerActions}
        >
          <div style={{ marginTop: 10 }}>
            <Badge tone={STATUS_TONE[examination.status]} style={{ textTransform: "capitalize" }}>{examination.status || "draft"}</Badge>
            {examination.delivery_mode === "paper" && <Badge style={{ marginLeft: 6 }}>Paper and pen</Badge>}
          </div>
        </PageHeader>

        {/* ── Summary (§10) ── */}
        <SummaryCards summary={summary} />

        <Tabs value={activeTab} onChange={setActiveTab} tabs={TABS.map((t) => ({ key: t.key, label: t.label, Icon: t.icon }))} />
      </div>

      <TabErrorBoundary resetKey={activeTab}>
        <div key={activeTab} className="dc-route">
        {activeTab === "overview" && <OverviewTab summary={summary} subjects={subjects} />}

        {activeTab === "subjects" && (
          <SubjectsTab
            id={id}
            subjects={subjects}
            assessments={assessments}
            classes={classes}
            subjectCatalog={subjectCatalog}
            mainExam={examination}
            onChanged={loadDashboard}
            showToast={showToast}
          />
        )}

        {activeTab === "timetable" && (
          <TimetableTab id={id} subjects={subjects} examination={examination} onChanged={loadDashboard} showToast={showToast} />
        )}

        {activeTab === "candidates" && (
          <CandidatesTab id={id} showToast={showToast} />
        )}

        {activeTab === "results" && (
          <ResultsTab id={id} classes={classes} showToast={showToast} />
        )}

        {activeTab === "analytics" && <AnalyticsTab id={id} summary={summary} subjects={subjects} classes={classes} showToast={showToast} />}

        {activeTab === "reports" && (
          <ReportsTab id={id} subjects={subjects} classes={classes} examination={examination} showToast={showToast} />
        )}

        {activeTab === "settings" && (
          <SettingsTab id={id} examination={examination} onChanged={loadDashboard} showToast={showToast} navigate={navigate} />
        )}

        {activeTab === "audit" && <AuditLogTab events={auditEvents} loaded={auditLoaded} />}
        </div>
      </TabErrorBoundary>
    </Screen>
    </ConfirmProvider>
  );
}

/* ═══════════════════════════════════════════════════════════
   SUMMARY CARDS (§10)
═══════════════════════════════════════════════════════════ */
function SummaryCards({ summary }) {
  if (!summary) return null;
  const pct = (v) => (v != null ? `${v}%` : "—");
  return (
    <MetricStrip
      items={[
        {
          label: "Subjects", value: summary.subjects_total ?? 0, Icon: BookOpenCheck,
          foot: `${summary.subjects_scheduled ?? 0} scheduled · ${summary.subjects_active ?? 0} active · ${summary.subjects_upcoming ?? 0} upcoming · ${summary.subjects_completed ?? 0} done`,
        },
        { label: "Candidates", value: summary.candidates ?? 0, Icon: Users, foot: `${summary.completed_attempts ?? 0} completed attempts` },
        { label: "Average performance", value: pct(summary.average_performance), Icon: TrendingUp, foot: "Across marked attempts" },
        {
          label: "Pass rate", value: summary.pass_rate != null ? `${summary.pass_rate}%` : "N/A", Icon: BarChart3,
          foot: summary.pass_rate == null ? (summary.pass_rate_note || "Not available yet") : "Overall",
        },
      ]}
    />
  );
}

/* Compact stat tile used inside tabs; matches the dashboard metric style. */
function SmallStat({ label, value, icon, tone, subtext }) {
  const tint = tone ? `var(--${tone === "danger" ? "destructive" : tone})` : "var(--text-muted)";
  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", padding: "14px 16px", minWidth: 0 }} title={subtext || undefined}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--text-secondary)" }}>
        {icon && <span style={{ color: tint, display: "inline-flex" }}>{icon}</span>}
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
      </div>
      <div className="dc-num" style={{ fontSize: 22, fontWeight: 600, letterSpacing: "-0.02em", color: "var(--text)", marginTop: 6 }}>{value ?? "—"}</div>
      {subtext && <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>{subtext}</div>}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   OVERVIEW TAB (§48)
═══════════════════════════════════════════════════════════ */
function OverviewTab({ summary, subjects }) {
  const active = subjects.filter((s) => s.status === "active");
  const upcoming = subjects.filter((s) => s.status === "scheduled" || s.status === "draft")
    .sort((a, b) => new Date(a.start_time || 0) - new Date(b.start_time || 0));
  const completed = subjects.filter((s) => s.status === "ended" || s.status === "completed");

  return (
    <div style={{ display: "grid", gap: 20 }}>
      {active.length > 0 && (
        <Panel title="Active now" Icon={PlayCircle} desc={`${active.length} paper${active.length === 1 ? "" : "s"} open`}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
            {active.map((s) => <SubjectMiniCard key={s.id} s={s} />)}
          </div>
        </Panel>
      )}

      <div className="dc-grid dc-grid-2">
        <Panel title="Upcoming" Icon={Clock} desc={upcoming.length > 6 ? `Next 6 of ${upcoming.length}` : undefined}>
          {upcoming.length === 0
            ? <EmptyState icon={<Clock size={22} />} text="Nothing upcoming." />
            : upcoming.slice(0, 6).map((s) => <SubjectMiniCard key={s.id} s={s} />)}
        </Panel>
        <Panel title="Completed" Icon={CheckCircle2} desc={completed.length > 6 ? `Latest 6 of ${completed.length}` : undefined}>
          {completed.length === 0
            ? <EmptyState icon={<CheckCircle2 size={22} />} text="No subjects have finished yet." />
            : completed.slice(0, 6).map((s) => <SubjectMiniCard key={s.id} s={s} />)}
        </Panel>
      </div>
    </div>
  );
}

function SubjectMiniCard({ s }) {
  const C = useC();
  return (
    <div className="dash-card" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "12px 14px", marginBottom: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <span style={{ fontWeight: 600, fontSize: 13.5, color: C.textPri }}>{s.subject}{s.paper_label ? ` — ${s.paper_label}` : ""}</span>
        <LifecycleBadge status={s.status} />
      </div>
      <div style={{ fontSize: 12, color: C.textMuted, marginTop: 4 }}>
        {fmtDate(s.exam_date || s.start_time)} · {fmtTime(s.start_time)}–{fmtTime(s.end_time)}
      </div>
      <CountdownToActive startTime={s.start_time} status={s.status} style={{ marginTop: 4 }} />
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SUBJECTS TAB (§12-§13, §4-§6)
═══════════════════════════════════════════════════════════ */
function combineDateTime(dateStr, timeStr) {
  if (!dateStr || !timeStr) return null;
  return `${dateStr}T${timeStr}:00`;
}
function splitDateTime(dtStr) {
  if (!dtStr) return { date: "", time: "" };
  const d = new Date(dtStr);
  if (Number.isNaN(d.getTime())) return { date: "", time: "" };
  const pad = (n) => String(n).padStart(2, "0");
  // BUGFIX: use the UTC getters, not the local ones. The API always
  // returns this value as an ISO string with a trailing "Z" (the JSON
  // serialization of a Date), and that "Z" instant is exactly the
  // wall-clock the admin typed (see toDateTime() in
  // examSubjectSession.controller.js). Reading it back with getHours()/
  // getFullYear() re-interprets it through whatever timezone the
  // viewer's *browser* happens to be set to, which silently shifted the
  // time shown in this edit form away from what was actually saved.
  return {
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
  };
}

function SubjectsTab({ id, subjects, assessments, classes, subjectCatalog, mainExam, onChanged, showToast }) {
  const askConfirm = useConfirm();
  const C = useC();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null); // subject row being edited, or null for create
  const [saving, setSaving] = useState(false);
  const paper = mainExam?.delivery_mode === "paper"; // paper and pen: papers are written on paper, a last day for marks per paper
  // ...unless one of them uses an online assessment (it then runs online, like a paper of an online exam)
  const onPaper = (s) => paper && (!s.e_assessment_id || s.assessment_delivery === "paper");

  const blank = {
    subject: "", class_id: "", e_assessment_id: "", exam_date: "", start_clock: "", end_clock: "",
    duration_minutes: "", venue: "", max_marks: "", instructions: "",
    allow_concurrent: false, paper_label: "", marks_due: "",
    status: "", // create only: "" = draft, "scheduled", or "done"
  };
  const [form, setForm] = useState(blank);

  // A subject added once the timetable is already published would otherwise sit in draft
  // (publishing only schedules what existed at that moment), so suggest "Scheduled" then.
  const openCreate = () => {
    const published = !!mainExam?.status && mainExam.status !== "draft";
    setEditing(null);
    setForm({ ...blank, status: published ? "scheduled" : "" });
    setFormOpen(true);
  };
  const openEdit = (s) => {
    const startSplit = splitDateTime(s.start_time);
    const endSplit = splitDateTime(s.end_time);
    setEditing(s);
    setForm({
      subject: s.subject || "", class_id: s.session_class_id ?? s.class_id ?? "", e_assessment_id: s.e_assessment_id || "",
      marks_due: s.marks_due ? String(s.marks_due).slice(0, 10) : "",
      exam_date: startSplit.date || (s.exam_date ? String(s.exam_date).slice(0, 10) : ""),
      start_clock: startSplit.time, end_clock: endSplit.time,
      duration_minutes: s.duration_minutes || "", venue: s.venue || "", max_marks: s.max_marks || "",
      instructions: s.instructions || "",
      allow_concurrent: !!s.allow_concurrent, paper_label: s.paper_label || "",
    });
    setFormOpen(true);
  };

  const save = async () => {
    if (!form.subject.trim()) return showToast("Subject / learning area is required", "error");
    if (form.allow_concurrent && !form.paper_label.trim()) return showToast("Enter a paper name (e.g. Paper 1) for a concurrent paper", "error");
    const payload = {
      allow_concurrent: !!form.allow_concurrent,
      paper_label: form.paper_label.trim() || null,
      subject: form.subject.trim(),
      class_id: form.class_id || null,
      ...(paper ? { marks_due: form.marks_due || null } : { e_assessment_id: form.e_assessment_id || null }),
      exam_date: form.exam_date || null,
      start_time: combineDateTime(form.exam_date, form.start_clock),
      end_time: combineDateTime(form.exam_date, form.end_clock),
      duration_minutes: form.duration_minutes || null,
      venue: form.venue || null,
      max_marks: form.max_marks || null,
      instructions: form.instructions || null,
    };
    try {
      setSaving(true);
      if (editing) {
        await API.put(`/main-exams/${id}/subjects/${editing.id}`, payload);
        showToast("Subject schedule updated");
      } else {
        await API.post(`/main-exams/${id}/subjects`, { ...payload, status: form.status || "draft" });
        showToast(form.status === "scheduled" ? "Subject added and scheduled" : form.status === "done" ? "Subject added as done" : "Subject added");
      }
      setFormOpen(false);
      onChanged();
    } catch (err) {
      const data = err?.response?.data;
      showToast(data?.message || "Failed to save subject", "error");
    } finally {
      setSaving(false);
    }
  };

  const removeSubject = async (s) => {
    if (!(await askConfirm(`Remove "${s.subject}" from this examination?`))) return;
    try {
      await API.delete(`/main-exams/${id}/subjects/${s.id}`);
      showToast("Subject removed");
      onChanged();
    } catch (err) {
      showToast(err?.response?.data?.message || "Failed to remove subject", "error");
    }
  };

  // Draft -> Scheduled / Done, at any time (not only when the whole timetable is published)
  const moveSubject = async (s, target) => {
    const msg = onPaper(s)
      ? (target === "done"
        ? `Mark "${s.subject}" as done?\n\nUse this for a paper that has been written. Teachers can still enter marks until its last day for marks.`
        : `Schedule "${s.subject}"?\n\nIt shows on the exam timetable. Teachers enter the marks under Enter marks.`)
      : target === "done"
        ? `Mark "${s.subject}" as done?\n\nIt closes now: nobody can start it any more. Use this for a paper that was already sat (or won't run). You can still replay it for individual students.`
        : `Schedule "${s.subject}"?\n\nIt opens automatically at its start time and closes at its end time.`;
    if (!(await askConfirm(msg))) return;
    try {
      const r = await API.put(`/main-exams/${id}/subjects/${s.id}/status`, { status: target });
      showToast(r.data?.message || (target === "done" ? "Marked as done" : "Scheduled"));
      onChanged();
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not move the subject", "error");
    }
  };

  const attachAssessment = async (s, eAssessmentId) => {
    if (paper && onPaper(s) && !(await askConfirm(`Use an online assessment for "${s.subject}${s.paper_label ? ` — ${s.paper_label}` : ""}"?\n\nThis paper is then written online at its scheduled time, and its marks come from online marking instead of Marks entry. It moves to this exam's Online papers folder. You can switch it back to paper and pen until students submit.`))) return;
    try {
      await API.put(`/main-exams/${id}/subjects/${s.id}/assessment`, { e_assessment_id: eAssessmentId });
      showToast(paper && onPaper(s) ? "This paper now uses an online assessment" : "Assessment attached");
      onChanged();
    } catch (err) {
      showToast(err?.response?.data?.message || "Failed to attach assessment", "error");
    }
  };

  // Paper-and-pen exams: an online paper can go back to being written on paper.
  const backToPaper = async (s) => {
    if (!(await askConfirm(`Write "${s.subject}${s.paper_label ? ` — ${s.paper_label}` : ""}" on paper again?\n\nThe online assessment is taken off this paper (it is not deleted) and teachers enter the marks under Marks entry.`))) return;
    try {
      const r = await API.delete(`/main-exams/${id}/subjects/${s.id}/assessment`);
      showToast(r.data?.message || "This paper is written on paper again");
      onChanged();
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not change the paper", "error");
    }
  };

  const classOptions = classes.map((c) => ({ value: c.id, label: c.name }));
  const assessmentOptions = assessments.map((a) => ({ value: a.id, label: `${a.title} (${a.status})` }));
  const locked = editing && ["active", "ended", "marking", "completed"].includes(editing.status);

  // Dropdown of every subject in the school's master Subjects list, so an
  // admin picks a name instead of free-typing it (and risking typos that
  // would silently fork what should be the same subject across exams).
  // If a subject being edited was typed in before this dropdown existed
  // (or was since renamed/removed from the master list) its current value
  // is still included so the form doesn't blank it out from under them.
  const subjectOptions = useMemo(() => {
    const names = subjectCatalog.map((s) => s.name || s.subject_name).filter(Boolean);
    if (form.subject && !names.includes(form.subject)) names.push(form.subject);
    return [...new Set(names)].sort((a, b) => a.localeCompare(b)).map((n) => ({ value: n, label: n }));
  }, [subjectCatalog, form.subject]);

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
        <ActionButton primary icon={<Plus size={14} />} onClick={openCreate}>Add Subject / Learning Area</ActionButton>
      </div>

      {subjects.length === 0 ? (
        <EmptyState icon={<BookOpenCheck size={24} />} text="No subjects scheduled yet. Add the first one to start building the timetable." />
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          {subjects.map((s) => (
            <SubjectRow
              key={s.id}
              s={s}
              onEdit={() => openEdit(s)}
              onDelete={() => removeSubject(s)}
              onMove={(target) => moveSubject(s, target)}
              assessmentOptions={assessmentOptions.filter((o) => o.value !== s.e_assessment_id)}
              onAttach={(eid) => attachAssessment(s, eid)}
              onBackToPaper={() => backToPaper(s)}
              paper={onPaper(s)}
              paperExam={paper}
              mainExamId={id}
              showToast={showToast}
              onChanged={onChanged}
            />
          ))}
        </div>
      )}

      {formOpen && (
        <PageOverlay title={editing ? `Edit Schedule — ${editing.subject}` : "Add Subject / Learning Area"} onClose={() => setFormOpen(false)}>
          {locked && (
            <div style={{ marginBottom: 14, padding: "10px 12px", background: C.bgAlt, border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 12.5, color: C.textSec }}>
              This subject is {editing.status} — its schedule is locked, but you can still update venue/instructions/{paper ? "the last day for marks" : "assessment"} and the Concurrent / split paper setting.
            </div>
          )}
          <FieldLabel>Subject / Learning Area</FieldLabel>
          <ModalSelect value={form.subject} onChange={(v) => setForm((f) => ({ ...f, subject: v }))} options={subjectOptions} placeholder="Select a subject…" />

          {!editing && (
            <>
              <FieldLabel>Add it as</FieldLabel>
              <ModalSelect value={form.status} onChange={(v) => setForm((f) => ({ ...f, status: v }))}
                options={[{ value: "scheduled", label: "Scheduled — opens automatically at its start time" }, { value: "done", label: "Done — already sat, closed now" }]}
                placeholder="Draft — finish setting it up, schedule it later" />
              {form.status === "scheduled" && <div style={{ margin: "-8px 0 12px", fontSize: 11.5, color: C.textMuted }}>{paper ? "Needs a date, start and end time (still in the future)." : "Needs a date, start and end time (still in the future) and an approved paper."}</div>}
              {form.status === "done" && <div style={{ margin: "-8px 0 12px", fontSize: 11.5, color: C.textMuted }}>Records a paper that has already been sat. It is closed straight away; you can still replay it for students.</div>}
            </>
          )}

          <label style={{ display: "flex", alignItems: "flex-start", gap: 8, margin: "12px 0 4px", cursor: "pointer", fontSize: 13, color: C.textPri }}>
            <input
              type="checkbox"
              checked={form.allow_concurrent}
              onChange={(e) => setForm((f) => ({ ...f, allow_concurrent: e.target.checked }))}
              style={{ marginTop: 3 }}
            />
            <span>
              <strong>Concurrent / split paper</strong>
              <span style={{ display: "block", fontSize: 11.5, color: C.textMuted }}>
                Special occasions only: allows this subject to have more than one paper at the same time (e.g. Paper 1 and Paper 2).
              </span>
            </span>
          </label>
          {form.allow_concurrent && (
            <>
              <FieldLabel>Paper name</FieldLabel>
              <ModalInput value={form.paper_label} onChange={(v) => setForm((f) => ({ ...f, paper_label: v }))} placeholder="e.g. Paper 1, Paper 2, Written, Practical" />
            </>
          )}

          <FieldLabel>Class (optional — leave blank for whole cohort)</FieldLabel>
          <ModalSelect value={form.class_id} onChange={(v) => setForm((f) => ({ ...f, class_id: v }))} options={classOptions} placeholder="Whole cohort" />

          {paper && editing && !onPaper(editing) ? (
            <div style={{ margin: "0 0 12px", fontSize: 12, color: C.textSec }}>
              This paper uses the online assessment <strong>{editing.assessment_title || `#${editing.e_assessment_id}`}</strong>. Change it, or switch it back to paper and pen, from the paper's row.
            </div>
          ) : paper ? (
            <>
              <FieldLabel>Last day for marks</FieldLabel>
              <ModalInput type="date" value={form.marks_due} onChange={(v) => setForm((f) => ({ ...f, marks_due: v }))} />
              <div style={{ margin: "-8px 0 12px", fontSize: 11.5, color: C.textMuted }}>Teachers can enter and change marks until the end of this day. After it, only the office can. Leave blank for no limit.</div>
            </>
          ) : (
            <>
              <FieldLabel>Question Paper / Assessment</FieldLabel>
              <ModalSelect value={form.e_assessment_id} onChange={(v) => setForm((f) => ({ ...f, e_assessment_id: v }))} options={assessmentOptions} placeholder="Attach later" />
            </>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
            <div>
              <FieldLabel>Date</FieldLabel>
              <ModalInput type="date" value={form.exam_date} onChange={(v) => setForm((f) => ({ ...f, exam_date: v }))} />
            </div>
            <div>
              <FieldLabel>Start Time (EAT)</FieldLabel>
              <ModalInput type="time" value={form.start_clock} onChange={(v) => setForm((f) => ({ ...f, start_clock: v }))} />
            </div>
            <div>
              <FieldLabel>End Time (EAT)</FieldLabel>
              <ModalInput type="time" value={form.end_clock} onChange={(v) => setForm((f) => ({ ...f, end_clock: v }))} />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <FieldLabel>Duration (minutes)</FieldLabel>
              <ModalInput type="number" value={form.duration_minutes} onChange={(v) => setForm((f) => ({ ...f, duration_minutes: v }))} placeholder="Derived from start/end if left blank" />
            </div>
            <div>
              <FieldLabel>Maximum Marks</FieldLabel>
              <ModalInput type="number" value={form.max_marks} onChange={(v) => setForm((f) => ({ ...f, max_marks: v }))} />
            </div>
          </div>

          <FieldLabel>Venue / Room</FieldLabel>
          <ModalInput value={form.venue} onChange={(v) => setForm((f) => ({ ...f, venue: v }))} placeholder="e.g. Hall A" />

          <FieldLabel>Instructions</FieldLabel>
          <ModalTextarea value={form.instructions} onChange={(v) => setForm((f) => ({ ...f, instructions: v }))} placeholder="Optional instructions shown to candidates" />

          <SaveButton onClick={save} loading={saving} label={editing ? "Save Schedule" : "Add Subject"} icon={<Plus size={14} style={{ marginRight: 4 }} />} />
        </PageOverlay>
      )}
    </div>
  );
}

function SubjectRow({ s, onEdit, onDelete, onMove, assessmentOptions, onAttach, onBackToPaper, paper, paperExam, mainExamId, showToast, onChanged }) {
  const C = useC();
  const [attaching, setAttaching] = useState(false);
  const [replayOpen, setReplayOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const canAddTime = !paper && !!s.e_assessment_id && s.status === "active";
  const canReplay = !paper && !!s.e_assessment_id && ["ended", "marking", "completed"].includes(s.status);
  // Only an actually-live session is protected from removal — a finished
  // one (ended/marking/completed) can be removed since its results live
  // entirely on the referenced e_assessment, not on this row (matches the
  // backend's deleteSubjectSession guard). Editing the schedule has its
  // own, separate lock (see the "locked" banner in the edit modal above).
  const deleteLocked = s.status === "active";

  return (
    <div className="dash-card" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: "16px 18px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 10 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontWeight: 600, fontSize: 15, color: C.textPri }}>{s.subject}{s.paper_label ? ` — ${s.paper_label}` : ""}</span>
            {s.allow_concurrent ? <Chip text="Concurrent" tone="info" /> : null}
            <LifecycleBadge status={s.status} />
          </div>
          <div style={{ fontSize: 12.5, color: C.textMuted, marginTop: 6 }}>
            {fmtDate(s.exam_date || s.start_time)} · {fmtTime(s.start_time)}–{fmtTime(s.end_time)}
            {s.duration_minutes ? ` · ${s.duration_minutes} min` : ""}
            {s.venue ? ` · ${s.venue}` : ""}
          </div>
          {!paper && <CountdownToActive startTime={s.start_time} status={s.status} style={{ marginTop: 4 }} />}
          <div style={{ fontSize: 12.5, color: C.textSec, marginTop: 4 }}>
            {paper
              ? <>Paper and pen · Last day for marks: <strong>{s.marks_due ? fmtDate(s.marks_due) : "not set"}</strong>{s.max_marks ? ` · Out of ${s.max_marks}` : ""}</>
              : s.e_assessment_id
                ? <>{paperExam ? "Online paper · " : ""}Assessment: <strong>{s.assessment_title || `#${s.e_assessment_id}`}</strong></>
                : <span style={{ color: C.warning }}>No assessment attached yet</span>}
          </div>
        </div>

        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          {!attaching ? (
            <MiniBtn icon={<Link2 size={12} />} onClick={() => setAttaching(true)}
              title={paper ? "Write this paper online instead: pick an approved online assessment" : undefined}>
              {paper ? "Use online assessment" : s.e_assessment_id ? "Change Paper" : "Attach Paper"}
            </MiniBtn>
          ) : (
            <select
              autoFocus
              defaultValue=""
              onChange={(e) => { if (e.target.value) { onAttach(e.target.value); setAttaching(false); } }}
              onBlur={() => setAttaching(false)}
              style={{ padding: "6px 8px", borderRadius: 7, border: `1px solid ${C.border}`, background: C.bgAlt, color: C.textPri, fontSize: 12 }}
            >
              <option value="">Select assessment…</option>
              {assessmentOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          )}
          {paperExam && !paper && s.status !== "active" && (
            <MiniBtn icon={<Pencil size={12} />} onClick={onBackToPaper} title="Take the online assessment off this paper and write it on paper">Back to paper and pen</MiniBtn>
          )}
          {s.status === "draft" && (
            <>
              <MiniBtn tone="success" icon={<Clock size={12} />} onClick={() => onMove("scheduled")} title="Schedule it: it opens and closes by itself at its set times">Schedule</MiniBtn>
              <MiniBtn icon={<CheckCircle2 size={12} />} onClick={() => onMove("done")} title="Mark it done: it was already sat, or won't run">Mark done</MiniBtn>
            </>
          )}
          {canAddTime && (
            <MiniBtn tone="warning" icon={<TimerReset size={12} />} onClick={() => setTimeOpen(true)} title="Give everyone sitting this exam extra minutes">Add time</MiniBtn>
          )}
          {canReplay && (
            <MiniBtn tone="warning" icon={<RotateCw size={12} />} onClick={() => setReplayOpen(true)} title="Let selected students sit this finished paper again">Replay paper</MiniBtn>
          )}
          <MiniBtn icon={<Pencil size={12} />} onClick={onEdit}>Edit</MiniBtn>
          <MiniBtn tone="danger" icon={<Trash2 size={12} />} onClick={onDelete} disabled={deleteLocked} title={deleteLocked ? "Cannot remove while active — end it first" : "Remove"} />
        </div>
      </div>
      {timeOpen && <AddTimeModal mainExamId={mainExamId} s={s} onClose={() => setTimeOpen(false)} onDone={onChanged} showToast={showToast} />}
      {replayOpen && <ReplayPaperModal mainExamId={mainExamId} s={s} onClose={() => setReplayOpen(false)} showToast={showToast} />}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   ADD TIME — gives an exam that is running right now extra minutes.
   Moves the subject's end time and every student's countdown together.
═══════════════════════════════════════════════════════════ */
function AddTimeModal({ mainExamId, s, onClose, onDone, showToast }) {
  const C = useC();
  const [minutes, setMinutes] = useState("10");
  const [saving, setSaving] = useState(false);
  const n = Number.parseInt(minutes, 10);
  const valid = Number.isInteger(n) && n > 0 && n <= 240;

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    try {
      const r = await API.post(`/main-exams/${mainExamId}/subjects/${s.id}/extend`, { minutes: n });
      showToast(r.data?.message || "Time added");
      if (onDone) await onDone();
      onClose();
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not add time", "error");
    } finally { setSaving(false); }
  };

  return (
    <PageOverlay title={`Add time — ${s.subject}${s.paper_label ? ` (${s.paper_label})` : ""}`} onClose={onClose}>
      <p style={{ margin: "0 0 14px", fontSize: 12.5, color: C.textSec, lineHeight: 1.5 }}>
        Everyone currently sitting this exam gets the extra minutes on their countdown, and the exam closes later by the same amount.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {[5, 10, 15, 30, 60].map((m) => (
          <MiniBtn key={m} neutral={n !== m} onClick={() => setMinutes(String(m))}>+{m} min</MiniBtn>
        ))}
      </div>
      <FieldLabel>Extra minutes (1–240)</FieldLabel>
      <ModalInput type="number" value={minutes} onChange={setMinutes} placeholder="e.g. 15" />
      <SaveButton onClick={save} loading={saving} disabled={!valid} label={valid ? `Add ${n} minute${n === 1 ? "" : "s"}` : "Add time"} icon={<TimerReset size={14} />} />
    </PageOverlay>
  );
}

/* ═══════════════════════════════════════════════════════════
   REPLAY PAPER — a finished paper is reopened for INDIVIDUAL students only.
   Counts first; students are listed only when searched. Ticks persist across
   searches, so several students can be picked one search at a time.
═══════════════════════════════════════════════════════════ */
function ReplayPaperModal({ mainExamId, s, onClose, showToast }) {
  const askConfirm = useConfirm();
  const C = useC();
  const base = `/main-exams/${mainExamId}/subjects/${s.id}/replay`;
  const [scope, setScope] = useState("sat"); // "sat" = students who sat the paper · "absent" = students who didn't
  const [q, setQ] = useState("");
  const [data, setData] = useState({ summary: null, students: [], searched: false });
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState({}); // student_id -> { name, absent }
  const [policy, setPolicy] = useState("replace");
  const [saving, setSaving] = useState(false);
  const [allMode, setAllMode] = useState(false);     // everyone who sat the paper (resolved on the server)
  const [allAbsent, setAllAbsent] = useState(false); // everyone who didn't sit it (resolved on the server)

  const load = useCallback(async (term) => {
    setLoading(true);
    try {
      const r = await API.get(base, { params: { q: term, scope } });
      setData(r.data);
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not load students", "error");
    } finally { setLoading(false); }
  }, [base, scope, showToast]);

  // Summary on open; then a search (debounced) whenever the term or the list changes.
  useEffect(() => {
    const t = setTimeout(() => load(q.trim()), q.trim() ? 350 : 0);
    return () => clearTimeout(t);
  }, [q, load]);

  const isAbsent = scope === "absent";
  const pickedIds = Object.keys(picked);
  const sm0 = data.summary;
  const allCount = sm0 ? Math.max(0, (sm0.sat || 0) - (sm0.pending || 0)) : 0;
  const absentCount = sm0?.absent || 0;
  const selectedCount = (allMode ? allCount : 0) + (allAbsent ? absentCount : 0) + pickedIds.length;
  const visible = data.students.filter((st) => !(Number(st.resit_allowed) === 1 && st.session_status === "issued"));
  const allOnForScope = isAbsent ? allAbsent : allMode;
  const allVisiblePicked = visible.length > 0 && visible.every((st) => picked[st.student_id]);
  const nameOf = (st) => st.name || `#${st.student_id}`;
  const toggleVisible = () => setPicked((p) => {
    const n = { ...p };
    if (allVisiblePicked) visible.forEach((st) => delete n[st.student_id]);
    else visible.forEach((st) => { n[st.student_id] = { name: nameOf(st), absent: isAbsent }; });
    return n;
  });
  const toggle = (st) => setPicked((p) => { const n = { ...p }; n[st.student_id] ? delete n[st.student_id] : (n[st.student_id] = { name: nameOf(st), absent: isAbsent }); return n; });
  // A "select all" covers its whole group, so individual ticks in that group are dropped.
  const toggleAllSat = (on) => { setAllMode(on); if (on) setPicked((p) => Object.fromEntries(Object.entries(p).filter(([, v]) => v.absent))); };
  const toggleAllAbsent = (on) => { setAllAbsent(on); if (on) setPicked((p) => Object.fromEntries(Object.entries(p).filter(([, v]) => !v.absent))); };

  const grant = async () => {
    if (!selectedCount) return;
    const absentNote = (allAbsent || Object.values(picked).some((v) => v.absent)) ? "\n\nThose who never sat it get their first sitting." : "";
    if (!(await askConfirm(`Let ${selectedCount} selected student${selectedCount === 1 ? "" : "s"} sit "${s.subject}"?${absentNote}\n\nOnly they can enter; the paper stays closed to everyone else.`))) return;
    setSaving(true);
    try {
      const body = { score_policy: policy, student_ids: pickedIds.map(Number) };
      if (allMode) body.all = true;
      if (allAbsent) body.all_absent = true;
      const r = await API.post(base, body);
      showToast(r.data?.message || "Replay granted");
      setPicked({});
      setAllMode(false);
      setAllAbsent(false);
      load(q.trim());
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not grant the replay", "error");
    } finally { setSaving(false); }
  };

  const cancelOne = async (st) => {
    try {
      const r = await API.post(`${base}/cancel`, { student_ids: [st.student_id] });
      showToast(r.data?.message || "Replay cancelled");
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not cancel", "error");
    }
    load(q.trim());
  };

  const sm = data.summary;
  const tabBtn = (key, label) => (
    <button type="button" onClick={() => { setScope(key); setData((d) => ({ ...d, students: [], searched: false })); }} aria-pressed={scope === key}
      style={{ padding: "7px 14px", borderRadius: 99, cursor: "pointer", fontWeight: 600, fontSize: 12.5,
        border: `1px solid ${C.border}`, background: scope === key ? C.accent : C.card, color: scope === key ? "#fff" : C.textPri }}>{label}</button>
  );
  return (
    <PageOverlay title={`Replay paper — ${s.subject}${s.paper_label ? ` (${s.paper_label})` : ""}`} onClose={onClose}>
      <p style={{ margin: "0 0 14px", fontSize: 12.5, color: C.textSec, lineHeight: 1.5 }}>
        Only the students you tick can sit this paper — each gets a new token and the full duration. It stays closed to everyone else.
        Pick students who sat it (to retake) or students who didn't sit it at all.
      </p>
      {sm && (
        <div style={{ display: "flex", gap: 28, marginBottom: 14, flexWrap: "wrap" }}>
          {[["Sat the paper", sm.sat], ["Didn't sit", sm.absent ?? 0], ["Replay waiting", sm.pending], ["Already replayed", sm.replayed]].map(([label, n]) => (
            <div key={label}><div style={{ fontSize: 26, fontWeight: 600, color: C.textPri, lineHeight: 1 }}>{n}</div><div style={{ fontSize: 11.5, color: C.textMuted, marginTop: 3 }}>{label}</div></div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        {tabBtn("sat", "Students who sat it")}
        {tabBtn("absent", `Students who didn't sit it${sm ? ` (${absentCount})` : ""}`)}
      </div>

      <ModalInput value={q} onChange={setQ} placeholder="Search a student's name, username or class (2+ letters)…" />

      {!isAbsent && allCount > 0 && (
        <label style={{ display: "flex", alignItems: "center", gap: 8, margin: "10px 0 0", fontSize: 13, fontWeight: 600, color: C.textPri, cursor: "pointer" }}>
          <input type="checkbox" checked={allMode} onChange={(e) => toggleAllSat(e.target.checked)} />
          Select all {allCount} student{allCount === 1 ? "" : "s"} who sat this paper
        </label>
      )}
      {isAbsent && absentCount > 0 && (
        <label style={{ display: "flex", alignItems: "center", gap: 8, margin: "10px 0 0", fontSize: 13, fontWeight: 600, color: C.textPri, cursor: "pointer" }}>
          <input type="checkbox" checked={allAbsent} onChange={(e) => toggleAllAbsent(e.target.checked)} />
          Select all {absentCount} student{absentCount === 1 ? "" : "s"} who didn't sit this paper
        </label>
      )}
      {!allOnForScope && visible.length > 1 && (
        <label style={{ display: "flex", alignItems: "center", gap: 8, margin: "8px 0 0", fontSize: 12.5, color: C.textSec, cursor: "pointer" }}>
          <input type="checkbox" checked={allVisiblePicked} onChange={toggleVisible} />
          Select all {visible.length} shown
        </label>
      )}

      <div style={{ margin: "10px 0", minHeight: 40 }}>
        {loading && <div style={{ fontSize: 12.5, color: C.textMuted }}>Searching…</div>}
        {!loading && !data.searched && <div style={{ fontSize: 12.5, color: C.textMuted }}>Students aren't listed until you search.</div>}
        {!loading && data.searched && data.students.length === 0 && (
          <div style={{ fontSize: 12.5, color: C.textMuted }}>{isAbsent ? "No student who didn't sit this paper matches that search." : "No student who sat this paper matches that search."}</div>
        )}
        {data.students.map((st) => {
          const pending = Number(st.resit_allowed) === 1 && st.session_status === "issued";
          return (
            <div key={st.student_id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderBottom: `1px solid ${C.border}` }}>
              <input type="checkbox" disabled={pending || allOnForScope} checked={allOnForScope ? !pending : !!picked[st.student_id]} onChange={() => toggle(st)} aria-label={`Select ${st.name}`} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, color: C.textPri, fontSize: 13.5 }}>{st.name || `#${st.student_id}`}</div>
                <div style={{ fontSize: 11.5, color: C.textMuted }}>{[st.class_name, st.username].filter(Boolean).join(" · ")}</div>
              </div>
              {isAbsent
                ? <Chip text="Did not sit" tone="neutral" />
                : <span style={{ fontSize: 12, color: C.textSec }}>{st.score != null ? `Score ${st.score}` : "No score"}{st.attempt_no > 1 ? ` · attempt ${st.attempt_no}` : ""}</span>}
              {pending && <><Chip text="Replay waiting" tone="warning" /><MiniBtn neutral onClick={() => cancelOne(st)}>Cancel</MiniBtn></>}
            </div>
          );
        })}
      </div>

      {allMode && (
        <div style={{ margin: "6px 0 10px", fontSize: 12.5, color: C.textSec }}>All {allCount} student{allCount === 1 ? "" : "s"} who sat this paper (except any with a replay already waiting) will be included.</div>
      )}
      {allAbsent && (
        <div style={{ margin: "6px 0 10px", fontSize: 12.5, color: C.textSec }}>All {absentCount} student{absentCount === 1 ? "" : "s"} who didn't sit this paper will get their first sitting.</div>
      )}
      {pickedIds.length > 0 && (
        <div style={{ margin: "6px 0 10px", fontSize: 12.5, color: C.textSec }}>
          Selected ({pickedIds.length}): {Object.values(picked).slice(0, 6).map((v) => v.name).join(", ")}{pickedIds.length > 6 ? ` +${pickedIds.length - 6} more` : ""}{" "}
          <button type="button" onClick={() => setPicked({})} style={{ background: "none", border: "none", color: C.accent, cursor: "pointer", fontSize: 12.5 }}>Clear</button>
        </div>
      )}

      <FieldLabel>Which mark counts (for students who are retaking)</FieldLabel>
      <ModalSelect value={policy} onChange={setPolicy}
        options={[{ value: "replace", label: "The replay mark replaces the old one" }, { value: "keep_best", label: "Keep whichever mark is higher" }]} />
      <SaveButton onClick={grant} loading={saving} disabled={!selectedCount} label={`Allow replay for ${selectedCount || ""} selected`.trim()} icon={<RotateCw size={14} />} />
    </PageOverlay>
  );
}

/* ═══════════════════════════════════════════════════════════
   TIMETABLE TAB (§5-§6, §40, §32 — Phase 8)
   Three presentations of the SAME derived data (§5 — "the timetable
   must be derived from the actual scheduled examination sessions...
   do not manually duplicate timetable information"): a day-grouped
   List view, a month Calendar view, and a print/PDF-style sheet with
   an institution header. No separate fetch/state per view — all
   three read the same `subjects` prop the dashboard already loaded.
═══════════════════════════════════════════════════════════ */
/* ── Exam code — lets the whole Main Examination (every subject's
   questions/roster + the timetable) be pulled onto the local exam
   server in one shot via GET /local-sync/pull-exam/:examCode, instead
   of authorizing/pulling each subject's assessment individually. See
   generateExamCode() in mainExam.controller.js and pullExamPackage()
   in syncController.js. ── */
function ExamCodeCard({ id, examination, onChanged, showToast }) {
  const C = useC();
  const [busy, setBusy] = useState(false);
  const code = examination?.exam_code || null;

  const generate = async (regenerate) => {
    try {
      setBusy(true);
      const { data } = await API.post(`/main-exams/${id}/exam-code`, regenerate ? { regenerate: true } : {});
      showToast(regenerate ? "New exam code generated — the old code will no longer work." : "Exam code ready");
      onChanged();
      return data?.exam_code;
    } catch (err) {
      showToast(err?.response?.data?.message || "Failed to generate exam code", "error");
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      showToast("Exam code copied");
    } catch {
      showToast("Couldn't copy — copy it manually", "error");
    }
  };

  return (
    <div
      className="no-print"
      style={{
        display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10,
        padding: "12px 14px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.bgAlt, marginBottom: 14,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
        <Key size={16} color={C.textMuted} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 12, color: C.textMuted }}>Exam code (for the local exam server)</div>
          {code ? (
            <div style={{ fontSize: 18, fontWeight: 600, letterSpacing: 2, color: C.textPri, fontFamily: "monospace" }}>{code}</div>
          ) : (
            <div style={{ fontSize: 12.5, color: C.textSec }}>Not generated yet — the whole exam can't be pulled offline until it is.</div>
          )}
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {code && (
          <ActionButton icon={<Copy size={14} />} onClick={copyCode}>Copy</ActionButton>
        )}
        <ActionButton
          primary={!code}
          icon={code ? <RotateCw size={14} /> : <Key size={14} />}
          onClick={() => generate(!!code)}
          disabled={busy}
        >
          {busy ? "Working…" : code ? "Regenerate" : "Generate Exam Code"}
        </ActionButton>
      </div>
    </div>
  );
}

function TimetableTab({ id, subjects, examination, onChanged, showToast }) {
  const askConfirm = useConfirm();
  const C = useC();
  const [publishing, setPublishing] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [view, setView] = useState("list"); // "list" | "calendar"

  const sorted = useMemo(
    () => [...subjects].sort((a, b) => new Date(a.start_time || a.exam_date || 0) - new Date(b.start_time || b.exam_date || 0)),
    [subjects]
  );

  // Day-grouped for both the List view and the printable sheet — one
  // pass, shared by both so they can never drift out of sync.
  const byDay = useMemo(() => {
    const groups = new Map();
    for (const s of sorted) {
      const key = dateKeyOf(s.exam_date || s.start_time);
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(s);
    }
    return [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  }, [sorted]);

  const unscheduled = useMemo(() => sorted.filter((s) => !dateKeyOf(s.exam_date || s.start_time)), [sorted]);

  const publish = async () => {
    try {
      setPublishing(true);
      await API.put(`/main-exams/${id}/publish`);
      showToast("Timetable published — subjects are now schedule-driven and will auto-activate/end.");
      onChanged();
    } catch (err) {
      const data = err?.response?.data;
      if (data?.errors?.length) showToast(data.errors[0], "error");
      else showToast(data?.message || "Failed to publish timetable", "error");
    } finally {
      setPublishing(false);
    }
  };

  // Update 19: the house-style PDF from the existing /reports/timetable/pdf export (same data as
  // on screen, verification code and seal). Falls back to printing the page if the server is unreachable.
  const [printingTt, setPrintingTt] = useState(false);
  const printTimetable = async () => {
    setPrintingTt(true);
    try { await downloadServerGet(`/main-exams/${id}/reports/timetable/pdf`, `exam-timetable-${id}.pdf`); }
    catch (e) {
      if (e?.result?.status) showToast(e.message || "Could not create the timetable PDF", "error");
      else window.print();
    } finally { setPrintingTt(false); }
  };

  const unpublish = async () => {
    if (!(await askConfirm("Revert this timetable to draft? Subjects that haven't started yet will go back to draft and stop being schedule-driven until you publish again."))) return;
    try {
      setUnpublishing(true);
      await API.put(`/main-exams/${id}/unpublish`);
      showToast("Timetable reverted to draft.");
      onChanged();
    } catch (err) {
      const data = err?.response?.data;
      showToast(data?.message || "Failed to revert timetable to draft", "error");
    } finally {
      setUnpublishing(false);
    }
  };

  return (
    <div>
      <ExamCodeCard id={id} examination={examination} onChanged={onChanged} showToast={showToast} />
      <div className="no-print" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
        <p style={{ margin: 0, fontSize: 13, color: C.textSec }}>
          Derived directly from the scheduled subjects — nothing here is entered separately (§5).
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <ViewToggle view={view} onChange={setView} />
          <ActionButton icon={<Printer size={14} />} onClick={printTimetable} disabled={printingTt}>{printingTt ? "Preparing…" : "Timetable PDF"}</ActionButton>
          {examination?.status === "draft" && (
            <ActionButton primary icon={<CheckCircle2 size={14} />} onClick={publish} disabled={publishing}>
              {publishing ? "Publishing…" : "Publish Timetable"}
            </ActionButton>
          )}
          {examination?.status === "published" && (
            <ActionButton icon={<Undo2 size={14} />} onClick={unpublish} disabled={unpublishing}>
              {unpublishing ? "Reverting…" : "Revert to Draft"}
            </ActionButton>
          )}
        </div>
      </div>

      {sorted.length === 0 ? (
        <EmptyState icon={<Table2 size={24} />} text="No subjects scheduled yet." />
      ) : (
        <div className="no-print">
          {view === "list" ? (
            <TimetableListView byDay={byDay} unscheduled={unscheduled} />
          ) : (
            <TimetableCalendarView byDay={byDay} sorted={sorted} />
          )}
        </div>
      )}

      {/* Print-only sheet (§32) — always the day-grouped table, regardless
         of which screen view is active, since a calendar grid doesn't
         paginate or read well on paper. Invisible on screen; shown only
         by the .mx-print-only rule in shared.jsx when window.print() runs. */}
      <TimetablePrintSheet examination={examination} byDay={byDay} unscheduled={unscheduled} />
    </div>
  );
}

/* ── List <-> Calendar toggle ── */
function ViewToggle({ view, onChange }) {
  const C = useC();
  const opt = (key, label, Icon) => (
    <button
      key={key}
      onClick={() => onChange(key)}
      className="btn-hover"
      style={{
        display: "inline-flex", alignItems: "center", gap: 6,
        padding: "8px 12px", fontSize: 13, fontWeight: 600, cursor: "pointer",
        border: `1px solid ${C.border}`,
        background: view === key ? C.accent : C.card,
        color: view === key ? C.white : C.textSec,
        borderRadius: key === "list" ? "8px 0 0 8px" : "0 8px 8px 0",
        marginLeft: key === "calendar" ? -1 : 0,
      }}
    >
      <Icon size={14} />{label}
    </button>
  );
  return <div style={{ display: "flex" }}>{opt("list", "List", ListChecks)}{opt("calendar", "Calendar", CalendarDays)}</div>;
}

/* ── Official-style timetable table ──
   One continuous table like the printed institutional timetable:
   # | Day / Date (merged down the day) | Time | S/N | Subject | Duration | Venue.
   Break rows (green) are DERIVED from the gap between one session's end
   and the next session's start on the same day — nothing is entered
   separately (§5). Used by both the screen List view and the print
   sheet so they can never drift apart. ── */
const _utcMins = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.getUTCHours() * 60 + d.getUTCMinutes();
};
const _clock = (mins) => {
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const ap = h24 >= 12 ? "pm" : "am";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}.${String(m).padStart(2, "0")} ${ap}`;
};
const _dur = (mins) => {
  if (!mins || mins <= 0) return "—";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return [h ? `${h} hour${h > 1 ? "s" : ""}` : "", m ? `${m} minutes` : ""].filter(Boolean).join(" ");
};
const _dayLabel = (key) => new Date(`${key}T00:00:00Z`)
  .toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });

function ExamTimetableTable({ byDay, print = false }) {
  const C = useC();
  const border = print ? "#7B8494" : C.border;
  const cell = { padding: "7px 10px", border: `1px solid ${border}`, verticalAlign: "top", textAlign: "left", fontSize: print ? 11.5 : 13 };
  const head = { ...cell, fontWeight: 600, textTransform: "uppercase", fontSize: print ? 9.5 : 11, letterSpacing: "0.04em", background: print ? "#F1F3F6" : C.bgAlt, color: print ? "#0B0F19" : C.textMuted, verticalAlign: "middle" };
  const breakBg = "rgba(112,173,71,0.45)";

  let sn = 0;
  const body = [];
  byDay.forEach(([key, sessions], dayIdx) => {
    const rows = [];
    let prevEnd = null;
    sessions.forEach((s) => {
      const st = _utcMins(s.start_time);
      let en = _utcMins(s.end_time);
      if (en === null && st !== null && s.duration_minutes) en = st + Number(s.duration_minutes);
      if (prevEnd !== null && st !== null && st > prevEnd) {
        rows.push({ type: "break", from: prevEnd, to: st });
      }
      rows.push({ type: "exam", s, st, en });
      if (en !== null) prevEnd = en;
    });

    rows.forEach((r, i) => {
      const first = i === 0;
      const dayCells = first ? (
        <>
          <td rowSpan={rows.length} style={{ ...cell, fontWeight: 600, textAlign: "center", width: 34 }}>{dayIdx + 1}.</td>
          <td rowSpan={rows.length} style={{ ...cell, minWidth: 110 }}>
            <div style={{ fontWeight: 600, textTransform: "uppercase" }}>{fmtDayName(key)}</div>
            <div style={{ marginTop: 6, fontWeight: 600 }}>{_dayLabel(key)}</div>
          </td>
        </>
      ) : null;

      if (r.type === "break") {
        body.push(
          <tr key={`${key}-b-${i}`}>
            {dayCells}
            <td style={{ ...cell, background: breakBg, fontWeight: 600, whiteSpace: "nowrap" }}>{_clock(r.from)} – {_clock(r.to)}</td>
            <td style={{ ...cell, background: breakBg }} />
            <td style={{ ...cell, background: breakBg, fontWeight: 600 }}>Break</td>
            <td style={{ ...cell, background: breakBg, fontWeight: 600 }}>{_dur(r.to - r.from)}</td>
            <td style={{ ...cell, background: breakBg }} />
          </tr>
        );
      } else {
        sn += 1;
        const { s, st, en } = r;
        const dur = s.duration_minutes ? Number(s.duration_minutes) : (st !== null && en !== null ? en - st : 0);
        body.push(
          <tr key={`${key}-s-${s.id}`}>
            {dayCells}
            <td style={{ ...cell, whiteSpace: "nowrap" }}>{st !== null ? _clock(st) : "—"}{en !== null ? ` – ${_clock(en)}` : ""}</td>
            <td style={{ ...cell, textAlign: "center", width: 40 }}>{sn}.</td>
            <td style={{ ...cell, fontWeight: 600 }}>{s.subject}{s.paper_label ? ` — ${s.paper_label}` : ""}</td>
            <td style={cell}>{_dur(dur)}</td>
            <td style={cell}>{s.venue || "—"}</td>
          </tr>
        );
      }
    });
  });

  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th style={{ ...head, textAlign: "center" }}>#</th>
            <th style={head}>Day / Date</th>
            <th style={head}>Time</th>
            <th style={{ ...head, textAlign: "center" }}>S/N</th>
            <th style={head}>Subject</th>
            <th style={head}>Duration</th>
            <th style={head}>Venue</th>
          </tr>
        </thead>
        <tbody>{body}</tbody>
      </table>
    </div>
  );
}

/* ── List view (§5) — day-grouped table, screen version ── */
function TimetableListView({ byDay, unscheduled }) {
  const C = useC();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {byDay.length > 0 && <ExamTimetableTable byDay={byDay} />}

      {unscheduled.length > 0 && (
        <div style={{ border: `1px solid ${C.border}`, borderRadius: 12, overflow: "hidden" }}>
          <div style={{ padding: "10px 14px", background: C.bgAlt, borderBottom: `1px solid ${C.border}` }}>
            <span style={{ fontWeight: 600, fontSize: 13.5, color: C.textMuted }}>Not yet scheduled</span>
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
            <thead><tr><Th>Subject</Th><Th>Venue</Th><Th>Status</Th></tr></thead>
            <tbody>
              {unscheduled.map((s) => (
                <tr key={s.id}>
                  <Td style={{ fontWeight: 600, color: C.textPri }}>{s.subject}{s.paper_label ? ` — ${s.paper_label}` : ""}</Td>
                  <Td>{s.venue || "—"}</Td>
                  <Td><LifecycleBadge status={s.status} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ── Calendar view (§5) — month grid, built with plain Date math
   (no calendar library in this project) ── */
function TimetableCalendarView({ byDay, sorted }) {
  const C = useC();
  const dayMap = useMemo(() => new Map(byDay), [byDay]);

  // Start on the month of the first scheduled subject, so an admin
  // opening this tab doesn't land on an empty "today" page by default.
  const firstScheduled = sorted.find((s) => s.exam_date || s.start_time);
  const initialMonth = firstScheduled
    ? new Date(new Date(firstScheduled.exam_date || firstScheduled.start_time).getFullYear(), new Date(firstScheduled.exam_date || firstScheduled.start_time).getMonth(), 1)
    : new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  const [month, setMonth] = useState(initialMonth);
  const [selectedKey, setSelectedKey] = useState(null);

  const cells = useMemo(() => {
    const year = month.getFullYear();
    const m = month.getMonth();
    const firstOfMonth = new Date(year, m, 1);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(year, m + 1, 0).getDate();
    const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;
    const todayKey = dateKeyOf(new Date());
    const out = [];
    for (let i = 0; i < totalCells; i++) {
      const dayNum = i - startWeekday + 1;
      const date = new Date(year, m, dayNum);
      const key = dateKeyOf(date);
      out.push({
        key, date,
        inMonth: dayNum >= 1 && dayNum <= daysInMonth,
        isToday: key === todayKey,
        sessions: dayMap.get(key) || [],
      });
    }
    return out;
  }, [month, dayMap]);

  const monthLabel = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const selectedSessions = selectedKey ? (dayMap.get(selectedKey) || []) : [];
  const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14, marginBottom: 14 }}>
        <button className="dash-icon-btn" style={{ ...pageSx.iconBtn }} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} title="Previous month">
          <ChevronLeft size={16} />
        </button>
        <span style={{ fontWeight: 600, fontSize: 15, color: C.textPri, minWidth: 160, textAlign: "center" }}>{monthLabel}</span>
        <button className="dash-icon-btn" style={{ ...pageSx.iconBtn }} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} title="Next month">
          <ChevronRight size={16} />
        </button>
      </div>

      <div style={{ border: `1px solid ${C.border}`, borderRadius: 12, overflow: "hidden" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", background: C.bgAlt, borderBottom: `1px solid ${C.border}` }}>
          {WEEKDAYS.map((d) => (
            <div key={d} style={{ padding: "9px 6px", textAlign: "center", fontSize: 11, fontWeight: 600, color: C.textMuted, textTransform: "uppercase", letterSpacing: "0.05em" }}>{d}</div>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)" }}>
          {cells.map((c, i) => {
            const visible = c.sessions.slice(0, 3);
            const extra = c.sessions.length - visible.length;
            return (
              <button
                key={i}
                onClick={() => c.sessions.length > 0 && setSelectedKey(c.key)}
                style={{
                  textAlign: "left", minHeight: 84, padding: "7px 6px", border: "none",
                  borderRight: (i + 1) % 7 !== 0 ? `1px solid ${C.border}` : "none",
                  borderBottom: `1px solid ${C.border}`,
                  background: selectedKey === c.key ? C.bgAlt : C.card,
                  opacity: c.inMonth ? 1 : 0.4,
                  cursor: c.sessions.length > 0 ? "pointer" : "default",
                  display: "flex", flexDirection: "column", gap: 4,
                }}
              >
                <span style={{
                  fontSize: 12, fontWeight: c.isToday ? 800 : 600, color: c.isToday ? C.white : C.textSec,
                  background: c.isToday ? C.accent : "transparent",
                  width: 20, height: 20, borderRadius: 999, display: "flex", alignItems: "center", justifyContent: "center",
                }}>{c.date.getDate()}</span>
                {visible.map((s) => (
                  <span key={s.id} style={{
                    fontSize: 10.5, fontWeight: 600, color: C.accent, background: "var(--primary-tint)",
                    borderRadius: 5, padding: "2px 5px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                  }}>
                    {fmtTime(s.start_time)} {s.subject}{s.paper_label ? ` — ${s.paper_label}` : ""}
                  </span>
                ))}
                {extra > 0 && <span style={{ fontSize: 10, color: C.textMuted }}>+{extra} more</span>}
              </button>
            );
          })}
        </div>
      </div>

      {selectedKey && selectedSessions.length > 0 && (
        <div style={{ marginTop: 16, border: `1px solid ${C.border}`, borderRadius: 12, overflow: "hidden" }}>
          <div style={{ padding: "10px 14px", background: C.bgAlt, borderBottom: `1px solid ${C.border}`, display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontWeight: 600, fontSize: 13.5, color: C.textPri }}>{fmtDate(selectedKey)}</span>
            <span style={{ fontSize: 12, color: C.textMuted }}>{fmtDayName(selectedKey)}</span>
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
            <thead><tr><Th>Time (EAT)</Th><Th>Subject</Th><Th>Duration</Th><Th>Venue</Th><Th>Status</Th></tr></thead>
            <tbody>
              {selectedSessions.map((s) => (
                <tr key={s.id}>
                  <Td>{fmtTime(s.start_time)}–{fmtTime(s.end_time)}</Td>
                  <Td style={{ fontWeight: 600, color: C.textPri }}>{s.subject}{s.paper_label ? ` — ${s.paper_label}` : ""}</Td>
                  <Td>{s.duration_minutes ? `${s.duration_minutes} min` : "—"}</Td>
                  <Td>{s.venue || "—"}</Td>
                  <Td><LifecycleBadge status={s.status} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ── Printable sheet (§32) — official-document layout: institution
   logo/name, examination name, academic year, report title, generated
   date, landscape A4, paginates naturally since it's a plain table
   (no fixed-height page-break tricks needed for a timetable's row
   count). Rendered off-screen at all times; shown only by the
   .mx-print-only CSS rule in shared.jsx while printing. ── */
function TimetablePrintSheet({ examination, byDay, unscheduled }) {
  const { settings } = useSchoolSettings();
  const generated = new Date().toLocaleString(undefined, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="mx-print-only">
      <style>{`
        @page { size: A4 landscape; margin: 14mm; }
        .mx-print-only, .mx-print-only * { color: #0B0F19 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .mx-print-only table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
        .mx-print-only th, .mx-print-only td { border: 1px solid #C7CCD6; padding: 6px 9px; text-align: left; }
        .mx-print-only th { background: #F1F3F6; font-weight: 600; text-transform: uppercase; font-size: 9.5px; letter-spacing: 0.04em; }
        .mx-print-only h3 { font-size: 12px; margin: 16px 0 6px; }
      `}</style>

      <div style={{ display: "flex", alignItems: "center", gap: 14, borderBottom: "2px solid #0B0F19", paddingBottom: 10, marginBottom: 14 }}>
        {settings?.logoUrl && <img src={settings.logoUrl} alt="" style={{ width: 52, height: 52, objectFit: "contain" }} />}
        <div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>{settings?.schoolName || "Institution"}</div>
          {(settings?.address || settings?.phone || settings?.email) && (
            <div style={{ fontSize: 10.5, color: "#384152" }}>
              {[settings?.address, settings?.phone, settings?.email].filter(Boolean).join(" · ")}
            </div>
          )}
        </div>
        <div style={{ marginLeft: "auto", textAlign: "right" }}>
          <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.06em", color: "#64748B" }}>Examination Timetable</div>
          <div style={{ fontSize: 10, color: "#64748B" }}>Generated {generated}</div>
        </div>
        {settings?.governmentLogoUrl && <img src={resolveFileUrl(settings.governmentLogoUrl)} alt="" style={{ width: 52, height: 52, objectFit: "contain" }} />}
      </div>

      <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 2 }}>{examination?.name}</div>
      <div style={{ fontSize: 11, color: "#384152", marginBottom: 4 }}>
        {[examination?.academic_year, examination?.programme, examination?.department, examination?.term].filter(Boolean).join(" · ") || "—"}
        {"  ·  "}{fmtDate(examination?.start_date)} — {fmtDate(examination?.end_date)}
      </div>

      {byDay.length > 0 && <ExamTimetableTable byDay={byDay} print />}

      {unscheduled.length > 0 && (
        <div>
          <h3>Not yet scheduled</h3>
          <table>
            <thead><tr><th>Subject</th><th>Venue</th></tr></thead>
            <tbody>
              {unscheduled.map((s) => (
                <tr key={s.id}><td>{s.subject}{s.paper_label ? ` — ${s.paper_label}` : ""}</td><td>{s.venue || "—"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   CANDIDATES TAB (§18/§26)
   Per-candidate registration + completion status for this Main
   Examination. Reuses the exact same student-analytics endpoint the
   Analytics → Students sub-view calls (§51 — one source of truth), just
   surfaced under its own tab with its own framing. This schema has no
   attendance-register table, so "attendance" is represented honestly by
   completion status (Completed / Incomplete per subject) rather than a
   fabricated present/absent register (§50).
═══════════════════════════════════════════════════════════ */
function CandidatesTab({ id, showToast }) {
  const C = useC();
  const [students, setStudents] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [drillId, setDrillId] = useState(null);
  const [drillLabel, setDrillLabel] = useState("");
  const [drillData, setDrillData] = useState(null);
  const [drillLoading, setDrillLoading] = useState(false);

  const load = useCallback(async (q) => {
    try {
      setLoading(true);
      const res = await API.get(`/main-exams/${id}/analytics/students`, { params: q ? { search: q } : {} });
      setStudents(res.data.students || []);
    } catch (err) {
      console.error(err);
      showToast?.("Failed to load candidates", "error");
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => { load(""); }, [load]);

  const openCandidate = async (studentId, name) => {
    setDrillId(studentId);
    setDrillLabel(name);
    setDrillData(null);
    setDrillLoading(true);
    try {
      const res = await API.get(`/main-exams/${id}/analytics/students/${studentId}`);
      setDrillData(res.data);
    } catch (err) {
      console.error(err);
      showToast?.("Failed to load candidate profile", "error");
    } finally {
      setDrillLoading(false);
    }
  };

  if (drillId) {
    return (
      <StudentProfileView
        loading={drillLoading}
        data={drillData}
        onBack={() => { setDrillId(null); setDrillData(null); }}
      />
    );
  }

  const totals = students ? {
    registered: students.length,
    fullyComplete: students.filter((s) => s.subjects_registered > 0 && s.subjects_incomplete === 0).length,
    withIncomplete: students.filter((s) => s.subjects_incomplete > 0).length,
  } : null;

  return (
    <div>
      <SectionHeader title="Candidates" />
      {totals && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 14, marginBottom: 18 }}>
          <SmallStat label="Registered Candidates" value={totals.registered} icon={<Users size={16} />} />
          <SmallStat label="Fully Completed" value={totals.fullyComplete} icon={<CheckCircle2 size={16} />} tone="success" />
          <SmallStat label="With Incomplete Subjects" value={totals.withIncomplete} icon={<Clock size={16} />} tone="warning" />
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && load(search)}
          placeholder="Search by name or admission number…"
          style={{ flex: 1, maxWidth: 340, padding: "9px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.bgAlt, color: C.textPri, fontSize: 13.5, outline: "none" }}
        />
        <ActionButton icon={<Search size={14} />} onClick={() => load(search)}>Search</ActionButton>
      </div>

      {loading && !students ? (
        <div className="dash-skeleton" style={{ height: 240, borderRadius: 12 }} />
      ) : !students || students.length === 0 ? (
        <EmptyState icon={<Users size={22} />} text="No registered candidates found for this examination yet. A student is counted here once at least one published subject session applies to their class or year." />
      ) : (
        <div style={{ overflowX: "auto", border: `1px solid ${C.border}`, borderRadius: 10 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>
              <Th>Candidate</Th><Th>Admission No.</Th><Th>Subjects Registered</Th>
              <Th>Completed</Th><Th>Incomplete</Th><Th>Total</Th><Th>Overall Average</Th><Th></Th>
            </tr></thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.student_id} style={{ cursor: "pointer" }} onClick={() => openCandidate(s.student_id, s.name)}>
                  <Td style={{ fontWeight: 600, color: C.textPri }}>{s.name}</Td>
                  <Td>{s.admission_no || "—"}</Td>
                  <Td>{s.subjects_registered}</Td>
                  <Td>{s.subjects_completed}</Td>
                  <Td>
                    {s.subjects_incomplete > 0
                      ? <Chip text={`${s.subjects_incomplete} incomplete`} tone="warning" />
                      : <Chip text="Complete" tone="success" />}
                  </Td>
                  <Td style={{ whiteSpace: "nowrap" }}>{s.total_possible > 0 ? `${s.total_obtained}/${s.total_possible}` : "—"}</Td>
                  <Td>{s.overall_average != null ? `${s.overall_average}%` : "Not enough data"}</Td>
                  <Td><MiniBtn icon={<ChevronRight size={13} />} onClick={() => openCandidate(s.student_id, s.name)} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   RESULTS TAB (§18)
   A consolidated per-student, per-subject marks view. There's no
   single "all candidates in this exam" results table on the backend —
   results are naturally class-shaped (a student's marks only make
   sense against the subjects their class actually sat) — so this
   drives the existing class-results report (§30.4, already backing
   the Reports tab and the Analytics Classes drill-down) with a class
   picker up front. Grade columns stay "—": no grading-scale table
   exists in this schema (§16/§50), never fabricated here.
═══════════════════════════════════════════════════════════ */
function ResultsTab({ id, classes, showToast }) {
  const C = useC();
  const [classId, setClassId] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");

  const load = useCallback(async (cid) => {
    if (!cid) { setData(null); return; }
    try {
      setLoading(true);
      const res = await API.get(`/main-exams/${id}/reports/classes/${cid}/results`);
      setData(res.data);
    } catch (err) {
      console.error(err);
      showToast?.(err?.response?.data?.message || "Failed to load class results", "error");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => { if (classId) load(classId); }, [classId, load]);

  const filteredRows = useMemoFilterRows(data?.rows, studentSearch);

  return (
    <div>
      <SectionHeader title="Results" />
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 18 }}>
        <FieldLabel>Class</FieldLabel>
        <div style={{ minWidth: 220 }}>
          <ModalSelect
            value={classId}
            onChange={setClassId}
            placeholder="Select a class…"
            options={(classes || []).map((c) => ({ value: String(c.id), label: c.name }))}
          />
        </div>
        {classId && (
          <input
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
            placeholder="Filter by name or admission no…"
            style={{ padding: "9px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.bgAlt, color: C.textPri, fontSize: 13.5, outline: "none", minWidth: 220 }}
          />
        )}
      </div>

      {!classId ? (
        <EmptyState icon={<ListChecks size={22} />} text="Pick a class above to see each student's marks across every subject they sat in this examination." />
      ) : loading ? (
        <div className="dash-skeleton" style={{ height: 260, borderRadius: 12 }} />
      ) : !data ? (
        <EmptyState icon={<ListChecks size={22} />} text="Could not load results for that class." />
      ) : data.subjects.length === 0 ? (
        <EmptyState icon={<BookOpenCheck size={22} />} text="No subjects in this examination apply to this class yet." />
      ) : (
        <div style={{ overflowX: "auto", border: `1px solid ${C.border}`, borderRadius: 10 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>
              <Th>Student</Th><Th>Admission No.</Th>
              {data.subjects.map((s) => <Th key={s.session_id}>{s.subject}</Th>)}
              <Th>Total</Th><Th>Average</Th>
            </tr></thead>
            <tbody>
              {filteredRows.map((r) => (
                <tr key={r.student_id}>
                  <Td style={{ fontWeight: 600, color: C.textPri }}>{r.name}</Td>
                  <Td>{r.admission_no || "—"}</Td>
                  {r.subjects.map((sm, i) => (
                    <Td key={i}>{sm.percentage != null ? `${sm.percentage}%` : "—"}</Td>
                  ))}
                  <Td>{r.total_marks_obtained != null ? `${r.total_marks_obtained}/${r.total_marks_possible}` : "—"}</Td>
                  <Td>{r.average_percentage != null ? `${r.average_percentage}%` : "Not enough data"}</Td>
                </tr>
              ))}
              {filteredRows.length === 0 && (
                <tr><Td style={{ textAlign: "center", padding: 20 }}>No students match that search.</Td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function round1(n) { return n == null ? null : Math.round((Number(n) + Number.EPSILON) * 100) / 100; } // 2dp

function useMemoFilterRows(rows, search) {
  return useMemo(() => {
    const list = rows || [];
    if (!search.trim()) return list;
    const q = search.trim().toLowerCase();
    return list.filter((r) => r.name?.toLowerCase().includes(q) || String(r.admission_no || "").toLowerCase().includes(q));
  }, [rows, search]);
}

/* ═══════════════════════════════════════════════════════════
   REPORTS TAB (§29-§33, Phase 11-13)
   A picker over the 10 report types from §30. The backend is 100%
   ready (every /reports/... route below is already mounted in
   routes/mainExams.js) — this is purely the frontend wiring that was
   missing. "View" renders the JSON as an on-screen table; "Excel" /
   "PDF" GET the matching export route as a blob and trigger a browser
   download, reading the real filename off the Content-Disposition
   header (works cross-origin now that server.js exposes that header).
   4 of the 10 report types need a selector first (subject/class/
   candidate) — the picker only appears for the report types that need
   it, and View/Excel/PDF stay disabled until it's filled in.
═══════════════════════════════════════════════════════════ */
const ANALYSIS_KEYS = new Set(["analysis", "class-analysis", "subject-top", "needs-support", "score-distribution", "individual-analysis"]);
const REPORT_TYPES = [
  // update 26: the analysis reports (the same figures as the Analytics tab, which also offers one class and a comparison)
  { key: "analysis", label: "Examination Analysis (board report)", needs: null, path: (id) => `/main-exams/${id}/reports/analysis` },
  { key: "class-analysis", label: "Class Analysis", needs: null, path: (id) => `/main-exams/${id}/reports/class-analysis` },
  { key: "subject-top", label: "Top Candidates per Subject", needs: null, path: (id) => `/main-exams/${id}/reports/subject-top` },
  { key: "needs-support", label: "Candidates Needing Support", needs: null, path: (id) => `/main-exams/${id}/reports/needs-support` },
  { key: "score-distribution", label: "Score Distribution", needs: null, path: (id) => `/main-exams/${id}/reports/score-distribution` },
  { key: "individual-analysis", label: "Individual Candidate Analysis", needs: null, path: (id) => `/main-exams/${id}/reports/individual-analysis` },
  { key: "summary", label: "Main Examination Summary", needs: null, path: (id) => `/main-exams/${id}/reports/summary` },
  { key: "subject-analysis", label: "Subject Analysis (Subjects Ranked)", needs: null, path: (id) => `/main-exams/${id}/reports/subject-analysis` },
  { key: "class-ranking", label: "Class Performance Ranking", needs: null, path: (id) => `/main-exams/${id}/reports/class-ranking` },
  { key: "overall-performance", label: "Overall Performance (Candidate Ranking)", needs: null, path: (id) => `/main-exams/${id}/reports/overall-performance` },
  { key: "timetable", label: "Examination Timetable", needs: null, path: (id) => `/main-exams/${id}/reports/timetable` },
  { key: "grade-distribution", label: "Grade Distribution", needs: null, path: (id) => `/main-exams/${id}/reports/grade-distribution` },
  { key: "marking-progress", label: "Marking Progress", needs: null, path: (id) => `/main-exams/${id}/reports/marking-progress` },
  { key: "missing-marks", label: "Absentees and Missing Marks", needs: null, path: (id) => `/main-exams/${id}/reports/missing-marks` },
  { key: "class-gender-analysis", label: "Class and Gender Analysis", needs: null, path: (id) => `/main-exams/${id}/reports/class-gender-analysis` },
  { key: "subject-results", label: "Subject Results", needs: "subject", path: (id, sel) => `/main-exams/${id}/reports/subjects/${sel}/results` },
  { key: "question-analysis", label: "Question Analysis", needs: "subject", path: (id, sel) => `/main-exams/${id}/reports/subjects/${sel}/question-analysis` },
  { key: "class-results", label: "Class Results", needs: "class", path: (id, sel) => `/main-exams/${id}/reports/classes/${sel}/results` },
  { key: "student-result", label: "Candidate Result", needs: "student", path: (id, sel) => `/main-exams/${id}/reports/students/${sel}/result` },
  { key: "candidate-schedule", label: "Candidate Examination Schedule", needs: "student", path: (id, sel) => `/main-exams/${id}/reports/students/${sel}/schedule` },
];

function downloadBlob(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

// Reports that read online scripts. A paper-and-pen paper is marked by hand and its marks typed in,
// so it has no marking progress and no question breakdown.
const ONLINE_ONLY_REPORTS = new Set(["marking-progress", "question-analysis"]);

function ReportsTab({ id, subjects, classes, examination, showToast }) {
  const C = useC();
  const paperExam = examination?.delivery_mode === "paper";
  const onlineSubjects = (subjects || []).filter((s) => s.e_assessment_id && s.assessment_delivery !== "paper");
  const reportTypes = paperExam && !onlineSubjects.length ? REPORT_TYPES.filter((r) => !ONLINE_ONLY_REPORTS.has(r.key)) : REPORT_TYPES;
  const [reportKey, setReportKey] = useState(REPORT_TYPES[0].key);
  const [subjectSel, setSubjectSel] = useState("");
  const [classSel, setClassSel] = useState("");
  const [studentSel, setStudentSel] = useState("");
  const [studentQuery, setStudentQuery] = useState("");
  const [studentOptions, setStudentOptions] = useState([]);
  const [studentSearching, setStudentSearching] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(null); // "excel" | "pdf" | null

  const report = reportTypes.find((r) => r.key === reportKey);
  const selValue = report?.needs === "subject" ? subjectSel : report?.needs === "class" ? classSel : report?.needs === "student" ? studentSel : null;
  const ready = !report?.needs || !!selValue;

  const changeReport = (key) => { setReportKey(key); setData(null); };

  const searchStudents = useCallback(async (q) => {
    try {
      setStudentSearching(true);
      const res = await API.get(`/main-exams/${id}/analytics/students`, { params: q ? { search: q } : {} });
      setStudentOptions(res.data.students || []);
    } catch (err) {
      console.error(err);
    } finally {
      setStudentSearching(false);
    }
  }, [id]);

  useEffect(() => {
    if (report?.needs === "student" && studentOptions.length === 0 && !studentSearching) searchStudents("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report?.needs]);

  const view = async () => {
    if (!report || !ready) return;
    try {
      setLoading(true);
      const res = await API.get(report.path(id, selValue));
      setData(res.data);
    } catch (err) {
      console.error(err);
      showToast?.(err?.response?.data?.message || "Failed to load report", "error");
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  const download = async (format) => {
    if (!report || !ready) return;
    try {
      setDownloading(format);
      const res = await API.get(`${report.path(id, selValue)}/${format}`, { responseType: "blob" });
      const disposition = res.headers?.["content-disposition"] || "";
      const match = /filename="?([^"]+)"?/i.exec(disposition);
      const filename = match?.[1] || `${report.key}.${format === "excel" ? "xlsx" : "pdf"}`;
      downloadBlob(new Blob([res.data]), filename);
    } catch (err) {
      console.error(err);
      showToast?.("Failed to download report", "error");
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div>
      <SectionHeader title="Reports" />
      <SubjectCodesCard id={id} showToast={showToast} onSaved={() => setData(null)} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }} className="dash-two-col">
        <div>
          <FieldLabel>Report Type</FieldLabel>
          <ModalSelect value={reportKey} onChange={changeReport} placeholder="Select a report…" options={reportTypes.map((r) => ({ value: r.key, label: r.label }))} />
        </div>

        {report?.needs === "subject" && (
          <div>
            <FieldLabel>Subject</FieldLabel>
            <ModalSelect
              value={subjectSel}
              onChange={(v) => { setSubjectSel(v); setData(null); }}
              placeholder="Select a subject…"
              options={(report?.key === "question-analysis" && paperExam ? onlineSubjects : (subjects || [])).map((s) => ({
                value: String(s.id),
                label: s.class_name
                  ? `${s.subject} — ${s.class_name}`
                  : s.year_of_study
                  ? `${s.subject} — Year ${s.year_of_study}`
                  : s.subject,
              }))}
            />
          </div>
        )}

        {report?.needs === "class" && (
          <div>
            <FieldLabel>Class</FieldLabel>
            <ModalSelect
              value={classSel}
              onChange={(v) => { setClassSel(v); setData(null); }}
              placeholder="Select a class…"
              options={(classes || []).map((c) => ({ value: String(c.id), label: c.name }))}
            />
          </div>
        )}

        {report?.needs === "student" && (
          <div>
            <FieldLabel>Candidate</FieldLabel>
            <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
              <input
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && searchStudents(studentQuery)}
                placeholder="Search by name or admission no…"
                style={{ flex: 1, padding: "9px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.bgAlt, color: C.textPri, fontSize: 13.5, outline: "none" }}
              />
              <MiniBtn icon={<Search size={13} />} onClick={() => searchStudents(studentQuery)} />
            </div>
            <ModalSelect
              value={studentSel}
              onChange={(v) => { setStudentSel(v); setData(null); }}
              placeholder={studentSearching ? "Searching…" : "Select a candidate…"}
              options={studentOptions.map((s) => ({ value: String(s.student_id), label: `${s.name}${s.admission_no ? ` (${s.admission_no})` : ""}` }))}
            />
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 22, flexWrap: "wrap" }}>
        <ActionButton icon={<Eye size={14} />} onClick={view} disabled={!ready || loading} primary>
          {loading ? "Loading…" : "View"}
        </ActionButton>
        <ActionButton icon={<FileSpreadsheet size={14} />} onClick={() => download("excel")} disabled={!ready || !!downloading}>
          {downloading === "excel" ? "Downloading…" : "Excel"}
        </ActionButton>
        <ActionButton icon={<Download size={14} />} onClick={() => download("pdf")} disabled={!ready || !!downloading}>
          {downloading === "pdf" ? "Downloading…" : "PDF"}
        </ActionButton>
      </div>

      {!ready ? (
        <EmptyState icon={<FileText size={22} />} text="Pick the subject, class, or candidate above, then View, Excel, or PDF." />
      ) : loading ? (
        <div className="dash-skeleton" style={{ height: 260, borderRadius: 12 }} />
      ) : !data ? (
        <EmptyState icon={<FileText size={22} />} text="Click View to render this report on-screen, or download it directly as Excel/PDF." />
      ) : (
        <ReportView reportKey={reportKey} data={data} />
      )}
    </div>
  );
}

/* ── Subject codes & key editor ──
   The short code heading each subject column on the Nominal Roll /
   Overall Performance / Class Ranking reports, and the "Code = Subject"
   key printed under them (screen, Excel and PDF). Leave a box blank to
   fall back to the generated code / the subject name. Works at any time,
   even after the exam has run, so a printed code can be corrected.
   COMBINE: a subject can be combined into another one. The two then show as
   ONE subject (the main subject's code, one key line) on every report, and
   that one subject is what the Total and the Mean are built from. */
function SubjectCodesCard({ id, showToast, onSaved }) {
  const C = useC();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState(null); // [{ session_id, subject, generated_code, code, key, combine_with }]
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await API.get(`/main-exams/${id}/subject-codes`);
      setRows((res.data.subjects || []).map((s) => ({
        session_id: s.session_id, subject: s.subject, generated_code: s.generated_code,
        code: s.report_code || "", key: s.report_key || "",
        combine_with: s.combine_with || null,
      })));
      setDirty(false);
    } catch (err) {
      console.error(err);
      showToast?.(err?.response?.data?.message || "Failed to load subject codes", "error");
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => { if (open && rows === null) load(); }, [open, rows, load]);

  const setField = (sessionId, field, value) => {
    setRows((prev) => prev.map((r) => (r.session_id === sessionId ? { ...r, [field]: value } : r)));
    setDirty(true);
  };

  const dupes = useMemo(() => {
    const count = new Map();
    (rows || []).forEach((r) => { const c = r.code.trim().toUpperCase(); if (c) count.set(c, (count.get(c) || 0) + 1); });
    return new Set([...count].filter(([, n]) => n > 1).map(([c]) => c));
  }, [rows]);

  const save = async () => {
    if (dupes.size) { showToast?.("Each subject needs its own code — fix the highlighted duplicates.", "error"); return; }
    try {
      setSaving(true);
      await API.put(`/main-exams/${id}/subject-codes`, {
        items: rows.map((r) => ({ session_id: r.session_id, code: r.code, key: r.key, combine_with: r.combine_with || null })),
      });
      showToast?.("Subject codes and key saved", "success");
      await load();
      onSaved?.();
    } catch (err) {
      console.error(err);
      showToast?.(err?.response?.data?.message || "Failed to save subject codes", "error");
    } finally {
      setSaving(false);
    }
  };

  const inputSx = (bad) => ({
    width: "100%", padding: "8px 10px", borderRadius: 8, boxSizing: "border-box",
    border: `1px solid ${bad ? C.danger || "#e5484d" : C.border}`, background: C.bgAlt,
    color: C.textPri, fontSize: 13.5, outline: "none",
  });

  // Combine into: a subject can join one MAIN subject; a main subject cannot itself be merged
  // into another (no chains), so those choices are hidden / locked.
  const nameOf = (sid) => (rows || []).find((x) => x.session_id === sid)?.subject || "";
  const mergedInto = (sid) => (rows || []).filter((x) => x.combine_with === sid);
  const setCombine = (sessionId, target) => setField(sessionId, "combine_with", target ? Number(target) : null);

  return (
    <div style={{ border: `1px solid ${C.border}`, borderRadius: 12, background: C.card, marginBottom: 18 }}>
      <button
        onClick={() => setOpen((o) => !o)}
        style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", background: "none", border: "none", cursor: "pointer", color: C.textPri, textAlign: "left" }}
      >
        <Key size={16} />
        <span style={{ fontWeight: 600, fontSize: 14 }}>Subject codes &amp; key</span>
        <span style={{ fontSize: 12.5, color: C.textMuted, flex: 1 }}>Edit the code and wording shown on the report columns and key</span>
        <ChevronDown size={16} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
      </button>

      {open && (
        <div style={{ padding: "0 16px 16px" }}>
          {loading && rows === null ? (
            <div className="dash-skeleton" style={{ height: 120, borderRadius: 10 }} />
          ) : !rows || rows.length === 0 ? (
            <EmptyState icon={<FileText size={22} />} text="No subjects with an attached assessment yet — codes appear here once a paper is attached." />
          ) : (
            <>
              <div style={{ fontSize: 12.5, color: C.textSec, marginBottom: 10 }}>
                Leave a box empty to use the automatic code / the subject name. Changes apply to the on-screen reports, Excel and PDF.
              </div>
              <div style={{ fontSize: 12.5, color: C.textSec, marginBottom: 10 }}>
                <strong>Combine into</strong>: pick another subject to show the two as ONE subject on the reports. The combined subject uses the main subject's code and its mark
                (both papers added together, out of both totals; if one of the two is 0, the other one is used on its own) is the one counted in the Total and the Mean. Give the main subject a key such as "English + Literature", or leave it empty to use both names.
              </div>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 680 }}>
                  <thead><tr><Th>Subject</Th><Th>Combine into</Th><Th>Code</Th><Th>Key (what the code means)</Th></tr></thead>
                  <tbody>
                    {rows.map((r) => {
                      const bad = dupes.has(r.code.trim().toUpperCase());
                      return (
                        <tr key={r.session_id}>
                          <Td style={{ fontWeight: 600, color: C.textPri }}>
                            {r.subject}
                            {mergedInto(r.session_id).length > 0 && (
                              <div style={{ fontWeight: 500, fontSize: 12, color: C.textSec, marginTop: 2 }}>
                                Main subject — combined with {mergedInto(r.session_id).map((x) => x.subject).join(", ")}
                              </div>
                            )}
                          </Td>
                          <Td style={{ width: 190 }}>
                            <select
                              value={r.combine_with || ""}
                              onChange={(e) => setCombine(r.session_id, e.target.value)}
                              disabled={mergedInto(r.session_id).length > 0}
                              title={mergedInto(r.session_id).length > 0 ? "Other subjects are combined into this one, so it cannot be combined into another" : undefined}
                              style={inputSx(false)} aria-label={`Combine ${r.subject} into`}
                            >
                              <option value="">— not combined —</option>
                              {rows
                                .filter((o) => o.session_id !== r.session_id && !o.combine_with)
                                .map((o) => <option key={o.session_id} value={o.session_id}>{o.subject}</option>)}
                            </select>
                            {r.combine_with && (
                              <div style={{ fontSize: 11.5, color: C.textSec, marginTop: 3 }}>
                                Shown as one subject with {nameOf(r.combine_with)} — its own code and key are not printed.
                              </div>
                            )}
                          </Td>
                          <Td style={{ width: 150 }}>
                            <input value={r.code} maxLength={20} placeholder={r.generated_code}
                              onChange={(e) => setField(r.session_id, "code", e.target.value.toUpperCase())}
                              style={inputSx(bad)} aria-label={`Code for ${r.subject}`} />
                          </Td>
                          <Td>
                            <input value={r.key} maxLength={150} placeholder={mergedInto(r.session_id).length ? [r.subject, ...mergedInto(r.session_id).map((x) => x.subject)].join(" + ") : r.subject}
                              onChange={(e) => setField(r.session_id, "key", e.target.value)}
                              style={inputSx(false)} aria-label={`Key for ${r.subject}`} />
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {dupes.size > 0 && (
                <div style={{ marginTop: 8, fontSize: 12.5, color: C.danger || "#e5484d" }}>
                  Duplicate code: {[...dupes].join(", ")} — each subject must have a unique code.
                </div>
              )}
              <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                <ActionButton primary onClick={save} disabled={saving || !dirty || dupes.size > 0}>
                  {saving ? "Saving…" : "Save codes & key"}
                </ActionButton>
                <ActionButton icon={<Undo2 size={14} />} onClick={() => { setRows((p) => p.map((r) => ({ ...r, code: "", key: "" }))); setDirty(true); }} disabled={saving}>
                  Reset all to automatic
                </ActionButton>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Small shared building blocks for report rendering ── */
function ReportHeadline({ items }) {
  const C = useC();
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, marginBottom: 18 }}>
      {items.filter(([, v]) => v !== undefined).map(([label, value]) => (
        <DetailRow key={label} label={label} value={value} />
      ))}
    </div>
  );
}

function NoteBanner({ text }) {
  const C = useC();
  return (
    <div style={{ background: C.bgAlt, border: `1px solid ${C.border}`, borderRadius: 8, padding: "10px 14px", fontSize: 12.5, color: C.textMuted, marginBottom: 16 }}>
      {text}
    </div>
  );
}

function RowsTable({ rows, columns, emptyText }) {
  if (!rows || rows.length === 0) return <EmptyState icon={<FileText size={22} />} text={emptyText || "No data for this report yet."} />;
  return (
    <div style={{ overflowX: "auto", border: "1px solid var(--dash-border, transparent)", borderRadius: 10 }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr>{columns.map((c) => <Th key={c.key}>{c.label}</Th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id ?? r.session_id ?? r.student_id ?? r.question_id ?? i}>
              {columns.map((c) => (
                <Td key={c.key} style={c.strong ? { fontWeight: 600 } : undefined}>
                  {c.fmt ? c.fmt(r[c.key], r) : (r[c.key] ?? "—")}
                </Td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* Preview of an analysis report: the findings, the headline figures and the key list. The
   Analytics tab has every chart; the PDF and Excel carry the full report. */
function AnalysisReportView({ reportKey, data }) {
  const C = useC();
  const s = data.summary || {};
  const pct = (v) => (v != null ? `${v}%` : "—");
  const byId = new Map((data.candidates || []).map((c) => [c.student_id, c]));
  return (
    <div>
      <NoteBanner text="A preview of the report. The Analytics tab shows every chart and lets you choose one class or compare with an earlier examination; the PDF and Excel carry the full report." />
      <ReportHeadline items={[
        ["Candidates", `${s.scored ?? 0} of ${s.registered ?? 0}`], ["Mean", s.mean_grade ? `${pct(s.mean)} (${s.mean_grade})` : pct(s.mean)],
        ["Median", pct(s.median)], ["Pass rate", pct(s.pass_rate)], ["Highest", pct(s.highest)], ["Lowest", pct(s.lowest)],
        ["Need support", s.needs_support ?? 0], ["Papers sat", pct(s.completion)],
      ]} />
      {(data.findings || []).length > 0 && (
        <ol style={{ margin: "0 0 18px", paddingLeft: 20, color: C.textPri, fontSize: 13.5, lineHeight: 1.6 }}>
          {data.findings.map((f, i) => <li key={i}>{f}</li>)}
        </ol>
      )}
      {(reportKey === "analysis" || reportKey === "score-distribution") && (
        <RowsTable rows={data.bands} columns={[{ key: "band", label: "Band", strong: true }, { key: "count", label: "Candidates" }, { key: "pct", label: "%", fmt: pct }, { key: "at_least_pct", label: "At or above", fmt: pct }]} />
      )}
      {reportKey === "class-analysis" && (
        <RowsTable rows={data.classes} columns={[{ key: "rank", label: "Rank" }, { key: "class", label: "Class", strong: true }, { key: "candidates", label: "Candidates" }, { key: "mean", label: "Mean", fmt: pct }, { key: "pass_rate", label: "Pass rate", fmt: pct }, { key: "best_subject", label: "Best subject" }, { key: "weakest_subject", label: "Weakest subject" }, { key: "needs_support", label: "Need support" }]} />
      )}
      {reportKey === "subject-top" && (
        <RowsTable rows={(data.subjects || []).map((x) => ({ ...x, top_txt: (x.top || []).slice(0, 5).map((t) => `${t.name} ${t.percentage}%`).join(" · ") }))}
          columns={[{ key: "code", label: "Code" }, { key: "subject", label: "Subject", strong: true }, { key: "mean", label: "Mean", fmt: pct }, { key: "top_txt", label: "Top five" }]} />
      )}
      {(reportKey === "needs-support" || reportKey === "individual-analysis") && (
        <RowsTable rows={(reportKey === "needs-support" ? (data.support || []).map((sid) => byId.get(sid)) : data.candidates || []).filter(Boolean)}
          emptyText={reportKey === "needs-support" ? "Nobody meets the support rule." : undefined}
          columns={[{ key: "name", label: "Name", strong: true }, { key: "admission_no", label: "Adm No" }, { key: "class", label: "Class" }, { key: "average", label: "Average", fmt: pct }, { key: "result", label: "Result" }, ...(reportKey === "needs-support" ? [{ key: "support_reason", label: "Why" }] : [{ key: "best", label: "Best subject", fmt: (v) => (v ? `${v.subject} ${v.percentage}%` : "—") }, { key: "weakest", label: "Weakest subject", fmt: (v) => (v ? `${v.subject} ${v.percentage}%` : "—") }])]} />
      )}
    </div>
  );
}

function ReportView({ reportKey, data }) {
  if (ANALYSIS_KEYS.has(reportKey)) return <AnalysisReportView reportKey={reportKey} data={data} />;
  switch (reportKey) {
    case "summary": return <SummaryReportView data={data} />;
    case "subject-analysis": return <SubjectAnalysisReportView data={data} />;
    case "class-ranking": return <ClassRankingReportView data={data} />;
    case "overall-performance": return <OverallPerformanceReportView data={data} />;
    case "timetable": return <TimetableReportView data={data} />;
    case "grade-distribution": return <GradeDistributionReportView data={data} />;
    case "marking-progress":
      return (
        <>
        {data.note && <NoteBanner text={data.note} />}
        <RowsTable
          rows={data.rows}
          emptyText={data.paper_papers ? "No papers in this examination are marked online." : "No subjects with attached assessments yet."}
          columns={[
            { key: "subject", label: "Subject", strong: true },
            { key: "total_submissions", label: "Submissions" },
            { key: "marked", label: "Marked" },
            { key: "unmarked", label: "Unmarked" },
            { key: "progress_pct", label: "Progress", fmt: (v) => (v != null ? `${v}%` : "—") },
          ]}
        />
        </>
      );
    case "subject-results":
      return (
        <div>
          {data.subject && <ReportHeadline items={[["Subject", data.subject.subject], ["Total Marks", data.subject.total_marks ?? "—"]]} />}
          {data.note && <NoteBanner text={data.note} />}
          <RowsTable
            rows={data.rows}
            emptyText="No candidates found for this subject."
            columns={[
              { key: "position", label: "Pos" },
              { key: "name", label: "Candidate", strong: true },
              { key: "admission_no", label: "Admission No." },
              { key: "class", label: "Class" },
              { key: "marks", label: "Marks", fmt: (v, r) => (v != null ? `${v}/${r.total_marks ?? "—"}` : "—") },
              { key: "percentage", label: "Percentage", fmt: (v) => (v != null ? `${v}%` : "—") },
              { key: "grade", label: "Grade" },
              { key: "remark", label: "Remark" },
              { key: "status", label: "Status" },
            ]}
          />
        </div>
      );
    case "question-analysis":
      return (
        <div>
          {data.subject && <ReportHeadline items={[["Subject", data.subject.subject]]} />}
          {data.discrimination_note && <NoteBanner text={data.discrimination_note} />}
          <RowsTable
            rows={data.rows}
            emptyText="No questions found for this subject."
            columns={[
              { key: "question_no", label: "No." },
              { key: "question_text", label: "Question" },
              { key: "question_type", label: "Type" },
              { key: "marks", label: "Marks" },
              { key: "attempts", label: "Attempts" },
              { key: "correct", label: "Correct %", fmt: (v) => (v != null ? `${v}%` : "—") },
              { key: "incorrect", label: "Incorrect %", fmt: (v) => (v != null ? `${v}%` : "—") },
              { key: "unanswered", label: "Unanswered %", fmt: (v) => (v != null ? `${v}%` : "—") },
              { key: "difficulty", label: "Difficulty" },
              { key: "avg_marks", label: "Avg mark" },
              { key: "discrimination", label: "Discrimination", fmt: (v, r) => (v != null ? `${Number(v).toFixed(2)}${r.discrimination_label ? ` · ${r.discrimination_label}` : ""}` : r.discrimination_label || "—") },
            ]}
          />
        </div>
      );
    case "topic-analysis":
      return (
        <div>
          {data.subject && <ReportHeadline items={[["Subject", data.subject.subject]]} />}
          {data.note
            ? <NoteBanner text={data.note} />
            : <RowsTable rows={data.rows} columns={[{ key: "topic", label: "Topic" }, { key: "percentage", label: "Percentage" }]} />}
        </div>
      );
    case "missing-marks": return <MissingMarksReportView data={data} />;
    case "class-gender-analysis": return <ClassGenderReportView data={data} />;
    case "class-results": return <ClassResultsReportView data={data} />;
    case "student-result": return <StudentResultReportView data={data} />;
    case "candidate-schedule": return <CandidateScheduleReportView data={data} />;
    default: return <EmptyState icon={<FileText size={22} />} text="Unknown report type." />;
  }
}

function SummaryReportView({ data }) {
  const cs = data.candidate_stats || {};
  const pf = data.performance || {};
  return (
    <div>
      <ReportHeadline
        items={[
          ["Registered", cs.registered], ["Attempted", cs.attempted], ["Completed", cs.completed],
          ["Incomplete", cs.incomplete], ["Absent", cs.absent],
        ]}
      />
      <ReportHeadline
        items={[
          ["Mean", pf.mean != null ? `${pf.mean}%` : "—"], ["Median", pf.median != null ? `${pf.median}%` : "—"],
          ["Highest", pf.highest != null ? `${pf.highest}%` : "—"], ["Lowest", pf.lowest != null ? `${pf.lowest}%` : "—"],
          ["Std. Deviation", pf.std_dev ?? "—"],
          ["Pass Rate", pf.pass_rate != null ? `${pf.pass_rate}%` : (pf.pass_rate_note || "N/A")],
        ]}
      />
      {data.grade_distribution_note && <NoteBanner text={data.grade_distribution_note} />}
      {Array.isArray(data.grade_distribution) && (
        <RowsTable
          rows={data.grade_distribution}
          columns={[
            { key: "grade", label: "Overall result", strong: true },
            { key: "number", label: "Candidates" },
            { key: "percentage", label: "% of candidates", fmt: PCT },
          ]}
        />
      )}
      <RowsTable
        rows={data.subjects}
        emptyText="No subjects scheduled with an attached assessment yet."
        columns={[
          { key: "subject", label: "Subject", strong: true },
          { key: "registered", label: "Registered" },
          { key: "attempted", label: "Attempted" },
          { key: "completed", label: "Completed" },
          { key: "mean", label: "Mean %", fmt: (v) => (v != null ? `${v}%` : "—") },
          { key: "highest", label: "Highest %", fmt: (v) => (v != null ? `${v}%` : "—") },
          { key: "lowest", label: "Lowest %", fmt: (v) => (v != null ? `${v}%` : "—") },
        ]}
      />

      {/* Subject Analysis — every subject ranked by its mean, with the
          highest / lowest candidate and the other relevant stats. */}
      <SectionHeader title="Subject Analysis" />
      <SubjectAnalysisTable rows={data.subject_analysis} />

      {/* Gender Analysis — overall and per class, same per-candidate mean. */}
      <SectionHeader title="Gender Analysis" />
      <RowsTable
        rows={data.gender_performance}
        emptyText="No registered candidates found for this examination."
        columns={[
          { key: "class", label: "Class", strong: true },
          { key: "gender", label: "Gender" },
          { key: "registered", label: "Registered" },
          { key: "scored", label: "Scored" },
          { key: "mean", label: "Mean %", fmt: (v) => (v != null ? `${v}%` : "—") },
          { key: "result", label: "Result", strong: true, fmt: (v) => v || "—" },
          { key: "highest", label: "Highest %", fmt: (v) => (v != null ? `${v}%` : "—") },
          { key: "lowest", label: "Lowest %", fmt: (v) => (v != null ? `${v}%` : "—") },
          { key: "pass_rate", label: "Pass Rate", fmt: (v) => (v != null ? `${v}%` : "—") },
        ]}
      />

      {/* Class Performance — one row per class/stream, rolled up from the
          same per-candidate mean the Overall Performance ranking and the
          Nominal Roll below both use (§51). */}
      <SectionHeader title="Class Performance" />
      <RowsTable
        rows={data.class_performance}
        emptyText="No registered candidates found for this examination."
        columns={[
          { key: "class", label: "Class", strong: true },
          { key: "registered", label: "Registered" },
          { key: "scored", label: "Scored" },
          { key: "mean", label: "Mean %", fmt: (v) => (v != null ? `${v}%` : "—") },
          { key: "result", label: "Result", strong: true, fmt: (v) => v || "—" },
          { key: "highest", label: "Highest %", fmt: (v) => (v != null ? `${v}%` : "—") },
          { key: "lowest", label: "Lowest %", fmt: (v) => (v != null ? `${v}%` : "—") },
          { key: "pass_rate", label: "Pass Rate", fmt: (v) => (v != null ? `${v}%` : "—") },
        ]}
      />

      {/* Class Performance Ranking — every scored candidate ranked WITHIN
          their own class (class_position), one row per student rather
          than the aggregate roll-up above, with each candidate's marks
          per subject (§51 — same figures the Nominal Roll shows). */}
      <SectionHeader title="Class Performance Ranking" />
      <RankedCandidatesTable
        rows={data.class_ranking}
        subjects={data.nominal_roll?.subjects}
        positionKey="class_position"
        emptyText="No candidates have been scored yet."
      />

      {/* Overall Performance — every scored candidate ranked exam-wide
          (not just within their own class) by the mean, using the exact
          same average_percentage the Nominal Roll shows for that
          candidate (§51), plus their marks per subject. */}
      <SectionHeader title="Overall Performance" />
      <RankedCandidatesTable
        rows={data.overall_ranking}
        subjects={data.nominal_roll?.subjects}
        positionKey="overall_position"
        emptyText="No candidates have been scored yet."
      />

      <SectionHeader title="Nominal Roll" />
      <NominalRollTable data={data.nominal_roll} />
    </div>
  );
}

/* Subject Analysis table — subjects ranked best mean first. Used by the
   Summary and by the standalone Subject Analysis report. */
function SubjectAnalysisTable({ rows }) {
  const C = useC();
  const p = (v) => (v != null ? `${v}%` : "—");
  const list = rows || [];

  // Best mean first; subjects nobody has been scored in yet go last.
  const ranked = [...list].sort((a, b) => {
    if (a.mean == null && b.mean == null) return 0;
    if (a.mean == null) return 1;
    if (b.mean == null) return -1;
    return b.mean - a.mean;
  });
  const chartData = ranked
    .filter((r) => r.mean != null)
    .map((r) => ({ name: r.code ? `${r.code}` : r.subject, subject: r.subject, mean: r.mean, pass_rate: r.pass_rate ?? 0 }));

  const subTitle = { fontSize: 13, fontWeight: 600, color: C.textPri, margin: "4px 0 10px" };

  return (
    <div>
      {list.length > 0 && (
        <>
          {/* 1. Graphical representation — mean and pass rate per subject, best first. */}
          <div style={subTitle}>Graphical Representation</div>
          {chartData.length === 0 ? (
            <EmptyState icon={<BarChart3 size={22} />} text="No subject has been scored yet." />
          ) : (
            <div className="dash-card" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: "18px 18px 6px", marginBottom: 22, height: 300 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: C.textMuted }} interval={0} angle={-20} textAnchor="end" height={60} />
                  <YAxis tick={{ fontSize: 11, fill: C.textMuted }} domain={[0, 100]} />
                  <Tooltip
                    formatter={(v, name) => [`${v}%`, name]}
                    labelFormatter={(label, payload) => (payload && payload[0] ? payload[0].payload.subject : label)}
                    contentStyle={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="mean" name="Mean %" fill={C.accent} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="pass_rate" name="Pass Rate %" fill={C.textMuted} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* 2. Subjects listed by performance, highest mean first. */}
          <div style={subTitle}>Subjects Ranked by Performance (Highest First)</div>
          <div style={{ border: `1px solid ${C.border}`, borderRadius: 10, marginBottom: 22, overflow: "hidden" }}>
            {ranked.map((r, i) => (
              <div
                key={r.session_id ?? i}
                style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderTop: i ? `1px solid ${C.border}` : "none" }}
              >
                <div style={{ width: 28, fontWeight: 600, color: C.textSec }}>{i + 1}</div>
                <div style={{ flex: "0 0 32%", minWidth: 120, fontWeight: 600, color: C.textPri }}>
                  {r.subject}{r.code ? <span style={{ fontWeight: 500, color: C.textMuted }}> · {r.code}</span> : null}
                </div>
                <div style={{ flex: 1, height: 8, borderRadius: 999, background: C.border, overflow: "hidden", minWidth: 60 }}>
                  <div style={{ width: `${Math.max(0, Math.min(100, Number(r.mean) || 0))}%`, height: "100%", background: C.accent }} />
                </div>
                <div style={{ width: 56, textAlign: "right", fontWeight: 600, color: C.textPri }}>{p(r.mean)}</div>
                <div style={{ width: 104, textAlign: "right", fontWeight: 600, color: C.textSec, whiteSpace: "nowrap" }}>{r.result || "—"}</div>
              </div>
            ))}
          </div>

          {/* 3. The full analysis table. */}
          <div style={subTitle}>Detailed Subject Analysis</div>
        </>
      )}
      <RowsTable
      rows={(rows || []).map((r) => ({ ...r, rank: r.rank ?? "—" }))}
      emptyText="No subjects with an attached assessment yet."
      columns={[
        { key: "rank", label: "Rank", strong: true },
        { key: "code", label: "Code" },
        { key: "subject", label: "Subject", strong: true, fmt: (v) => <span style={{ whiteSpace: "nowrap" }}>{v}</span> },
        { key: "registered", label: "Registered" },
        { key: "sat", label: "Sat" },
        { key: "absent", label: "Absent" },
        { key: "mean", label: "Mean %", fmt: p },
        { key: "result", label: "Result", strong: true, fmt: (v) => v || "—" },
        { key: "median", label: "Median %", fmt: p },
        { key: "highest", label: "Highest %", fmt: p },
        { key: "highest_student", label: "Top Student", fmt: (v) => <span style={{ whiteSpace: "nowrap" }}>{v || "—"}</span> },
        { key: "lowest", label: "Lowest %", fmt: p },
        { key: "lowest_student", label: "Lowest Student", fmt: (v) => <span style={{ whiteSpace: "nowrap" }}>{v || "—"}</span> },
        { key: "std_dev", label: "Std Dev", fmt: (v) => (v != null ? v : "—") },
        { key: "pass_rate", label: "Pass Rate", fmt: p },
        { key: "best_class", label: "Best Class", fmt: (v) => v || "—" },
      ]}
    />
    </div>
  );
}

function SubjectAnalysisReportView({ data }) {
  return (
    <div>
      <SectionHeader title="Subject Analysis — Subjects Ranked by Mean" />
      <SubjectAnalysisTable rows={data.subject_analysis} />
    </div>
  );
}

/* Shared by the Class Performance Ranking and Overall Performance
   sections above (and by their standalone report views below) — a
   position/admission-no/name/class table with one column per subject
   (short code, same as the Nominal Roll — see assignSubjectCodes() in
   mainExamAnalytics.controller.js) and a mean column, so either ranking
   doubles as "how did they do in each paper", not just the mean. */
function RankedCandidatesTable({ rows, subjects, positionKey, emptyText }) {
  const C = useC();
  const list = rows || [];
  const subjectList = subjects || [];
  if (!list.length) return <EmptyState icon={<FileText size={22} />} text={emptyText || "No candidates have been scored yet."} />;
  return (
    <div>
      <div style={{ overflowX: "auto", border: `1px solid ${C.border}`, borderRadius: 10 }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>
            <Th>Position</Th><Th>Admission No</Th><Th>Name</Th><Th>Class</Th>
            {subjectList.map((s) => <Th key={s.session_id} title={s.subject}>{s.code}</Th>)}
            <Th>Total</Th><Th>Mean %</Th><Th>Result</Th>
          </tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.student_id}>
                <Td>{r[positionKey] ?? "—"}</Td>
                <Td>{r.admission_no || "—"}</Td>
                <Td style={{ fontWeight: 600, color: C.textPri }}>{r.name}</Td>
                <Td>{r.class || "—"}</Td>
                {(r.marks || []).map((m, i) => (
                  <Td key={i}>{m.absent && !m.not_registered ? "AB" : m.not_registered || m.percentage == null ? "—" : `${m.percentage}%`}</Td>
                ))}
                <Td style={{ whiteSpace: "nowrap" }}>{(r.total_obtained != null && r.total_possible) ? `${r.total_obtained}/${r.total_possible}` : "—"}</Td>
                <Td>{r.average_percentage != null ? `${r.average_percentage}%` : "—"}</Td>
                <Td style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{r.result || "—"}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {subjectList.length > 0 && (
        <div style={{ marginTop: 10, fontSize: 12.5, color: C.textSec }}>
          <span style={{ fontWeight: 600, color: C.textPri }}>Key: </span>
          {subjectList.map((s, i) => (
            <span key={s.session_id}>
              <strong style={{ color: C.textPri }}>{s.code}</strong> = {s.key || s.subject}
              {i < subjectList.length - 1 ? " · " : ""}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* Standalone view for the "Class Performance Ranking" report — same
   table as the Summary's own section above, rendered on its own for
   when it's viewed/downloaded separately rather than as part of the
   full Summary bundle. */
function ClassRankingReportView({ data }) {
  return (
    <div>
      <SectionHeader title="Class Performance Ranking" />
      <RankedCandidatesTable
        rows={data.class_ranking}
        subjects={data.nominal_roll?.subjects}
        positionKey="class_position"
        emptyText="No candidates have been scored yet."
      />
    </div>
  );
}

/* Standalone view for the "Overall Performance" report — same table as
   the Summary's own section above, rendered on its own. */
function OverallPerformanceReportView({ data }) {
  return (
    <div>
      <SectionHeader title="Overall Performance" />
      <RankedCandidatesTable
        rows={data.overall_ranking}
        subjects={data.nominal_roll?.subjects}
        positionKey="overall_position"
        emptyText="No candidates have been scored yet."
      />
    </div>
  );
}

function NominalRollTable({ data }) {
  const C = useC();
  const nr = data || { subjects: [], rows: [] };
  const subjects = nr.subjects || [];
  const rows = nr.rows || [];
  if (!rows.length) return <EmptyState icon={<FileText size={22} />} text="No registered candidates found for this examination." />;
  return (
    <div>
      <div style={{ overflowX: "auto", border: `1px solid ${C.border}`, borderRadius: 10 }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>
            <Th>Position</Th><Th>Assessment No.</Th><Th>G</Th><Th>Name</Th>
            {subjects.map((s) => <Th key={s.session_id} title={s.subject}>{s.code}</Th>)}
            <Th>Total</Th><Th>Average %</Th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.student_id}>
                <Td>{r.class_position ?? "—"}</Td>
                <Td>{r.admission_no || "—"}</Td>
                <Td>{r.gender || "—"}</Td>
                <Td style={{ fontWeight: 600, color: C.textPri }}>{r.name}</Td>
                {r.marks.map((m, i) => (
                  <Td key={i}>{m.absent && !m.not_registered ? "AB" : m.not_registered || m.percentage == null ? "—" : `${m.percentage}%`}</Td>
                ))}
                <Td style={{ whiteSpace: "nowrap" }}>{(r.total_obtained != null && r.total_possible) ? `${r.total_obtained}/${r.total_possible}` : "—"}</Td>
                <Td>{r.average_percentage != null ? `${r.average_percentage}%` : "—"}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Key — column headers above are short codes (this schema has no
          subject-code table, so they're generated per exam; see
          assignSubjectCodes() in mainExamAnalytics.controller.js), so
          the roll always ships with what each code means. */}
      {subjects.length > 0 && (
        <div style={{ marginTop: 10, fontSize: 12.5, color: C.textSec }}>
          <span style={{ fontWeight: 600, color: C.textPri }}>Key: </span>
          {subjects.map((s, i) => (
            <span key={s.session_id}>
              <strong style={{ color: C.textPri }}>{s.code}</strong> = {s.key || s.subject}
              {i < subjects.length - 1 ? " · " : ""}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function TimetableReportView({ data }) {
  const byDay = useMemo(() => {
    const sorted = [...(data.timetable || [])].sort((x, y) => new Date(x.start_time || x.exam_date || 0) - new Date(y.start_time || y.exam_date || 0));
    const groups = new Map();
    sorted.forEach((s) => {
      const key = dateKeyOf(s.exam_date || s.start_time);
      if (!key) return;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ ...s, id: s.id ?? s.session_id ?? `${key}-${s.subject}` });
    });
    return [...groups.entries()].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0));
  }, [data.timetable]);
  return (
    <div>
      {data.examination && <ReportHeadline items={[["Examination", data.examination.name]]} />}
      {byDay.length === 0 ? <EmptyState icon={<Table2 size={22} />} text="No subjects scheduled yet." /> : <ExamTimetableTable byDay={byDay} />}
    </div>
  );
}

const PCT = (v) => (v != null ? `${v}%` : "—");

/* Overall results per band, then grades per subject (Grading System bands). */
function GradeDistributionReportView({ data }) {
  const gd = data.grade_distribution;
  if (!Array.isArray(gd)) return <NoteBanner text={data.note || "Grade distribution is unavailable."} />;
  const sg = data.subject_grades || { grades: [], rows: [] };
  const subjectRows = (sg.rows || []).map((r) => {
    const row = { ...r };
    (sg.grades || []).forEach((g) => { row[`g_${g.grade}`] = r.counts ? r.counts[g.grade] ?? 0 : 0; });
    return row;
  });
  return (
    <div style={{ display: "grid", gap: 14 }}>
      {data.grading?.system_name && <ReportHeadline items={[["Grading system", data.grading.system_name], ["Candidates", data.candidates ?? "—"]]} />}
      <RowsTable
        rows={gd}
        columns={[{ key: "grade", label: "Overall result", strong: true }, { key: "number", label: "Candidates" }, { key: "percentage", label: "% of candidates", fmt: PCT }]}
      />
      <RowsTable
        rows={subjectRows}
        emptyText="No subjects with an attached assessment yet."
        columns={[
          { key: "subject", label: "Subject", strong: true },
          { key: "sat", label: "Sat" },
          { key: "absent", label: "Absent" },
          ...(sg.grades || []).map((g) => ({ key: `g_${g.grade}`, label: String(g.grade) })),
          { key: "mean", label: "Mean", fmt: PCT },
          { key: "mean_grade", label: "Mean grade" },
        ]}
      />
    </div>
  );
}

/* Every registered compulsory paper with no mark (absent / awaiting a mark). */
function MissingMarksReportView({ data }) {
  const rows = data.rows || [];
  const absent = rows.filter((r) => r.status === "Absent").length;
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <ReportHeadline items={[["Absent papers", absent], ["Awaiting a mark", rows.length - absent], ["Candidates affected", new Set(rows.map((r) => r.admission_no)).size]]} />
      <RowsTable
        rows={data.by_subject}
        emptyText="Every registered candidate has a mark in every compulsory paper."
        columns={[{ key: "subject", label: "Subject", strong: true }, { key: "absent", label: "Absent" }, { key: "pending", label: "No mark yet" }]}
      />
      {rows.length > 0 && (
        <RowsTable
          rows={rows}
          columns={[
            { key: "subject", label: "Subject" },
            { key: "name", label: "Candidate", strong: true },
            { key: "admission_no", label: "Admission No." },
            { key: "class", label: "Class" },
            { key: "status", label: "Status" },
          ]}
        />
      )}
    </div>
  );
}

/* Class means, gender means and each subject's mean per class. */
function ClassGenderReportView({ data }) {
  const m = data.subject_class_means || { classes: [], rows: [] };
  const matrix = (m.rows || []).map((r) => {
    const row = { subject: r.subject, overall: r.overall };
    (m.classes || []).forEach((c, i) => { row[`c_${i}`] = r.by_class ? r.by_class[c] : null; });
    return row;
  });
  const perfCols = [
    { key: "registered", label: "Registered" },
    { key: "scored", label: "Scored" },
    { key: "mean", label: "Mean", fmt: PCT },
    { key: "result", label: "Result" },
    { key: "highest", label: "Highest", fmt: PCT },
    { key: "lowest", label: "Lowest", fmt: PCT },
    { key: "pass_rate", label: "Pass rate", fmt: PCT },
  ];
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <RowsTable rows={data.class_performance} emptyText="No registered candidates found." columns={[{ key: "class", label: "Class", strong: true }, ...perfCols]} />
      <RowsTable rows={data.gender_performance} emptyText="No registered candidates found." columns={[{ key: "class", label: "Class", strong: true }, { key: "gender", label: "Gender" }, ...perfCols]} />
      <RowsTable
        rows={matrix}
        emptyText="No subjects with an attached assessment yet."
        columns={[{ key: "subject", label: "Subject", strong: true }, ...(m.classes || []).map((c, i) => ({ key: `c_${i}`, label: c, fmt: PCT })), { key: "overall", label: "All classes", fmt: PCT }]}
      />
    </div>
  );
}

function ClassResultsReportView({ data }) {
  const C = useC();
  const subjects = data.subjects || [];
  const rows = data.rows || [];
  return (
    <div>
      {data.class && <ReportHeadline items={[["Class", data.class.name]]} />}
      {subjects.length === 0 ? (
        <EmptyState icon={<BookOpenCheck size={22} />} text="No subjects in this examination apply to this class yet." />
      ) : (
        <div style={{ overflowX: "auto", border: `1px solid ${C.border}`, borderRadius: 10 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>
              <Th>Pos</Th><Th>Student</Th><Th>Admission No.</Th>
              {subjects.map((s) => <Th key={s.session_id}>{s.subject}</Th>)}
              <Th>Total</Th><Th>Average</Th><Th>Result</Th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.student_id}>
                  <Td>{r.class_position ?? "—"}</Td>
                  <Td style={{ fontWeight: 600, color: C.textPri }}>{r.name}</Td>
                  <Td>{r.admission_no || "—"}</Td>
                  {r.subjects.map((sm, i) => <Td key={i}>{sm.absent ? "AB" : sm.percentage != null ? `${sm.percentage}%` : "—"}</Td>)}
                  <Td>{r.total_marks_obtained != null ? `${r.total_marks_obtained}/${r.total_marks_possible}` : "—"}</Td>
                  <Td>{r.average_percentage != null ? `${r.average_percentage}%` : "—"}</Td>
                  <Td>{r.result || "—"}</Td>
                </tr>
              ))}
              {rows.length === 0 && <tr><Td style={{ textAlign: "center", padding: 20 }}>No students in this class.</Td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function StudentResultReportView({ data }) {
  return (
    <div>
      <ReportHeadline
        items={[
          ["Candidate", data.student?.name], ["Admission No.", data.student?.admission_no ?? "—"],
          ["Total Marks", data.total_possible > 0 ? `${data.total_obtained}/${data.total_possible}` : "—"],
          ["Overall Average", data.overall_average != null ? `${data.overall_average}%` : "Not enough data"],
          ...(data.standing ? [
            ["Result", data.standing.result || "—"],
            ["Class position", data.standing.class_position != null ? `${data.standing.class_position} of ${data.standing.class_size}` : "—"],
            ["Overall position", data.standing.overall_position != null ? `${data.standing.overall_position} of ${data.standing.cohort_size}` : "—"],
          ] : []),
          ["Completed", data.subjects_completed], ["Absent", data.subjects_absent], ["Upcoming", data.subjects_upcoming],
        ]}
      />
      <RowsTable
        rows={data.subjects}
        emptyText="No subjects found for this candidate."
        columns={[
          { key: "code", label: "Code" }, { key: "subject", label: "Subject", strong: true },
          { key: "score", label: "Score", fmt: (v, r) => (v != null ? `${v}/${r.total_marks ?? "—"}` : "—") },
          { key: "percentage", label: "Percentage", fmt: (v) => (v != null ? `${v}%` : "—") },
          { key: "grade", label: "Grade" },
          { key: "remark", label: "Remark" },
          { key: "status", label: "Status" },
        ]}
      />
    </div>
  );
}

function CandidateScheduleReportView({ data }) {
  return (
    <div>
      <ReportHeadline items={[["Candidate", data.student?.name], ["Admission No.", data.student?.admission_no ?? "—"], ["Examination", data.examination?.name]]} />
      <RowsTable
        rows={data.rows}
        emptyText="No subjects scheduled for this candidate yet."
        columns={[
          { key: "subject", label: "Subject", strong: true },
          { key: "exam_date", label: "Date", fmt: (v) => fmtDate(v) },
          { key: "start_time", label: "Start (EAT)", fmt: (v) => fmtTime(v) },
          { key: "end_time", label: "End (EAT)", fmt: (v) => fmtTime(v) },
          { key: "venue", label: "Venue" },
          { key: "status", label: "Status" },
        ]}
      />
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   ANALYTICS TAB — real numbers only, honest about what's missing (§50)
═══════════════════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════════════════
   ANALYTICS TAB (Phase 9-10, §15-§26, §49 hierarchical drill-down)
   Main Examination ──▶ Subject ──▶ Question   (via /analytics + /subjects/:id/analytics)
                    └──▶ Student               (via /analytics/students + /analytics/students/:id)
   Every number comes straight from the Phase 9 backend endpoints — this
   component never computes an average/rank/difficulty itself (§51).
   Anything the backend reports as null renders as an honest "Not enough
   data" / "Unavailable" state (§50), never a blank or a guess.
═══════════════════════════════════════════════════════════ */
/* ── PDF download bar for the Analytics tab. Each item hits the matching
   existing /reports/.../pdf export route (same data as on-screen). ── */
function AnalyticsPdfBar({ id, items, showToast }) {
  const [busy, setBusy] = useState(null);
  const run = async (item) => {
    try {
      setBusy(item.label);
      const res = await API.get(`/main-exams/${id}${item.path}/pdf`, { responseType: "blob" });
      const disposition = res.headers?.["content-disposition"] || "";
      const match = /filename="?([^"]+)"?/i.exec(disposition);
      downloadBlob(new Blob([res.data]), match?.[1] || `${item.label.replace(/\s+/g, "_")}.pdf`);
    } catch (err) {
      console.error(err);
      showToast?.("Failed to download PDF", "error");
    } finally {
      setBusy(null);
    }
  };
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end", margin: "0 0 14px" }}>
      {items.map((it) => (
        <ActionButton key={it.label} icon={<Download size={14} />} onClick={() => run(it)} disabled={!!busy}>
          {busy === it.label ? "Downloading…" : `${it.label} PDF`}
        </ActionButton>
      ))}
    </div>
  );
}

function AnalyticsTab({ id, subjects, classes, showToast }) {
  const C = useC();
  const [subView, setSubView] = useState("overview"); // "overview" | "students" | "classes"
  const [students, setStudents] = useState(null);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [drill, setDrill] = useState(null); // { type: 'subject'|'student'|'class', key, label }
  const [drillData, setDrillData] = useState(null);
  const [drillLoading, setDrillLoading] = useState(false);

  const loadStudents = useCallback(async (search) => {
    try {
      setStudentsLoading(true);
      const res = await API.get(`/main-exams/${id}/analytics/students`, { params: search ? { search } : {} });
      setStudents(res.data.students || []);
    } catch (err) {
      console.error(err);
      showToast?.("Failed to load student analytics", "error");
    } finally {
      setStudentsLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => { if (subView === "students" && students === null) loadStudents(""); }, [subView, students, loadStudents]);

  const openSubject = async (sessionId, label) => {
    setDrill({ type: "subject", key: sessionId, label });
    setDrillData(null);
    setDrillLoading(true);
    try {
      const res = await API.get(`/main-exams/${id}/subjects/${sessionId}/analytics`);
      setDrillData(res.data);
    } catch (err) {
      console.error(err);
      showToast?.("Failed to load subject analytics", "error");
    } finally {
      setDrillLoading(false);
    }
  };

  const openStudent = async (studentId, label) => {
    setDrill({ type: "student", key: studentId, label });
    setDrillData(null);
    setDrillLoading(true);
    try {
      const res = await API.get(`/main-exams/${id}/analytics/students/${studentId}`);
      setDrillData(res.data);
    } catch (err) {
      console.error(err);
      showToast?.("Failed to load student profile", "error");
    } finally {
      setDrillLoading(false);
    }
  };

  const openClass = async (classId, label) => {
    setDrill({ type: "class", key: classId, label });
    setDrillData(null);
    setDrillLoading(true);
    try {
      const res = await API.get(`/main-exams/${id}/reports/classes/${classId}/results`);
      setDrillData(res.data);
    } catch (err) {
      console.error(err);
      showToast?.(err?.response?.data?.message || "Failed to load class analytics", "error");
    } finally {
      setDrillLoading(false);
    }
  };

  const closeDrill = () => { setDrill(null); setDrillData(null); };


  // ── Drill-down: Subject ──
  if (drill?.type === "subject") {
    return (
      <div>
        <AnalyticsPdfBar id={id} showToast={showToast} items={[
          { label: "Subject Results", path: `/reports/subjects/${drill.key}/results` },
          // a paper written on paper has one mark per candidate: no question breakdown
          ...(drillData?.paper ? [] : [{ label: "Question Analysis", path: `/reports/subjects/${drill.key}/question-analysis` }]),
        ]} />
        <SubjectAnalyticsView
          label={drill.label}
          loading={drillLoading}
          data={drillData}
          onBack={closeDrill}
        />
      </div>
    );
  }

  // ── Drill-down: Student ──
  if (drill?.type === "student") {
    return (
      <div>
        <AnalyticsPdfBar id={id} showToast={showToast} items={[
          { label: "Candidate Result", path: `/reports/students/${drill.key}/result` },
        ]} />
        <StudentProfileView
          loading={drillLoading}
          data={drillData}
          onBack={() => { setDrill(null); setDrillData(null); }}
        />
      </div>
    );
  }

  // ── Drill-down: Class (§49 — Main Examination → Class → Student) ──
  if (drill?.type === "class") {
    return (
      <div>
        <AnalyticsPdfBar id={id} showToast={showToast} items={[
          { label: "Class Results", path: `/reports/classes/${drill.key}/results` },
        ]} />
        <ClassAnalyticsView
          label={drill.label}
          loading={drillLoading}
          data={drillData}
          onBack={closeDrill}
          onSelectStudent={openStudent}
        />
      </div>
    );
  }

  return (
    <div>
      {/* ── Analytics sub-nav (§18/§49) ── */}
      <div role="tablist" aria-label="Analytics views" style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap" }}>
        {[
          { key: "overview", label: "Analysis", Icon: BarChart3 },
          { key: "students", label: "Candidate profiles", Icon: UserCircle2 },
          { key: "classes", label: "Class mark sheets", Icon: Building2 },
        ].map(({ key, label, Icon: tabIcon }) => {
          const on = subView === key;
          return (
            <button key={key} type="button" role="tab" aria-selected={on} onClick={() => setSubView(key)}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 999, cursor: "pointer",
                border: `1px solid ${on ? C.accent : C.border}`, background: on ? C.accent : C.card, color: on ? C.card : C.textSec,
                fontWeight: 650, fontSize: 13, fontFamily: "inherit" }}>
              {React.createElement(tabIcon, { size: 14 })}{label}
            </button>
          );
        })}
      </div>

      {subView === "overview" && (
        <ExamInsights id={id} classes={classes} showToast={showToast}
          onOpenSubject={openSubject} onOpenStudent={openStudent} onOpenClass={openClass} />
      )}

      {subView === "students" && (
        <StudentsAnalyticsList
          students={students}
          loading={studentsLoading}
          search={studentSearch}
          setSearch={setStudentSearch}
          onSearch={() => loadStudents(studentSearch)}
          onSelect={openStudent}
        />
      )}

      {subView === "classes" && (
        <ClassesAnalyticsList classes={classes} onSelect={openClass} />
      )}
    </div>
  );
}

/* ── Classes list (§49 — Main Examination → Class) ──
   Every class in the system is listed; opening one runs the same
   class-results report the Results tab and Reports tab use (§51), so
   the numbers here can never disagree with either. */
function ClassesAnalyticsList({ classes, onSelect }) {
  const C = useC();
  return (
    <div>
      <SectionHeader title="Class Analytics" />
      {!classes || classes.length === 0 ? (
        <EmptyState icon={<Building2 size={22} />} text="No classes found." />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12 }}>
          {classes.map((c) => (
            <div
              key={c.id}
              className="dash-card"
              style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: "16px 18px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between" }}
              onClick={() => onSelect(c.id, c.name)}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Building2 size={16} color={C.accent} />
                <span style={{ fontWeight: 600, color: C.textPri, fontSize: 14 }}>{c.name}</span>
              </div>
              <ChevronRight size={15} color={C.textMuted} />
            </div>
          ))}
        </div>
      )}
      <p style={{ fontSize: 12, color: C.textMuted, margin: "14px 2px 0" }}>Click a class to see every candidate's marks across the subjects this examination scheduled for them.</p>
    </div>
  );
}

/* ── Class-level drill-down (§49) — per-student, per-subject marks for
   one class, with a further drill into any student's own profile. ── */
function ClassAnalyticsView({ label, loading, data, onBack, onSelectStudent }) {
  const C = useC();
  if (loading || !data) {
    return (
      <div>
        <button style={pageSx.backBtn} className="dash-icon-btn" onClick={onBack}><ArrowLeft size={14} /> Back to Analytics</button>
        <div className="dash-skeleton" style={{ height: 260, borderRadius: 12, marginTop: 14 }} />
      </div>
    );
  }
  const rows = data.rows || [];
  const withScores = rows.filter((r) => r.average_percentage != null);
  const classMean = withScores.length ? round1(withScores.reduce((a, r) => a + r.average_percentage, 0) / withScores.length) : null;

  return (
    <div>
      <button style={pageSx.backBtn} className="dash-icon-btn" onClick={onBack}><ArrowLeft size={14} /> Back to Analytics</button>
      <h3 style={{ fontSize: 17, fontWeight: 600, color: C.textPri, margin: "14px 0 16px" }}>{label}</h3>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 14, marginBottom: 18 }}>
        <SmallStat label="Candidates" value={rows.length} icon={<Users size={16} />} />
        <SmallStat label="Subjects" value={data.subjects?.length || 0} icon={<BookOpenCheck size={16} />} />
        <SmallStat label="Class Mean" value={classMean != null ? `${classMean}%` : "Not enough data"} icon={<Gauge size={16} />} />
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={<Users size={22} />} text="No students found in this class." />
      ) : (
        <div style={{ overflowX: "auto", border: `1px solid ${C.border}`, borderRadius: 10 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>
              <Th>Student</Th><Th>Admission No.</Th>
              {(data.subjects || []).map((s) => <Th key={s.session_id}>{s.subject}</Th>)}
              <Th>Total</Th><Th>Average</Th><Th></Th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.student_id} style={{ cursor: "pointer" }} onClick={() => onSelectStudent?.(r.student_id, r.name)}>
                  <Td style={{ fontWeight: 600, color: C.textPri }}>{r.name}</Td>
                  <Td>{r.admission_no || "—"}</Td>
                  {r.subjects.map((sm, i) => <Td key={i}>{sm.percentage != null ? `${sm.percentage}%` : "—"}</Td>)}
                  <Td style={{ whiteSpace: "nowrap" }}>{r.total_marks_obtained != null ? `${r.total_marks_obtained}/${r.total_marks_possible}` : "—"}</Td>
                  <Td>{r.average_percentage != null ? `${r.average_percentage}%` : "Not enough data"}</Td>
                  <Td><MiniBtn icon={<ChevronRight size={13} />} onClick={() => onSelectStudent?.(r.student_id, r.name)} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function StudentsAnalyticsList({ students, loading, search, setSearch, onSearch, onSelect }) {
  const C = useC();
  return (
    <div>
      <SectionHeader title="Student Analytics" />
      <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onSearch()}
          placeholder="Search by name or admission number…"
          style={{ flex: 1, maxWidth: 340, padding: "9px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.bgAlt, color: C.textPri, fontSize: 13.5, outline: "none" }}
        />
        <ActionButton icon={<Search size={14} />} onClick={onSearch}>Search</ActionButton>
      </div>

      {loading && !students ? (
        <div className="dash-skeleton" style={{ height: 200, borderRadius: 12 }} />
      ) : !students || students.length === 0 ? (
        <EmptyState icon={<UserCircle2 size={22} />} text="No registered candidates found for this examination yet." />
      ) : (
        <div style={{ overflowX: "auto", border: `1px solid ${C.border}`, borderRadius: 10 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>
              <Th>Student</Th><Th>Admission No.</Th><Th>Subjects Registered</Th>
              <Th>Completed</Th><Th>Incomplete</Th><Th>Total</Th><Th>Overall Average</Th><Th></Th>
            </tr></thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.student_id} style={{ cursor: "pointer" }} onClick={() => onSelect(s.student_id, s.name)}>
                  <Td style={{ fontWeight: 600, color: C.textPri }}>{s.name}</Td>
                  <Td>{s.admission_no || "—"}</Td>
                  <Td>{s.subjects_registered}</Td>
                  <Td>{s.subjects_completed}</Td>
                  <Td>{s.subjects_incomplete}</Td>
                  <Td style={{ whiteSpace: "nowrap" }}>{s.total_possible > 0 ? `${s.total_obtained}/${s.total_possible}` : "—"}</Td>
                  <Td>{s.overall_average != null ? `${s.overall_average}%` : "Not enough data"}</Td>
                  <Td><MiniBtn icon={<ChevronRight size={13} />} onClick={() => onSelect(s.student_id, s.name)} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ── Subject-level drill-down (§19-§25) ── */
function SubjectAnalyticsView({ label, loading, data, onBack }) {
  const C = useC();
  if (loading || !data) {
    return (
      <div>
        <button style={pageSx.backBtn} className="dash-icon-btn" onClick={onBack}><ArrowLeft size={14} /> Back to Analytics</button>
        <div className="dash-skeleton" style={{ height: 260, borderRadius: 12 }} />
      </div>
    );
  }

  if (!data.candidate_stats) {
    return (
      <div>
        <button style={pageSx.backBtn} className="dash-icon-btn" onClick={onBack}><ArrowLeft size={14} /> Back to Analytics</button>
        <EmptyState icon={<BookOpenCheck size={22} />} text={data.note} />
      </div>
    );
  }

  const { candidate_stats: cs, performance: perf, questions, mcq_distractors, discrimination, discrimination_note, time_analytics, time_analytics_note, marking, topic_analytics_note } = data;

  return (
    <div>
      <button style={pageSx.backBtn} className="dash-icon-btn" onClick={onBack}><ArrowLeft size={14} /> Back to Analytics</button>
      <h3 style={{ margin: "6px 0 20px", fontSize: 18, fontWeight: 600, color: C.textPri }}>{label}</h3>

      <SectionHeader title="Candidates" />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 14, marginBottom: 8 }}>
        <SmallStat label="Registered" value={cs.registered} icon={<Users size={16} />} />
        <SmallStat label="Attempted" value={cs.attempted} icon={<PlayCircle size={16} />} tone="info" />
        <SmallStat label="Completed" value={cs.completed} icon={<CheckCircle2 size={16} />} tone="success" />
        <SmallStat label="Absent" value={cs.absent} icon={<AlertCircle size={16} />} tone="danger" />
      </div>

      <SectionHeader title="Performance" />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 14, marginBottom: 8 }}>
        <SmallStat label="Mean" value={perf.mean != null ? `${perf.mean}%` : "Not enough data"} icon={<Gauge size={16} />} />
        <SmallStat label="Median" value={perf.median != null ? `${perf.median}%` : "Not enough data"} icon={<Gauge size={16} />} />
        <SmallStat label="Highest" value={perf.highest != null ? `${perf.highest}%` : "—"} icon={<TrendingUp size={16} />} tone="success" />
        <SmallStat label="Lowest" value={perf.lowest != null ? `${perf.lowest}%` : "—"} icon={<TrendingUp size={16} />} tone="danger" />
        <SmallStat label="Pass Rate" value={perf.pass_rate != null ? `${perf.pass_rate}%` : "Unavailable"} icon={<Target size={16} />} subtext={perf.pass_rate_note} />
      </div>

      {data.paper ? (
        <>
          <SectionHeader title="Paper and pen" />
          <NoteBanner text={data.paper_note} />
        </>
      ) : (<>
      <SectionHeader title="Topic / Competency Analytics" />
      <EmptyState icon={<ClipboardList size={22} />} text={topic_analytics_note} />

      <SectionHeader title="Time Analytics" />
      {time_analytics ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 14, marginBottom: 8 }}>
          <SmallStat label="Average" value={`${time_analytics.average_minutes} min`} icon={<Timer size={16} />} />
          <SmallStat label="Median" value={`${time_analytics.median_minutes} min`} icon={<Timer size={16} />} />
          <SmallStat label="Fastest" value={`${time_analytics.fastest_minutes} min`} icon={<Timer size={16} />} tone="success" />
          <SmallStat label="Longest" value={`${time_analytics.longest_minutes} min`} icon={<Timer size={16} />} tone="warning" />
        </div>
      ) : (
        <EmptyState icon={<Timer size={22} />} text={time_analytics_note} />
      )}

      <SectionHeader title="Marking Analytics" />
      {marking && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 14, marginBottom: 12 }}>
            <SmallStat label="Total Submissions" value={marking.total_submissions} icon={<ClipboardCheck size={16} />} />
            <SmallStat label="MCQ Auto-Marked" value={marking.mcq_auto_marked} icon={<CheckCircle2 size={16} />} tone="success" />
            <SmallStat label="Essays Awaiting" value={marking.essays_awaiting} icon={<Clock size={16} />} tone="warning" />
            <SmallStat label="Essays Marked" value={marking.essays_marked} icon={<CheckCircle2 size={16} />} tone="success" />
            <SmallStat label="Marking Completion" value={`${marking.marking_completion_pct}%`} icon={<Gauge size={16} />} />
          </div>
          {marking.markers.length > 0 && (
            <div style={{ overflowX: "auto", border: `1px solid ${C.border}`, borderRadius: 10, marginBottom: 8 }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><Th>Marker</Th><Th>Assigned</Th><Th>Marked</Th><Th>Remaining</Th><Th>Avg. Marking Time</Th></tr></thead>
                <tbody>
                  {marking.markers.map((m) => (
                    <tr key={m.teacher_id ?? m.teacher_name}>
                      <Td style={{ fontWeight: 600, color: C.textPri }}>{m.teacher_name}</Td>
                      <Td>{m.assigned}</Td><Td>{m.marked}</Td><Td>{m.remaining}</Td>
                      <Td>{m.average_marking_time ?? "Unavailable"}</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <SectionHeader title="Question Analytics" />
      {questions.length === 0 ? (
        <EmptyState icon={<HelpCircle size={22} />} text="No questions found for this assessment." />
      ) : (
        <div style={{ overflowX: "auto", border: `1px solid ${C.border}`, borderRadius: 10, marginBottom: 8 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>
              <Th>Question</Th><Th>Type</Th><Th>Attempts</Th><Th>Correct %</Th><Th>Incorrect %</Th>
              <Th>Unanswered %</Th><Th>Avg. Marks</Th><Th>Difficulty</Th>
            </tr></thead>
            <tbody>
              {questions.map((q) => (
                <tr key={q.question_id}>
                  <Td style={{ maxWidth: 320 }}>{q.question_text}</Td>
                  <Td><Chip text={q.question_type} tone="neutral" /></Td>
                  <Td>{q.attempts}</Td>
                  <Td>{q.correct_pct != null ? `${q.correct_pct}%` : "—"}</Td>
                  <Td>{q.incorrect_pct != null ? `${q.incorrect_pct}%` : "—"}</Td>
                  <Td>{q.unanswered_pct != null ? `${q.unanswered_pct}%` : "—"}</Td>
                  <Td>{q.avg_marks_awarded ?? "—"}</Td>
                  <Td><Chip text={q.difficulty} tone={{ Easy: "success", Medium: "warning", Hard: "danger" }[q.difficulty] || "neutral"} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <SectionHeader title="MCQ Distractor Analysis" />
      {mcq_distractors.length === 0 ? (
        <EmptyState icon={<HelpCircle size={22} />} text="No MCQ questions on this paper." />
      ) : (
        mcq_distractors.map((d) => (
          <div key={d.question_id} className="dash-card" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "14px 16px", marginBottom: 10 }}>
            <p style={{ margin: "0 0 10px", fontSize: 13.5, fontWeight: 600, color: C.textPri }}>{d.question_text}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {d.options.map((o) => (
                <span key={o.option_label} style={{
                  padding: "5px 10px", borderRadius: 7, fontSize: 12.5, fontWeight: 600,
                  border: `1px solid ${o.is_correct ? C.success : C.border}`,
                  background: o.is_correct ? C.success + "22" : C.bgAlt,
                  color: o.is_correct ? C.success : C.textSec,
                }}>
                  {o.option_label} — {o.pct_selected != null ? `${o.pct_selected}%` : "—"} {o.is_correct ? "(correct)" : ""}
                </span>
              ))}
            </div>
          </div>
        ))
      )}

      <SectionHeader title="Question Discrimination" />
      {discrimination_note ? (
        <EmptyState icon={<HelpCircle size={22} />} text={discrimination_note} />
      ) : (
        <div style={{ overflowX: "auto", border: `1px solid ${C.border}`, borderRadius: 10 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><Th>Question</Th><Th>Discrimination Index</Th><Th>Rating</Th></tr></thead>
            <tbody>
              {discrimination.map((d) => (
                <tr key={d.question_id}>
                  <Td>Q{d.question_id}</Td>
                  <Td>{d.discrimination_index}</Td>
                  <Td><Chip text={d.label} tone={{ Good: "success", Fair: "warning", Poor: "danger" }[d.label] || "neutral"} /></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      </>)}
    </div>
  );
}

/* ── Student profile drill-down (§18) ── */
function StudentProfileView({ loading, data, onBack }) {
  const C = useC();
  if (loading || !data) {
    return (
      <div>
        <button style={pageSx.backBtn} className="dash-icon-btn" onClick={onBack}><ArrowLeft size={14} /> Back to Analytics</button>
        <div className="dash-skeleton" style={{ height: 240, borderRadius: 12 }} />
      </div>
    );
  }
  const { student, overall_average, subjects_completed, subjects_absent, subjects_upcoming, subjects } = data;
  return (
    <div>
      <button style={pageSx.backBtn} className="dash-icon-btn" onClick={onBack}><ArrowLeft size={14} /> Back to Analytics</button>
      <h3 style={{ margin: "6px 0 2px", fontSize: 18, fontWeight: 600, color: C.textPri }}>{student.name}</h3>
      <p style={{ margin: "0 0 20px", fontSize: 13, color: C.textSec }}>
        {student.admission_no || "—"} {student.class ? `· ${student.class}` : ""}
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 14, marginBottom: 24 }}>
        <SmallStat label="Total Marks" value={data.total_possible > 0 ? `${data.total_obtained}/${data.total_possible}` : "—"} icon={<Gauge size={16} />} />
        <SmallStat label="Overall Average" value={overall_average != null ? `${overall_average}%` : "Not enough data"} icon={<Gauge size={16} />} tone="success" />
        <SmallStat label="Subjects Completed" value={subjects_completed} icon={<CheckCircle2 size={16} />} />
        <SmallStat label="Subjects Absent" value={subjects_absent} icon={<AlertCircle size={16} />} tone="danger" />
        <SmallStat label="Subjects Upcoming" value={subjects_upcoming} icon={<Clock size={16} />} tone="info" />
      </div>

      <SectionHeader title="Performance by Subject" />
      {subjects.filter((s) => s.percentage != null).length > 1 && (
        <div className="dash-card" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: "18px 18px 6px", marginBottom: 20, height: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={subjects.filter((s) => s.percentage != null).map((s) => ({ name: s.subject, pct: s.percentage }))}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: C.textMuted }} interval={0} angle={-20} textAnchor="end" height={60} />
              <YAxis tick={{ fontSize: 11, fill: C.textMuted }} domain={[0, 100]} />
              <Tooltip formatter={(v) => `${v}%`} contentStyle={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 12 }} />
              <Bar dataKey="pct" name="Score %" fill={C.accent} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div style={{ overflowX: "auto", border: `1px solid ${C.border}`, borderRadius: 10 }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><Th>Code</Th><Th>Subject</Th><Th>Status</Th><Th>Percentage</Th></tr></thead>
          <tbody>
            {subjects.map((s) => (
              <tr key={s.session_id}>
                <Td>{s.code || "—"}</Td>
                <Td style={{ fontWeight: 600, color: C.textPri }}>{s.subject}</Td>
                <Td><Chip text={s.status} tone={{ completed: "success", absent: "danger", upcoming: "info" }[s.status] || "neutral"} uppercase /></Td>
                <Td>{s.status === "absent" ? "AB" : s.percentage != null ? `${s.percentage}%` : "—"}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SETTINGS TAB (§41)
═══════════════════════════════════════════════════════════ */
function SettingsTab({ id, examination, onChanged, showToast, navigate }) {
  const askConfirm = useConfirm();
  const C = useC();
  const [form, setForm] = useState({
    name: examination.name || "",
    academic_year: examination.academic_year || "",
    cohort_year: examination.cohort_year || "",
    programme: examination.programme || "",
    department: examination.department || "",
    term: examination.term || "",
    description: examination.description || "",
    start_date: examination.start_date ? String(examination.start_date).slice(0, 10) : "",
    end_date: examination.end_date ? String(examination.end_date).slice(0, 10) : "",
    delivery_mode: examination.delivery_mode === "paper" ? "paper" : "online",
  });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!form.name.trim()) return showToast("Examination name cannot be empty", "error");
    try {
      setSaving(true);
      await API.put(`/main-exams/${id}`, form);
      showToast("Examination updated");
      onChanged();
    } catch (err) {
      showToast(err?.response?.data?.message || "Failed to update examination", "error");
    } finally {
      setSaving(false);
    }
  };

  const archive = async () => {
    if (!(await askConfirm("Archive this Main Examination? It will be hidden from active lists but kept for records."))) return;
    try {
      await API.put(`/main-exams/${id}/archive`);
      showToast("Examination archived");
      onChanged();
    } catch (err) {
      showToast(err?.response?.data?.message || "Failed to archive examination", "error");
    }
  };

  const remove = async () => {
    if (!(await askConfirm("Delete this Main Examination? This only works if it has no scheduled subjects."))) return;
    try {
      await API.delete(`/main-exams/${id}`);
      showToast("Examination deleted");
      navigate("/main-exams");
    } catch (err) {
      showToast(err?.response?.data?.message || "Failed to delete examination", "error");
    }
  };

  return (
    <div>
      <FieldLabel>Examination Name</FieldLabel>
      <ModalInput value={form.name} onChange={(v) => setForm((f) => ({ ...f, name: v }))} />

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div><FieldLabel>Academic Year</FieldLabel><ModalInput value={form.academic_year} onChange={(v) => setForm((f) => ({ ...f, academic_year: v }))} /></div>
        <div><FieldLabel>Cohort / Year</FieldLabel><ModalInput type="number" value={form.cohort_year} onChange={(v) => setForm((f) => ({ ...f, cohort_year: v }))} /></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div><FieldLabel>Programme</FieldLabel><ModalInput value={form.programme} onChange={(v) => setForm((f) => ({ ...f, programme: v }))} /></div>
        <div><FieldLabel>Department</FieldLabel><ModalInput value={form.department} onChange={(v) => setForm((f) => ({ ...f, department: v }))} /></div>
      </div>
      <FieldLabel>Term / Semester</FieldLabel>
      <ModalInput value={form.term} onChange={(v) => setForm((f) => ({ ...f, term: v }))} />

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div><FieldLabel>Start Date</FieldLabel><ModalInput type="date" value={form.start_date} onChange={(v) => setForm((f) => ({ ...f, start_date: v }))} /></div>
        <div><FieldLabel>End Date</FieldLabel><ModalInput type="date" value={form.end_date} onChange={(v) => setForm((f) => ({ ...f, end_date: v }))} /></div>
      </div>

      <FieldLabel>How students write it</FieldLabel>
      <div role="group" aria-label="How students write it" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
        <button type="button" aria-pressed={form.delivery_mode !== "paper"} className={`dc-btn dc-btn-sm ${form.delivery_mode !== "paper" ? "dc-btn-primary" : "dc-btn-secondary"}`} onClick={() => setForm((f) => ({ ...f, delivery_mode: "online" }))}>Online</button>
        <button type="button" aria-pressed={form.delivery_mode === "paper"} className={`dc-btn dc-btn-sm ${form.delivery_mode === "paper" ? "dc-btn-primary" : "dc-btn-secondary"}`} onClick={() => setForm((f) => ({ ...f, delivery_mode: "paper" }))}>Paper and pen</button>
      </div>
      <p style={{ fontSize: 12, color: C.textMuted, margin: "0 0 14px" }}>
        {form.delivery_mode === "paper"
          ? "Students write on paper. Each paper is scheduled as usual and has a last day for marks; subject teachers enter the marks for the classes they teach under Enter marks, and you release them from Report card marks. A single paper can still be written online: use Use online assessment on its row in the Subjects tab. Switching an online exam to paper and pen keeps papers that already have an assessment online. Exam credits are only used if they were turned on when the exam was created."
          : "Each paper is an online assessment attached on the Subjects tab. An exam created without exam credits cannot switch to online, and nor can one with marks already entered."}
      </p>

      <FieldLabel>Description</FieldLabel>
      <ModalTextarea value={form.description} onChange={(v) => setForm((f) => ({ ...f, description: v }))} />

      <SaveButton onClick={save} loading={saving} label="Save Changes" icon={<CheckCircle2 size={14} style={{ marginRight: 4 }} />} />

      <div style={{ marginTop: 36, paddingTop: 20, borderTop: `1px solid ${C.border}` }}>
        <FieldLabel>Danger Zone</FieldLabel>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <ActionButton onClick={archive}>Archive Examination</ActionButton>
          <ActionButton onClick={remove}>Delete Examination</ActionButton>
        </div>
        <p style={{ fontSize: 12, color: C.textMuted, marginTop: 8 }}>
          Delete only works while no subjects are scheduled yet — archive is the safe option once subjects/candidates exist (§41).
        </p>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   AUDIT LOG TAB (§53)
═══════════════════════════════════════════════════════════ */
function AuditLogTab({ events, loaded }) {
  const C = useC();
  if (!loaded) return <div className="dash-skeleton" style={{ height: 200, borderRadius: 12 }} />;
  if (events.length === 0) return <EmptyState icon={<History size={24} />} text="No audit events recorded yet." />;

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {events.map((e) => {
        let details = null;
        try { details = e.details ? JSON.parse(e.details) : null; } catch { details = null; }
        return (
          <div key={e.id} className="dash-card" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "12px 16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
              <div>
                <span style={{ fontWeight: 600, fontSize: 13.5, color: C.textPri }}>{formatAction(e.action)}</span>
                {e.subject_name && <span style={{ fontSize: 12.5, color: C.textSec }}> — {e.subject_name}</span>}
              </div>
              <span style={{ fontSize: 11.5, color: C.textMuted, whiteSpace: "nowrap" }}>{fmtDateTime(e.createdAt)}</span>
            </div>
            <div style={{ fontSize: 12, color: C.textMuted, marginTop: 4 }}>
              {e.actor_name ? `By ${e.actor_name}${e.actor_role ? ` (${e.actor_role})` : ""}` : "System / scheduler"}
              {details && Object.keys(details).length > 0 && (
                <span> · {Object.entries(details).map(([k, v]) => `${k}: ${v}`).join(", ")}</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function formatAction(action) {
  return String(action || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/* ═══════════════════════════════════════════════════════════
   HONEST PLACEHOLDER — used for tabs that are a later phase (§50)
═══════════════════════════════════════════════════════════ */
function NotYetTab({ icon, text }) {
  return <EmptyState icon={icon} text={text} />;
}
