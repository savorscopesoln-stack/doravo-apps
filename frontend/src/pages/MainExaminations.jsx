import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import API from "../api";
import { useTheme } from "../context/ThemeContext";
import {
  Plus, RefreshCw, CalendarRange, Users, BookOpenCheck,
  CheckCircle2, ClipboardCheck, GraduationCap, Wallet, AlertTriangle, Send, Link2, X, Search,
} from "lucide-react";
import SendReportLinksModal from "../components/mainExams/SendReportLinksModal";
import ReportDownloadLinkModal from "../components/mainExams/ReportDownloadLinkModal";
import TranscriptsModal from "../components/mainExams/TranscriptsModal";
import { injectStyles, extract, fmtDate } from "../components/mainExams/shared";
import {
  Screen, PageHeader, Panel, Button, Badge, EmptyState, Skeleton, Toast, ThemeToggle,
} from "../components/dashboard/DashboardKit";

/* ═══════════════════════════════════════════════════════════
   MAIN EXAMINATIONS — LIST + CREATE (§3, §47)
   Reached from Dashboard → E-Assessments → Main Examinations.
   Lists every Main Examination as a card and lets an admin create
   a new one; clicking a card opens its dashboard at /main-exams/:id
   (MainExaminationDashboard.jsx).

   The create form is a full page view (UI_RULES §2), not a popup.
═══════════════════════════════════════════════════════════ */
const STATUS_TONE = { draft: "warning", published: "info", ongoing: "success", completed: "primary", archived: undefined };

