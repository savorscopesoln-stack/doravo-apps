/* Staff / Teacher ▸ Exam room — what an invigilator sees for offline papers.
   Routes: /exam-room (staff accounts) and /teacher/exam-room (teachers).
   Backend: GET /api/offline-exams/invigilate/rooms and /invigilate/rooms/:id (routes/offlineExams.js).

   The exams office groups students into exam rooms and assigns invigilators (Invigilation ▸ Exam rooms).
   An invigilator sees ONLY the students of the rooms they were assigned to; the exams office sees every room.
   For each offline paper of the day: who has downloaded it on the school Wi-Fi, whose answers have reached
   the school, and warnings sent by the laptops (internet turned on, clock changed...).
   Student laptops in schools with no exam-room Wi-Fi report only when they reconnect after the paper, so
   "Has the paper" during the exam is normal. The open room and day are kept in ?room= and ?date=. */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  DoorOpen, RefreshCw, ChevronLeft, ChevronRight, Users, Download, CheckCircle2, AlertTriangle, Activity, Info, FileText,
} from "lucide-react";
import API from "../api";
import { Screen, PageHeader, Button, Badge, Panel, MetricStrip, EmptyState, Skeleton } from "../components/dashboard/DashboardKit";

const BASE = "/offline-exams/invigilate";
const REFRESH_MS = 30000;
const get = (url, config = {}) => API.get(url, { ...config, noCache: true });
const errMsg = (e, fallback) => {
  if (e?.response?.data?.message) return e.response.data.message;
  if (e?.isAxiosError && !e.response) return "Could not reach the school server. Check your connection and try again.";
  return fallback;
};
const pad = (n) => String(n).padStart(2, "0");
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => isoOf(new Date());
const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return isoOf(d); };
const dayLabel = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
const hm = (v) => { if (!v) return ""; const d = new Date(v); return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); };

const EVENT = {
  internet_on: { label: "Internet turned on", tone: "danger" },
  internet_off: { label: "Internet turned off" },
  clock_changed: { label: "Laptop clock changed", tone: "warning" },
  paper_started: { label: "Paper opened" },
  paper_reopened: { label: "Paper reopened", tone: "warning" },
  paper_submitted: { label: "Paper submitted", tone: "success" },
  time_up: { label: "Time up" },
  stopped_by_invigilator: { label: "Stopped by invigilator", tone: "danger" },
  time_added: { label: "Extra time added", tone: "info" },
  left_window: { label: "Opened outside its time", tone: "danger" },
  started_twice: { label: "Open on two laptops", tone: "danger" },
  storage_lost: { label: "Paper given again", tone: "warning" },
  note: { label: "Note" },
};
const PAPER_STATUS = { upcoming: { label: "Not started", tone: undefined }, running: { label: "In progress", tone: "warning" }, ended: { label: "Ended", tone: "success" } };

const FILTERS = [
  { key: "all", label: "All students" },
  { key: "missing", label: "Not downloaded" },
  { key: "waiting", label: "Answers not received" },
  { key: "flags", label: "With warnings" },
];

const CSS = `
.er-stack { display: grid; gap: 20px; }
.er-toolbar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.er-note { display: flex; gap: 10px; align-items: flex-start; padding: 11px 14px; border: 1px solid var(--border); border-radius: var(--radius-sm, 10px); background: var(--surface-2, var(--hover)); font-size: 13.5px; color: var(--text); }
.er-note > svg { flex-shrink: 0; margin-top: 2px; color: var(--text-muted); }
.er-sub { font-size: 12.5px; color: var(--text-muted); }
.er-cell { display: grid; gap: 3px; justify-items: start; }
.er-papers { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 12px; }
.er-paper { border: 1px solid var(--border); border-radius: var(--radius-sm, 10px); padding: 12px 14px; display: grid; gap: 6px; background: var(--surface, var(--card)); }
.er-paper strong { font-size: 14px; }
.er-bar { height: 6px; border-radius: 999px; background: var(--hover, rgba(0,0,0,.06)); overflow: hidden; display: flex; }
.er-bar > span { display: block; height: 100%; }
.er-rooms { display: flex; gap: 8px; flex-wrap: wrap; }
`;

