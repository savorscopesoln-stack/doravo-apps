import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Radio, Plus, CalendarClock, FileText, Users, Share2, Settings2, Play, Trash2, Upload, Download, Pencil, XCircle, ClipboardList,
  PenTool, Wallet, Copy, Globe, School, Eye, EyeOff, Lock, AlertTriangle, CheckCircle2, Clock, Loader2, Search, X,
} from "lucide-react";
import { Panel, Button, Tabs, EmptyState, MetricStrip, Toast, PageOverlay, Badge, StatusCard, useConfirm } from "../dashboard/DashboardKit";
import { Field } from "../market/marketShared";
import { LiveUiStyles, ClassCard, SessionBadge, RoomBadge, AttendanceView, RecapView, CalendarLink } from "./LiveParts";
import { errText, money, fmtWhen, fmtDay, fmtSize, localInput, BILLING_LABEL, SUBJECTS } from "./liveUtil";

/* =========================================================================
   Live Classes — the teacher's / creator's studio (update 35)
   Used at /teacher/live (school login) and in the creator portal (/contribute, creator login).
   • School classroom (needs the school's Live Classes module): free, for chosen classes / students.
   • Public class (needs a verified Doravo creator account): own price, learners pay by M-Pesa,
     the teacher gets the teacher share (80 %) monthly.
   Everything opens as a full page (PageOverlay), never a popup (UI_RULES.md).
========================================================================= */
export default function LiveManager({ api, roomPath }) {
  const navigate = useNavigate();
  const [me, setMe] = useState(null);
  const [rooms, setRooms] = useState(null);
  const [error, setError] = useState("");
  const [view, setView] = useState(null);
  const [toast, setToast] = useState(null);
  const notify = useCallback((msg, type = "success") => setToast({ msg, type, id: Date.now() }), []);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t); }, [toast]);

  const load = useCallback(() => Promise.all([api.get("/live/teach/me"), api.get("/live/teach/rooms")])
    .then(([m, r]) => { setMe(m.data); setRooms(r.data.rooms || []); setError(""); })
    .catch((e) => setError(errText(e, "Could not load your classrooms."))), [api]);
  useEffect(() => { load(); }, [load]);

  const go = (sessionId) => navigate(roomPath(sessionId));
  const startNow = async (room) => {
    try {
      if (room.next && room.next.status === "live") return go(room.next.id);
      const r = await api.post(`/live/teach/rooms/${room.id}/instant`, { title: "Live lesson", durationMin: 60 });
      go(r.data.session.id);
    } catch (e) { notify(errText(e), "error"); }
  };

  if (error) return <StatusCard error title="Live Classes" message={error}><Button onClick={load}>Try again</Button></StatusCard>;
  if (!me || !rooms) return <StatusCard loading title="Loading your classrooms…" />;

  if (view?.type === "new" || view?.type === "edit") {
    const room = view.type === "edit" ? view.room : null;
    return (
      <PageOverlay title={room ? `Edit: ${room.title}` : "New classroom"} Icon={Radio} onClose={() => setView(view.back || null)}
        desc={room ? "Changes apply to future lessons." : "A classroom holds your notes and lessons. Students join its live lessons."}>
        <LiveUiStyles />
        <RoomForm api={api} me={me} room={room} onCancel={() => setView(view.back || null)}
          onSaved={(saved) => { notify(room ? "Classroom saved." : "Classroom created. Add notes and schedule the first lesson."); load(); setView({ type: "room", id: saved.id }); }} />
        <Toast toast={toast} />
      </PageOverlay>
    );
  }
  if (view?.type === "room") {
    return <RoomDetail api={api} id={view.id} me={me} onBack={() => { setView(null); load(); }} onEdit={(room) => setView({ type: "edit", room, back: { type: "room", id: room.id } })} go={go} notify={notify} toast={toast} />;
  }
  if (view?.type === "earnings") {
    return (
      <PageOverlay title="Earnings from public classes" Icon={Wallet} onClose={() => setView(null)} desc={`You receive ${me.settings.teacherPct}% of every payment. Doravo pays monthly by M-Pesa once your balance is KSh ${me.settings.minPayout} or more.`}>
        <LiveUiStyles />
        <Earnings api={api} />
      </PageOverlay>
    );
  }

  const live = rooms.filter((r) => r.next?.status === "live");
  const upcoming = rooms.filter((r) => r.next && r.next.status === "scheduled").length;
  const canCreate = me.canSchool || me.canSell;
  return (
    <>
      <LiveUiStyles />
      {!me.videoReady && <div className="lc-note" data-tone="warn"><AlertTriangle size={14} /> Live video is not switched on for Doravo yet (the LiveKit keys are missing on the server). You can create classrooms and schedule lessons; starting a lesson works once Doravo finishes the set-up.</div>}
      {me.kind === "teacher" && !me.schoolModule && (
        <div className="lc-note" data-tone="warn">Your school has not bought the Live Classes module, so school classrooms are off. {me.canSell ? "You can still sell public classes with your Doravo creator account." : "Ask the school office, or open a creator account under Marketplace → Sell your papers to sell public classes."}</div>
      )}
      {me.kind === "teacher" && me.schoolModule && !me.canSell && (
        <div className="lc-note">Want to teach learners outside your school and earn? Get verified as a Doravo creator under <b>Marketplace → Sell your papers</b>, then create a <b>public class</b> with your own price — you keep {me.settings.teacherPct}%.</div>
      )}
      {me.kind === "contributor" && !me.canSell && (
        <div className="lc-note" data-tone="warn">Doravo has not verified your creator account yet. You can create public classes as soon as it is verified.</div>
      )}
      <MetricStrip items={[
        { label: "Classrooms", value: rooms.length, Icon: Radio },
        { label: "Live now", value: live.length, Icon: Play },
        { label: "With a lesson coming", value: upcoming, Icon: CalendarClock },
        { label: "Learners enrolled", value: rooms.reduce((n, r) => n + (r.members || 0), 0), Icon: Users, foot: "public classes" },
      ]} />
      <div className="lc-spread" style={{ margin: "16px 0 12px" }}>
        <h2 style={{ margin: 0, fontSize: 17 }}>Your classrooms</h2>
        <div className="lc-row">
          {me.contributorStatus && <Button Icon={Wallet} onClick={() => setView({ type: "earnings" })}>Earnings</Button>}
          <Button variant="primary" Icon={Plus} disabled={!canCreate} onClick={() => setView({ type: "new" })} data-guide="live-new">New classroom</Button>
        </div>
      </div>
      {!rooms.length ? (
        <EmptyState Icon={Radio} title="No classrooms yet" hint="Create a classroom, add your notes and schedule a lesson. Students are notified and join with one tap.">
          {canCreate && <Button variant="primary" Icon={Plus} onClick={() => setView({ type: "new" })}>Create your first classroom</Button>}
        </EmptyState>
      ) : (
        <div className="lc-grid" data-guide="live-rooms">
          {rooms.map((r) => (
            <ClassCard key={r.id} room={r} next={r.next} onOpen={() => setView({ type: "room", id: r.id })} showPrice={r.scope === "public"}>
              <span className="lc-row">
                <Badge tone={r.scope === "public" ? "primary" : "info"}>{r.scope === "public" ? "Public" : "School"}</Badge>
                <RoomBadge status={r.status} />
              </span>
              {r.status !== "suspended" && (
                <Button size="sm" variant={r.next?.status === "live" ? "danger" : "primary"} Icon={Play} onClick={(e) => { e.stopPropagation(); startNow(r); }} disabled={!me.videoReady}>
                  {r.next?.status === "live" ? "Rejoin" : "Teach now"}
                </Button>
              )}
            </ClassCard>
          ))}
        </div>
      )}
      <Toast toast={toast} />
    </>
  );
}

