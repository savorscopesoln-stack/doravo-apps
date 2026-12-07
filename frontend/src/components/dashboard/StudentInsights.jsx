/* =========================================================================
   STUDENT INSIGHTS (update 34) — the charts on the student dashboard.
   One call: GET /api/dashboard/student. Each card hides itself when the
   school does not use that part (no fees, no check-in register) or when
   the page is switched off for the student portal.
========================================================================= */
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LineChart as LineIcon, CalendarCheck, Wallet, PieChart as PieIcon, Sparkles, Lock, ArrowRight, MonitorCheck } from "lucide-react";
import API from "../../api";
import { Panel, Button, Badge, EmptyState, Skeleton } from "./DashboardKit";
import { TrendChart, Bars, Ring, Delta } from "./DashCharts";
import { TONE, BAND_COLOURS, scoreTone, ksh, monthLabel, shortDay, DASH_CHART_CSS } from "./dashChartUtil";

const termLabel = (x) => [x.term ? `Term ${x.term}` : "", x.year || ""].filter(Boolean).join(" ");

export default function StudentInsights({ pageOn = () => true }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    API.get("/dashboard/student")
      .then((r) => { if (live) { setData(r.data); setFailed(false); } })
      .catch(() => { if (live) setFailed(true); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, []);

  if (failed) return null; // the rest of the dashboard still works
  const marks = data?.marks;
  const trend = (marks?.trend || []).map((x) => ({ ...x, label: x.name }));
  const showAttendance = pageOn("/student/attendance") && (loading || data?.attendance);
  const showFees = pageOn("/student/fees") && (loading || data?.fees);
  const a = data?.attendance;
  const f = data?.fees;
  const improving = (marks?.subjects || []).filter((s) => s.change != null).sort((x, y) => y.change - x.change);

  return (
    <>
      <style>{DASH_CHART_CSS}</style>
      <div className="dc-grid dc-grid-main">
        {/* Progress over time */}
        <Panel
          title="My progress"
          Icon={LineIcon}
          desc="Your average in each assessment, with your class average for comparison."
          actions={marks && !marks.locked && marks.change != null && <Delta value={marks.change} />}
          delay={3}
        >
          {loading ? <Skeleton h={220} r={12} /> : marks?.locked ? (
            <EmptyState Icon={Lock} title="Results are paused" hint={marks.message}>
              {pageOn("/student/fees") && <Button size="sm" onClick={() => navigate("/student/fees")}>Open fees</Button>}
            </EmptyState>
          ) : trend.length === 0 ? (
            <EmptyState Icon={LineIcon} title="No marks yet" hint="Your progress chart appears after your first marked assessment." />
          ) : (
            <TrendChart
              data={trend}
              xKey="label"
              ariaLabel={`Average per assessment: ${trend.map((x) => `${x.name} ${x.avg}%`).join(", ")}`}
              lines={[
                { key: "avg", name: "Me", color: TONE.primary, area: true },
                ...(trend.some((x) => x.classAvg != null) ? [{ key: "classAvg", name: "Class average", color: TONE.muted, dashed: true }] : []),
              ]}
              labelFormat={(l, p) => [l, p && termLabel(p)].filter(Boolean).join(" · ")}
              tickFormat={(v) => (String(v).length > 12 ? `${String(v).slice(0, 11)}…` : v)}
            />
          )}
        </Panel>

        {/* Strengths */}
        <Panel title="Highlights" Icon={Sparkles} delay={4}>
          {loading ? <Skeleton h={180} r={12} /> : !marks || marks.locked || !marks.subjects?.length ? (
            <EmptyState Icon={Sparkles} title="Nothing to show yet" />
          ) : (
            <dl className="dch-kv">
              <div><dt>Overall average</dt><dd><Badge tone={scoreTone(marks.overall)}>{marks.overall}%</Badge></dd></div>
              {marks.best && <div><dt>Strongest subject</dt><dd>{marks.best.subject} · {marks.best.avg}%</dd></div>}
              {marks.weakest && <div><dt>Needs more work</dt><dd>{marks.weakest.subject} · {marks.weakest.avg}%</dd></div>}
              {improving[0] && improving[0].change > 0 && <div><dt>Most improved</dt><dd>{improving[0].subject} <Delta value={improving[0].change} /></dd></div>}
              {improving.length > 0 && improving[improving.length - 1].change < 0 && <div><dt>Dropped most</dt><dd>{improving[improving.length - 1].subject} <Delta value={improving[improving.length - 1].change} /></dd></div>}
              {data?.exams && <div><dt>E-assessments done</dt><dd>{data.exams.done}{data.exams.awaiting ? ` · ${data.exams.awaiting} awaiting results` : ""}</dd></div>}
            </dl>
          )}
        </Panel>
      </div>

      <div className="dc-grid dc-grid-2">
        {/* Subject averages */}
        <Panel title="Subject averages" Icon={PieIcon} desc="Average of all your marks in each subject (sorted by subject code)." delay={5}>
          {loading ? <Skeleton h={240} r={12} /> : !marks || marks.locked || !marks.subjects?.length ? (
            <EmptyState Icon={PieIcon} title="No subject marks yet" />
          ) : (
            <Bars
              data={marks.subjects.map((s) => ({ ...s, label: s.code ? `${s.code} ${s.subject}` : s.subject }))}
              xKey="label" yKey="avg" name="Average" layout="vertical" domain={[0, 100]}
              height={Math.max(160, marks.subjects.length * 30 + 30)}
              colorOf={(r) => TONE[scoreTone(r.avg)]}
              tickFormat={(v) => (String(v).length > 22 ? `${String(v).slice(0, 21)}…` : v)}
              ariaLabel={`Subject averages: ${marks.subjects.map((s) => `${s.subject} ${s.avg}%`).join(", ")}`}
            />
          )}
        </Panel>

        {/* Grade spread */}
        <Panel title="How my marks spread" Icon={PieIcon} desc="How many of your subject marks fall in each percentage band." delay={6}>
          {loading ? <Skeleton h={220} r={12} /> : !marks || marks.locked || !(marks.bands || []).some((b) => b.count) ? (
            <EmptyState Icon={PieIcon} title="No marks yet" />
          ) : (
            <Bars data={marks.bands} xKey="band" yKey="count" name="Marks" unit="" colorOf={(r) => BAND_COLOURS[r.band]}
              ariaLabel={`Marks per band: ${marks.bands.map((b) => `${b.band}% ${b.count}`).join(", ")}`} />
          )}
        </Panel>
      </div>

      {(showAttendance || showFees) && (
        <div className={showAttendance && showFees ? "dc-grid dc-grid-2" : "dc-grid"}>
          {showAttendance && (
            <Panel title="Attendance" Icon={CalendarCheck} desc="From the check-in register over the last 10 weeks."
              actions={<Button size="sm" variant="ghost" onClick={() => navigate("/student/attendance")}>Open <ArrowRight size={14} /></Button>} delay={7}>
              {loading ? <Skeleton h={200} r={12} /> : (
                <div className="dch-split">
                  <Ring value={a.rate} label="Attendance rate" sub="attended" />
                  <dl className="dch-kv dch-grow" style={{ minWidth: 160 }}>
                    <div><dt>Present</dt><dd>{a.present}</dd></div>
                    <div><dt>Late</dt><dd>{a.late}</dd></div>
                    <div><dt>Absent</dt><dd>{a.absent}</dd></div>
                    {a.excused > 0 && <div><dt>Excused</dt><dd>{a.excused}</dd></div>}
                  </dl>
                  {a.weekly?.length > 1 && (
                    <div style={{ flexBasis: "100%" }}>
                      <Bars data={a.weekly} xKey="week" yKey="rate" name="Attended" domain={[0, 100]} height={150}
                        tickFormat={shortDay} labelFormat={(w) => `Week of ${shortDay(w)}`} colorOf={(r) => TONE[scoreTone(r.rate == null ? null : r.rate - 10)]}
                        ariaLabel={`Weekly attendance: ${a.weekly.map((w) => `${w.week} ${w.rate}%`).join(", ")}`} />
                    </div>
                  )}
                </div>
              )}
            </Panel>
          )}
          {showFees && (
            <Panel title="Fees" Icon={Wallet} desc="What has been charged and paid on your account."
              actions={<Button size="sm" variant="ghost" onClick={() => navigate("/student/fees")}>Open <ArrowRight size={14} /></Button>} delay={8}>
              {loading ? <Skeleton h={200} r={12} /> : (
                <div className="dch-split">
                  <Ring value={f.percentPaid} tone={f.balance <= 0 ? "success" : f.percentPaid >= 50 ? "warning" : "danger"} label="Fees paid" sub="paid" />
                  <dl className="dch-kv dch-grow" style={{ minWidth: 170 }}>
                    <div><dt>Charged</dt><dd>{ksh(f.charged)}</dd></div>
                    <div><dt>Paid</dt><dd>{ksh(f.paid)}</dd></div>
                    <div><dt>{f.balance < 0 ? "Credit" : "Balance"}</dt><dd style={{ color: f.balance > 0 ? "var(--destructive)" : "var(--success)" }}>{ksh(Math.abs(f.balance))}</dd></div>
                  </dl>
                  {f.months?.some((m) => m.amount) && (
                    <div style={{ flexBasis: "100%" }}>
                      <Bars data={f.months} xKey="month" yKey="amount" name="Paid" unit="KSh" height={140} tickFormat={monthLabel}
                        labelFormat={(m) => new Date(`${m}-01T00:00:00`).toLocaleDateString("en-KE", { month: "long", year: "numeric" })}
                        ariaLabel={`Payments per month: ${f.months.map((m) => `${m.month} ${m.amount}`).join(", ")}`} />
                    </div>
                  )}
                </div>
              )}
            </Panel>
          )}
        </div>
      )}
      {!loading && data?.exams && pageOn("/student/e-assessments") && data.exams.awaiting > 0 && (
        <div className="dc-inline" data-tone="info" style={{ marginBottom: 20 }}>
          <MonitorCheck size={15} />
          <span className="dc-inline-text">{data.exams.awaiting} of your e-assessment{data.exams.awaiting === 1 ? " is" : "s are"} waiting for results. You will get a notification when they are released.</span>
        </div>
      )}
    </>
  );
}
