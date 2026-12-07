/* Check-in ▸ one register — the rotating class code, the live roster with face photos,
   full-screen projector view, close / reopen, and marking a student by hand (with a note). */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, QrCode, Maximize2, Lock, Unlock, FileText, Search, Users, CheckCircle2, Clock, AlertTriangle, UserX, Save, MapPin, Smartphone,
} from "lucide-react";
import API from "../../api";
import { Panel, Button, Badge, MetricStrip, EmptyState, Skeleton, PageOverlay } from "../../components/dashboard/DashboardKit";
import LiveQr from "../../components/attendance/LiveQr";
import AttPhoto from "../../components/attendance/AttPhoto";
import { ATT_BASE, STATUS, STATE, METHOD, errMsg, timeOf, fmtDate, classesLabel, metres, attGet } from "../../utils/attendanceCheckin";

const CSS = `
.ad-top { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 18px; }
.ad-title { font-size: 17px; font-weight: 600; color: var(--text); letter-spacing: -0.01em; }
.ad-sub { font-size: 13px; color: var(--text-muted); margin-top: 2px; }
.ad-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-left: auto; align-items: center; }
.ad-grid { display: grid; grid-template-columns: minmax(300px, 360px) minmax(0, 1fr); gap: 20px; align-items: start; margin-bottom: 20px; }
@media (max-width: 1000px) { .ad-grid { grid-template-columns: minmax(0, 1fr); } }
.ad-code { display: grid; justify-items: center; gap: 12px; }
.ad-how { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; font-size: 13px; color: var(--text-secondary); width: 100%; }
.ad-how li { display: flex; gap: 10px; }
.ad-how b { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: var(--bg); border: 1px solid var(--border); font-size: 11px; flex: none; color: var(--text); }
.ad-side { display: grid; gap: 16px; }
.ad-side .dc-metrics { margin-bottom: 0; }
.ad-bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 0 20px 14px; }
.ad-chip { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--card); color: var(--text-secondary); font-family: inherit; font-size: 13px; font-weight: 500; cursor: pointer; }
.ad-chip[aria-pressed="true"] { border-color: var(--primary); background: var(--primary-tint); color: var(--primary); font-weight: 600; }
.ad-search { position: relative; flex: 1 1 220px; }
.ad-search svg { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); color: var(--text-muted); }
.ad-search .dc-input { padding-left: 34px; width: 100%; }
.ad-name { font-weight: 600; color: var(--text); }
.ad-small { font-size: 12px; color: var(--text-muted); }
.ad-flag { font-size: 12px; color: var(--warning); display: inline-flex; gap: 4px; align-items: center; }
.ad-detail { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 18px; padding: 6px 4px 10px; }
@media (max-width: 640px) { .ad-detail { grid-template-columns: minmax(0, 1fr); } }
.ad-facts { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 6px 14px; font-size: 13px; margin: 0 0 14px; }
.ad-facts dt { color: var(--text-muted); }
.ad-facts dd { margin: 0; color: var(--text); }
.ad-mark { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.ad-seg { display: inline-flex; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
.ad-seg button { border: 0; background: var(--card); color: var(--text-secondary); font-family: inherit; font-size: 13px; font-weight: 500; padding: 0 12px; height: 34px; cursor: pointer; }
.ad-seg button + button { box-shadow: inset 1px 0 0 var(--border); }
.ad-seg button[aria-pressed="true"] { background: var(--primary-tint); color: var(--primary); font-weight: 600; }
.ad-big { display: grid; grid-template-columns: auto minmax(260px, 1fr); gap: 40px; align-items: center; justify-content: center; padding: 10px 0; }
@media (max-width: 900px) { .ad-big { grid-template-columns: minmax(0, 1fr); justify-items: center; } }
.ad-big-count { font-size: 56px; font-weight: 700; letter-spacing: -0.03em; color: var(--text); line-height: 1; font-variant-numeric: tabular-nums; }
.ad-big-count small { font-size: 22px; font-weight: 500; color: var(--text-muted); letter-spacing: 0; }
.ad-big-steps { margin: 18px 0 0; padding: 0; list-style: none; display: grid; gap: 12px; font-size: 17px; color: var(--text-secondary); }
.ad-big-steps li { display: flex; gap: 12px; align-items: center; }
.ad-big-steps b { display: inline-grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: var(--primary-tint); color: var(--primary); font-size: 14px; flex: none; }
.ad-recent { margin-top: 22px; display: grid; gap: 6px; }
.ad-recent-row { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; color: var(--text-secondary); padding: 6px 0; border-top: 1px solid var(--border); }
`;

