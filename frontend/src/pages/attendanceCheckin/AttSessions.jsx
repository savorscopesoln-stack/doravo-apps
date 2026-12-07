/* Check-in ▸ Registers — the day's registers and the form to open a new one.
   A register is one sitting (Morning, Afternoon, a lesson…) for one or more classes, or the whole
   school. While it is open, students scan its rotating code and take a face photo. */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, CalendarCheck, RefreshCw, ChevronLeft, ChevronRight, X, AlertTriangle, KeyRound } from "lucide-react";
import API from "../../api";
import { Panel, Button, Badge, EmptyState, Skeleton, Switch } from "../../components/dashboard/DashboardKit";
import { ATT_BASE, STATE, PERIODS, errMsg, todayISO, addDaysISO, localToIso, timeOf, fmtDate, classesLabel, attGet } from "../../utils/attendanceCheckin";

const CSS = `
.as-bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 14px; }
.as-bar .dc-input { width: 170px; }
.as-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.as-chip { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--card); color: var(--text-secondary); font-family: inherit; font-size: 13px; font-weight: 500; line-height: 1; cursor: pointer; }
.as-chip[aria-pressed="true"] { border-color: var(--primary); background: var(--primary-tint); color: var(--primary); font-weight: 600; }
.as-chip:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.as-count { font-variant-numeric: tabular-nums; font-weight: 600; color: var(--text); }
.as-sub { font-size: 12px; color: var(--text-muted); margin-top: 2px; }
.as-prog { width: 90px; height: 4px; border-radius: 4px; background: var(--border); overflow: hidden; margin-top: 6px; }
.as-prog > span { display: block; height: 100%; background: var(--success); }
.dc-field-hint[data-tone='warning'] { color: var(--warning); }
.as-form-foot { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 16px; }
`;

const pad = (n) => String(n).padStart(2, "0");
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

function defaultTimes() {
  const now = new Date();
  now.setSeconds(0, 0);
  const m = now.getMinutes();
  now.setMinutes(m - (m % 5));
  const end = new Date(now.getTime() + 60 * 60000);
  return { opens: hhmm(now), closes: hhmm(end) };
}