function Cell({ c, paper }) {
  if (!c || c.state === "not_registered") return <span className="dc-muted">—</span>;
  let badge;
  if (c.state === "received") badge = <Badge tone="success">Received</Badge>;
  else if (c.state === "downloaded") badge = c.late ? <Badge tone="warning">Answers not received</Badge> : <Badge tone="info">Has the paper</Badge>;
  else badge = <Badge tone={paper.status === "upcoming" ? "warning" : "danger"}>Not downloaded</Badge>;
  const sub = c.state === "received"
    ? [c.answered != null ? `${c.answered} answered` : null, c.received_at ? `at ${hm(c.received_at)}` : null].filter(Boolean).join(" · ")
    : c.state === "downloaded" ? `Downloaded ${hm(c.downloaded_at)}${c.device ? ` · laptop …${c.device}` : ""}` : "";
  return (
    <div className="er-cell">
      {badge}
      {sub && <span className="er-sub">{sub}</span>}
      {c.flags > 0 && <Badge tone="danger">{c.flags} warning{c.flags === 1 ? "" : "s"}</Badge>}
    </div>
  );
}

function PaperCard({ p }) {
  const s = p.summary || {};
  const pct = (n) => (s.expected ? `${Math.round((n / s.expected) * 100)}%` : "0%");
  const st = PAPER_STATUS[p.status] || PAPER_STATUS.upcoming;
  return (
    <div className="er-paper">
      <div className="er-toolbar" style={{ justifyContent: "space-between" }}>
        <strong>{p.title}</strong>
        <Badge tone={st.tone}>{st.label}</Badge>
      </div>
      <span className="er-sub">{p.from_label} – {p.until_label}{p.main_exam?.name ? ` · ${p.main_exam.name}` : ""}</span>
      <div className="er-bar" aria-hidden="true">
        <span style={{ width: pct(s.received), background: "var(--success, #1f7a45)" }} />
        <span style={{ width: pct((s.downloaded || 0) - (s.received || 0)), background: "var(--info, #4b6a9b)" }} />
      </div>
      <span className="er-sub">{s.downloaded || 0} of {s.expected || 0} downloaded · {s.received || 0} answers received{s.flagged ? ` · ${s.flagged} with warnings` : ""}</span>
    </div>
  );
}

