import React, { useEffect, useState } from "react";
import { Users, Clock, MessageSquare, BarChart3, PenTool, Download, CalendarPlus, Radio, Star } from "lucide-react";
import { Badge, EmptyState, MetricStrip, StatusCard, Tabs, Button } from "../dashboard/DashboardKit";
import Whiteboard from "./Whiteboard";
import NotesStage from "./NotesStage";
import { BASE_URL } from "../../api";
import { errText, fmtWhen, fmtClock, untilText } from "./liveUtil";

/* Shared Live Classes pieces (update 35): styles, status badges, the class card, the lesson recap and
   the attendance table. Used by the teacher / creator manager, the student pages, the public /learn
   portal and the office overview. */

const CSS = `
.lc-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 14px; }
.lc-card { display: flex; flex-direction: column; gap: 8px; text-align: left; border: 1px solid var(--border); border-radius: var(--radius, 12px);
  background: var(--surface, var(--card, #fff)); padding: 14px; color: var(--text); font: inherit; min-width: 0; position: relative; overflow: hidden; }
.lc-card.clickable { cursor: pointer; } .lc-card.clickable:hover { border-color: var(--border-strong); box-shadow: 0 4px 14px rgba(0,0,0,.06); }
.lc-swatch { width: 36px; height: 36px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; color: #fff; flex: 0 0 auto; }
.lc-card-head { display: flex; gap: 10px; align-items: flex-start; }
.lc-card-title { font-weight: 700; font-size: 15px; line-height: 1.3; }
.lc-meta { font-size: 12.5px; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: center; }
.lc-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: auto; padding-top: 6px; flex-wrap: wrap; }
.lc-price { font-weight: 800; font-size: 16px; color: var(--primary, #8B1E2D); }
.lc-live { display: inline-flex; align-items: center; gap: 6px; background: #b91c1c; color: #fff; font-weight: 800; font-size: 11px; letter-spacing: .05em; padding: 2px 8px; border-radius: 6px; }
.lc-live i { width: 7px; height: 7px; border-radius: 50%; background: #fff; animation: lcp 1.4s infinite; }
@keyframes lcp { 0%,100% { opacity: .35; } 50% { opacity: 1; } }
.lc-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.lc-spread { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.lc-muted { color: var(--text-muted); } .lc-small { font-size: 12.5px; }
.lc-note { padding: 10px 12px; border-radius: var(--radius-sm, 8px); background: var(--primary-tint, rgba(139,30,45,.07)); font-size: 13.5px; line-height: 1.5; margin-bottom: 12px; }
.lc-note[data-tone="warn"] { background: var(--warning-tint, #fff7e6); } .lc-note[data-tone="ok"] { background: var(--success-tint, #ecfdf3); } .lc-note[data-tone="bad"] { background: var(--destructive-tint, #fef2f2); }
.lc-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 14px; }
@media (max-width: 720px) { .lc-form { grid-template-columns: minmax(0, 1fr); } }
.lc-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.lc-chip { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px; border: 1px solid var(--border); background: transparent; color: var(--text); font: inherit; font-size: 13px; cursor: pointer; }
.lc-chip.on { background: var(--primary, #8B1E2D); border-color: var(--primary, #8B1E2D); color: #fff; }
.lc-colors { display: flex; gap: 8px; flex-wrap: wrap; } .lc-color { width: 28px; height: 28px; border-radius: 50%; border: 3px solid transparent; cursor: pointer; }
.lc-color.on { border-color: var(--text); }
.lc-toggle { display: flex; align-items: flex-start; gap: 8px; font-size: 13.5px; line-height: 1.4; cursor: pointer; } .lc-toggle input { margin-top: 3px; accent-color: var(--primary, #8B1E2D); }
.lc-list { display: flex; flex-direction: column; gap: 8px; }
.lc-item { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm, 10px); background: var(--surface, transparent); }
.lc-kv { display: grid; grid-template-columns: max-content 1fr; gap: 6px 16px; font-size: 13.5px; } .lc-kv dt { color: var(--text-muted); } .lc-kv dd { margin: 0; }
.lc-two { display: grid; grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr); gap: 16px; align-items: start; }
@media (max-width: 960px) { .lc-two { grid-template-columns: minmax(0, 1fr); } }
.lc-boardbox { border: 1px solid var(--border); border-radius: 10px; overflow: hidden; background: #fff; }
.lc-boardbox .lv-board { position: relative; width: 100%; } .lc-boardbox .lv-board canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.lc-notebox { height: min(70vh, 720px); background: #1f2430; border-radius: 10px; overflow: hidden; }
.lc-notebox .lv-note-outer { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; padding: 4px; }
.lc-notebox .lv-note-page { position: relative; background: #fff; } .lc-notebox .lv-note-page img { width: 100%; height: 100%; object-fit: contain; display: block; }
.lc-notebox .lv-note-ink { position: absolute; inset: 0; } .lc-notebox .lv-note-ink .lv-board { position: relative; width: 100%; height: 100%; }
.lc-notebox .lv-note-ink canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.lc-notebox .lv-empty-stage { color: #cbd5e1; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; gap: 8px; }
.lc-chatline { padding: 6px 0; border-bottom: 1px solid var(--border); font-size: 13.5px; } .lc-chatline b { margin-right: 6px; }
.lc-pollbar { position: relative; height: 26px; border-radius: 6px; background: var(--bg-muted, rgba(0,0,0,.05)); overflow: hidden; margin-top: 4px; font-size: 12.5px; }
.lc-pollbar span { position: absolute; inset: 0 auto 0 0; background: var(--primary-tint, rgba(139,30,45,.18)); }
.lc-pollbar b { position: relative; display: flex; justify-content: space-between; padding: 4px 8px; font-weight: 500; }
.lc-stars { display: inline-flex; gap: 2px; color: #d4a017; } .lc-stars button { background: none; border: 0; padding: 2px; cursor: pointer; color: #d4a017; }
.lc-hero { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 16px; align-items: center; padding: 18px; border-radius: var(--radius, 12px); color: #fff; margin-bottom: 16px; }
.lc-hero h2 { margin: 0 0 4px; font-size: 22px; line-height: 1.25; } .lc-hero p { margin: 0; opacity: .9; }
@media (max-width: 720px) { .lc-hero { grid-template-columns: minmax(0, 1fr); } }
.lc-spin { animation: lcspin 1s linear infinite; } @keyframes lcspin { to { transform: rotate(360deg); } }
`;
export function LiveUiStyles() { return <style>{CSS}</style>; }

