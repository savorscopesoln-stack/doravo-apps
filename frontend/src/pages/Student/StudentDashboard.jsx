import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../../api";
import { usePortalPageAccess } from "../../hooks/usePortalPageAccess";
import QRCode from "../../utils/QRCode";
import {
  BarChart3, DoorOpen, Utensils, Percent, Award, TrendingUp, TrendingDown,
  CheckCircle2, Clock, AlertTriangle, ArrowRight, CalendarClock, MapPin,
} from "lucide-react";
import {
  MetricStrip, Panel, Button, Badge, ProgressBar, EmptyState, Skeleton,
  greeting, longDate, useDashboardStyles,
} from "../../components/dashboard/DashboardKit";
import StudentInsights from "../../components/dashboard/StudentInsights";

/* KNEC grading */
const getKnecGrade = (score = 0) => {
  const s = Number(score || 0);
  if (s >= 80) return { grade: 1, label: "Distinction" };
  if (s >= 75) return { grade: 2, label: "Distinction" };
  if (s >= 70) return { grade: 3, label: "Credit" };
  if (s >= 60) return { grade: 4, label: "Credit" };
  if (s >= 50) return { grade: 5, label: "Pass" };
  if (s >= 40) return { grade: 6, label: "Pass" };
  return { grade: 7, label: "Fail" };
};

const scoreTone = (v) => {
  if (v >= 70) return "success";
  if (v >= 50) return "warning";
  return "danger";
};