function NewRegister({ classes, settings, me, onCreated, onCancel, notify }) {
  const t = defaultTimes();
  const h = new Date().getHours();
  const [f, setF] = useState({
    classes: [], session_date: todayISO(), period: h < 12 ? "Morning" : h < 17 ? "Afternoon" : "Evening prep", customPeriod: "",
    opens: t.opens, closes: t.closes, late: settings ? String(settings.default_late_minutes) : "15", lateOn: true,
    require_location: true, title: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const toggleClass = (c) => set({ classes: f.classes.includes(c) ? f.classes.filter((x) => x !== c) : [...f.classes.filter((x) => x !== "*"), c] });
  const mine = (me && me.classTeacherOf) || [];

  const save = async () => {
    setError("");
    const period = f.period === "__custom" ? f.customPeriod.trim() : f.period;
    if (!f.classes.length) return setError("Choose at least one class.");
    if (!period) return setError("Name the session.");
    let opens = localToIso(f.session_date, f.opens);
    let closes = localToIso(f.session_date, f.closes);
    if (Date.parse(closes) <= Date.parse(opens)) return setError("The closing time must be after the opening time.");
    setSaving(true);
    try {
      const r = await API.post(`${ATT_BASE}/sessions`, {
        classes: f.classes, session_date: f.session_date, period, title: f.title.trim(),
        opens_at: opens, closes_at: closes, late_after_minutes: f.lateOn ? Number(f.late) || 0 : null,
        require_location: f.require_location,
      });
      notify("Register opened");
      onCreated(r.data);
    } catch (e) {
      setError(errMsg(e, "The register could not be opened."));
    } finally {
      setSaving(false);
    }
  };

  const locationActive = settings && settings.locationActive;
  return (
    <Panel title="Open a register" Icon={Plus} desc="Students in these classes can check in while it is open." actions={<Button size="sm" variant="ghost" Icon={X} onClick={onCancel}>Cancel</Button>} style={{ marginBottom: 20 }}>
      <div className="dc-field" style={{ marginBottom: 14 }}>
        <span className="dc-field-label">Classes</span>
        <div className="as-chips" role="group" aria-label="Classes">
          {mine.length > 0 && mine.filter((c) => classes.includes(c)).map((c) => (
            <button type="button" key={`m-${c}`} className="as-chip" aria-pressed={f.classes.includes(c)} onClick={() => toggleClass(c)}>{c} <span className="dc-muted" style={{ fontSize: 11 }}>your class</span></button>
          ))}
          {classes.filter((c) => !mine.includes(c)).map((c) => (
            <button type="button" key={c} className="as-chip" aria-pressed={f.classes.includes(c)} onClick={() => toggleClass(c)}>{c}</button>
          ))}
          <button type="button" className="as-chip" aria-pressed={f.classes.includes("*")} onClick={() => set({ classes: f.classes.includes("*") ? [] : ["*"] })}>Whole school</button>
        </div>
      </div>
      <div className="dc-form-2">
        <label className="dc-field">
          <span className="dc-field-label">Session</span>
          <select className="dc-select" value={f.period} onChange={(e) => set({ period: e.target.value })}>
            {PERIODS.map((p) => <option key={p} value={p}>{p}</option>)}
            <option value="__custom">Other…</option>
          </select>
        </label>
        {f.period === "__custom" ? (
          <label className="dc-field">
            <span className="dc-field-label">Session name</span>
            <input className="dc-input" value={f.customPeriod} maxLength={60} placeholder="e.g. Mathematics lesson" onChange={(e) => set({ customPeriod: e.target.value })} />
          </label>
        ) : (
          <label className="dc-field">
            <span className="dc-field-label">Note (optional)</span>
            <input className="dc-input" value={f.title} maxLength={150} placeholder="e.g. Room 4, practical" onChange={(e) => set({ title: e.target.value })} />
          </label>
        )}
        <label className="dc-field">
          <span className="dc-field-label">Date</span>
          <input type="date" className="dc-input" value={f.session_date} onChange={(e) => set({ session_date: e.target.value })} />
        </label>
        <div className="dc-field">
          <span className="dc-field-label">Open from – until</span>
          <div style={{ display: "flex", gap: 8 }}>
            <input type="time" className="dc-input" aria-label="Opens at" value={f.opens} onChange={(e) => set({ opens: e.target.value })} />
            <input type="time" className="dc-input" aria-label="Closes at" value={f.closes} onChange={(e) => set({ closes: e.target.value })} />
          </div>
        </div>
        <div className="dc-field">
          <span className="dc-field-label">Late after</span>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Switch checked={f.lateOn} onChange={(v) => set({ lateOn: v })} label="Mark late check-ins" />
            <input className="dc-input" inputMode="numeric" style={{ width: 90 }} disabled={!f.lateOn} aria-label="Minutes after opening" value={f.late} onChange={(e) => set({ late: e.target.value.replace(/[^\d]/g, "").slice(0, 3) })} />
            <span className="dc-muted" style={{ fontSize: 13 }}>min after opening</span>
          </div>
        </div>
        <div className="dc-field">
          <span className="dc-field-label">Second check</span>
          {locationActive ? (
            <>
              <Switch checked={f.require_location} onChange={(v) => set({ require_location: v })} label="Phone must be on school grounds" />
              <span className="dc-field-hint">
                {f.require_location ? `Within ${settings.radius_m} m of the school.` : "Off for this register: students type the 4-digit passcode shown under the code."}
              </span>
            </>
          ) : (
            <span className="dc-field-hint">
              Students type the 4-digit passcode shown under the code.{me && me.isAdmin ? " To use the phone's location instead, turn on the location check in Settings." : ""}
            </span>
          )}
        </div>
      </div>
      {error && <div className="dc-alert" role="alert" style={{ marginTop: 14, marginBottom: 0 }}><AlertTriangle size={16} /><span>{error}</span></div>}
      <div className="as-form-foot">
        <Button variant="primary" Icon={CalendarCheck} loading={saving} onClick={save}>Open register</Button>
        <span className="dc-muted" style={{ fontSize: 12.5 }}>The code appears on the next screen. Project it or show it on your phone.</span>
      </div>
    </Panel>
  );
}

export default function AttSessions({ notify, go, params, me }) {
  const [date, setDate] = useState(params.get("date") || todayISO());
  const [data, setData] = useState(null);
  const [classes, setClasses] = useState([]);
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(params.get("new") === "1");
  const [filter, setFilter] = useState("all");

  const load = useCallback(async () => {
    setError("");
    try {
      const r = await attGet(`${ATT_BASE}/sessions`, { params: { date } });
      setData(r.data);
    } catch (e) {
      setError(errMsg(e, "Registers could not be loaded."));
    }
  }, [date]);
  useEffect(() => { setData(null); load(); }, [load]);
  useEffect(() => {
    attGet(`${ATT_BASE}/classes`).then((r) => setClasses(r.data || [])).catch(() => {});
    attGet(`${ATT_BASE}/settings`).then((r) => setSettings(r.data)).catch(() => {});
  }, []);
  useEffect(() => {
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  const rows = useMemo(() => {
    const list = (data && data.sessions) || [];
    if (filter === "mine") return list.filter((s) => s.canManage);
    if (filter === "open") return list.filter((s) => s.state === "open");
    return list;
  }, [data, filter]);

  return (
    <div>
      <style>{CSS}</style>
      {creating && (
        <NewRegister
          classes={classes} settings={settings} me={me} notify={notify}
          onCancel={() => setCreating(false)}
          onCreated={(s) => go("registers", { session: s.id })}
        />
      )}
      <Panel
        title={date === todayISO() ? "Today's registers" : `Registers · ${fmtDate(date)}`}
        Icon={CalendarCheck}
        actions={<>{!creating && <Button variant="primary" size="sm" Icon={Plus} onClick={() => setCreating(true)}>Open a register</Button>}</>}
        bodyStyle={{ padding: 0 }}
      >
        <div style={{ padding: "0 20px" }}>
          <div className="as-bar">
            <Button size="sm" variant="ghost" Icon={ChevronLeft} aria-label="Previous day" onClick={() => setDate(addDaysISO(date, -1))} />
            <input type="date" className="dc-input" aria-label="Date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
            <Button size="sm" variant="ghost" Icon={ChevronRight} aria-label="Next day" onClick={() => setDate(addDaysISO(date, 1))} />
            {date !== todayISO() && <Button size="sm" onClick={() => setDate(todayISO())}>Today</Button>}
            <span style={{ flex: 1 }} />
            <div className="as-chips" role="group" aria-label="Show">
              {[["all", "All"], ["open", "Open now"], ["mine", "I can manage"]].map(([k, l]) => (
                <button type="button" key={k} className="as-chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>
              ))}
            </div>
            <Button size="sm" variant="ghost" Icon={RefreshCw} aria-label="Refresh" onClick={load} />
          </div>
        </div>
        {error && <div className="dc-alert" role="alert" style={{ margin: "0 20px 16px" }}><AlertTriangle size={16} /><span>{error}</span></div>}
        {!data ? (
          <div style={{ padding: 20, display: "grid", gap: 10 }}><Skeleton h={18} /><Skeleton h={18} /><Skeleton h={18} /></div>
        ) : !rows.length ? (
          <div style={{ padding: "8px 20px 24px" }}>
            <EmptyState Icon={CalendarCheck} title={filter === "all" ? "No registers on this day" : "Nothing matches"} hint="Open a register, then show its code in class." />
          </div>
        ) : (
          <div className="dc-table-wrap">
            <table className="dc-table" aria-label="Registers">
              <thead>
                <tr><th>Session</th><th>Classes</th><th>Open</th><th>Status</th><th>Checked in</th><th>Opened by</th></tr>
              </thead>
              <tbody>
                {rows.map((s) => {
                  const done = (s.counts?.present || 0) + (s.counts?.late || 0) + (s.counts?.excused || 0);
                  const pct = s.expected ? Math.round((done / s.expected) * 100) : 0;
                  return (
                    <tr key={s.id} className="is-clickable" tabIndex={0} onClick={() => go("registers", { session: s.id })} onKeyDown={(e) => e.key === "Enter" && go("registers", { session: s.id })}>
                      <td><b>{s.period}</b>{s.title && <div className="as-sub">{s.title}</div>}</td>
                      <td>{classesLabel(s.classes)}</td>
                      <td>{timeOf(s.opens_at)} – {timeOf(s.closes_at)}</td>
                      <td>
                        <Badge tone={STATE[s.state]?.tone}>{STATE[s.state]?.label}</Badge>
                        {settings?.locationActive && s.check === "passcode" && <div className="as-sub"><KeyRound size={11} /> Passcode instead of location</div>}
                      </td>
                      <td>
                        <span className="as-count">{done}</span><span className="dc-muted"> of {s.expected}</span>
                        {s.counts?.flagged ? <span className="as-sub" style={{ color: "var(--warning)" }}> · {s.counts.flagged} to review</span> : null}
                        <div className="as-prog"><span style={{ width: `${pct}%` }} /></div>
                      </td>
                      <td>{s.created_by_name || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