function MarkForm({ row, sessionId, onDone, notify }) {
  const c = row.checkin;
  const [status, setStatus] = useState(c ? c.status : "present");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const needsNote = !c || c.method !== "manual" || status === "absent";
  const save = async () => {
    setError("");
    if (needsNote && !note.trim()) return setError(status === "absent" ? "Give a reason for removing this check-in." : c ? "Give a reason for changing a scanned check-in." : "Add a short note, e.g. phone battery dead, seen in class.");
    setBusy(true);
    try {
      await API.post(`${ATT_BASE}/sessions/${sessionId}/mark`, { student_id: row.student.id, status, note: note.trim() });
      notify(status === "absent" ? "Check-in removed" : `${row.student.name} marked ${STATUS[status].label.toLowerCase()}`);
      onDone();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const options = c ? ["present", "late", "excused", "absent"] : ["present", "late", "excused"];
  return (
    <div>
      <div className="ad-small" style={{ marginBottom: 6 }}>{c ? "Change this check-in" : "Mark by hand"}</div>
      <div className="ad-mark">
        <div className="ad-seg" role="group" aria-label="Status">
          {options.map((k) => <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)}>{k === "absent" ? "Remove" : STATUS[k].label}</button>)}
        </div>
        <input className="dc-input" style={{ flex: "1 1 220px" }} maxLength={300} value={note} placeholder={needsNote ? "Reason (required)" : "Note (optional)"} aria-label="Reason" onChange={(e) => setNote(e.target.value)} />
        <Button size="sm" variant={status === "absent" ? "danger" : "primary"} Icon={status === "absent" ? UserX : Save} loading={busy} onClick={save}>{status === "absent" ? "Remove" : "Save"}</Button>
      </div>
      {error && <div className="dc-field-hint" data-tone="danger" style={{ marginTop: 6 }}>{error}</div>}
    </div>
  );
}