const SESSION_TONE = { live: "danger", scheduled: "info", ended: "neutral", cancelled: "warning" };
const SESSION_TEXT = { live: "Live now", scheduled: "Scheduled", ended: "Ended", cancelled: "Cancelled" };
export function SessionBadge({ status }) {
  if (status === "live") return <span className="lc-live"><i /> LIVE</span>;
  return <Badge tone={SESSION_TONE[status] || "neutral"}>{SESSION_TEXT[status] || status}</Badge>;
}
const ROOM_TONE = { open: "success", draft: "neutral", closed: "warning", suspended: "danger" };
const ROOM_TEXT = { open: "Open", draft: "Draft", closed: "Closed", suspended: "Suspended by Doravo" };
export function RoomBadge({ status }) { return <Badge tone={ROOM_TONE[status] || "neutral"}>{ROOM_TEXT[status] || status}</Badge>; }

export function Stars({ value = 0, onPick, size = 15 }) {
  return (
    <span className="lc-stars" aria-label={`${value} of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (onPick
        ? <button key={n} type="button" onClick={() => onPick(n)} aria-label={`${n} star${n > 1 ? "s" : ""}`}><Star size={size} fill={n <= value ? "currentColor" : "none"} /></button>
        : <Star key={n} size={size} fill={n <= Math.round(value) ? "currentColor" : "none"} />))}
    </span>
  );
}

/* A class card: catalog, my classes, teacher's classrooms. */
export function ClassCard({ room, next, onOpen, children, showPrice = true }) {
  const live = next?.status === "live" || room.liveNow;
  const nextAt = next?.startsAt || room.nextAt;
  return (
    <div className={`lc-card${onOpen ? " clickable" : ""}`} role={onOpen ? "button" : undefined} tabIndex={onOpen ? 0 : undefined}
      onClick={onOpen} onKeyDown={onOpen ? (e) => { if (e.key === "Enter") onOpen(); } : undefined}>
      <div className="lc-card-head">
        <span className="lc-swatch" style={{ background: room.color || "#8B1E2D" }}><Radio size={18} /></span>
        <div style={{ minWidth: 0 }}>
          <div className="lc-card-title">{room.title}</div>
          <div className="lc-meta">{[room.subject, room.level].filter(Boolean).join(" · ")}</div>
        </div>
      </div>
      <div className="lc-meta">
        {room.ownerName && <span>{room.ownerName}{room.schoolName ? `, ${room.schoolName}` : ""}</span>}
        {room.rating != null && <span><Stars value={room.rating} size={12} /> {room.rating} ({room.ratingCount})</span>}
      </div>
      <div className="lc-meta">
        {live ? <span className="lc-live"><i /> LIVE NOW</span> : nextAt ? <span><Clock size={12} /> Next: {fmtWhen(nextAt)} ({untilText(nextAt)})</span> : <span>No lesson scheduled</span>}
      </div>
      <div className="lc-foot">
        {showPrice ? <span className="lc-price">{room.priceText || "Free"}</span> : <span />}
        {children}
      </div>
    </div>
  );
}

/* Attendance table for one lesson (exportable on admin screens by AutoTableExport). */
export function AttendanceView({ api, url, title }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    api.get(url).then((r) => { if (alive) setData(r.data); }).catch((e) => { if (alive) setError(errText(e)); });
    return () => { alive = false; };
  }, [api, url]);
  if (error) return <StatusCard error title="Could not load attendance" message={error} />;
  if (!data) return <StatusCard loading title="Loading attendance…" />;
  const s = data.session;
  return (
    <>
      <MetricStrip items={[
        { label: "Joined", value: data.count, Icon: Users },
        { label: "Present (75%+)", value: data.present, Icon: Users },
        { label: "Average time", value: `${data.avgPct}%`, Icon: Clock },
        { label: "Most at once", value: s.peak || 0, Icon: Users },
      ]} />
      <p className="lc-muted lc-small" style={{ margin: "10px 0" }}>{title || ""} {fmtWhen(s.startsAt)} · {s.durationMin} min{s.startedAt && s.endedAt ? ` · taught ${fmtClock((new Date(s.endedAt) - new Date(s.startedAt)) / 1000)}` : ""}</p>
      {!data.rows.length ? <EmptyState title="Nobody joined this lesson" /> : (
        <div className="dc-table-wrap">
          <table className="dc-table" aria-label={`Attendance — ${title || "lesson"} ${fmtWhen(s.startsAt)}`}>
            <thead><tr><th>#</th><th>Name</th><th>Minutes</th><th>% of lesson</th><th>Status</th><th>Joins</th><th>First joined</th></tr></thead>
            <tbody>
              {data.rows.map((r, i) => (
                <tr key={r.memberKey}><td>{i + 1}</td><td>{r.name || r.memberKey}</td><td>{r.minutes}</td><td>{r.pct}%</td>
                  <td><Badge tone={r.status === "present" ? "success" : r.status === "partly" ? "warning" : "neutral"}>{r.status === "present" ? "Present" : r.status === "partly" ? "Part of it" : "Brief"}</Badge></td>
                  <td>{r.joins}</td><td>{fmtWhen(r.firstJoin)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* The saved recap: board pages (drawn over note pages where they belong), chat and polls. */
export function RecapView({ api, sessionId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("boards");
  const [pageIdx, setPageIdx] = useState(0);
  useEffect(() => {
    let alive = true;
    api.get(`/live/room/${sessionId}/recap`).then((r) => { if (alive) setData(r.data); }).catch((e) => { if (alive) setError(errText(e)); });
    return () => { alive = false; };
  }, [api, sessionId]);
  if (error) return <StatusCard error title="Recap not available" message={error} />;
  if (!data) return <StatusCard loading title="Loading the recap…" />;
  const recap = data.session.recap || { boards: [], chat: [], polls: [] };
  const boards = recap.boards || [];
  const b = boards[Math.min(pageIdx, Math.max(0, boards.length - 1))];
  const note = b && b.noteId ? (data.notes || []).find((n) => n.id === b.noteId) : null;
  const downloadTxt = () => {
    const lines = [`${data.room.title}${data.session.title ? ` — ${data.session.title}` : ""}`, fmtWhen(data.session.startsAt), "", "CHAT", ...(recap.chat || []).map((m) => `${m.n}${m.q ? " (question)" : ""}: ${m.t}`), "", "POLLS",
      ...(recap.polls || []).flatMap((p) => [p.q, ...p.options.map((o, i) => `  ${String.fromCharCode(65 + i)}. ${o} — ${p.votes[i] || 0} vote(s)${p.correct === i ? " (correct)" : ""}`), ""])];
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `lesson-recap-${sessionId}.txt`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 3000);
  };
  return (
    <>
      <div className="lc-spread" style={{ marginBottom: 12 }}>
        <Tabs value={tab} onChange={setTab} tabs={[
          { key: "boards", label: "Board pages", Icon: PenTool, count: boards.length },
          { key: "chat", label: "Chat", Icon: MessageSquare, count: (recap.chat || []).length },
          { key: "polls", label: "Polls", Icon: BarChart3, count: (recap.polls || []).length },
        ]} />
        <Button size="sm" Icon={Download} onClick={downloadTxt}>Chat & polls (.txt)</Button>
      </div>
      {tab === "boards" && (!boards.length ? <EmptyState Icon={PenTool} title="Nothing was drawn in this lesson" /> : (
        <>
          <div className="lc-row" style={{ marginBottom: 10 }}>
            {boards.map((x, i) => <button key={x.key || i} type="button" className={`lc-chip${i === pageIdx ? " on" : ""}`} onClick={() => setPageIdx(i)}>{x.label || `Board ${i + 1}`}</button>)}
          </div>
          {note ? (
            <div className="lc-notebox"><NotesStage api={api} note={note} page={b.page || 1} strokes={b.strokes} canDraw={false} /></div>
          ) : (
            <div className="lc-boardbox"><Whiteboard strokes={b.strokes} canDraw={false} background="#ffffff" aspect="16 / 9" /></div>
          )}
        </>
      ))}
      {tab === "chat" && (!(recap.chat || []).length ? <EmptyState Icon={MessageSquare} title="No chat in this lesson" /> : (
        <div>{recap.chat.map((m, i) => <div key={i} className="lc-chatline"><b>{m.n}</b>{m.q && <Badge tone="info">Question</Badge>} {m.t}</div>)}</div>
      ))}
      {tab === "polls" && (!(recap.polls || []).length ? <EmptyState Icon={BarChart3} title="No polls in this lesson" /> : (
        <div className="lc-list">
          {recap.polls.map((p, i) => {
            const total = p.votes.reduce((s, v) => s + v, 0);
            return (
              <div key={i} className="lc-item" style={{ display: "block" }}>
                <b>{p.q}</b> <span className="lc-muted lc-small">({total} vote{total === 1 ? "" : "s"})</span>
                {p.options.map((o, j) => { const pct = total ? Math.round(((p.votes[j] || 0) / total) * 100) : 0; return (
                  <div key={j} className="lc-pollbar"><span style={{ width: `${pct}%` }} /><b><span>{String.fromCharCode(65 + j)}. {o}{p.correct === j ? " ✓" : ""}</span><span>{pct}%</span></b></div>
                ); })}
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}

/* "Add to calendar" link for a lesson (public .ics). */
export function CalendarLink({ sessionId }) {
  return <a className="dc-btn dc-btn-ghost dc-btn-sm" href={`${BASE_URL}/live/public/session/${sessionId}/calendar.ics`}><CalendarPlus size={14} /> Add to calendar</a>;
}