export default function ExamRoom() {
  const [params, setParams] = useSearchParams();
  const [rooms, setRooms] = useState(null);
  const [office, setOffice] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("all");

  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.get("date") || "") ? params.get("date") : todayISO();
  const roomId = Number(params.get("room")) || (rooms && rooms.length ? rooms[0].id : null);
  const setQuery = useCallback((patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v == null || v === "" ? next.delete(k) : next.set(k, String(v))));
    if (next.get("date") === todayISO()) next.delete("date");
    setParams(next, { replace: true });
  }, [params, setParams]);

  useEffect(() => {
    let alive = true;
    get(`${BASE}/rooms`).then((r) => {
      if (!alive) return;
      setRooms(r.data.rooms || []); setOffice(!!r.data.office); setEnabled(r.data.enabled !== false);
    }).catch((e) => alive && (setRooms([]), setError(errMsg(e, "Your exam rooms could not be loaded."))));
    return () => { alive = false; };
  }, []);

  const load = useCallback(async (quiet) => {
    if (!roomId) return;
    if (!quiet) setLoading(true);
    try {
      const r = await get(`${BASE}/rooms/${roomId}`, { params: { date } });
      setData(r.data); setError("");
    } catch (e) {
      if (!quiet) setData(null);
      setError(errMsg(e, "This exam room could not be loaded."));
    } finally { setLoading(false); }
  }, [roomId, date]);
  useEffect(() => { setData(null); load(false); }, [load]);
  // Answers arrive as laptops reconnect: refresh while the page is open and visible.
  useEffect(() => {
    if (!roomId) return undefined;
    const t = setInterval(() => { if (document.visibilityState === "visible") load(true); }, REFRESH_MS);
    return () => clearInterval(t);
  }, [roomId, load]);

  const papers = useMemo(() => data?.papers || [], [data]);
  const students = useMemo(() => data?.students || [], [data]);
  const counts = useMemo(() => {
    const cells = students.flatMap((s) => papers.map((p) => s.cells?.[p.id]).filter((c) => c && c.state !== "not_registered"));
    return {
      expected: cells.length,
      downloaded: cells.filter((c) => c.state !== "not_downloaded").length,
      received: cells.filter((c) => c.state === "received").length,
      flagged: students.filter((s) => papers.some((p) => (s.cells?.[p.id]?.flags || 0) > 0)).length,
    };
  }, [students, papers]);
  const shown = useMemo(() => students.filter((s) => {
    const cs = papers.map((p) => s.cells?.[p.id]).filter((c) => c && c.state !== "not_registered");
    if (filter === "missing") return cs.some((c) => c.state === "not_downloaded");
    if (filter === "waiting") return cs.some((c) => c.state !== "received");
    if (filter === "flags") return cs.some((c) => c.flags > 0);
    return true;
  }), [students, papers, filter]);

  const currentRoom = (rooms || []).find((r) => r.id === roomId);
  let body;
  if (rooms === null) body = <Skeleton h={160} />;
  else if (!rooms.length) {
    body = (
      <Panel title="Exam rooms" Icon={DoorOpen} bodyStyle={{ padding: 20 }}>
        {error ? <div className="dc-alert" role="alert" style={{ margin: 0 }}><AlertTriangle size={16} /><span>{error}</span></div>
          : <EmptyState Icon={DoorOpen} title="You are not an invigilator for any exam room" hint={office ? "Add exam rooms and invigilators in Invigilation, Exam rooms." : "The exams office assigns invigilators to exam rooms. Ask them to add you."} />}
      </Panel>
    );
  } else {
    body = (
      <div className="er-stack">
        {rooms.length > 1 && (
          <div className="er-rooms" role="tablist" aria-label="Exam rooms">
            {rooms.map((r) => (
              <Button key={r.id} size="sm" variant={r.id === roomId ? "primary" : "secondary"} role="tab" aria-selected={r.id === roomId} onClick={() => { setFilter("all"); setQuery({ room: r.id }); }}>
                {r.name} <span style={{ opacity: 0.75, marginLeft: 4 }}>{r.student_count}</span>
              </Button>
            ))}
          </div>
        )}
        <div className="er-toolbar" style={{ justifyContent: "space-between" }}>
          <div className="er-toolbar">
            <Button size="sm" variant="ghost" Icon={ChevronLeft} aria-label="Previous day" onClick={() => setQuery({ date: addDays(date, -1) })} />
            <strong style={{ minWidth: 0 }}>{dayLabel(date)}</strong>
            <Button size="sm" variant="ghost" Icon={ChevronRight} aria-label="Next day" onClick={() => setQuery({ date: addDays(date, 1) })} />
            {date !== todayISO() && <Button size="sm" variant="ghost" onClick={() => setQuery({ date: null })}>Today</Button>}
          </div>
          <Button size="sm" Icon={RefreshCw} loading={loading} onClick={() => load(false)}>Refresh</Button>
        </div>
        {!enabled && <div className="er-note"><Info size={16} /><span>Offline exams are turned off for this school, so exams run online as usual.</span></div>}
        {currentRoom && (
          <div className="er-sub">
            {currentRoom.main_exam ? `${currentRoom.main_exam.name} · ` : ""}
            Invigilators: {currentRoom.invigilators.length ? currentRoom.invigilators.map((i) => i.name).join(", ") : "none yet"}
            {currentRoom.notes ? ` · ${currentRoom.notes}` : ""}
          </div>
        )}
        <MetricStrip
          loading={!data && !error}
          items={[
            { label: "Students in this room", value: students.length, Icon: Users },
            { label: "Papers downloaded", value: counts.downloaded, suffix: ` / ${counts.expected}`, Icon: Download },
            { label: "Answers received", value: counts.received, suffix: ` / ${counts.expected}`, Icon: CheckCircle2 },
            { label: "Students with warnings", value: counts.flagged, Icon: AlertTriangle },
          ]}
        />
        {error && data === null && <div className="dc-alert" role="alert" style={{ margin: 0 }}><AlertTriangle size={16} /><span>{error}</span></div>}
        {data && !papers.length && (
          <Panel title="Papers" Icon={FileText} bodyStyle={{ padding: 20 }}>
            <EmptyState Icon={FileText} title="No offline papers on this day" hint={currentRoom?.main_exam ? `This room is for ${currentRoom.main_exam.name}. Papers appear on the days of its timetable.` : "Papers switched to offline by the exams office appear here on their day."} />
          </Panel>
        )}
        {data && papers.length > 0 && (
          <>
            <div className="er-papers">{papers.map((p) => <PaperCard key={p.id} p={p} />)}</div>
            <div className="er-note"><Info size={16} /><span>Students download their papers on the school Wi-Fi and write with the internet off. A laptop reports only when it is back online after the paper, so &quot;Has the paper&quot; during the exam is normal. After the last paper each laptop stays on a &quot;connect to send&quot; screen until the school has received every answer.</span></div>
            <Panel
              title="Students"
              Icon={Users}
              desc={`${shown.length} of ${students.length} shown. Updates every 30 seconds.`}
              actions={(
                <div className="er-toolbar">
                  {FILTERS.map((f) => <Button key={f.key} size="sm" variant={filter === f.key ? "primary" : "ghost"} onClick={() => setFilter(f.key)}>{f.label}</Button>)}
                </div>
              )}
              bodyStyle={{ padding: 20 }}
            >
              {shown.length ? (
                <div className="dc-table-wrap">
                  <table className="dc-table" aria-label={`Exam room ${data.room?.name || ""} students`}>
                    <thead><tr><th>Student</th><th>Class</th>{papers.map((p) => <th key={p.id}>{p.title}<div className="er-sub" style={{ fontWeight: 400 }}>{p.from_label}</div></th>)}</tr></thead>
                    <tbody>
                      {shown.map((s) => (
                        <tr key={s.id}>
                          <td><div style={{ fontWeight: 600 }}>{s.name}</div><div className="er-sub">{s.adm || s.username}</div></td>
                          <td>{s.cls || "—"}</td>
                          {papers.map((p) => <td key={p.id}><Cell c={s.cells?.[p.id]} paper={p} /></td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <EmptyState Icon={CheckCircle2} title="Nobody to show" hint="No student in this room matches this filter." />}
            </Panel>
            <Panel title="Warnings and activity" Icon={Activity} desc="Sent by the student laptops when they reconnect." bodyStyle={{ padding: 20 }}>
              {data.events?.length ? (
                <div className="dc-table-wrap">
                  <table className="dc-table" aria-label="Exam room activity">
                    <thead><tr><th>When</th><th>Student</th><th>Paper</th><th>What</th></tr></thead>
                    <tbody>
                      {data.events.map((e) => {
                        const ev = EVENT[e.type] || { label: e.type };
                        return (
                          <tr key={e.id}>
                            <td style={{ whiteSpace: "nowrap" }}>{hm(e.at || e.received_at)}</td>
                            <td>{e.student_name || "—"}</td>
                            <td>{e.paper_title || "—"}</td>
                            <td><Badge tone={ev.tone}>{ev.label}</Badge>{e.detail ? <div className="er-sub">{e.detail}</div> : null}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : <EmptyState Icon={Activity} title="Nothing reported yet" hint="Warnings appear here once laptops send their answers." />}
            </Panel>
          </>
        )}
      </div>
    );
  }

  return (
    <Screen>
      <style>{CSS}</style>
      <PageHeader
        title={currentRoom ? `Exam room: ${currentRoom.name}` : "Exam room"}
        Icon={DoorOpen}
        desc={office ? "Every exam room (you are in the exams office). Invigilators see only the rooms they are assigned to." : "The students in your exam room for offline papers: who has the paper and whose answers have reached the school."}
      />
      {body}
    </Screen>
  );
}
