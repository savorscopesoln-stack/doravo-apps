/* =========================================================================
   ADMIN INSIGHTS (update 34) — the school at a glance on the admin dashboard.
   One call: GET /api/dashboard/admin. The server already leaves out blocks the
   account cannot open (a bursar sees fees, not leave); `canSee` also hides
   pages the school has switched off.
     • Waiting for you  — approvals with counts that open the right page
     • Fee collection   — collected vs charged, last 30 days, by channel
     • Attendance       — today and the last 7 days (check-in register)
     • Enrolment        — gender split and class sizes
     • Performance      — average by class, by subject, mark spread
     • Recent activity  — payments, leave, documents, profile changes
========================================================================= */
import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Inbox, Wallet, CalendarCheck, GraduationCap, BarChart3, Activity, DoorOpen, UserRoundCog, FileText,
  MonitorCheck, PenLine, Receipt, RefreshCw, ArrowRight,
} from "lucide-react";
import API from "../../api";
import { Panel, Button, Badge, EmptyState, Skeleton } from "./DashboardKit";
import { TrendChart, Bars, Donut, Ring, ActionTile } from "./DashCharts";
import { TONE, SERIES, BAND_COLOURS, scoreTone, ksh, kshShort, shortDay, weekday, DASH_CHART_CSS } from "./dashChartUtil";

const APPROVAL_ICON = {
  "Leave requests": DoorOpen, "Profile changes": UserRoundCog, "Documents to review": FileText,
  "Assessments to approve": MonitorCheck, "Scripts awaiting marking": PenLine, "Unmatched payments": Receipt,
};
const APPROVAL_PAGE = {
  "Leave requests": "Leave-out", "Profile changes": "Profile Change Requests", "Documents to review": "Professional Documents",
  "Assessments to approve": "E-Assessments", "Scripts awaiting marking": "E-Assessments", "Unmatched payments": "Fees",
};
const FEED_ICON = { payment: Receipt, leave: DoorOpen, document: FileText, profile: UserRoundCog };
const ago = (iso) => {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-KE", { day: "numeric", month: "short" });
};
const CHANNEL = { mpesa: "M-Pesa", bank: "Bank", cash: "Cash", cheque: "Cheque", card: "Card", manual: "Manual" };