const fmtDay = (d) => new Date(d).toLocaleDateString("en-KE", { weekday: "short", day: "numeric", month: "short" });
const fmtTime = (d) => new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function StudentDashboard() {
  useDashboardStyles();

  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const studentId = user.id;
  const firstName = String(user.name || "").trim().split(/\s+/)[0] || "there";

  const [marks, setMarks] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [mealCard, setMealCard] = useState(null);
  // update 13: Doravo Finance can switch off Meal cards or Leave-outs on their own (Modules & plan). The
  // panel then disappears: the page is switched off for the student portal, or the API answers FEATURE_OFF.
  const [featureOff, setFeatureOff] = useState({ meals: false, leave: false });
  const { isEnabled: pageOn } = usePortalPageAccess("student");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // Main exams load separately so a failure here never blocks the rest of the page.
  // This is a read-only summary; exam entry is still authorised by the start-exam check.
  const [examDash, setExamDash] = useState({ active: [], upcoming: [], completed: [] });
  const [examLoading, setExamLoading] = useState(true);

  const loadExamDash = async () => {
    try {
      setExamLoading(true);
      const res = await API.get("/student/main-exams/dashboard");
      setExamDash({ active: res.data?.active || [], upcoming: res.data?.upcoming || [], completed: res.data?.completed || [] });
    } catch (err) {
      console.log(err);
    } finally {
      setExamLoading(false);
    }
  };

  const load = async () => {
    try {
      setLoading(true);
      // allSettled: a switched-off (or not licensed) boarding feature must not break the whole dashboard.
      const [m, s, l, meal] = await Promise.allSettled([
        API.get("/student/marks", { params: { studentId } }),
        API.get("/subjects"),
        API.get("/leave-outs/student", { params: { studentId } }),
        API.get(`/meals/my/${studentId}`),
      ]);
      const off = (r) => r.status === "rejected" && r.reason?.response?.status === 403
        && ["FEATURE_OFF", "MODULE_NOT_LICENSED"].includes(r.reason?.response?.data?.code);
      setFeatureOff({ leave: off(l), meals: off(meal) });
      if (m.status === "rejected" || s.status === "rejected") throw (m.reason || s.reason);
      setMarks(m.value.data || []);
      setSubjects(s.value.data || []);
      setLeaves(l.status === "fulfilled" ? l.value.data || [] : []);
      setMealCard(meal.status === "fulfilled" ? meal.value.data || null : null);
      setLoadError(false);
    } catch (err) {
      console.log(err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (studentId) { load(); loadExamDash(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  /* ── analytics ── */
  const analytics = useMemo(() => {
    const scores = marks.map((m) => Number(m.percentage || 0));
    const avg = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    return {
      avg: Math.round(avg),
      highest: Math.max(...scores, 0),
      lowest: scores.length ? Math.min(...scores) : 0,
      grade: getKnecGrade(avg),
      count: scores.length,
    };
  }, [marks]);

  const subjectScores = useMemo(() => {
    const rows = subjects.map((s) => {
      const match = marks.find((m) => m.subjectName === s.name);
      return { subject: s.name, score: match ? Number(match.percentage || 0) : null };
    });
    return rows.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  }, [subjects, marks]);

  const bestSubject = subjectScores.find((r) => r.score !== null);

  /* ── leaves ── */
  const activeLeaves = leaves.filter((l) => l.status === "approved");
  const pendingLeaves = leaves.filter((l) => l.status === "pending");
  const leaveRows = [
    ...pendingLeaves.map((l) => ({ ...l, _tone: "warning" })),
    ...activeLeaves.map((l) => ({ ...l, _tone: "success" })),
  ];

  /* ── meal card ── */
  const mealsPerDay = mealCard?.meals_per_day || 4;
  const createdDate = mealCard?.created_at ? new Date(mealCard.created_at) : new Date();
  const totalDays = Math.max(1, Math.ceil((mealCard?.meals_remaining || 0) / mealsPerDay));
  const expiryDate = new Date(createdDate);
  expiryDate.setDate(expiryDate.getDate() + totalDays - 1);
  const mealNames = ["Breakfast", "Tea Break", "Lunch", "Supper"];
  const lastMealIndex = (mealCard?.meals_remaining % mealsPerDay) || mealsPerDay;
  const lastMeal = mealNames[lastMealIndex - 1];
  const mealActive = String(mealCard?.status || "").toLowerCase() === "active";

  const showMeals = !featureOff.meals && pageOn("/student/meals");
  const showLeave = !featureOff.leave && pageOn("/student/leave");
  const metrics = [
    { label: "Average",   value: analytics.avg, suffix: "%", Icon: Percent,
      foot: analytics.count ? `Across ${analytics.count} subject${analytics.count === 1 ? "" : "s"}` : "No marks yet" },
    { label: "Grade",     value: analytics.count ? analytics.grade.label : "—", Icon: Award,
      foot: analytics.count ? `KNEC grade ${analytics.grade.grade}` : "" },
    { label: "Highest",   value: analytics.highest, suffix: "%", Icon: TrendingUp,
      foot: bestSubject ? bestSubject.subject : "" },
    { label: "Lowest",    value: analytics.lowest, suffix: "%", Icon: TrendingDown, foot: "" },
    ...(showMeals ? [{ label: "Meals left", value: mealCard?.meals_remaining ?? 0, Icon: Utensils,
      foot: mealCard ? `About ${totalDays} day${totalDays === 1 ? "" : "s"}` : "No meal card" }] : []),
  ];

  const subline = [user.admissionNo, user.studentClass].filter(Boolean).join(" · ");

  return (
    <div className="dc-page">
      <header className="dc-hero dc-rise" style={{ "--d": 0 }}>
        <div>
          <div className="dc-eyebrow">{longDate()}</div>
          <h1 className="dc-h1">{greeting()}, {firstName}</h1>
          {subline && <p className="dc-lede">{subline}</p>}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button Icon={BarChart3} onClick={() => navigate("/student/marks")}>Marks</Button>
          <Button Icon={CalendarClock} onClick={() => navigate("/student/timetable")}>Timetable</Button>
        </div>
      </header>

      {loadError && !loading && (
        <div className="dc-alert" role="alert">
          <AlertTriangle size={16} />
          <span style={{ flex: 1 }}>Couldn't load your dashboard.</span>
          <Button size="sm" onClick={load}>Retry</Button>
        </div>
      )}

      {/* Active main examination */}
      {!examLoading && examDash.active.length > 0 && (
        <section className="dc-rise" style={{ "--d": 1, display: "grid", gap: 10, marginBottom: 20 }} aria-label="Active examination">
          {examDash.active.map((s) => (
            <div key={s.session_id} className="sd-exam">
              <div style={{ display: "flex", alignItems: "center", gap: 16, minWidth: 0 }}>
                <div className="sd-exam-mark"><span className="dc-live" data-tone="primary" /></div>
                <div style={{ minWidth: 0 }}>
                  <div className="sd-exam-label">Exam in progress</div>
                  <div className="sd-exam-subject">{s.subject}</div>
                  <div className="sd-exam-meta">
                    <span>{s.main_examination_name}</span>
                    {s.venue && <span><MapPin size={12} /> {s.venue}</span>}
                    {s.end_time && <span><Clock size={12} /> Ends {fmtTime(s.end_time)}</span>}
                  </div>
                </div>
              </div>
              <Button
                variant="primary"
                onClick={() => navigate(`/take-assessment/${s.e_assessment_id}`)}
                disabled={!s.e_assessment_id}
                style={{ height: 40, padding: "0 18px" }}
              >
                Enter exam <ArrowRight size={15} />
              </Button>
            </div>
          ))}
        </section>
      )}

      <MetricStrip items={metrics} loading={loading} delay={2} />

      {/* update 34: progress, subject averages, mark spread, attendance and fees charts */}
      <StudentInsights pageOn={pageOn} />

      {/* update 9: the install prompt is the InstallBanner line under the NavBar (App.jsx) */}

      <div className={showMeals ? "dc-grid dc-grid-main" : "dc-grid"}>
        {/* Performance by subject */}
        <Panel
          title="Performance by subject"
          desc="Your latest percentage in each subject, best first."
          actions={!loading && analytics.count > 0 && <Badge tone={scoreTone(analytics.avg)}>{analytics.avg}% avg</Badge>}
          delay={3}
        >
          {loading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i}><Skeleton w={`${50 - i * 4}%`} h={12} /><Skeleton h={6} style={{ marginTop: 8 }} /></div>
              ))}
            </div>
          ) : subjectScores.length === 0 ? (
            <EmptyState Icon={BarChart3} title="No marks recorded yet" hint="Scores show up here as soon as your teachers enter them." />
          ) : (
            <div className="sd-subjects">
              {subjectScores.map((r, i) => (
                <div key={r.subject} className="sd-subject">
                  <div className="sd-subject-name" title={r.subject}>{r.subject}</div>
                  <div className="sd-subject-bar">
                    {r.score === null
                      ? <div className="dc-bar" />
                      : <ProgressBar value={r.score} tone={scoreTone(r.score)} delay={i} />}
                  </div>
                  <div className="sd-subject-score dc-num">
                    {r.score === null ? <span className="dc-muted">—</span> : <>{r.score}<span className="dc-muted">%</span></>}
                  </div>
                </div>
              ))}
              <div className="sd-legend">
                <span><i data-tone="success" /> 70%+</span>
                <span><i data-tone="warning" /> 50–69%</span>
                <span><i data-tone="danger" /> Below 50%</span>
              </div>
            </div>
          )}
        </Panel>

        {/* Meal card (hidden while Finance has Meal cards switched off) */}
        {showMeals && <Panel title="Meal card" Icon={Utensils} delay={4}
          actions={mealCard && <Badge tone={mealActive ? "success" : "warning"}>{mealCard.status}</Badge>}
        >
          {loading ? (
            <div style={{ display: "flex", gap: 16 }}>
              <div style={{ flex: 1 }}><Skeleton w="50%" h={30} /><Skeleton w="80%" h={12} style={{ marginTop: 18 }} /><Skeleton w="70%" h={12} style={{ marginTop: 10 }} /></div>
              <Skeleton w={112} h={112} r={12} />
            </div>
          ) : !mealCard ? (
            <EmptyState Icon={Utensils} title="No meal card" hint="Visit the dining office to get one assigned." />
          ) : (
            <div className="sd-meal">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="sd-meal-count dc-num">{mealCard.meals_remaining}</div>
                <div className="dc-muted" style={{ fontSize: 13, marginTop: 2 }}>meals remaining</div>
                <dl className="sd-meal-dl">
                  <div><dt>Started</dt><dd>{fmtDay(createdDate)}</dd></div>
                  <div><dt>Runs out</dt><dd>{fmtDay(expiryDate)}</dd></div>
                  <div><dt>Last meal</dt><dd>{lastMeal}</dd></div>
                </dl>
              </div>
              <div className="sd-qr">
                <div className="sd-qr-inner">
                  <QRCode value={JSON.stringify({ id: studentId, name: user.name, status: mealCard.status })} size={96} />
                </div>
                <span>Scan at the counter</span>
              </div>
            </div>
          )}
        </Panel>}
      </div>

      <div className={showLeave ? "dc-grid dc-grid-2" : "dc-grid"}>
        {/* Leave requests (hidden while Finance has Leave-outs switched off) */}
        {showLeave && <Panel
          title="Leave requests"
          Icon={DoorOpen}
          actions={<Button size="sm" variant="ghost" onClick={() => navigate("/student/leave")}>View all <ArrowRight size={14} /></Button>}
          delay={5}
        >
          {loading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} h={34} />)}
            </div>
          ) : leaveRows.length === 0 ? (
            <EmptyState Icon={DoorOpen} title="No open leave requests" />
          ) : (
            <div className="dc-list">
              {leaveRows.map((l) => (
                <div key={l.id} className="dc-list-row">
                  <div className="sd-row-icon" data-tone={l._tone}>
                    {l._tone === "success" ? <CheckCircle2 size={15} /> : <Clock size={15} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="dc-list-title">{l.reason}</div>
                    <div className="dc-list-sub">{l._tone === "success" ? "Approved" : "Waiting for approval"}</div>
                  </div>
                  <Badge tone={l._tone}>{l._tone === "success" ? "Approved" : "Pending"}</Badge>
                </div>
              ))}
            </div>
          )}
        </Panel>}

        {/* Upcoming exams */}
        <Panel title="Upcoming exams" Icon={CalendarClock} delay={6}
          actions={examDash.upcoming.length > 0 && <Badge>{examDash.upcoming.length}</Badge>}
        >
          {examLoading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} h={34} />)}
            </div>
          ) : examDash.upcoming.length === 0 ? (
            <EmptyState Icon={CalendarClock} title="Nothing scheduled" hint="Upcoming main examinations will be listed here." />
          ) : (
            <div className="dc-list">
              {examDash.upcoming.slice(0, 5).map((e, i) => (
                <div key={e.session_id ?? i} className="dc-list-row">
                  <div className="sd-date-tile">
                    {e.exam_date ? (
                      <>
                        <span>{new Date(e.exam_date).toLocaleDateString("en-KE", { month: "short" })}</span>
                        <b>{new Date(e.exam_date).getDate()}</b>
                      </>
                    ) : <b>—</b>}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="dc-list-title">{e.subject}</div>
                    <div className="dc-list-sub">
                      {e.main_examination_name}{e.venue ? ` · ${e.venue}` : ""}
                    </div>
                  </div>
                  {i === 0 && <Badge tone="primary">Next</Badge>}
                </div>
              ))}
            </div>
          )}
          {!examLoading && examDash.completed.length > 0 && (
            <div className="dc-muted" style={{ fontSize: 12.5, marginTop: 14 }}>
              {examDash.completed.length} completed {examDash.completed.length === 1 ? "session" : "sessions"}
            </div>
          )}
        </Panel>
      </div>

      <style>{STUDENT_CSS}</style>
    </div>
  );
}

