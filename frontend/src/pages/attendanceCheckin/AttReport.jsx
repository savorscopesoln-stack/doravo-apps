/* Check-in ▸ Class report — the class teacher's register for a date range, with every
   check-in face photo at the end so faces can be compared. Downloads as PDF (photos included).
   Photos are deleted after the retention period; the attendance marks stay. */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FileText, Download, Users, CheckCircle2, Clock, UserX, Percent, Images, AlertTriangle, CalendarRange, Info } from "lucide-react";
import { Panel, Button, Badge, MetricStrip, EmptyState, Skeleton } from "../../components/dashboard/DashboardKit";
import AttPhoto from "../../components/attendance/AttPhoto";
import { ATT_BASE, STATUS, METHOD, errMsg, todayISO, addDaysISO, timeOf, fmtDate, downloadReportPdf, attGet } from "../../utils/attendanceCheckin";

const CSS = `
.ar-bar { display: grid; grid-template-columns: minmax(160px, 1.2fr) repeat(2, minmax(140px, 1fr)) auto; gap: 12px; align-items: end; }
@media (max-width: 800px) { .ar-bar { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
.ar-presets { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 12px; }
.ar-chip { height: 30px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--card); color: var(--text-secondary); font-family: inherit; font-size: 12.5px; font-weight: 500; cursor: pointer; }
.ar-chip:hover { border-color: var(--border-strong); }
.ar-stack { display: grid; gap: 20px; margin-top: 20px; }
.ar-stack .dc-metrics { margin-bottom: 0; }
.ar-grid th.ar-sess, .ar-grid td.ar-cell { text-align: center; padding-left: 6px; padding-right: 6px; min-width: 52px; }
.ar-grid th.ar-sess { font-size: 11px; line-height: 1.25; white-space: nowrap; }
.ar-grid th.ar-sess span { display: block; font-weight: 500; color: var(--text-muted); text-transform: none; letter-spacing: 0; }
.ar-grid td.ar-name { position: sticky; left: 0; background: var(--card); z-index: 1; min-width: 180px; box-shadow: inset -1px 0 0 var(--border); }
.ar-grid th.ar-name { position: sticky; left: 0; z-index: 3; box-shadow: inset -1px 0 0 var(--border); }
.ar-mark { display: inline-grid; place-items: center; width: 26px; height: 24px; border-radius: 6px; font-size: 12px; font-weight: 700; }
.ar-mark[data-s="present"] { background: var(--success-tint); color: var(--success); }
.ar-mark[data-s="late"] { background: var(--warning-tint); color: var(--warning); }
.ar-mark[data-s="excused"] { background: var(--info-tint); color: var(--info); }
.ar-mark[data-s="absent"] { background: var(--destructive-tint); color: var(--destructive); }
.ar-mark[data-s="open"] { color: var(--text-muted); font-weight: 500; }
.ar-flagdot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: var(--warning); margin-left: 2px; vertical-align: top; }
.ar-num { font-variant-numeric: tabular-nums; text-align: right; }
.ar-legend { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12px; color: var(--text-muted); padding: 12px 20px 16px; align-items: center; }
.ar-legend span { display: inline-flex; gap: 6px; align-items: center; }
.ar-people { display: grid; }
.ar-person { display: grid; grid-template-columns: minmax(170px, 220px) minmax(0, 1fr); gap: 16px; padding: 14px 0; }
.ar-person + .ar-person { border-top: 1px solid var(--border); }
@media (max-width: 700px) { .ar-person { grid-template-columns: minmax(0, 1fr); gap: 10px; } }
.ar-person-name { font-size: 14px; font-weight: 600; color: var(--text); }
.ar-person-sub { font-size: 12px; color: var(--text-muted); margin-top: 2px; }
.ar-strip { display: flex; flex-wrap: wrap; gap: 10px; }
.ar-shot { width: 92px; margin: 0; display: grid; gap: 4px; }
.ar-shot figcaption { font-size: 11px; line-height: 1.3; color: var(--text-muted); }
.ar-shot figcaption b { color: var(--text); font-weight: 600; }
.ar-shot[data-flag="true"] img, .ar-shot[data-flag="true"] > span { outline: 2px solid var(--warning); outline-offset: 1px; }
.ar-shot .ar-tag { font-weight: 600; }
.ar-shot .ar-tag[data-s="late"] { color: var(--warning); }
.ar-shot .ar-tag[data-s="excused"] { color: var(--info); }
.ar-shot .ar-pflag { color: var(--warning); }
.ar-phead { display: flex; justify-content: space-between; gap: 10px; align-items: center; margin-bottom: 14px; flex-wrap: wrap; }
`;