export default function AdminInsights({ canSee = () => true }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (quiet) => {
    if (quiet) setRefreshing(true);
    try { const r = await API.get("/dashboard/admin"); setData(r.data); setFailed(false); }
    catch { setFailed(true); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(true); }, 120000);
    return () => clearInterval(t);
  }, [load]);

  if (failed && !data) return null;
  const approvals = (data?.approvals || []).filter((a) => canSee(APPROVAL_PAGE[a.key] || "Dashboard"));
  const fees = canSee("Fees") ? data?.fees : null;
  const att = canSee("AttendanceReport") ? data?.attendance : null;
  const people = data?.people;
  const perf = canSee("Reports") || canSee("Marks") ? data?.performance : null;
  const activity = data?.activity || [];
  const pending = approvals.reduce((s, a) => s + a.count, 0);

  return (
    <>
      <style>{DASH_CHART_CSS}</style>

      {(loading || approvals.length > 0) && (
        <section aria-label="Waiting for you" className="dc-rise" style={{ "--d": 2 }}>
          <div className="dch-section-title">
            <Inbox size={14} /> Waiting for you {pending > 0 && <Badge tone="warning">{pending}</Badge>}
            <span style={{ marginLeft: "auto" }}>
              <Button size="sm" variant="ghost" Icon={RefreshCw} onClick={() => load(true)} loading={refreshing} aria-label="Refresh the dashboard charts">Refresh</Button>
            </span>
          </div>
          {loading ? (
            <div className="dch-actions">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} h={70} r={14} />)}</div>
          ) : (
            <div className="dch-actions">
              {approvals.map((a) => (
                <ActionTile key={a.key} Icon={APPROVAL_ICON[a.key] || Inbox} label={a.label} count={a.count}
                  tone={a.key === "Unmatched payments" ? "danger" : "warning"} onClick={() => navigate(a.link)}
                  hint={a.count ? "Open to act" : "Nothing waiting"} />
              ))}
            </div>
          )}
        </section>
      )}

      {(loading || fees) && (
        <div className="dc-grid dc-grid-main">
          <Panel title="Fee collection" Icon={Wallet} desc="Money received in the last 30 days."
            actions={fees && <Button size="sm" variant="ghost" onClick={() => navigate("/fees")}>Open fees <ArrowRight size={14} /></Button>} delay={3}>
            {loading ? <Skeleton h={240} r={12} /> : (
              <>
                <div className="dch-chips" style={{ marginBottom: 10 }}>
                  <Badge tone="success">{ksh(fees.last30)} in 30 days</Badge>
                  {fees.unmatched > 0 && <Badge tone="danger">{fees.unmatched} unmatched payment{fees.unmatched === 1 ? "" : "s"}</Badge>}
                </div>
                <TrendChart data={fees.daily} xKey="date" unit="KSh" domain={[0, "auto"]} lines={[{ key: "amount", name: "Received", color: TONE.success, area: true, dots: false }]}
                  tickFormat={shortDay} labelFormat={(d) => new Date(`${d}T00:00:00`).toLocaleDateString("en-KE", { weekday: "long", day: "numeric", month: "long" })}
                  ariaLabel={`Fees received per day over 30 days, total ${ksh(fees.last30)}`} />
              </>
            )}
          </Panel>
          <Panel title="Collected so far" Icon={Receipt} delay={4}>
            {loading ? <Skeleton h={240} r={12} /> : (
              <div style={{ display: "grid", gap: 18 }}>
                <div className="dch-split">
                  <Ring value={fees.rate} tone={fees.rate >= 75 ? "success" : fees.rate >= 50 ? "warning" : "danger"} label="Collection rate" sub="collected" />
                  <dl className="dch-kv dch-grow" style={{ minWidth: 150 }}>
                    <div><dt>Charged</dt><dd>{kshShort(fees.charged)}</dd></div>
                    <div><dt>Collected</dt><dd>{kshShort(fees.paid)}</dd></div>
                    <div><dt>Outstanding</dt><dd style={{ color: fees.balance > 0 ? "var(--destructive)" : undefined }}>{kshShort(fees.balance)}</dd></div>
                  </dl>
                </div>
                {fees.byChannel?.length > 0 && (
                  <div>
                    <div className="dch-section-title" style={{ marginBottom: 8 }}>By channel · 90 days</div>
                    <Donut height={130} data={fees.byChannel.map((c, i) => ({ name: CHANNEL[c.channel] || c.channel, value: c.amount, color: SERIES[i % SERIES.length] }))}
                      centre={kshShort(fees.byChannel.reduce((s, c) => s + c.amount, 0))} valueFormat={(v) => kshShort(v)} ariaLabel="Payments by channel" />
                  </div>
                )}
              </div>
            )}
          </Panel>
        </div>
      )}

      <div className="dc-grid dc-grid-2">
        {(loading || people) && (
          <Panel title="Enrolment" Icon={GraduationCap} desc="Active students by gender and class."
            actions={people && canSee("Students") && <Button size="sm" variant="ghost" onClick={() => navigate("/students")}>Students <ArrowRight size={14} /></Button>} delay={5}>
            {loading ? <Skeleton h={240} r={12} /> : (
              <div style={{ display: "grid", gap: 16 }}>
                <Donut height={140}
                  data={[{ name: "Female", value: people.gender.female, color: TONE.primary }, { name: "Male", value: people.gender.male, color: TONE.info }, ...(people.gender.other ? [{ name: "Not set", value: people.gender.other, color: TONE.muted }] : [])]}
                  centre={(people.gender.female + people.gender.male + people.gender.other).toLocaleString("en-KE")} centreSub="active"
                  ariaLabel={`Active students: ${people.gender.female} female, ${people.gender.male} male`} />
                {people.byClass.length > 0 && (
                  <Bars data={people.byClass} xKey="className" yKey="students" name="Students" unit="" height={Math.min(420, Math.max(150, people.byClass.length * 26 + 30))} layout="vertical"
                    colorOf={(_, i) => SERIES[i % 2 ? 1 : 0]} tickFormat={(v) => (String(v).length > 20 ? `${String(v).slice(0, 19)}…` : v)}
                    ariaLabel={`Students per class: ${people.byClass.map((c) => `${c.className} ${c.students}`).join(", ")}`} />
                )}
              </div>
            )}
          </Panel>
        )}

        {(loading || att) && (
          <Panel title="Attendance" Icon={CalendarCheck} desc="Check-in register, last 7 days."
            actions={att && <Button size="sm" variant="ghost" onClick={() => navigate("/attendance-report")}>Report <ArrowRight size={14} /></Button>} delay={6}>
            {loading ? <Skeleton h={240} r={12} /> : (
              <div style={{ display: "grid", gap: 16 }}>
                <div className="dch-chips">
                  <Badge tone={att.today.open ? "success" : undefined}>{att.today.open ? `${att.today.open} register${att.today.open === 1 ? "" : "s"} open now` : "No register open now"}</Badge>
                  <Badge>{att.today.sessions} session{att.today.sessions === 1 ? "" : "s"} today</Badge>
                  <Badge tone="success">{att.today.present} present</Badge>
                  {att.today.late > 0 && <Badge tone="warning">{att.today.late} late</Badge>}
                </div>
                {att.daily.some((d) => d.rate != null) ? (
                  <Bars data={att.daily} xKey="date" yKey="rate" name="Checked in" domain={[0, 100]} height={200}
                    tickFormat={weekday} labelFormat={(d, p) => `${shortDay(d)} · ${p ? p.present + p.late : 0} of ${p?.expected || 0} expected`}
                    colorOf={(r) => TONE[scoreTone(r.rate == null ? null : r.rate - 10)]}
                    ariaLabel={`Attendance per day: ${att.daily.map((d) => `${d.date} ${d.rate ?? "none"}`).join(", ")}`} />
                ) : <EmptyState Icon={CalendarCheck} title="No closed registers this week" />}
              </div>
            )}
          </Panel>
        )}
      </div>

      {(loading || perf) && (
        <div className="dc-grid dc-grid-main">
          <Panel title="Performance by class" Icon={BarChart3} desc="Average mark per class over the last 6 months."
            actions={perf && canSee("Reports") && <Button size="sm" variant="ghost" onClick={() => navigate("/reports")}>Reports <ArrowRight size={14} /></Button>} delay={7}>
            {loading ? <Skeleton h={240} r={12} /> : !perf.byClass.length ? <EmptyState Icon={BarChart3} title="No marks in the last 6 months" /> : (
              <Bars data={perf.byClass} xKey="className" yKey="avg" name="Average" domain={[0, 100]} height={300}
                colorOf={(r) => TONE[scoreTone(r.avg)]} refLine={perf.overall != null ? { value: perf.overall } : null}
                labelFormat={(l, p) => `${l} · ${p?.marks?.toLocaleString("en-KE")} marks`}
                tickFormat={(v) => (String(v).length > 12 ? `${String(v).slice(0, 11)}…` : v)}
                ariaLabel={`Average per class: ${perf.byClass.map((c) => `${c.className} ${c.avg}%`).join(", ")}`} />
            )}
          </Panel>
          <Panel title="Mark spread" Icon={BarChart3} desc={perf?.overall != null ? `School average ${perf.overall}%` : "All marks, 6 months"} delay={8}>
            {loading ? <Skeleton h={240} r={12} /> : (
              <>
                <Bars data={perf.bands} xKey="band" yKey="count" name="Marks" unit="" height={160} colorOf={(r) => BAND_COLOURS[r.band]}
                  ariaLabel={`Marks per band: ${perf.bands.map((b) => `${b.band}% ${b.count}`).join(", ")}`} />
                {perf.bySubject?.length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <div className="dch-section-title" style={{ marginBottom: 6 }}>Subjects · best to lowest</div>
                    <div className="dch-people">
                      {perf.bySubject.slice(0, 8).map((s, i) => (
                        <div key={`${s.subject}-${i}`} className="dch-person">
                          <span className="dch-person-name">{s.code ? `${s.code} · ` : ""}{s.subject}</span>
                          <Badge tone={scoreTone(s.avg)}>{s.avg}%</Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </Panel>
        </div>
      )}

      {(loading || activity.length > 0) && (
        <Panel title="Recent activity" Icon={Activity} desc="The latest payments, requests and documents." delay={9} style={{ marginBottom: 20 }}>
          {loading ? <Skeleton h={160} r={12} /> : (
            <ul className="dch-feed">
              {activity.map((x, i) => {
                const Icon = FEED_ICON[x.kind] || Activity;
                return (
                  <li key={`${x.kind}-${x.at}-${i}`}>
                    <button type="button" className="dch-feed-btn" onClick={() => x.link && navigate(x.link)}>
                      <span className="dch-feed-icon" data-kind={x.kind}><Icon size={15} /></span>
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span className="dch-feed-title" style={{ display: "block", textTransform: "none" }}>{x.title}</span>
                        <span className="dch-feed-sub" style={{ display: "block" }}>{x.detail}</span>
                      </span>
                      <span className="dch-feed-time">{ago(x.at)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      )}
    </>
  );
}