const STUDENT_CSS = `
.sd-exam {
  position: relative; overflow: hidden;
  display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;
  padding: 18px 20px; border-radius: var(--radius);
  background: var(--primary-tint);
  border: 1px solid color-mix(in srgb, var(--primary) 30%, var(--border));
  box-shadow: var(--shadow-sm);
}
.sd-exam-mark { width: 44px; height: 44px; border-radius: 12px; display: grid; place-items: center; background: var(--card); border: 1px solid var(--border); flex-shrink: 0; }
.sd-exam-mark .dc-live { width: 10px; height: 10px; }
.sd-exam-label { font-size: 12.5px; font-weight: 500; color: var(--primary); }
.sd-exam-subject { font-size: 18px; font-weight: 600; letter-spacing: -0.015em; color: var(--text); margin-top: 1px; }
.sd-exam-meta { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 13px; color: var(--text-secondary); margin-top: 4px; }
.sd-exam-meta span { display: inline-flex; align-items: center; gap: 5px; }

.sd-subjects { display: flex; flex-direction: column; gap: 14px; }
.sd-subject { display: grid; grid-template-columns: minmax(90px, 180px) 1fr 52px; align-items: center; gap: 14px; }
.sd-subject-name { font-size: 13.5px; font-weight: 500; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sd-subject-score { font-size: 13.5px; font-weight: 600; text-align: right; color: var(--text); }
.sd-legend { display: flex; gap: 16px; flex-wrap: wrap; margin-top: 6px; padding-top: 14px; border-top: 1px solid var(--border); font-size: 12px; color: var(--text-muted); }
.sd-legend span { display: inline-flex; align-items: center; gap: 6px; }
.sd-legend i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
.sd-legend i[data-tone='success'] { background: var(--success); }
.sd-legend i[data-tone='warning'] { background: var(--warning); }
.sd-legend i[data-tone='danger'] { background: var(--destructive); }

.sd-meal { display: flex; gap: 18px; align-items: flex-start; }
.sd-meal-count { font-size: 40px; line-height: 1; font-weight: 600; letter-spacing: -0.04em; color: var(--text); }
.sd-meal-dl { margin: 18px 0 0; display: grid; gap: 9px; }
.sd-meal-dl div { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; padding-bottom: 9px; border-bottom: 1px dashed var(--border); }
.sd-meal-dl div:last-child { border-bottom: 0; padding-bottom: 0; }
.sd-meal-dl dt { color: var(--text-muted); }
.sd-meal-dl dd { margin: 0; font-weight: 500; color: var(--text); }
.sd-qr { display: flex; flex-direction: column; align-items: center; gap: 8px; flex-shrink: 0; }
.sd-qr-inner { background: #fff; padding: 8px; border-radius: 12px; border: 1px solid var(--border); box-shadow: var(--shadow-sm); transition: transform .4s var(--ease); }
.sd-qr-inner:hover { transform: scale(1.04); }
.sd-qr span { font-size: 11.5px; color: var(--text-muted); }

.sd-row-icon { width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; flex-shrink: 0; }
.sd-row-icon[data-tone='success'] { background: var(--success-tint); color: var(--success); }
.sd-row-icon[data-tone='warning'] { background: var(--warning-tint); color: var(--warning); }

.sd-date-tile { width: 40px; height: 42px; border-radius: 10px; border: 1px solid var(--border); background: var(--card); display: flex; flex-direction: column; align-items: center; justify-content: center; flex-shrink: 0; line-height: 1.05; }
.sd-date-tile span { font-size: 10.5px; color: var(--primary); font-weight: 500; text-transform: uppercase; letter-spacing: .04em; }
.sd-date-tile b { font-size: 15px; font-weight: 600; color: var(--text); font-variant-numeric: tabular-nums; }

@media (max-width: 560px) {
  .sd-meal { flex-direction: column; align-items: stretch; }
  .sd-qr { align-self: center; }
  .sd-subject { grid-template-columns: 1fr 48px; gap: 6px 12px; }
  .sd-subject-bar { grid-column: 1 / -1; grid-row: 2; }
}
`;