const LETTER = { present: "P", late: "L", excused: "E", absent: "A", open: "·" };

const mondayOf = (iso) => {
  const d = new Date(`${iso}T12:00:00`);
  const wd = (d.getDay() + 6) % 7;
  return addDaysISO(iso, -wd);
};

export default function AttReport({ notify, params, me }) {
  const [classes, setClasses] = useState([]);
  const mine = (me && me.classTeacherOf) || [];
  const [cls, setCls] = useState(params.get("class") || mine[0] || "");
  const [from, setFrom] = useState(params.get("from") || mondayOf(todayISO()));
  const [to, setTo] = useState(params.get("to") || todayISO());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [photoFilter, setPhotoFilter] = useState("all");

  useEffect(() => {
    attGet(`${ATT_BASE}/classes`).then((r) => {
      const list = r.data || [];
      setClasses(list);
      setCls((c) => c || mine.find((m) => list.includes(m)) || list[0] || "");
    }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const run = useCallback(async (c = cls, f = from, t = to) => {
    if (!c) { setError("Choose a class."); return; }
    setError("");
    setLoading(true);
    try {
      const r = await attGet(`${ATT_BASE}/report`, { params: { class: c, from: f, to: t } });
      setData(r.data);
    } catch (e) {
      setData(null);
      setError(errMsg(e, "The report could not be made."));
    } finally {
      setLoading(false);
    }
  }, [cls, from, to]);

  useEffect(() => { if (cls) run(cls, from, to); }, [cls]); // eslint-disable-line react-hooks/exhaustive-deps

  const preset = (k) => {
    const t = todayISO();
    let f = t; let e = t;
    if (k === "week") f = mondayOf(t);
    if (k === "lastweek") { f = addDaysISO(mondayOf(t), -7); e = addDaysISO(f, 6); }
    if (k === "month") f = `${t.slice(0, 8)}01`;
    if (k === "30") f = addDaysISO(t, -29);
    setFrom(f); setTo(e);
    run(cls, f, e);
  };

  const pdf = async () => {
    if (!data) return;
    setPdfBusy(true);
    try {
      await downloadReportPdf({ cls: data.className, from: data.from, to: data.to });
    } catch (e) {
      let msg = "The PDF could not be made.";
      try { const t = e?.response?.data && (await e.response.data.text()); msg = JSON.parse(t).message || msg; } catch { /* keep default */ }
      notify(msg, "error");
    } finally {
      setPdfBusy(false);
    }
  };

  const multiDay = data && data.from !== data.to;
  const photos = useMemo(() => {
    if (!data) return [];
    const list = data.photos.filter((p) => (photoFilter === "flagged" ? p.flag : photoFilter === "available" ? p.available : true));
    const by = new Map();
    list.forEach((p) => {
      if (!by.has(p.studentId)) by.set(p.studentId, { studentId: p.studentId, name: p.name, admissionNo: p.admissionNo, items: [] });
      by.get(p.studentId).items.push(p);
    });
    return [...by.values()];
  }, [data, photoFilter]);
  const s = data && data.summary;

  return (
    <div>
      <style>{CSS}</style>
      <Panel title="Class report" Icon={FileText} desc="Register, totals and the face photo from every check-in.">
        <form className="ar-bar" onSubmit={(e) => { e.preventDefault(); run(); }}>
          <label className="dc-field">
            <span className="dc-field-label">Class</span>
            <select className="dc-select" value={cls} onChange={(e) => setCls(e.target.value)}>
              {!cls && <option value="">Choose a class</option>}
              {mine.filter((c) => classes.includes(c)).map((c) => <option key={`m-${c}`} value={c}>{c} (your class)</option>)}
              {classes.filter((c) => !mine.includes(c)).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="dc-field"><span className="dc-field-label">From</span><input type="date" className="dc-input" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="dc-field"><span className="dc-field-label">To</span><input type="date" className="dc-input" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
          <div style={{ display: "flex", gap: 8 }}>
            <Button type="submit" variant="primary" Icon={CalendarRange} loading={loading}>Show</Button>
            <Button type="button" Icon={Download} loading={pdfBusy} disabled={!data || !data.sessions.length} onClick={pdf}>PDF</Button>
          </div>
        </form>
        <div className="ar-presets" role="group" aria-label="Quick ranges">
          {[["today", "Today"], ["week", "This week"], ["lastweek", "Last week"], ["month", "This month"], ["30", "Last 30 days"]].map(([k, l]) => (
            <button type="button" key={k} className="ar-chip" onClick={() => preset(k)}>{l}</button>
          ))}
        </div>
        {error && <div className="dc-alert" role="alert" style={{ marginTop: 14, marginBottom: 0 }}><AlertTriangle size={16} /><span>{error}</span></div>}
      </Panel>

      {loading && !data && <div className="ar-stack"><Skeleton h={96} /><Skeleton h={260} /></div>}

      {data && (
        <div className="ar-stack">
          {data.scope === "own" && (
            <div className="dc-inline" data-tone="info" style={{ margin: 0 }}>
              <Info size={16} />
              <span className="dc-inline-text">You are not the class teacher of {data.className}, so this shows only the registers you opened.</span>
            </div>
          )}
          <MetricStrip items={[
            { label: "Attendance", value: s.rate == null ? "—" : `${s.rate}%`, Icon: Percent, foot: `${s.sessions} register${s.sessions === 1 ? "" : "s"} · excused not counted` },
            { label: "Present", value: s.present, Icon: CheckCircle2, foot: `${s.students} students` },
            { label: "Late", value: s.late, Icon: Clock, foot: s.late ? "Counted as attended" : "None" },
            { label: "Absent", value: s.absent, Icon: UserX, foot: s.excused ? `${s.excused} excused` : "Closed registers only" },
          ]} />

          {!data.sessions.length ? (
            <Panel><EmptyState Icon={CalendarRange} title="No registers in this range" hint={`No check-in registers were opened for ${data.className} between ${fmtDate(data.from)} and ${fmtDate(data.to)}.`} /></Panel>
          ) : (
            <>
              <Panel title={`Register · ${data.className}`} Icon={Users} desc={`${fmtDate(data.from)}${multiDay ? ` – ${fmtDate(data.to)}` : ""}`} bodyStyle={{ padding: 0 }}>
                <div className="dc-table-wrap" style={{ maxHeight: 640 }}>
                  <table className="dc-table ar-grid" aria-label={`Attendance register ${data.className}`}>
                    <thead>
                      <tr>
                        <th className="ar-name">Student</th>
                        {data.sessions.map((x) => (
                          <th key={x.id} className="ar-sess" title={`${x.period} · ${fmtDate(x.session_date)} · ${timeOf(x.opens_at)}`}>
                            {multiDay ? fmtDate(x.session_date, { day: "2-digit", month: "short" }) : timeOf(x.opens_at)}
                            <span>{x.period.length > 9 ? `${x.period.slice(0, 8)}.` : x.period}</span>
                          </th>
                        ))}
                        <th className="ar-num">P</th><th className="ar-num">L</th><th className="ar-num">A</th><th className="ar-num">E</th><th className="ar-num">Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((r) => (
                        <tr key={r.student.id}>
                          <td className="ar-name"><b>{r.student.name}</b><div className="dc-muted" style={{ fontSize: 12 }}>{r.student.admissionNo}</div></td>
                          {data.sessions.map((x) => {
                            const c = r.cells[x.id] || { status: "open" };
                            const tip = [STATUS[c.status]?.label, c.time && timeOf(c.time), c.method && METHOD[c.method], c.flag, c.note].filter(Boolean).join(" · ");
                            return (
                              <td key={x.id} className="ar-cell" title={tip}>
                                <span className="ar-mark" data-s={c.status} aria-label={tip}>{LETTER[c.status]}</span>
                                {c.flag && <span className="ar-flagdot" aria-hidden="true" />}
                              </td>
                            );
                          })}
                          <td className="ar-num">{r.totals.present}</td>
                          <td className="ar-num">{r.totals.late}</td>
                          <td className="ar-num">{r.totals.absent}</td>
                          <td className="ar-num">{r.totals.excused}</td>
                          <td className="ar-num"><b>{r.totals.rate == null ? "—" : `${r.totals.rate}%`}</b></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="ar-legend">
                  {["present", "late", "excused", "absent", "open"].map((k) => (
                    <span key={k}><span className="ar-mark" data-s={k}>{LETTER[k]}</span>{k === "open" ? "Register still open" : STATUS[k].label}</span>
                  ))}
                  <span><span className="ar-flagdot" /> Needs a look</span>
                </div>
              </Panel>

              <Panel title="Check-in photos" Icon={Images} desc={`Taken at each check-in. Deleted ${data.retentionDays} days after they are taken; the attendance marks are kept.`}>
                <div className="ar-phead">
                  <div className="dc-muted" style={{ fontSize: 13 }}>
                    {s.photosAvailable} photo{s.photosAvailable === 1 ? "" : "s"} available{s.photosRemoved ? ` · ${s.photosRemoved} already deleted` : ""}{s.flagged ? ` · ${s.flagged} to review` : ""}
                  </div>
                  <div className="ar-presets" style={{ marginTop: 0 }} role="group" aria-label="Show photos">
                    {[["all", "All"], ["available", "Available"], ["flagged", "To review"]].map(([k, l]) => (
                      <button type="button" key={k} className="ar-chip" aria-pressed={photoFilter === k} style={photoFilter === k ? { borderColor: "var(--primary)", color: "var(--primary)", background: "var(--primary-tint)" } : undefined} onClick={() => setPhotoFilter(k)}>{l}</button>
                    ))}
                  </div>
                </div>
                {!photos.length ? <EmptyState Icon={Images} title="No photos" hint={photoFilter === "all" ? "No check-ins with a photo in this range." : "Nothing matches this filter."} /> : (
                  <div className="ar-people">
                    {photos.map((g) => (
                      <section className="ar-person" key={g.studentId} aria-label={`Photos of ${g.name}`}>
                        <div>
                          <div className="ar-person-name">{g.name}</div>
                          <div className="ar-person-sub">{g.admissionNo}</div>
                          <div className="ar-person-sub">{g.items.length} check-in{g.items.length === 1 ? "" : "s"} with a photo{g.items.some((p) => p.flag) ? " · to review" : ""}</div>
                        </div>
                        <div className="ar-strip">
                          {g.items.map((p) => (
                            <figure className="ar-shot" key={p.checkinId} data-flag={String(!!p.flag)}>
                              <AttPhoto checkinId={p.checkinId} hasPhoto={p.available} removed={!p.available} w={92} h={112} label alt={`${p.name}, ${p.period} ${fmtDate(p.date)}`} />
                              <figcaption>
                                <b>{fmtDate(p.date, { day: "2-digit", month: "short" })}</b> {timeOf(p.time)}<br />
                                {p.period}
                                {(p.status !== "present" || p.method !== "qr_face") && <><br /><span className="ar-tag" data-s={p.status}>{p.status !== "present" ? STATUS[p.status]?.label : METHOD[p.method]}</span></>}
                                {p.flag && <><br /><span className="ar-pflag">{p.flag}</span></>}
                              </figcaption>
                            </figure>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </Panel>
            </>
          )}
        </div>
      )}
    </div>
  );
}