/* ---------------- create / edit ---------------- */
function RoomForm({ api, me, room, onSaved, onCancel }) {
  const editing = !!room;
  const [meta, setMeta] = useState(null);
  const [f, setF] = useState(() => ({
    scope: room?.scope || (me.canSchool ? "school" : "public"),
    title: room?.title || "", subject: room?.subject || "", level: room?.level || "", curriculum: room?.curriculum || "", description: room?.description || "",
    color: room?.color || "#8B1E2D", price: room?.price ?? 0, billing: room?.billing || "once", maxSeats: room?.maxSeats || 100, trialFree: room?.trialFree ?? true,
    settings: { chat: true, studentsDraw: false, notesDownload: true, studentCams: false, ...(room?.settings || {}) },
    audience: room?.audience || { classes: [], studentIds: [] }, cohosts: room?.cohosts || [], publish: true,
  }));
  const [opts, setOpts] = useState(null);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState([]);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const setS = (k, v) => setF((p) => ({ ...p, settings: { ...p.settings, [k]: v } }));

  useEffect(() => { api.get("/live/public/meta").then((r) => setMeta(r.data)).catch(() => setMeta({ levels: [], colors: ["#8B1E2D", "#1D4ED8", "#047857", "#7C3AED", "#B45309", "#0F766E", "#BE185D", "#334155"], curricula: [] })); }, [api]);
  useEffect(() => {
    if (f.scope !== "school" || !me.canSchool) return;
    const ids = (f.audience.studentIds || []).join(",");
    api.get("/live/teach/school-options", { params: { ids: ids || undefined } }).then((r) => { setOpts(r.data); if (r.data.picked) setPicked(r.data.picked); }).catch(() => setOpts({ classes: [], students: [], teachers: [] }));
  }, [api, f.scope, me.canSchool]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (f.scope !== "school" || q.trim().length < 2) return undefined;
    const t = setTimeout(() => api.get("/live/teach/school-options", { params: { q: q.trim() } }).then((r) => setOpts((o) => ({ ...(o || {}), students: r.data.students || [] }))).catch(() => {}), 300);
    return () => clearTimeout(t);
  }, [api, q, f.scope]);

  const toggleClass = (c) => set("audience", { ...f.audience, classes: f.audience.classes.includes(c) ? f.audience.classes.filter((x) => x !== c) : [...f.audience.classes, c] });
  const addStudent = (s) => { if (f.audience.studentIds.includes(s.id)) return; set("audience", { ...f.audience, studentIds: [...f.audience.studentIds, s.id] }); setPicked((p) => [...p, s]); };
  const dropStudent = (id) => { set("audience", { ...f.audience, studentIds: f.audience.studentIds.filter((x) => x !== id) }); setPicked((p) => p.filter((s) => s.id !== id)); };
  const toggleCohost = (id) => set("cohosts", f.cohosts.includes(id) ? f.cohosts.filter((x) => x !== id) : [...f.cohosts, id]);

  const s = me.settings;
  const price = Number(f.price) || 0;
  async function submit(e) {
    e.preventDefault(); setBusy(true); setProblems([]);
    try {
      const body = { ...f, price, maxSeats: Number(f.maxSeats) || undefined };
      const r = editing ? await api.put(`/live/teach/rooms/${room.id}`, body) : await api.post("/live/teach/rooms", body);
      onSaved(r.data.room);
    } catch (err) { setProblems(err?.response?.data?.problems || [errText(err)]); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit}>
      {!editing && (
        <div style={{ marginBottom: 16 }}>
          <div className="dc-field-label" style={{ marginBottom: 6 }}>Who is this classroom for?</div>
          <div className="lc-row">
            <button type="button" className={`lc-chip${f.scope === "school" ? " on" : ""}`} disabled={!me.canSchool} onClick={() => set("scope", "school")}><School size={14} /> My school's students (free)</button>
            <button type="button" className={`lc-chip${f.scope === "public" ? " on" : ""}`} disabled={!me.canSell} onClick={() => set("scope", "public")}><Globe size={14} /> Public class (anyone can enrol)</button>
          </div>
          {!me.canSchool && me.kind === "teacher" && <p className="lc-muted lc-small">School classrooms need the school's Live Classes module.</p>}
          {!me.canSell && <p className="lc-muted lc-small">Public classes need a verified Doravo creator account.</p>}
        </div>
      )}
      <div className="lc-form">
        <Field label="Class title" full><input className="dc-input" value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={120} placeholder="e.g. Form 3 Chemistry — Organic chemistry made easy" required /></Field>
        <Field label="Subject">
          <input className="dc-input" list="lc-subjects" value={f.subject} onChange={(e) => set("subject", e.target.value)} maxLength={80} placeholder="e.g. Chemistry" required />
          <datalist id="lc-subjects">{SUBJECTS.map((x) => <option key={x} value={x} />)}</datalist>
        </Field>
        <Field label="Level">
          <select className="dc-input" value={f.level} onChange={(e) => set("level", e.target.value)}>
            <option value="">Choose…</option>{(meta?.levels || []).map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
        {f.scope === "public" && (
          <Field label="Curriculum (optional)">
            <select className="dc-input" value={f.curriculum} onChange={(e) => set("curriculum", e.target.value)}>
              <option value="">Any</option>{(meta?.curricula || []).map((x) => <option key={x}>{x}</option>)}
            </select>
          </Field>
        )}
        <Field label="Colour">
          <div className="lc-colors">{(meta?.colors || []).map((c) => <button key={c} type="button" className={`lc-color${f.color === c ? " on" : ""}`} style={{ background: c }} onClick={() => set("color", c)} aria-label={`Colour ${c}`} />)}</div>
        </Field>
        <Field label={f.scope === "public" ? "Description (what learners will be able to do afterwards)" : "Description (optional)"} full hint={f.scope === "public" ? "At least 40 letters. This is your sales page." : undefined}>
          <textarea className="dc-input" rows={4} value={f.description} onChange={(e) => set("description", e.target.value)} maxLength={3000} />
        </Field>

        {f.scope === "public" && (
          <>
            <Field label="Price (KSh)" hint={`0 = free. Otherwise KSh ${s.minPrice}–${s.maxPrice.toLocaleString()}.`}>
              <input className="dc-input" type="number" min={0} max={s.maxPrice} step="1" value={f.price} onChange={(e) => set("price", e.target.value)} />
            </Field>
            <Field label="Learners pay">
              <select className="dc-input" value={f.billing} onChange={(e) => set("billing", e.target.value)} disabled={price <= 0}>
                {Object.entries(BILLING_LABEL).map(([k, v]) => <option key={k} value={k}>{v}{k === "once" ? " (whole class)" : k === "monthly" ? " (30 days)" : " (each lesson)"}</option>)}
              </select>
            </Field>
            {price > 0 && (
              <div className="lc-note" data-tone="ok" style={{ gridColumn: "1 / -1", margin: 0 }}>
                Each payment of {money(price)}: <b>you receive {money((price * s.teacherPct) / 100)}</b> ({s.teacherPct}%), Doravo keeps {money((price * s.commissionPct) / 100)} for M-Pesa, video and hosting. Paid monthly once your balance is {money(s.minPayout)} or more.
              </div>
            )}
            <Field label="Seats"><input className="dc-input" type="number" min={2} max={s.maxSeats} value={f.maxSeats} onChange={(e) => set("maxSeats", e.target.value)} /></Field>
            {price > 0 && <label className="lc-toggle"><input type="checkbox" checked={!!f.trialFree} onChange={(e) => set("trialFree", e.target.checked)} /> <span>Free trial lesson — a learner may attend one lesson free before paying</span></label>}
          </>
        )}

        {f.scope === "school" && (
          <>
            <Field label="Classes who may join" full hint="Every student in a ticked class may join.">
              {!opts ? <span className="lc-muted"><Loader2 size={14} className="lc-spin" /> Loading classes…</span> : !opts.classes.length ? <span className="lc-muted">No classes found.</span> : (
                <div className="lc-chips">{opts.classes.map((c) => <button key={c} type="button" className={`lc-chip${f.audience.classes.includes(c.toUpperCase()) || f.audience.classes.includes(c) ? " on" : ""}`} onClick={() => toggleClass(c.toUpperCase())}>{c}</button>)}</div>
              )}
            </Field>
            <Field label="Or add students one by one" full>
              <div style={{ position: "relative" }}>
                <Search size={14} style={{ position: "absolute", left: 10, top: 12, color: "var(--text-muted)" }} />
                <input className="dc-input" style={{ paddingLeft: 30 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or admission number" />
              </div>
              {q.trim().length >= 2 && (opts?.students || []).length > 0 && (
                <div className="lc-chips" style={{ marginTop: 8 }}>{opts.students.map((st) => <button key={st.id} type="button" className="lc-chip" onClick={() => addStudent(st)}><Plus size={12} /> {st.name} · {st.adm} · {st.className}</button>)}</div>
              )}
              {picked.length > 0 && <div className="lc-chips" style={{ marginTop: 8 }}>{picked.map((st) => <span key={st.id} className="lc-chip on">{st.name} <X size={12} onClick={() => dropStudent(st.id)} role="button" aria-label={`Remove ${st.name}`} /></span>)}</div>}
            </Field>
            {opts && opts.teachers.length > 0 && (
              <Field label="Co-teachers (optional, up to 6)" full hint="Co-teachers can start lessons and teach in this classroom.">
                <select className="dc-input" value="" onChange={(e) => { const id = Number(e.target.value); if (id) toggleCohost(id); }}>
                  <option value="">Add a co-teacher…</option>{opts.teachers.filter((t) => !f.cohosts.includes(t.id)).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                {f.cohosts.length > 0 && <div className="lc-chips" style={{ marginTop: 8 }}>{f.cohosts.map((id) => <span key={id} className="lc-chip on">{opts.teachers.find((t) => t.id === id)?.name || `Teacher ${id}`} <X size={12} onClick={() => toggleCohost(id)} role="button" aria-label="Remove" /></span>)}</div>}
              </Field>
            )}
          </>
        )}

        <Field label="In the lesson" full>
          <div className="lc-list">
            <label className="lc-toggle"><input type="checkbox" checked={f.settings.chat} onChange={(e) => setS("chat", e.target.checked)} /> <span>Students can chat (you can pause it during the lesson)</span></label>
            <label className="lc-toggle"><input type="checkbox" checked={f.settings.notesDownload} onChange={(e) => setS("notesDownload", e.target.checked)} /> <span>Students can download the notes</span></label>
            <label className="lc-toggle"><input type="checkbox" checked={f.settings.studentsDraw} onChange={(e) => setS("studentsDraw", e.target.checked)} /> <span>Students can draw on the whiteboard from the start</span></label>
            <label className="lc-toggle"><input type="checkbox" checked={f.settings.studentCams} onChange={(e) => setS("studentCams", e.target.checked)} /> <span>A student you invite to speak may also switch on their camera</span></label>
          </div>
        </Field>
        {!editing && <label className="lc-toggle"><input type="checkbox" checked={f.publish} onChange={(e) => set("publish", e.target.checked)} /> <span>{f.scope === "public" ? "Publish in the class catalogue now" : "Open it to students now"}</span></label>}
      </div>
      {problems.length > 0 && <div className="lc-note" data-tone="bad" style={{ marginTop: 14 }}>{problems.map((p) => <div key={p}>• {p}</div>)}</div>}
      <div className="lc-row" style={{ marginTop: 16 }}>
        <Button type="submit" variant="primary" disabled={busy} Icon={busy ? Loader2 : CheckCircle2}>{editing ? "Save changes" : "Create classroom"}</Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

/* ---------------- one classroom ---------------- */
function RoomDetail({ api, id, me, onBack, onEdit, go, notify, toast }) {
  const confirm = useConfirm();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("lessons");
  const [sub, setSub] = useState(null); // { type: "attendance"|"recap", session }
  const load = useCallback(() => api.get(`/live/teach/rooms/${id}`).then((r) => { setData(r.data); setError(""); }).catch((e) => setError(errText(e))), [api, id]);
  useEffect(() => { load(); }, [load]);

  if (sub) {
    return (
      <PageOverlay title={sub.type === "attendance" ? "Attendance" : "Lesson recap"} Icon={sub.type === "attendance" ? ClipboardList : PenTool} onClose={() => setSub(null)}
        desc={`${data?.room?.title || ""} — ${sub.session.title || "Lesson"} · ${fmtWhen(sub.session.startsAt)}`}>
        <LiveUiStyles />
        {sub.type === "attendance" ? <AttendanceView api={api} url={`/live/teach/sessions/${sub.session.id}/attendance`} title={data?.room?.title} /> : <RecapView api={api} sessionId={sub.session.id} />}
      </PageOverlay>
    );
  }
  const room = data?.room;
  const setStatus = async (status) => { try { await api.post(`/live/teach/rooms/${id}/status`, { status }); notify(status === "open" ? "Open to students." : status === "closed" ? "Closed. Students can no longer join new lessons." : "Moved to drafts."); load(); } catch (e) { notify(errText(e), "error"); } };
  const del = async () => {
    if (!(await confirm("Delete this classroom with its notes and lessons? This cannot be undone.", { confirmLabel: "Delete", danger: true }))) return;
    try { await api.delete(`/live/teach/rooms/${id}`); notify("Classroom deleted."); onBack(); } catch (e) { notify(errText(e), "error"); }
  };
  return (
    <PageOverlay title={room ? room.title : "Classroom"} Icon={Radio} onClose={onBack} backLabel="All classrooms"
      desc={room ? `${room.scope === "public" ? `Public class · ${room.priceText}` : "School classroom · free"} · ${[room.subject, room.level].filter(Boolean).join(" · ")}` : ""}
      actions={room && room.status !== "suspended" ? <Button Icon={Pencil} onClick={() => onEdit(room)}>Edit</Button> : null}>
      <LiveUiStyles />
      {error ? <StatusCard error title="Could not open the classroom" message={error} /> : !data ? <StatusCard loading title="Loading…" /> : (
        <>
          <div className="lc-spread" style={{ marginBottom: 12 }}>
            <span className="lc-row"><RoomBadge status={room.status} />{room.statusNote && <span className="lc-muted lc-small">{room.statusNote}</span>}</span>
            {room.status !== "suspended" && (
              <span className="lc-row">
                {room.status !== "open" && <Button size="sm" variant="primary" Icon={Eye} onClick={() => setStatus("open")}>{room.scope === "public" ? "Publish" : "Open to students"}</Button>}
                {room.status === "open" && <Button size="sm" Icon={EyeOff} onClick={() => setStatus("closed")}>Close</Button>}
                {data.isOwner && <Button size="sm" variant="ghost" Icon={Trash2} onClick={del}>Delete</Button>}
              </span>
            )}
          </div>
          <Tabs value={tab} onChange={setTab} tabs={[
            { key: "lessons", label: "Lessons", Icon: CalendarClock, count: data.sessions.filter((s) => s.status !== "cancelled").length },
            { key: "notes", label: "Notes", Icon: FileText, count: data.notes.length },
            ...(room.scope === "public" ? [{ key: "members", label: "Learners", Icon: Users }] : []),
            { key: "share", label: "Share", Icon: Share2 },
          ]} />
          <div style={{ marginTop: 14 }}>
            {tab === "lessons" && <Lessons api={api} room={room} sessions={data.sessions} reload={load} go={go} notify={notify} me={me} onSub={setSub} />}
            {tab === "notes" && <Notes api={api} room={room} notes={data.notes} reload={load} notify={notify} />}
            {tab === "members" && <Members api={api} room={room} />}
            {tab === "share" && <ShareBox room={room} notify={notify} />}
          </div>
        </>
      )}
      <Toast toast={toast} />
    </PageOverlay>
  );
}

function Lessons({ api, room, sessions, reload, go, notify, me, onSub }) {
  const confirm = useConfirm();
  const [f, setF] = useState(() => ({ title: "", startsAt: localInput(Date.now() + 60 * 60000), durationMin: 60, repeatWeeks: 1 }));
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const upcoming = sessions.filter((s) => s.status === "scheduled" || s.status === "live");
  const past = sessions.filter((s) => s.status === "ended" || s.status === "cancelled").slice().reverse();
  async function schedule(e) {
    e.preventDefault(); setBusy(true);
    try {
      const body = { title: f.title, startsAt: new Date(f.startsAt).toISOString(), durationMin: Number(f.durationMin), repeatWeeks: Number(f.repeatWeeks) };
      if (editing) { await api.put(`/live/teach/sessions/${editing.id}`, body); notify("Lesson moved. Students are told."); setEditing(null); }
      else { const r = await api.post(`/live/teach/rooms/${room.id}/sessions`, body); notify(r.data.created > 1 ? `${r.data.created} weekly lessons scheduled.` : "Lesson scheduled. Students are notified."); }
      set("title", ""); reload();
    } catch (err) { notify(errText(err), "error"); } finally { setBusy(false); }
  }
  const start = async (s) => {
    try { if (s.status !== "live") await api.post(`/live/teach/sessions/${s.id}/start`); go(s.id); } catch (e) { notify(errText(e), "error"); }
  };
  const cancel = async (s) => {
    if (!(await confirm(`Cancel the lesson on ${fmtWhen(s.startsAt)}? Students are told.`, { confirmLabel: "Cancel lesson", danger: true }))) return;
    try { await api.post(`/live/teach/sessions/${s.id}/cancel`); notify("Lesson cancelled."); reload(); } catch (e) { notify(errText(e), "error"); }
  };
  const edit = (s) => { setEditing(s); setF({ title: s.title, startsAt: localInput(s.startsAt), durationMin: s.durationMin, repeatWeeks: 1 }); };
  const disabled = room.status === "suspended";
  return (
    <div className="lc-two">
      <div>
        <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Coming up</h3>
        {!upcoming.length ? <EmptyState Icon={CalendarClock} title="No lessons scheduled" hint="Schedule a lesson on the right, or press Teach now on the classrooms page to start one at once." /> : (
          <div className="lc-list">
            {upcoming.map((s) => (
              <div key={s.id} className="lc-item">
                <div style={{ minWidth: 0 }}>
                  <div className="lc-row"><SessionBadge status={s.status} /> <b>{s.title || "Lesson"}</b></div>
                  <div className="lc-muted lc-small"><Clock size={12} /> {fmtWhen(s.startsAt)} · {s.durationMin} min{s.locked ? " · locked" : ""}</div>
                </div>
                <div className="lc-row">
                  <Button size="sm" variant={s.status === "live" ? "danger" : "primary"} Icon={Play} disabled={disabled || !me.videoReady} onClick={() => start(s)}>{s.status === "live" ? "Rejoin" : "Start"}</Button>
                  {s.status === "scheduled" && <Button size="sm" Icon={Pencil} onClick={() => edit(s)}>Move</Button>}
                  {s.status === "scheduled" && <Button size="sm" variant="ghost" Icon={XCircle} onClick={() => cancel(s)}>Cancel</Button>}
                  <CalendarLink sessionId={s.id} />
                </div>
              </div>
            ))}
          </div>
        )}
        <h3 style={{ margin: "18px 0 8px", fontSize: 15 }}>Past lessons</h3>
        {!past.length ? <p className="lc-muted lc-small">Lessons you have taught appear here with attendance and the recap.</p> : (
          <div className="lc-list">
            {past.map((s) => (
              <div key={s.id} className="lc-item">
                <div style={{ minWidth: 0 }}>
                  <div className="lc-row"><SessionBadge status={s.status} /> <b>{s.title || "Lesson"}</b></div>
                  <div className="lc-muted lc-small">{fmtWhen(s.startsAt)}{s.status === "ended" ? ` · up to ${s.peak} in the room` : ""}</div>
                </div>
                {s.status === "ended" && (
                  <div className="lc-row">
                    <Button size="sm" Icon={ClipboardList} onClick={() => onSub({ type: "attendance", session: s })}>Attendance</Button>
                    {s.hasRecap && <Button size="sm" Icon={PenTool} onClick={() => onSub({ type: "recap", session: s })}>Recap</Button>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      <Panel title={editing ? "Move this lesson" : "Schedule a lesson"} Icon={CalendarClock}>
        <form onSubmit={schedule} className="lc-list">
          <Field label="Topic (optional)"><input className="dc-input" value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={120} placeholder="e.g. Alkanols and their uses" /></Field>
          <Field label="Date and time"><input className="dc-input" type="datetime-local" value={f.startsAt} onChange={(e) => set("startsAt", e.target.value)} required /></Field>
          <Field label="Length">
            <select className="dc-input" value={f.durationMin} onChange={(e) => set("durationMin", e.target.value)}>
              {[30, 40, 45, 60, 80, 90, 120, 150, 180].map((m) => <option key={m} value={m}>{m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`}</option>)}
            </select>
          </Field>
          {!editing && (
            <Field label="Repeat" hint="The same day and time every week.">
              <select className="dc-input" value={f.repeatWeeks} onChange={(e) => set("repeatWeeks", e.target.value)}>
                <option value={1}>Just once</option>{[4, 8, 12, 14, 26].map((n) => <option key={n} value={n}>Weekly for {n} weeks</option>)}
              </select>
            </Field>
          )}
          <div className="lc-row">
            <Button type="submit" variant="primary" disabled={busy || disabled} Icon={CheckCircle2}>{editing ? "Save" : "Schedule"}</Button>
            {editing && <Button onClick={() => setEditing(null)}>Cancel</Button>}
          </div>
          <p className="lc-muted lc-small" style={{ margin: 0 }}>Students get a notification now and again 15 minutes before the start. They can join up to {me.settings.earlyJoinMin} minutes early and wait for you.</p>
        </form>
      </Panel>
    </div>
  );
}

function Notes({ api, room, notes, reload, notify }) {
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const upload = async (file) => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) { notify("A note can be at most 15 MB.", "error"); return; }
    setBusy(true);
    try { const fd = new FormData(); fd.append("file", file); await api.post(`/live/teach/rooms/${room.id}/notes`, fd); notify("Note added."); reload(); }
    catch (e) { notify(errText(e), "error"); } finally { setBusy(false); }
  };
  const toggle = async (n) => { try { await api.put(`/live/teach/notes/${n.id}`, { downloadable: !n.downloadable }); reload(); } catch (e) { notify(errText(e), "error"); } };
  const del = async (n) => { if (!(await confirm(`Delete "${n.name}"?`, { confirmLabel: "Delete", danger: true }))) return; try { await api.delete(`/live/teach/notes/${n.id}`); reload(); } catch (e) { notify(errText(e), "error"); } };
  const download = async (n) => {
    try { const r = await api.get(`/live/notes/${n.id}`, { params: { download: 1 }, responseType: "blob" }); const url = URL.createObjectURL(r.data); const a = document.createElement("a"); a.href = url; a.download = n.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 3000); }
    catch (e) { notify(errText(e), "error"); }
  };
  return (
    <>
      <div className="lc-note">PDF and picture notes can be <b>presented page by page in the lesson</b> and written on. Each student's device draws the page itself, so it stays sharp even on a weak connection. Word, PowerPoint and Excel files can be shared for download — save them as PDF to present them.</div>
      <label className="dc-btn dc-btn-primary" style={{ display: "inline-flex", marginBottom: 14, cursor: busy ? "wait" : "pointer" }}>
        {busy ? <Loader2 size={15} className="lc-spin" /> : <Upload size={15} />} {busy ? "Uploading…" : "Add a note (max 15 MB)"}
        <input type="file" hidden disabled={busy} accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.docx,.pptx,.xlsx,.txt" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {!notes.length ? <EmptyState Icon={FileText} title="No notes yet" /> : (
        <div className="lc-list">
          {notes.map((n) => (
            <div key={n.id} className="lc-item">
              <span className="lc-row"><FileText size={16} /> <span><b>{n.name}</b><div className="lc-muted lc-small">{n.kind === "file" ? "Download only" : "Can be presented"} · {fmtSize(n.size)} · {fmtDay(n.at)}</div></span></span>
              <span className="lc-row">
                <label className="lc-toggle"><input type="checkbox" checked={n.downloadable} onChange={() => toggle(n)} /> Students can download</label>
                <Button size="sm" Icon={Download} onClick={() => download(n)}>Open</Button>
                <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => del(n)} aria-label="Delete" />
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function Members({ api, room }) {
  const [rows, setRows] = useState(null);
  useEffect(() => { api.get(`/live/teach/rooms/${room.id}/members`).then((r) => setRows(r.data.members || [])).catch(() => setRows([])); }, [api, room.id]);
  if (!rows) return <StatusCard loading title="Loading learners…" />;
  const active = rows.filter((r) => r.active);
  const SRC = { paid: "Paid", free: "Free", trial: "Trial lesson" };
  return (
    <>
      <p className="lc-muted" style={{ marginTop: 0 }}>{active.length} active · {room.maxSeats} seats</p>
      {!rows.length ? <EmptyState Icon={Users} title="No learners yet" hint="Share the class link (Share tab) on WhatsApp, Facebook or your school group." /> : (
        <div className="dc-table-wrap">
          <table className="dc-table" aria-label={`Learners — ${room.title}`}>
            <thead><tr><th>Name</th><th>Phone</th><th>How</th><th>Until</th><th>Status</th><th>Since</th></tr></thead>
            <tbody>{rows.map((r, i) => (
              <tr key={`${r.memberKey}-${i}`}><td>{r.name || "—"}{r.memberKey.startsWith("S:") ? <span className="lc-muted lc-small"> (school student)</span> : null}</td><td>{r.phone || "—"}</td>
                <td>{SRC[r.source] || r.source}{r.sessionId ? " (one lesson)" : ""}</td><td>{r.expiresAt ? fmtDay(r.expiresAt) : "—"}</td>
                <td><Badge tone={r.active ? "success" : "neutral"}>{r.active ? "Active" : "Ended"}</Badge></td><td>{fmtDay(r.at)}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

function ShareBox({ room, notify }) {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://www.doravocore.co.ke";
  const link = room.scope === "public" ? `${origin}/learn/class/${room.id}` : `${origin}/student/live`;
  const copy = async (t) => { try { await navigator.clipboard.writeText(t); notify("Copied."); } catch { notify("Copy it by hand: " + t); } };
  const msg = room.scope === "public"
    ? `Join my live class "${room.title}" on Doravo (${room.priceText}). Enrol here: ${link}`
    : `Our live class "${room.title}" is on Doravo. Sign in and open Live Classes: ${link}`;
  return (
    <div className="lc-list" style={{ maxWidth: 680 }}>
      <Field label={room.scope === "public" ? "Class page (anyone can enrol here)" : "Where students find it"}>
        <div className="lc-row"><input className="dc-input" readOnly value={link} style={{ flex: 1 }} onFocus={(e) => e.target.select()} /><Button Icon={Copy} onClick={() => copy(link)}>Copy</Button></div>
      </Field>
      <Field label="Class code"><div className="lc-row"><b style={{ fontSize: 20, letterSpacing: ".12em" }}>{room.code}</b><Button size="sm" Icon={Copy} onClick={() => copy(room.code)}>Copy</Button></div></Field>
      <Field label="Ready-made message">
        <textarea className="dc-input" rows={3} readOnly value={msg} />
        <div className="lc-row" style={{ marginTop: 8 }}>
          <Button Icon={Copy} onClick={() => copy(msg)}>Copy message</Button>
          <a className="dc-btn dc-btn-secondary" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer"><Share2 size={15} /> Share on WhatsApp</a>
        </div>
      </Field>
      {room.scope === "school" && <p className="lc-muted lc-small"><Lock size={12} /> Only the classes and students you chose can join. Other teachers and the school office may join as observers.</p>}
    </div>
  );
}

function Earnings({ api }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api.get("/live/teach/earnings").then((r) => setD(r.data)).catch((e) => setError(errText(e))); }, [api]);
  const STATUS = useMemo(() => ({ held: ["Held (refund window)", "warning"], available: ["Ready for payout", "success"], in_payout: ["In a payout", "info"], paid: ["Paid", "success"], reversed: ["Refunded", "danger"] }), []);
  if (error) return <StatusCard error title="Could not load earnings" message={error} />;
  if (!d) return <StatusCard loading title="Loading earnings…" />;
  const b = d.balances;
  return (
    <>
      <MetricStrip items={[
        { label: "Ready for payout", value: money(b.available), Icon: Wallet },
        { label: "Held", value: money(b.held), Icon: Clock, foot: `${d.settings.holdDays}-day refund window` },
        { label: "Paid to you", value: money(b.paid), Icon: CheckCircle2 },
        { label: "Sales", value: b.sales, Icon: Users },
      ]} />
      <h3 style={{ margin: "18px 0 8px", fontSize: 15 }}>Sales</h3>
      {!d.sales.length ? <EmptyState Icon={Wallet} title="No sales yet" /> : (
        <div className="dc-table-wrap">
          <table className="dc-table" aria-label="Live class sales">
            <thead><tr><th>Date</th><th>Class</th><th>Paid</th><th>Doravo</th><th>You</th><th>Status</th></tr></thead>
            <tbody>{d.sales.map((s) => <tr key={s.id}><td>{fmtDay(s.at)}</td><td>{s.title}</td><td>{money(s.gross)}</td><td>{money(s.commission)}</td><td><b>{money(s.net)}</b></td><td><Badge tone={(STATUS[s.status] || [])[1]}>{(STATUS[s.status] || [s.status])[0]}</Badge></td></tr>)}</tbody>
          </table>
        </div>
      )}
      <h3 style={{ margin: "18px 0 8px", fontSize: 15 }}>Payouts</h3>
      {!d.payouts.length ? <p className="lc-muted lc-small">Doravo pays at the start of each month to the M-Pesa number on your creator profile.</p> : (
        <div className="dc-table-wrap">
          <table className="dc-table" aria-label="Live class payouts">
            <thead><tr><th>Month</th><th>Amount</th><th>Sales</th><th>M-Pesa</th><th>Status</th><th>Receipt</th></tr></thead>
            <tbody>{d.payouts.map((p) => <tr key={p.id}><td>{p.month}</td><td>{money(p.amount)}</td><td>{p.sales}</td><td>{p.phone}</td><td><Badge tone={p.status === "paid" ? "success" : p.status === "cancelled" ? "danger" : "warning"}>{p.status}</Badge></td><td>{p.receipt || "—"}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