export default function AttSessionDetail({ sessionId, notify, go }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(null);
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reopenMin, setReopenMin] = useState("15");

  const load = useCallback(async () => {
    try {
      const r = await attGet(`${ATT_BASE}/sessions/${sessionId}`);
      setD(r.data);
      setError("");
    } catch (e) {
      setError(errMsg(e, "This register could not be loaded."));
    }
  }, [sessionId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!d || d.summary.state === "closed") return undefined;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [d, load]);

  const onQrState = useCallback((st) => { if (d && st !== d.summary.state) load(); }, [d, load]);

  const rows = useMemo(() => {
    if (!d) return [];
    const q = search.trim().toLowerCase();
    return d.roster
      .filter((r) => (filter === "in" ? r.checkin : filter === "missing" ? !r.checkin : filter === "flagged" ? r.checkin && r.checkin.flag : true))
      .filter((r) => !q || r.student.name.toLowerCase().includes(q) || String(r.student.admissionNo).toLowerCase().includes(q))
      .sort((a, b) => (a.checkin ? 0 : 1) - (b.checkin ? 0 : 1) || (a.checkin && b.checkin ? Date.parse(b.checkin.checked_at) - Date.parse(a.checkin.checked_at) : a.student.name.localeCompare(b.student.name)));
  }, [d, filter, search]);

  const act = async (path, body, msg) => {
    setBusy(true);
    try {
      await API.post(`${ATT_BASE}/sessions/${sessionId}/${path}`, body || {});
      notify(msg);
      await load();
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };

  if (!d) {
    return error ? (
      <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span style={{ flex: 1 }}>{error}</span><Button size="sm" onClick={() => go("registers")}>Back to registers</Button></div>
    ) : <div style={{ display: "grid", gap: 14 }}><Skeleton h={40} w="40%" /><Skeleton h={300} /></div>;
  }

  const s = d.session;
  const sum = d.summary;
  const checkedIn = sum.present + sum.late + sum.excused;
  const multiClass = s.classes.length > 1 || s.classes.includes("*");
  const reportClass = s.classes.includes("*") ? "" : s.classes[0];
  const recent = d.roster.filter((r) => r.checkin && r.checkin.method !== "manual").sort((a, b) => Date.parse(b.checkin.checked_at) - Date.parse(a.checkin.checked_at)).slice(0, 6);

  if (full) {
    const size = Math.max(220, Math.min(480, (typeof window !== "undefined" ? window.innerHeight : 800) - 300 - (s.check === "passcode" ? 120 : 0)));
    return (
      <PageOverlay title={`${s.period} register`} desc={`${classesLabel(s.classes)} · open until ${timeOf(s.closes_at)}`} Icon={QrCode} onClose={() => setFull(false)} backLabel="Exit full screen">
        <style>{CSS}</style>
        <div className="ad-big">
          <LiveQr sessionId={s.id} size={size} onState={onQrState} />
          <div>
            <div className="ad-big-count">{checkedIn}<small> of {sum.expected} checked in</small></div>
            <ol className="ad-big-steps">
              <li><b>1</b> Open the student portal and tap Check in</li>
              <li><b>2</b> Scan this code (or use your phone camera)</li>
              <li><b>3</b> {s.check === "passcode" ? "Type the 4-digit passcode under the code" : "Allow location when your phone asks"}</li>
              <li><b>4</b> Take a photo of your face</li>
            </ol>
            {recent.length > 0 && (
              <div className="ad-recent" aria-live="polite">
                {recent.map((r) => (
                  <div className="ad-recent-row" key={r.student.id}><span>{r.student.name}</span><span>{timeOf(r.checkin.checked_at)}</span></div>
                ))}
              </div>
            )}
          </div>
        </div>
      </PageOverlay>
    );
  }

  return (
    <div>
      <style>{CSS}</style>
      <div className="ad-top">
        <Button size="sm" Icon={ArrowLeft} onClick={() => go("registers", { date: s.session_date })}>Registers</Button>
        <div>
          <div className="ad-title">{s.period}{s.title ? ` · ${s.title}` : ""} <Badge tone={STATE[s.state]?.tone}>{STATE[s.state]?.label}</Badge></div>
          <div className="ad-sub">{classesLabel(s.classes)} · {fmtDate(s.session_date)} · {timeOf(s.opens_at)} – {timeOf(s.closes_at)}{s.late_after_minutes != null ? ` · late after ${s.late_after_minutes} min` : ""}{s.created_by_name ? ` · opened by ${s.created_by_name}` : ""}</div>
        </div>
        <div className="ad-actions">
          {s.canManage && s.state === "open" && <Button Icon={Maximize2} onClick={() => setFull(true)}>Project full screen</Button>}
          {s.canManage && s.state !== "closed" && <Button Icon={Lock} loading={busy} onClick={() => act("close", null, "Register closed")}>Close now</Button>}
          {s.canManage && s.state === "closed" && (
            <>
              <select className="dc-select" style={{ width: 120 }} aria-label="Reopen for" value={reopenMin} onChange={(e) => setReopenMin(e.target.value)}>
                {["10", "15", "30", "60"].map((m) => <option key={m} value={m}>{m} minutes</option>)}
              </select>
              <Button Icon={Unlock} loading={busy} onClick={() => act("reopen", { minutes: Number(reopenMin) }, "Register reopened")}>Reopen</Button>
            </>
          )}
          {reportClass && <Button Icon={FileText} onClick={() => go("report", { class: reportClass, from: s.session_date, to: s.session_date })}>Class report</Button>}
        </div>
      </div>

      <div className="ad-grid">
        <Panel title="Class code" Icon={QrCode} desc={s.state === "open" ? "Changes every few seconds. Students scan it in the room." : undefined}>
          {s.canManage ? (
            <div className="ad-code">
              <LiveQr sessionId={s.id} size={240} onState={onQrState} />
              <ol className="ad-how">
                <li><b>1</b><span>Students open the portal and tap <strong>Check in</strong>, or point their phone camera at the code.</span></li>
                <li><b>2</b><span>{s.check === "location" ? "Their phone confirms they are on school grounds." : "They type the 4-digit passcode shown under the code. It changes with the code."}</span></li>
                <li><b>3</b><span>They take a face photo and appear in the list on the right.</span></li>
              </ol>
            </div>
          ) : (
            <EmptyState Icon={Lock} title="Code hidden" hint="Only the teacher who opened this register, the class teacher or the office can show its code." />
          )}
        </Panel>
        <div className="ad-side">
          <MetricStrip items={[
            { label: "Expected", value: sum.expected, Icon: Users, foot: multiClass ? classesLabel(s.classes) : s.classes[0] },
            { label: "Checked in", value: checkedIn, Icon: CheckCircle2, foot: sum.expected ? `${Math.round((checkedIn / sum.expected) * 100)}% of the class` : "—" },
            { label: "Late", value: sum.late, Icon: Clock, foot: s.late_after_minutes != null ? `After ${timeOf(new Date(Date.parse(s.opens_at) + s.late_after_minutes * 60000))}` : "Not tracked" },
            { label: "Not yet", value: sum.missing, Icon: UserX, foot: s.state === "closed" ? "Marked absent" : "Still to check in" },
          ]} />
          {sum.flagged > 0 && (
            <div className="dc-inline" data-tone="warning" style={{ margin: 0 }}>
              <AlertTriangle size={16} />
              <span className="dc-inline-text">{sum.flagged} check-in{sum.flagged === 1 ? " needs" : "s need"} a look, e.g. the same phone used for two students. Compare the photos.</span>
              <Button size="sm" onClick={() => setFilter("flagged")}>Show</Button>
            </div>
          )}
          {error && <div className="dc-alert" role="alert" style={{ margin: 0 }}><AlertTriangle size={16} /><span>{error}</span></div>}
        </div>
      </div>

      <Panel title="Students" Icon={Users} desc="Click a student to see the photo and details, or to mark them by hand." bodyStyle={{ padding: 0 }}>
        <div className="ad-bar">
          <div className="as-chips" role="group" aria-label="Show" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {[["all", `All ${d.roster.length}`], ["in", `Checked in ${checkedIn}`], ["missing", `Not yet ${sum.missing}`], ["flagged", `To review ${sum.flagged}`]].map(([k, l]) => (
              <button type="button" key={k} className="ad-chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>
            ))}
          </div>
          <div className="ad-search"><Search size={15} /><input className="dc-input" placeholder="Search name or admission number" aria-label="Search students" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        </div>
        {!rows.length ? (
          <div style={{ padding: "4px 20px 24px" }}><EmptyState Icon={Users} title="No students here" hint={filter === "all" ? "No students are on the roll for these classes." : "Try another filter."} /></div>
        ) : (
          <div className="dc-table-wrap" style={{ maxHeight: "none" }}>
            <table className="dc-table" aria-label={`${s.period} register, ${classesLabel(s.classes)}`}>
              <thead>
                <tr><th style={{ width: 56 }}>Photo</th><th>Student</th>{multiClass && <th>Class</th>}<th>Status</th><th>Time</th><th>How</th><th>Notes</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const c = r.checkin;
                  const st = c ? STATUS[c.status] : s.state === "closed" ? STATUS.absent : STATUS.open;
                  const isOpen = open === r.student.id;
                  return (
                    <React.Fragment key={r.student.id}>
                      <tr className="is-clickable" tabIndex={0} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.student.id)} onKeyDown={(e) => e.key === "Enter" && setOpen(isOpen ? null : r.student.id)}>
                        <td><AttPhoto checkinId={c && c.id} hasPhoto={c && c.hasPhoto} removed={c && c.photoRemoved} w={36} h={44} alt={`${r.student.name} at check-in`} /></td>
                        <td><div className="ad-name">{r.student.name}</div><div className="ad-small">{r.student.admissionNo}</div></td>
                        {multiClass && <td>{r.student.studentClass}</td>}
                        <td><Badge tone={st.tone}>{st.label}</Badge></td>
                        <td>{c ? timeOf(c.checked_at) : "—"}</td>
                        <td>{c ? METHOD[c.method] || c.method : "—"}</td>
                        <td>
                          {c && c.flag && <span className="ad-flag"><AlertTriangle size={12} /> {c.flag}</span>}
                          {c && c.note && <div className="ad-small">{c.note}</div>}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={multiClass ? 7 : 6} style={{ background: "var(--bg)" }}>
                            <div className="ad-detail">
                              <AttPhoto checkinId={c && c.id} hasPhoto={c && c.hasPhoto} removed={c && c.photoRemoved} w={150} h={184} label alt={`${r.student.name} at check-in`} />
                              <div>
                                <dl className="ad-facts">
                                  <dt>Student</dt><dd>{r.student.name} · {r.student.admissionNo} · {r.student.studentClass}</dd>
                                  {c ? (
                                    <>
                                      <dt>Checked in</dt><dd>{timeOf(c.checked_at)} · {METHOD[c.method] || c.method}{c.recorded_by && c.method !== "qr_face" ? ` · by ${c.recorded_by}` : ""}</dd>
                                      {c.distance_m != null && <><dt>Location</dt><dd><MapPin size={12} /> {metres(c.distance_m)} from school{c.accuracy_m ? ` (±${metres(c.accuracy_m)})` : ""}</dd></>}
                                      {c.flag && <><dt>To review</dt><dd style={{ color: "var(--warning)" }}><Smartphone size={12} /> {c.flag}</dd></>}
                                      {c.note && <><dt>Note</dt><dd>{c.note}</dd></>}
                                      {c.photoRemoved && <><dt>Photo</dt><dd className="dc-muted">Deleted after the retention period. The record is kept.</dd></>}
                                    </>
                                  ) : (
                                    <><dt>Status</dt><dd>{s.state === "closed" ? "Did not check in" : "Has not checked in yet"}</dd></>
                                  )}
                                </dl>
                                {s.canManage && <MarkForm row={r} sessionId={s.id} notify={notify} onDone={() => { setOpen(null); load(); }} />}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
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