export default function MainExaminations() {
  injectStyles(); // still needed by the report-link / transcript modals
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  /* ================= WALLET AWARENESS (Phase 5) =================
     "The React interface must reflect backend permissions rather
     than being the security boundary" (spec) — this is the reflect
     half; fundNewExamination on the backend remains the actual gate
     either way. `walletState` stays null (not 0) until a successful
     read, and everything below only disables the button when it has
     a CONFIRMED zero — an admin who simply lacks the separate
     "Wallet" page permission, or a transient network hiccup, must
     never silently lose the ability to create an exam merely because
     this read failed; the backend re-checks regardless. */
  const [walletState, setWalletState] = useState(null); // { availableCredits, registeredEligibleStudents } | null
  const loadWalletState = useCallback(async () => {
    try {
      const res = await API.get("/wallet");
      const data = res?.data;
      setWalletState({
        availableCredits: data?.wallet?.available_credits ?? null,
        registeredEligibleStudents: data?.registeredEligibleStudents ?? null,
      });
    } catch (err) {
      // Not fatal — see comment above. Most commonly a 403 because
      // this admin role wasn't granted the "Wallet" page, which says
      // nothing about whether exam creation itself will succeed.
      setWalletState(null);
    }
  }, []);
  useEffect(() => { loadWalletState(); }, [loadWalletState]);

  const noEligibleStudents = walletState?.registeredEligibleStudents === 0;
  const noAvailableCredits = walletState?.availableCredits === 0;
  // Credits are only needed by online exams (and paper-and-pen exams that opt in), so a zero
  // balance is a notice, not a block: a paper-and-pen exam can still be created without credits.
  const createBlockedReason = noEligibleStudents
    ? "No registered eligible students yet — add active students before creating an examination."
    : null;
  const creditsNotice = !noEligibleStudents && noAvailableCredits
    ? "No available wallet credits. Online exams need credits — request them from Doravo Finance, or ask an admin with Wallet access to. A paper-and-pen exam can still be created without credits."
    : null;

  // Structured funding failure from POST /main-exams (code + message —
  // see examFunding.service.js's WalletError), shown as a dedicated
  // banner inside the create modal rather than only a toast, since a
  // toast auto-dismisses and this is information the admin needs to
  // act on (request credits / adjust the cohort / free up students).
  const [fundingError, setFundingError] = useState(null);

  const blank = {
    name: "", academic_year: "", cohort_year: "", programme: "", department: "",
    term: "", description: "", start_date: "", end_date: "", delivery_mode: "online",
    reserve_credits: false, // paper and pen only: reserve exam credits as an online exam does (off by default)
  };
  const [form, setForm] = useState(blank);

  // Gap fix: previously the create form always funded the whole
  // eligible cohort the backend resolves — POST /main-exams already
  // accepted an optional studentIds override (see
  // mainExam.controller.js's createMainExamination), there was just no
  // UI for picking a subset. "whole" is the previous, still-default
  // behavior; "picked" lets the admin hand-select who gets funded now
  // (e.g. only students who've paid the institution's own exam fee).
  const [fundMode, setFundMode] = useState("whole"); // "whole" | "picked"
  const [pickerStudents, setPickerStudents] = useState([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickedIds, setPickedIds] = useState(new Set());

  const loadPickerStudents = useCallback(async (cohortYear, search) => {
    setPickerLoading(true);
    try {
      const params = new URLSearchParams();
      if (cohortYear) params.set("cohortYear", cohortYear);
      if (search) params.set("search", search);
      const res = await API.get(`/wallet/eligible-students-preview?${params.toString()}`);
      setPickerStudents(res?.data?.students || []);
    } catch {
      setPickerStudents([]);
    } finally {
      setPickerLoading(false);
    }
  }, []);

  // Re-load the candidate list whenever the picker is switched on or
  // the cohort year changes — a picked student outside the new cohort
  // filter wouldn't be fundable anyway (createMainExamination
  // re-validates cohort membership server-side regardless).
  useEffect(() => {
    if (createOpen && fundMode === "picked") loadPickerStudents(form.cohort_year, pickerSearch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createOpen, fundMode, form.cohort_year]);

  const togglePicked = (id) => {
    setPickedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const pickAllVisible = () => setPickedIds(new Set(pickerStudents.map((s) => s.id)));
  const clearPicked = () => setPickedIds(new Set());

  const showToast = useCallback((msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await API.get("/main-exams");
      setList(extract(res).examinations || extract(res) || res?.data?.examinations || []);
    } catch (err) {
      console.error(err);
      showToast("Failed to load Main Examinations", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  /* ---------------- Transcripts ----------------
     "Download Transcripts" opens TranscriptsModal: download for everyone, a class or a single
     student (one PDF, or a ZIP with a PDF per student), and send each student their own
     transcript download link on WhatsApp / SMS. */
  const [transcriptOpen, setTranscriptOpen] = useState(false);

  /* ---------------- Send Report Links ----------------
     "Send Report Links" opens SendReportLinksModal. This state was
     previously missing, which crashed the page on load with
     "ReferenceError: linksOpen is not defined". */
  const [linksOpen, setLinksOpen] = useState(false);

  /* ---------------- Report Download Link ----------------
     "Report Download Link" opens ReportDownloadLinkModal: the one public link
     (/report-download) students use to download their own report form. */
  const [downloadLinkOpen, setDownloadLinkOpen] = useState(false);

  // "Show on Report Cards" (§ student report card exam selection) — picks
  // which Main Examination's marks/name students see on their report
  // card (StudentReport.jsx). Only one exam can be active at a time; the
  // backend unflags whatever was previously selected, so this list is
  // just refreshed afterwards rather than patched optimistically for
  // every card.
  const [settingReportExamId, setSettingReportExamId] = useState(null);
  const setReportExam = async (exam) => {
    const makingActive = !exam.is_report_exam;
    try {
      setSettingReportExamId(exam.id);
      await API.put(`/main-exams/${exam.id}/report-exam`, { active: makingActive });
      showToast(
        makingActive
          ? `"${exam.name}" will now show on students' report cards`
          : `"${exam.name}" removed from report cards`
      );
      await load();
    } catch (err) {
      showToast(err?.response?.data?.message || "Failed to update report card exam", "error");
    } finally {
      setSettingReportExamId(null);
    }
  };

  const create = async () => {
    if (!form.name.trim()) return showToast("Examination name is required", "error");
    if (usesCredits && fundMode === "picked" && pickedIds.size === 0) {
      return showToast("Pick at least one student, or switch to funding the whole eligible cohort", "error");
    }
    setFundingError(null);
    try {
      setSaving(true);
      const payload = !usesCredits
        ? { ...form, reserve_credits: false }
        : fundMode === "picked"
          ? { ...form, studentIds: Array.from(pickedIds) }
          : form;
      const res = await API.post("/main-exams", payload);
      showToast("Main Examination created");
      setCreateOpen(false);
      setForm(blank);
      setFundMode("whole");
      setPickedIds(new Set());
      setPickerSearch("");
      if (usesCredits) loadWalletState(); // credits just got reserved — refresh the balance shown on this page
      const newId = res?.data?.id;
      if (newId) navigate(`/main-exams/${newId}`);
      else load();
    } catch (err) {
      const data = err?.response?.data;
      // WalletError codes from examFunding.service.js — NO_ELIGIBLE_STUDENTS,
      // NO_CREDITS, INSUFFICIENT_CREDITS, INVALID_STUDENT_SELECTION —
      // surfaced as a persistent in-modal banner instead of only a
      // toast, per the comment on fundingError's declaration above.
      if (data?.code) {
        setFundingError({ code: data.code, message: data.message });
        loadWalletState(); // the balance may have changed since this page loaded
      } else {
        showToast(data?.message || "Failed to create examination", "error");
      }
    } finally {
      setSaving(false);
    }
  };

  const setField = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  // Online exams always reserve credits; a paper-and-pen exam only when "Use exam credits" is on.
  const isPaperForm = form.delivery_mode === "paper";
  const usesCredits = !isPaperForm || !!form.reserve_credits;
  const openCreate = () => { setFundingError(null); setFundMode("whole"); setPickedIds(new Set()); setPickerSearch(""); setCreateOpen(true); };

  /* ---------------- CREATE (full page view) ---------------- */
  if (createOpen) {
    return (
      <Screen>
        <Toast toast={toast} />
        <PageHeader
          title="New main examination"
          Icon={CalendarRange}
          desc={usesCredits ? "Credits are reserved for every funded student when the examination is created." : "This paper-and-pen exam does not use exam credits."}
          actions={
            <>
              <Button Icon={X} onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button variant="primary" Icon={Plus} onClick={create} loading={saving} disabled={saving}>{saving ? "Creating…" : "Create examination"}</Button>
            </>
          }
        />

        {usesCredits && walletState?.availableCredits != null && (
          <div className="dc-inline" style={{ marginBottom: 16 }}>
            <Wallet size={15} color="var(--text-muted)" />
            <span>
              <strong className="dc-num" style={{ fontWeight: 600 }}>{walletState.availableCredits}</strong> wallet credit{walletState.availableCredits === 1 ? "" : "s"} available
              {walletState.registeredEligibleStudents != null && (
                <> · <strong className="dc-num" style={{ fontWeight: 600 }}>{walletState.registeredEligibleStudents}</strong> eligible student{walletState.registeredEligibleStudents === 1 ? "" : "s"} registered</>
              )}
              . One credit funds one student for the whole examination.
            </span>
          </div>
        )}

        {usesCredits && fundingError && (
          <div className="dc-alert" role="alert" style={{ alignItems: "flex-start" }}>
            <AlertTriangle size={16} style={{ marginTop: 1 }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600, marginBottom: 2 }}>Couldn't fund this examination</div>
              <div>{fundingError.message}</div>
              {fundingError.code === "NO_CREDITS" && (
                <Link to="/wallet" style={{ display: "inline-flex", alignItems: "center", gap: 5, marginTop: 6, fontWeight: 600, color: "var(--primary)", textDecoration: "none" }}>
                  <Wallet size={13} /> Request credits from the Wallet page
                </Link>
              )}
            </div>
          </div>
        )}

        <div className="dc-grid dc-grid-2" style={{ alignItems: "start" }}>
          <Panel title="Details" delay={0}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
              <label className="dc-field" style={{ gridColumn: "1 / -1" }}>
                <span className="dc-field-label">Examination name</span>
                <input className="dc-input" value={form.name} onChange={setField("name")} placeholder="e.g. 2026 Second Year Final Examination" autoFocus />
              </label>
              <label className="dc-field">
                <span className="dc-field-label">Academic year</span>
                <input className="dc-input" value={form.academic_year} onChange={setField("academic_year")} placeholder="e.g. 2026" />
              </label>
              <label className="dc-field">
                <span className="dc-field-label">Term / semester</span>
                <input className="dc-input" value={form.term} onChange={setField("term")} placeholder="e.g. Term 3" />
              </label>
              <label className="dc-field">
                <span className="dc-field-label">Programme</span>
                <input className="dc-input" value={form.programme} onChange={setField("programme")} placeholder="e.g. DTE" />
              </label>
              <label className="dc-field">
                <span className="dc-field-label">Department</span>
                <input className="dc-input" value={form.department} onChange={setField("department")} placeholder="e.g. Engineering" />
              </label>
              <label className="dc-field">
                <span className="dc-field-label">Start date</span>
                <input className="dc-input" type="date" value={form.start_date} onChange={setField("start_date")} />
              </label>
              <label className="dc-field">
                <span className="dc-field-label">End date</span>
                <input className="dc-input" type="date" value={form.end_date} onChange={setField("end_date")} />
              </label>
              <div className="dc-field" style={{ gridColumn: "1 / -1" }}>
                <span className="dc-field-label" id="me-delivery-label">How students write it</span>
                <div role="group" aria-labelledby="me-delivery-label" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button type="button" aria-pressed={form.delivery_mode !== "paper"} className={`dc-btn dc-btn-sm ${form.delivery_mode !== "paper" ? "dc-btn-primary" : "dc-btn-secondary"}`} onClick={() => setForm((f) => ({ ...f, delivery_mode: "online" }))}>Online</button>
                  <button type="button" aria-pressed={form.delivery_mode === "paper"} className={`dc-btn dc-btn-sm ${form.delivery_mode === "paper" ? "dc-btn-primary" : "dc-btn-secondary"}`} onClick={() => setForm((f) => ({ ...f, delivery_mode: "paper" }))}>Paper and pen</button>
                </div>
                <span className="dc-field-hint">
                  {form.delivery_mode === "paper"
                    ? "Schedule each paper as usual (date, time, venue) and set the last day for marks. Students write on paper; the subject teachers enter the marks for the classes they teach, and you release them."
                    : "Each paper is an online assessment that students sit in the exam window."}
                </span>
              </div>
              {isPaperForm && (
                <div className="dc-field" style={{ gridColumn: "1 / -1" }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 13.5, fontWeight: 600, color: "var(--text)" }}>
                    <input type="checkbox" checked={!!form.reserve_credits} onChange={(e) => setForm((f) => ({ ...f, reserve_credits: e.target.checked }))} />
                    Use exam credits
                  </label>
                  <span className="dc-field-hint">
                    {form.reserve_credits
                      ? "Credits are reserved for each funded student, as for an online exam."
                      : "Off: no credits are reserved and the wallet is not charged. Turn on only if your school bills paper exams through exam credits."}
                  </span>
                </div>
              )}
              <label className="dc-field" style={{ gridColumn: "1 / -1" }}>
                <span className="dc-field-label">Description</span>
                <textarea className="dc-input dc-textarea" rows={3} value={form.description} onChange={setField("description")} placeholder="Optional notes about this examination" />
              </label>
            </div>
          </Panel>

          <Panel title={usesCredits ? "Funding" : "Students"} desc={usesCredits ? "Who this examination reserves credits for." : "Who writes this examination. No credits are used."} delay={1}>
            <label className="dc-field">
              <span className="dc-field-label">Cohort / year of study</span>
              <input className="dc-input" type="number" value={form.cohort_year} onChange={setField("cohort_year")} placeholder="e.g. 2" />
              <span className="dc-field-hint">{usesCredits
                ? "Leave blank to fund every registered active student; set a year to fund only that cohort."
                : "Leave blank for every active student; set a year to limit the exam to that cohort. Teachers enter marks for the classes they teach."}</span>
            </label>

            {usesCredits && <div style={{ display: "flex", gap: 8, margin: "16px 0 12px", flexWrap: "wrap" }}>
              <button type="button" aria-pressed={fundMode === "whole"} className={`dc-btn dc-btn-sm ${fundMode === "whole" ? "dc-btn-primary" : "dc-btn-secondary"}`} onClick={() => setFundMode("whole")}>Whole eligible cohort</button>
              <button type="button" aria-pressed={fundMode === "picked"} className={`dc-btn dc-btn-sm ${fundMode === "picked" ? "dc-btn-primary" : "dc-btn-secondary"}`} onClick={() => setFundMode("picked")}>Pick specific students</button>
            </div>}

            {usesCredits && fundMode === "picked" && (
              <>
                <div className="dc-input-wrap">
                  <Search size={15} />
                  <input
                    className="dc-input"
                    value={pickerSearch}
                    onChange={(e) => { setPickerSearch(e.target.value); loadPickerStudents(form.cohort_year, e.target.value); }}
                    placeholder="Name or admission number"
                    aria-label="Search eligible students"
                  />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "10px 0" }}>
                  <span className="dc-num" style={{ fontSize: 12.5, color: walletState?.availableCredits != null && pickedIds.size > walletState.availableCredits ? "var(--destructive)" : "var(--text-muted)" }}>
                    {pickedIds.size} selected{walletState?.availableCredits != null && pickedIds.size > walletState.availableCredits ? ` · short by ${pickedIds.size - walletState.availableCredits} credits` : ""}
                  </span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <Button size="sm" onClick={pickAllVisible}>Select all shown</Button>
                    <Button size="sm" variant="ghost" onClick={clearPicked}>Clear</Button>
                  </div>
                </div>
                <div className="dc-table-wrap" style={{ maxHeight: 320 }}>
                  {pickerLoading ? (
                    <div style={{ display: "grid", gap: 10, padding: 14 }}>{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} h={18} />)}</div>
                  ) : pickerStudents.length === 0 ? (
                    <EmptyState Icon={Users} title="No eligible students match" />
                  ) : (
                    <table className="dc-table" aria-label="Eligible students">
                      <tbody>
                        {pickerStudents.map((st) => (
                          <tr key={st.id} className={`is-clickable${pickedIds.has(st.id) ? " is-checked" : ""}`} onClick={() => togglePicked(st.id)}>
                            <td style={{ width: 36 }}><input type="checkbox" readOnly checked={pickedIds.has(st.id)} aria-label={`Fund ${st.name}`} /></td>
                            <td style={{ fontWeight: 500 }}>{st.name}</td>
                            <td className="dc-num dc-muted">{st.admissionNo}</td>
                            <td className="dc-muted">{st.studentClass}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
          </Panel>
        </div>
      </Screen>
    );
  }

  /* ---------------- LIST ---------------- */
  return (
    <Screen>
      <Toast toast={toast} />
      <PageHeader
        title="Main examinations"
        Icon={CalendarRange}
        desc="Scheduled examination events. Each one groups several subject papers that open and close automatically."
        actions={
          <>
            <Button variant="primary" Icon={Plus} disabled={!!createBlockedReason} onClick={openCreate} title={createBlockedReason || undefined}>
              New examination
            </Button>
          </>
        }
      />

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 20 }}>
        <Button Icon={GraduationCap} onClick={() => setTranscriptOpen(true)}>Download transcripts</Button>
        <Button Icon={Send} onClick={() => setLinksOpen(true)}>Send report links</Button>
        <Button Icon={Link2} onClick={() => setDownloadLinkOpen(true)}>Report download link</Button>
        <span style={{ flex: 1 }} />
        {walletState?.availableCredits != null && (
          <span className="dc-muted dc-num" style={{ fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Wallet size={14} /> {walletState.availableCredits} credits available
          </span>
        )}
        <button type="button" className="dc-icon-btn" onClick={load} title="Refresh" aria-label="Refresh"><RefreshCw size={15} /></button>
        <ThemeToggle theme={theme} onToggle={toggleTheme} />
      </div>

      {(createBlockedReason || creditsNotice) && (
        <div className="dc-inline" data-tone="warning" style={{ marginBottom: 20 }}>
          <AlertTriangle size={15} color="var(--warning)" />
          <span style={{ flex: 1 }}>{createBlockedReason || creditsNotice}</span>
          {noAvailableCredits && (
            <Link to="/wallet" style={{ display: "inline-flex", alignItems: "center", gap: 5, fontWeight: 600, color: "var(--primary)", textDecoration: "none", whiteSpace: "nowrap" }}>
              <Wallet size={13} /> Open wallet
            </Link>
          )}
        </div>
      )}

      {loading ? (
        <div className="dc-card-grid">
          {[1, 2, 3].map((i) => (
            <div key={i} className="dc-panel"><div className="dc-panel-body" style={{ display: "grid", gap: 14 }}>
              <Skeleton w="70%" h={18} /><Skeleton w="90%" h={14} /><Skeleton w="50%" h={14} /><Skeleton h={32} />
            </div></div>
          ))}
        </div>
      ) : list.length === 0 ? (
        <Panel>
          <EmptyState Icon={CalendarRange} title="No main examinations yet" hint="Create one to start scheduling subject papers, e.g. 2026 Second Year Final Examination." />
        </Panel>
      ) : (
        <div className="dc-card-grid">
          {list.map((exam, i) => (
            <ExamCard
              key={exam.id}
              exam={exam}
              index={i}
              onClick={() => navigate(`/main-exams/${exam.id}`)}
              onSetReportExam={() => setReportExam(exam)}
              settingReportExam={settingReportExamId === exam.id}
            />
          ))}
        </div>
      )}

      {linksOpen && <SendReportLinksModal onClose={() => setLinksOpen(false)} onToast={showToast} />}
      {downloadLinkOpen && <ReportDownloadLinkModal onClose={() => setDownloadLinkOpen(false)} onToast={showToast} />}
      {transcriptOpen && <TranscriptsModal exams={list} onClose={() => setTranscriptOpen(false)} onToast={showToast} />}
    </Screen>
  );
}

/* ═══════════════════════════════════════════════════════════
   EXAM CARD (§47)
═══════════════════════════════════════════════════════════ */
function ExamCard({ exam, index, onClick, onSetReportExam, settingReportExam }) {
  const status = exam.status || "draft";
  return (
    <div
      className="dc-panel dc-rise dc-card-link"
      style={{ "--d": Math.min(index, 8), cursor: "pointer" }}
      role="link"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === "Enter") onClick(); }}
    >
      <div className="dc-panel-body" style={{ display: "flex", flexDirection: "column", gap: 14, height: "100%" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 600, lineHeight: 1.35, letterSpacing: "-0.01em" }}>{exam.name}</h3>
          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            {exam.delivery_mode === "paper" && <Badge tone="neutral">Paper and pen</Badge>}
            <Badge tone={STATUS_TONE[status]} style={{ textTransform: "capitalize" }}>{status}</Badge>
          </div>
        </div>

        <div className="dc-muted" style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>
          <CalendarRange size={14} />
          <span className="dc-num">{fmtDate(exam.start_date)} – {fmtDate(exam.end_date)}</span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, padding: "12px 0", borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)" }}>
          <MiniStat Icon={BookOpenCheck} label="Subjects" value={exam.subject_count ?? 0} />
          <MiniStat Icon={Users} label="Active" value={exam.active_subject_count ?? 0} />
          <MiniStat Icon={CheckCircle2} label="Completed" value={exam.completed_subject_count ?? 0} />
        </div>

        {(exam.academic_year || exam.programme || exam.department) && (
          <div className="dc-muted" style={{ fontSize: 12.5 }}>
            {[exam.academic_year, exam.programme, exam.department].filter(Boolean).join(" · ")}
          </div>
        )}

        {/* Picks which exam students see on their report card — see setReportExam() in the parent.
            stopPropagation so this doesn't also trigger the card's navigation. */}
        <div style={{ marginTop: "auto" }}>
          <Button
            size="sm"
            variant={exam.is_report_exam ? "secondary" : "ghost"}
            Icon={ClipboardCheck}
            disabled={settingReportExam}
            onClick={(e) => { e.stopPropagation(); onSetReportExam(); }}
            style={exam.is_report_exam ? { color: "var(--success)", borderColor: "color-mix(in srgb, var(--success) 35%, transparent)", background: "var(--success-tint)" } : undefined}
          >
            {settingReportExam ? "Updating…" : exam.is_report_exam ? "On report cards" : "Show on report cards"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function MiniStat({ Icon, label, value }) {
  return (
    <div>
      <div className="dc-muted" style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 5 }}><Icon size={13} />{label}</div>
      <div className="dc-num" style={{ fontSize: 18, fontWeight: 600, marginTop: 3 }}>{value}</div>
    </div>
  );
}
