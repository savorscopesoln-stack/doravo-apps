import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API, { resolveFileUrl } from "../../api";
import { MonitorCheck, Clock, UserRound, Inbox, FileText, ClipboardCheck, RotateCcw, Play, Eye } from "lucide-react";
import { Screen, PageHeader, Panel, Badge, Button, EmptyState } from "../../components/dashboard/DashboardKit";

// available_from / available_until are East Africa Time wall-clock digits
// labelled as UTC (same convention as the main-exam timetable), so format with
// timeZone "UTC" and compare against "now" relabelled the same way (+3h).
const fmtWindow = (v) => new Date(v).toLocaleString(undefined, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
const windowState = (a) => {
  const now = Date.now() + 3 * 60 * 60 * 1000;
  const from = a.available_from ? new Date(a.available_from).getTime() : null;
  const until = a.available_until ? new Date(a.available_until).getTime() : null;
  if (from && now < from) return { open: false, text: `Opens ${fmtWindow(a.available_from)} (EAT)` };
  if (until && now >= until) return { open: false, text: `Closed ${fmtWindow(a.available_until)} (EAT)` };
  if (until) return { open: true, text: `Closes ${fmtWindow(a.available_until)} (EAT)` };
  return { open: true, text: "" };
};

// schedule_state comes from the server: "active" (switch on), "upcoming" (opens later), "closed".
// A granted resit is listed even though its paper is closed.
const stateOf = (a) =>
  a.schedule_state || (String(a.active_status || "").toLowerCase() === "active" ? "active" : "closed");
const isListed = (a) => stateOf(a) !== "closed" || !!a.my_resit_allowed;

const EA_CSS = `
.sea-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 16px; }
.sea-card { background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); padding: 18px 20px; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.sea-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.sea-title { margin: 0; font-size: 15px; font-weight: 600; color: var(--text); line-height: 1.35; }
.sea-subject { margin: 4px 0 0; font-size: 13px; color: var(--text-secondary); }
.sea-facts { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid var(--border); border-radius: var(--radius-sm); }
.sea-fact { padding: 10px 12px; min-width: 0; }
.sea-fact + .sea-fact { border-left: 1px solid var(--border); }
.sea-fact-label { display: flex; align-items: center; gap: 5px; font-size: 12px; color: var(--text-muted); }
.sea-fact-value { display: block; margin-top: 3px; font-size: 13.5px; font-weight: 500; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sea-note { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-secondary); }
.sea-score { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 12px 14px; border-radius: var(--radius-sm); background: var(--success-tint); }
.sea-score-label { font-size: 12px; color: var(--text-secondary); }
.sea-score-value { font-size: 18px; font-weight: 600; color: var(--text); font-variant-numeric: tabular-nums; }
.sea-score-pct { font-size: 15px; font-weight: 600; color: var(--success); font-variant-numeric: tabular-nums; }
.sea-cover { position: relative; height: 160px; border-radius: var(--radius-sm); overflow: hidden; border: 1px solid var(--border); cursor: pointer; background: var(--hover); }
.sea-cover:hover { border-color: var(--border-strong); }
.sea-cover iframe { width: 100%; height: 100%; border: 0; pointer-events: none; background: #fff; }
.sea-cover-catch { position: absolute; inset: 0; }
.sea-cover-cap { position: absolute; left: 8px; bottom: 8px; display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px; border-radius: 999px; background: var(--card); border: 1px solid var(--border); font-size: 12px; color: var(--text-secondary); }
.sea-card .dc-btn { width: 100%; justify-content: center; margin-top: auto; }
`;

export default function StudentEAssessments() {
  const navigate = useNavigate();
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchAssessments();
  }, []);

  const fetchAssessments = async () => {
    try {
      setLoading(true);
      setError("");
      const token = localStorage.getItem("token");
      const res = await API.get("/e-assessments", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = res.data?.assessments || res.data?.data || res.data || [];
      // The server already decides what this student may see (class/year, access
      // list, Start/Stop switch and schedule; see getEAssessments in
      // eAssessment.controller.js). Show exactly what it returned, minus closed
      // papers that are not a granted resit.
      setAssessments(data.filter(isListed));
    } catch (err) {
      console.log(err);
      setError(err?.response?.data?.message || "Assessments could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  const open = (a) => navigate(`/take-assessment/${a.id}`);

  const renderAction = (a) => {
    if (a.my_resit_allowed) {
      return (
        <>
          <div className="sea-note"><RotateCcw size={14} /> Resit granted by your administrator{a.my_attempt_no > 1 ? ` (attempt ${a.my_attempt_no})` : ""}</div>
          <Button variant="primary" Icon={Play} onClick={() => open(a)}>Start resit</Button>
        </>
      );
    }
    if (a.my_submission_status === "released") {
      return (
        <>
          <div className="sea-score">
            <div>
              <div className="sea-score-label">Your score</div>
              <div className="sea-score-value">{a.my_score ?? 0} / {a.total_marks ?? "—"}</div>
            </div>
            {a.total_marks ? (
              <div className="sea-score-pct">{Math.round((Number(a.my_score || 0) / Number(a.total_marks)) * 100)}%</div>
            ) : null}
          </div>
          <Button Icon={Eye} onClick={() => navigate(`/student/e-assessments/${a.id}/result`)}>View marked paper</Button>
        </>
      );
    }
    if (a.my_submission_id) {
      return <div className="dc-inline" data-tone="info" style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}><ClipboardCheck size={14} /> Submitted. Waiting for results.</div>;
    }
    const w = windowState(a);
    return (
      <>
        {w.text && <div className="sea-note"><Clock size={14} /> {w.text}</div>}
        <Button variant="primary" Icon={Play} disabled={!w.open} onClick={() => open(a)}>Take assessment</Button>
      </>
    );
  };

  const statusBadge = (a) => {
    if (a.my_submission_status === "released") return <Badge tone="success">Marked</Badge>;
    if (a.my_submission_id && !a.my_resit_allowed) return <Badge tone="info">Submitted</Badge>;
    if (a.my_resit_allowed) return <Badge tone="warning">Resit</Badge>;
    return stateOf(a) === "upcoming" ? <Badge>Upcoming</Badge> : <Badge tone="success">Open</Badge>;
  };

  return (
    <Screen>
      <style>{EA_CSS}</style>
      <PageHeader title="E-assessments" desc="Exams and tests available to you." Icon={MonitorCheck} />

      {error && !loading ? (
        <Panel>
          <div className="dc-inline" data-tone="danger" style={{ marginTop: 0, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <span>{error}</span>
            <Button size="sm" onClick={fetchAssessments}>Retry</Button>
          </div>
        </Panel>
      ) : loading ? (
        <Panel><p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>Loading assessments…</p></Panel>
      ) : assessments.length === 0 ? (
        <Panel>
          <EmptyState Icon={Inbox} title="No assessments available" hint="Assessments your teachers open for your class appear here." />
        </Panel>
      ) : (
        <div className="sea-grid">
          {assessments.map((a) => (
            <article key={a.id} className="sea-card">
              <div className="sea-top">
                <div style={{ minWidth: 0 }}>
                  <h2 className="sea-title">{a.title}</h2>
                  <p className="sea-subject">{a.subject || "—"}</p>
                </div>
                {statusBadge(a)}
              </div>

              {a.cover_page_url && !a.my_submission_id && (
                <div
                  className="sea-cover"
                  onClick={() => open(a)}
                  role="button"
                  tabIndex={0}
                  aria-label={`View cover page and start ${a.title}`}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") open(a);
                  }}
                >
                  <iframe
                    src={`${resolveFileUrl(a.cover_page_url)}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
                    title={`${a.title} cover page`}
                    tabIndex={-1}
                  />
                  {/* click-catcher: clicks inside the iframe document would not bubble up */}
                  <div className="sea-cover-catch" />
                  <div className="sea-cover-cap"><FileText size={12} /> Cover page</div>
                </div>
              )}

              <div className="sea-facts">
                <div className="sea-fact">
                  <span className="sea-fact-label"><Clock size={12} /> Duration</span>
                  <span className="sea-fact-value">{a.duration_minutes ? `${a.duration_minutes} min` : "—"}</span>
                </div>
                <div className="sea-fact">
                  <span className="sea-fact-label"><UserRound size={12} /> Teacher</span>
                  <span className="sea-fact-value">{a.teacher_name || "Teacher"}</span>
                </div>
              </div>

              {renderAction(a)}
            </article>
          ))}
        </div>
      )}
    </Screen>
  );
}
