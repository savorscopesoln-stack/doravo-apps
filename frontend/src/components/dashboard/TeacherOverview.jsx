/* =========================================================================
   TEACHER OVERVIEW (update 34) — the top of the teacher dashboard.
   One call: GET /api/dashboard/teacher. Shows the teacher's classes and how
   they are doing, the marks trend, the grade spread, who needs support,
   what is waiting (scripts to mark, returned documents) and attendance.
========================================================================= */
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users, LineChart as LineIcon, PieChart as PieIcon, LifeBuoy, Trophy, FileText, CalendarCheck,
  PenLine, BookOpen, Undo2, ArrowRight, Plus,
} from "lucide-react";
import API from "../../api";
import { usePortalPageAccess } from "../../hooks/usePortalPageAccess";
import { Panel, Button, Badge, EmptyState, Skeleton, greeting, longDate } from "./DashboardKit";
import { TrendChart, Bars, Ring, ActionTile } from "./DashCharts";
import { TONE, BAND_COLOURS, scoreTone, shortDay, weekday, DASH_CHART_CSS } from "./dashChartUtil";

const KIND = [
  { key: "scheme", label: "Schemes of work" },
  { key: "lesson_plan", label: "Lesson plans" },
  { key: "record", label: "Records of work" },
];
const STATUS_TONE = { draft: undefined, submitted: "info", returned: "warning", approved: "success" };

export default function TeacherOverview({ firstName }) {
  const navigate = useNavigate();
  const { isEnabled: pageOn } = usePortalPageAccess("teacher");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    API.get("/dashboard/teacher")
      .then((r) => { if (live) setData(r.data); })
      .catch(() => { if (live) setFailed(true); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, []);

  const classes = data?.classes || [];
  const learners = classes.reduce((s, c) => s + (c.students || 0), 0);
  const uniqueClasses = new Set(classes.map((c) => c.className)).size;
  const todo = data?.todo || {};
  const docsOn = pageOn("/teacher/professional-documents");
  const marking = pageOn("/teacher/e-assessments");

  return (
    <section aria-label="Overview" style={{ marginBottom: 28 }}>
      <style>{DASH_CHART_CSS}</style>
      <header className="dc-hero dc-rise" style={{ "--d": 0 }}>
        <div>
          <div className="dc-eyebrow">{longDate()}</div>
          <h1 className="dc-h1">{greeting()}, {firstName}</h1>
          <p className="dc-lede">
            {loading ? "Loading your classes…" : classes.length
              ? `${classes.length} subject class${classes.length === 1 ? "" : "es"} · ${uniqueClasses} class${uniqueClasses === 1 ? "" : "es"} · ${learners.toLocaleString("en-KE")} learners`
              : "Your teaching at a glance"}
          </p>
        </div>
        {docsOn && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Button Icon={Plus} onClick={() => navigate("/teacher/professional-documents?new=lesson_plan")}>New lesson plan</Button>
          </div>
        )}
      </header>

      {failed ? null : (
        <>
          <div className="dch-actions dc-rise" style={{ "--d": 1 }}>
            {marking && <ActionTile Icon={PenLine} label="Scripts to mark" count={todo.toMark} tone="warning" onClick={() => navigate("/teacher/e-assessments")} hint={loading ? "" : todo.toMark ? "Submitted, not yet marked" : "All caught up"} />}
            {docsOn && <ActionTile Icon={Undo2} label="Documents returned" count={todo.docsReturned} tone="danger" onClick={() => navigate("/teacher/professional-documents")} hint={todo.docsReturned ? "Need your changes" : "Nothing returned"} />}
            <ActionTile Icon={LifeBuoy} label="Learners below 50%" count={data?.learners?.support?.length || 0} tone="warning" onClick={() => document.getElementById("to-support")?.scrollIntoView({ behavior: "smooth", block: "start" })} hint="Across your subjects" />
            {data?.attendance && <ActionTile Icon={CalendarCheck} label="Attendance, 14 days" suffix="%" count={data.attendance.rate == null ? 0 : Math.round(data.attendance.rate)} tone={scoreTone(data.attendance.rate)} hint="Your classes checked in" onClick={() => navigate("/teacher/attendance")} />}
          </div>

          <div className="dc-grid dc-grid-main">
            <Panel title="My classes" Icon={Users} desc="Average mark of each class in the subject you teach them." delay={2}>
              {loading ? <Skeleton h={220} r={12} /> : !classes.length ? (
                <EmptyState Icon={Users} title="No classes assigned yet" hint="Ask the office to assign your subjects and classes." />
              ) : classes.some((c) => c.avg != null) ? (
                <Bars
                  data={classes.map((c) => ({ ...c, label: `${c.className} · ${c.code || c.subject}` }))}
                  xKey="label" yKey="avg" name="Average" layout="vertical" domain={[0, 100]}
                  height={Math.max(150, classes.length * 32 + 30)}
                  colorOf={(r) => TONE[scoreTone(r.avg)]}
                  labelFormat={(l, p) => `${p?.className} · ${p?.subject} (${p?.students} learners, ${p?.assessments} assessment${p?.assessments === 1 ? "" : "s"})`}
                  tickFormat={(v) => (String(v).length > 16 ? `${String(v).slice(0, 15)}…` : v)}
                  ariaLabel={`Class averages: ${classes.map((c) => `${c.className} ${c.subject} ${c.avg ?? "no marks"}`).join(", ")}`}
                />
              ) : (
                <div className="dc-list">
                  {classes.map((c) => (
                    <div key={`${c.subjectId}:${c.classId}`} className="dc-list-row">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="dc-list-title">{c.className}</div>
                        <div className="dc-list-sub">{c.subject} · {c.students} learners</div>
                      </div>
                      <Badge>No marks yet</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <Panel title="Grade spread" Icon={PieIcon} desc="Your learners' marks in the last 6 months, by band." delay={3}>
              {loading ? <Skeleton h={220} r={12} /> : !data?.bands ? (
                <EmptyState Icon={PieIcon} title="No marks yet" />
              ) : (
                <Bars data={data.bands} xKey="band" yKey="count" name="Marks" unit="" colorOf={(r) => BAND_COLOURS[r.band]}
                  ariaLabel={`Marks per band: ${data.bands.map((b) => `${b.band}% ${b.count}`).join(", ")}`} />
              )}
            </Panel>
          </div>

          <div className="dc-grid dc-grid-2">
            <Panel title="Marks trend" Icon={LineIcon} desc="Average of your learners in each assessment." delay={4}>
              {loading ? <Skeleton h={220} r={12} /> : !(data?.trend || []).length ? (
                <EmptyState Icon={LineIcon} title="No assessments marked yet" />
              ) : (
                <TrendChart data={data.trend} xKey="name" lines={[{ key: "avg", name: "Average", color: TONE.primary, area: true }]}
                  refLine={{ value: 50, label: "50%" }}
                  tickFormat={(v) => (String(v).length > 12 ? `${String(v).slice(0, 11)}…` : v)}
                  labelFormat={(l, p) => `${l}${p?.term ? ` · Term ${p.term} ${p.year || ""}` : ""} (${p?.marks || 0} marks)`}
                  ariaLabel={`Average per assessment: ${data.trend.map((x) => `${x.name} ${x.avg}%`).join(", ")}`} />
              )}
            </Panel>

            <Panel title="Learners" Icon={Trophy} desc="Average across your subjects in the last 6 months." delay={5} id="to-support">
              {loading ? <Skeleton h={220} r={12} /> : !data?.learners ? (
                <EmptyState Icon={Trophy} title="No marks yet" />
              ) : (
                <div className="dc-grid dc-grid-2" style={{ marginBottom: 0, gap: 18 }}>
                  <div>
                    <div className="dch-section-title"><Trophy size={14} /> Top performers</div>
                    <div className="dch-people">
                      {data.learners.top.map((p, i) => (
                        <div key={p.id} className="dch-person">
                          <span className="dch-person-rank">{i + 1}</span>
                          <span className="dch-person-name">{p.name}<div className="dch-person-sub">{p.className}</div></span>
                          <Badge tone={scoreTone(p.avg)}>{p.avg}%</Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="dch-section-title"><LifeBuoy size={14} /> Need support</div>
                    {data.learners.support.length === 0 ? <div className="dc-muted" style={{ fontSize: 13 }}>Everyone is at 50% or above.</div> : (
                      <div className="dch-people">
                        {data.learners.support.map((p) => (
                          <div key={p.id} className="dch-person">
                            <span className="dch-person-name">{p.name}<div className="dch-person-sub">{p.className}</div></span>
                            <Badge tone="danger">{p.avg}%</Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </Panel>
          </div>

          <div className={docsOn && data?.attendance ? "dc-grid dc-grid-2" : "dc-grid"}>
            {docsOn && (
              <Panel title="Professional documents" Icon={FileText} desc="Your schemes of work, lesson plans and records of work."
                actions={<Button size="sm" variant="ghost" onClick={() => navigate("/teacher/professional-documents")}>Open <ArrowRight size={14} /></Button>} delay={6}>
                {loading ? <Skeleton h={140} r={12} /> : (
                  <div className="dc-list">
                    {KIND.map((k) => {
                      const s = (todo.docs || {})[k.key] || {};
                      const total = Object.values(s).reduce((a, b) => a + b, 0);
                      return (
                        <div key={k.key} className="dc-list-row">
                          <div className="sd-row-icon" style={{ background: "var(--primary-tint)", color: "var(--primary)", width: 30, height: 30, borderRadius: 9, display: "grid", placeItems: "center" }}>
                            {k.key === "lesson_plan" ? <BookOpen size={15} /> : <FileText size={15} />}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="dc-list-title">{k.label}</div>
                            <div className="dch-chips" style={{ marginTop: 4 }}>
                              {total === 0 ? <span className="dc-muted" style={{ fontSize: 12.5 }}>None yet</span> : Object.entries(s).filter(([, n]) => n).map(([st, n]) => <Badge key={st} tone={STATUS_TONE[st]}>{n} {st}</Badge>)}
                            </div>
                          </div>
                          {k.key === "lesson_plan" && <Button size="sm" Icon={Plus} onClick={() => navigate("/teacher/professional-documents?new=lesson_plan")}>New</Button>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Panel>
            )}
            {data?.attendance && (
              <Panel title="Attendance of my classes" Icon={CalendarCheck} desc="Check-in register, last 14 days." delay={7}>
                <div className="dch-split">
                  <Ring value={data.attendance.rate} label="Attendance" sub="checked in" size={100} />
                  <div className="dch-grow">
                    <Bars data={data.attendance.daily} xKey="date" yKey="rate" name="Checked in" domain={[0, 100]} height={150}
                      tickFormat={weekday} labelFormat={(d, p) => `${shortDay(d)} · ${p?.present + p?.late} of ${p?.expected}`}
                      colorOf={(r) => TONE[scoreTone(r.rate == null ? null : r.rate - 10)]}
                      ariaLabel={`Daily attendance: ${data.attendance.daily.map((d) => `${d.date} ${d.rate}%`).join(", ")}`} />
                  </div>
                </div>
              </Panel>
            )}
          </div>
        </>
      )}
    </section>
  );
}
