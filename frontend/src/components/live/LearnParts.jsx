import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Search, Radio, Clock, Users, FileText, Star, Play, CheckCircle2, Loader2, Smartphone, ArrowLeft, Gift, PenTool, LogIn, Calendar, ShieldCheck,
} from "lucide-react";
import { Button, EmptyState, StatusCard, Badge, Panel, PageOverlay } from "../dashboard/DashboardKit";
import { Field } from "../market/marketShared";
import { LiveUiStyles, ClassCard, SessionBadge, Stars, RecapView, CalendarLink } from "./LiveParts";
import { errText, fmtWhen, fmtDay, money, untilText, BILLING_LABEL, SUBJECTS } from "./liveUtil";

/* Live Classes for learners (update 35): the public catalogue, one class page (enrol, M-Pesa, trial
   lesson, join, recap, rating) and "my classes". Used by the public /learn portal (learner login) and by
   school students at /student/live (school login — they can buy public classes too). */

export function Catalog({ api, onOpen }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  const [f, setF] = useState({ q: "", subject: "", level: "", free: "", sort: "" });
  const [levels, setLevels] = useState([]);
  useEffect(() => { api.get("/live/public/meta").then((r) => setLevels(r.data.levels || [])).catch(() => {}); }, [api]);
  useEffect(() => {
    const t = setTimeout(() => {
      api.get("/live/public/catalog", { params: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) })
        .then((r) => { setList(r.data.classes || []); setError(""); }).catch((e) => setError(errText(e)));
    }, f.q ? 300 : 0);
    return () => clearTimeout(t);
  }, [api, f]);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  return (
    <>
      <LiveUiStyles />
      <div className="lc-form" style={{ gridTemplateColumns: "2fr repeat(4, minmax(0, 1fr))", marginBottom: 14 }} data-guide="live-catalog-filters">
        <div style={{ position: "relative" }}>
          <Search size={15} style={{ position: "absolute", left: 10, top: 12, color: "var(--text-muted)" }} />
          <input className="dc-input" style={{ paddingLeft: 32 }} value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="Search a subject, topic or teacher" aria-label="Search classes" />
        </div>
        <select className="dc-input" value={f.subject} onChange={(e) => set("subject", e.target.value)} aria-label="Subject"><option value="">All subjects</option>{SUBJECTS.map((s) => <option key={s}>{s}</option>)}</select>
        <select className="dc-input" value={f.level} onChange={(e) => set("level", e.target.value)} aria-label="Level"><option value="">All levels</option>{levels.map((s) => <option key={s}>{s}</option>)}</select>
        <select className="dc-input" value={f.free} onChange={(e) => set("free", e.target.value)} aria-label="Price"><option value="">Free and paid</option><option value="1">Free only</option></select>
        <select className="dc-input" value={f.sort} onChange={(e) => set("sort", e.target.value)} aria-label="Sort"><option value="">Next lesson first</option><option value="rating">Best rated</option><option value="price">Lowest price</option></select>
      </div>
      {error ? <StatusCard error title="Could not load classes" message={error} /> : !list ? <StatusCard loading title="Loading classes…" /> : !list.length ? (
        <EmptyState Icon={Radio} title="No classes match" hint="Try another subject or clear the search." />
      ) : (
        <div className="lc-grid">
          {list.map((r) => (
            <ClassCard key={r.id} room={r} onOpen={() => onOpen(r.id)}>
              <span className="lc-muted lc-small">{r.seatsLeft != null ? `${r.seatsLeft} seats left` : ""}{r.trialFree ? " · free trial" : ""}</span>
            </ClassCard>
          ))}
        </div>
      )}
    </>
  );
}

/* One public class. signedIn = the caller has a member login (learner or school student). */
export function ClassPage({ api, id, signedIn, onNeedLogin, onJoin, onBack, defaultPhone = "" }) {
  const [d, setD] = useState(null);
  const [me, setMe] = useState(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState(null);
  const [phone, setPhone] = useState(defaultPhone);
  const [paySession, setPaySession] = useState(null);
  const [order, setOrder] = useState(null); // { id, status, message }
  const [busy, setBusy] = useState("");
  const [recapFor, setRecapFor] = useState(null);
  const [rate, setRate] = useState({ stars: 0, comment: "" });
  const poll = useRef(null);

  const load = useCallback(async () => {
    try {
      const r = await api.get(`/live/public/class/${id}`); setD(r.data); setError("");
      if (signedIn) { try { const m = await api.get(`/live/classes/${r.data.room.id}/me`); setMe(m.data); if (m.data.myRating) setRate(m.data.myRating); } catch { setMe(null); } }
    } catch (e) { setError(errText(e, "Class not found.")); }
  }, [api, id, signedIn]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => () => clearInterval(poll.current), []);
  useEffect(() => { if (defaultPhone && !phone) setPhone(defaultPhone); }, [defaultPhone]); // eslint-disable-line react-hooks/exhaustive-deps

  if (recapFor) return <PageOverlay title="Lesson recap" Icon={PenTool} onClose={() => setRecapFor(null)} desc={`${d.room.title} — ${recapFor.title || "Lesson"} · ${fmtWhen(recapFor.startsAt)}`}><RecapView api={api} sessionId={recapFor.id} /></PageOverlay>;
  if (error) return <StatusCard error title="Class not available" message={error}>{onBack && <Button Icon={ArrowLeft} onClick={onBack}>Back</Button>}</StatusCard>;
  if (!d) return <StatusCard loading title="Loading the class…" />;
  const room = d.room;
  const paid = room.price > 0;
  const perLesson = paid && room.billing === "session";
  const enrolled = !!me?.enrolled;
  const has = (s) => enrolled || (me?.sessionIds || []).includes(s.id);
  const upcoming = d.sessions.filter((s) => s.status === "scheduled" || s.status === "live");
  const past = d.sessions.filter((s) => s.status === "ended").slice().reverse();
  const full = room.seatsLeft != null && room.seatsLeft <= 0;
  const say = (text, tone = "ok") => setMsg({ text, tone });

  const need = () => { if (!signedIn) { onNeedLogin && onNeedLogin(); return true; } return false; };
  const enrolFree = async () => { if (need()) return; setBusy("enrol"); try { await api.post(`/live/classes/${room.id}/enrol`); say("You are enrolled. You will be notified before each lesson."); load(); } catch (e) { say(errText(e), "bad"); } finally { setBusy(""); } };
  const trial = async (s) => { if (need()) return; setBusy(`trial${s.id}`); try { await api.post(`/live/classes/${room.id}/trial`, { sessionId: s.id }); say("Your free trial lesson is booked. Join it from this page when it starts."); load(); } catch (e) { say(errText(e), "bad"); } finally { setBusy(""); } };
  const pay = async () => {
    if (need()) return;
    setBusy("pay"); setMsg(null);
    try {
      const r = await api.post(`/live/classes/${room.id}/pay`, { phone, sessionId: perLesson ? paySession?.id : undefined });
      setOrder({ id: r.data.orderId, status: "pending", message: r.data.message });
      clearInterval(poll.current);
      const started = Date.now();
      poll.current = setInterval(async () => {
        try {
          const o = (await api.get(`/live/orders/${r.data.orderId}`)).data;
          if (o.status !== "pending" || Date.now() - started > 3 * 60000) {
            clearInterval(poll.current);
            setOrder((x) => ({ ...x, ...o }));
            if (o.status === "paid") { say(`Payment received (M-Pesa ${o.receipt}). You are in!`); setPaySession(null); load(); }
            else if (o.status !== "pending") say(o.failureReason || "The payment did not go through. Try again.", "bad");
          }
        } catch { /* keep polling */ }
      }, 4000);
    } catch (e) { say(errText(e), "bad"); } finally { setBusy(""); }
  };
  const leave = async () => { setBusy("leave"); try { await api.post(`/live/classes/${room.id}/leave`); say("You left the class."); load(); } catch (e) { say(errText(e), "bad"); } finally { setBusy(""); } };
  const sendRating = async () => { setBusy("rate"); try { await api.post(`/live/classes/${room.id}/rate`, rate); say("Thank you for rating this class."); load(); } catch (e) { say(errText(e), "bad"); } finally { setBusy(""); } };

  const payBox = paid && !enrolled && (!perLesson || paySession) && room.status === "open" && !full;
  return (
    <>
      <LiveUiStyles />
      {onBack && <Button Icon={ArrowLeft} onClick={onBack} style={{ marginBottom: 12 }}>All classes</Button>}
      <div className="lc-hero" style={{ background: `linear-gradient(135deg, ${room.color}, #111827)` }}>
        <div>
          <div className="lc-row" style={{ marginBottom: 6 }}><Badge tone="neutral">{room.subject}</Badge>{room.level && <Badge tone="neutral">{room.level}</Badge>}{room.curriculum && <Badge tone="neutral">{room.curriculum}</Badge>}</div>
          <h2>{room.title}</h2>
          <p>with {room.ownerName}{room.schoolName ? ` · ${room.schoolName}` : ""}{room.rating != null ? ` · ★ ${room.rating} (${room.ratingCount})` : ""}</p>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 26, fontWeight: 800 }}>{room.priceText}</div>
          <div style={{ opacity: .85, fontSize: 13 }}>{paid ? BILLING_LABEL[room.billing] : "No payment needed"}{room.trialFree ? " · first lesson free" : ""}</div>
        </div>
      </div>
      {msg && <div className="lc-note" data-tone={msg.tone}>{msg.text}</div>}
      <div className="lc-two">
        <div>
          <Panel title="About this class">
            <p style={{ whiteSpace: "pre-wrap", margin: 0, lineHeight: 1.6 }}>{room.description || "—"}</p>
            {d.notes.length > 0 && <p className="lc-muted lc-small" style={{ marginBottom: 0 }}><FileText size={13} /> {d.notes.length} note{d.notes.length === 1 ? "" : "s"} included: {d.notes.slice(0, 5).map((n) => n.name).join(", ")}{d.notes.length > 5 ? "…" : ""}</p>}
          </Panel>
          <Panel title="Lessons" Icon={Calendar} style={{ marginTop: 14 }}>
            {!upcoming.length ? <p className="lc-muted" style={{ margin: 0 }}>The teacher has not scheduled the next lesson yet.</p> : (
              <div className="lc-list">
                {upcoming.map((s) => (
                  <div key={s.id} className="lc-item">
                    <div><div className="lc-row"><SessionBadge status={s.status} /> <b>{s.title || "Lesson"}</b></div><div className="lc-muted lc-small"><Clock size={12} /> {fmtWhen(s.startsAt)} · {s.durationMin} min · {untilText(s.startsAt)}</div></div>
                    <div className="lc-row">
                      {has(s) ? <Button size="sm" variant={s.status === "live" ? "danger" : "primary"} Icon={Play} onClick={() => onJoin(s.id)}>{s.status === "live" ? "Join now" : "Open"}</Button> : (
                        <>
                          {perLesson && <Button size="sm" variant="primary" onClick={() => { if (!need()) setPaySession(s); }}>Pay for this lesson</Button>}
                          {paid && room.trialFree && signedIn && me && !me.usedTrial && s.status === "scheduled" && <Button size="sm" Icon={Gift} disabled={busy === `trial${s.id}`} onClick={() => trial(s)}>Try free</Button>}
                          {paid && room.trialFree && !signedIn && <Button size="sm" Icon={Gift} onClick={() => need()}>Try free</Button>}
                        </>
                      )}
                      <CalendarLink sessionId={s.id} />
                    </div>
                  </div>
                ))}
              </div>
            )}
            {past.length > 0 && (
              <>
                <h4 style={{ margin: "14px 0 6px" }}>Past lessons</h4>
                <div className="lc-list">{past.slice(0, 12).map((s) => (
                  <div key={s.id} className="lc-item"><span><b>{s.title || "Lesson"}</b> <span className="lc-muted lc-small">{fmtDay(s.startsAt)}</span></span>
                    {s.hasRecap && has(s) && <Button size="sm" Icon={PenTool} onClick={() => setRecapFor(s)}>Recap</Button>}</div>
                ))}</div>
              </>
            )}
          </Panel>
          {d.ratings.length > 0 && (
            <Panel title="What learners say" Icon={Star} style={{ marginTop: 14 }}>
              <div className="lc-list">{d.ratings.map((r, i) => <div key={i}><Stars value={r.stars} size={13} /> <b>{r.name}</b> <span className="lc-muted lc-small">{fmtDay(r.at)}</span>{r.comment && <div style={{ marginTop: 2 }}>{r.comment}</div>}</div>)}</div>
            </Panel>
          )}
        </div>
        <div>
          <Panel title={enrolled ? "You are enrolled" : "Join this class"} Icon={enrolled ? CheckCircle2 : Radio}>
            <dl className="lc-kv" style={{ marginTop: 0 }}>
              <dt>Price</dt><dd>{room.priceText}</dd>
              <dt>Seats</dt><dd>{room.seatsLeft != null ? `${room.seatsLeft} of ${room.maxSeats} left` : room.maxSeats}</dd>
              {enrolled && me.expiresAt && <><dt>Access until</dt><dd>{fmtDay(me.expiresAt)}</dd></>}
            </dl>
            <div style={{ marginTop: 12 }} className="lc-list">
              {room.status !== "open" && !enrolled && <div className="lc-note" data-tone="warn" style={{ margin: 0 }}>This class is not taking new learners now.</div>}
              {!signedIn && <Button variant="primary" Icon={LogIn} onClick={onNeedLogin}>Sign in or create an account to enrol</Button>}
              {signedIn && !paid && !enrolled && room.status === "open" && <Button variant="primary" Icon={CheckCircle2} disabled={busy === "enrol" || full} onClick={enrolFree}>{full ? "Class full" : "Enrol free"}</Button>}
              {signedIn && enrolled && me.source === "free" && <Button variant="ghost" disabled={busy === "leave"} onClick={leave}>Leave this class</Button>}
              {signedIn && enrolled && room.billing === "monthly" && paid && <p className="lc-muted lc-small" style={{ margin: 0 }}>Pay again any time to add 30 more days.</p>}
              {signedIn && perLesson && !paySession && <p className="lc-muted lc-small" style={{ margin: 0 }}>Choose a lesson on the left and pay for just that lesson.</p>}
              {signedIn && (payBox || (paid && enrolled && room.billing === "monthly" && room.status === "open")) && (!perLesson || paySession) && (
                <div className="lc-list">
                  {perLesson && paySession && <div className="lc-small">Lesson: <b>{paySession.title || "Lesson"}</b>, {fmtWhen(paySession.startsAt)}</div>}
                  <Field label="M-Pesa number"><input className="dc-input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0712 345 678" /></Field>
                  <Button variant="primary" Icon={busy === "pay" ? Loader2 : Smartphone} disabled={busy === "pay" || order?.status === "pending" || !phone.trim()} onClick={pay}>
                    Pay {money(room.price)} with M-Pesa
                  </Button>
                  {order?.status === "pending" && <div className="lc-note" style={{ margin: 0 }}><Loader2 size={14} className="lc-spin" /> {order.message || "Check your phone and enter your M-Pesa PIN."} Waiting for M-Pesa…</div>}
                  <p className="lc-muted lc-small" style={{ margin: 0 }}><ShieldCheck size={12} /> Paid to Doravo's M-Pesa paybill. The teacher is paid by Doravo.</p>
                </div>
              )}
            </div>
          </Panel>
          {signedIn && me && (enrolled || (me.sessionIds || []).length > 0) && (
            <Panel title="Rate this class" Icon={Star} style={{ marginTop: 14 }}>
              <Stars value={rate.stars} onPick={(n) => setRate((r) => ({ ...r, stars: n }))} size={22} />
              <textarea className="dc-input" rows={2} style={{ marginTop: 8 }} value={rate.comment} onChange={(e) => setRate((r) => ({ ...r, comment: e.target.value }))} maxLength={1000} placeholder="What did you like? (optional)" />
              <Button size="sm" style={{ marginTop: 8 }} disabled={!rate.stars || busy === "rate"} onClick={sendRating}>{me.myRating ? "Update rating" : "Send rating"}</Button>
              <p className="lc-muted lc-small" style={{ marginBottom: 0 }}>You can rate after attending a lesson.</p>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

/* "My classes": public classes you joined, and (school students) your school's classrooms. */
export function MyClasses({ api, onOpenClass, onJoin, onBrowse }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(() => api.get("/live/my/classes").then((r) => { setD(r.data); setError(""); }).catch((e) => setError(errText(e))), [api]);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);
  if (error) return <StatusCard error title="Could not load your classes" message={error} />;
  if (!d) return <StatusCard loading title="Loading your classes…" />;
  const all = [...(d.school || []).map((r) => ({ ...r, _school: true })), ...(d.public || [])];
  const live = all.filter((r) => r.next?.status === "live");
  return (
    <>
      <LiveUiStyles />
      {live.length > 0 && (
        <div className="lc-list" style={{ marginBottom: 16 }}>
          {live.map((r) => (
            <div key={`live${r.id}`} className="lc-item" style={{ borderColor: "#b91c1c" }}>
              <span className="lc-row"><span className="lc-live"><i /> LIVE NOW</span> <b>{r.title}</b> <span className="lc-muted lc-small">{r.ownerName}</span></span>
              <Button variant="danger" Icon={Play} onClick={() => onJoin(r.next.id)}>Join now</Button>
            </div>
          ))}
        </div>
      )}
      {!all.length ? (
        <EmptyState Icon={Radio} title="No live classes yet" hint={d.school ? "When a teacher opens a classroom for your class, it appears here. You can also join public classes taught by teachers across Kenya." : "Find a class you like and enrol."}>
          {onBrowse && <Button variant="primary" Icon={Search} onClick={onBrowse}>Find a class</Button>}
        </EmptyState>
      ) : (
        <div className="lc-grid">
          {all.map((r) => (
            <ClassCard key={`${r._school ? "s" : "p"}${r.id}`} room={r} next={r.next} showPrice={false} onOpen={r._school ? undefined : () => onOpenClass(r.id)}>
              <span className="lc-row">
                <Badge tone={r._school ? "info" : "primary"}>{r._school ? "My school" : r.access?.source === "trial" ? "Trial lesson" : r.access?.sessionId ? "One lesson" : "Enrolled"}</Badge>
                {r.access?.expiresAt && <span className="lc-muted lc-small">until {fmtDay(r.access.expiresAt)}</span>}
              </span>
              {r.next && <Button size="sm" variant={r.next.status === "live" ? "danger" : "primary"} Icon={Play} onClick={(e) => { e.stopPropagation(); onJoin(r.next.id); }}>{r.next.status === "live" ? "Join" : "Open"}</Button>}
            </ClassCard>
          ))}
        </div>
      )}
      <p className="lc-muted lc-small" style={{ marginTop: 14 }}><Users size={12} /> You join with your microphone and camera off. Raise your hand to ask to speak. On a weak connection, switch on <b>Data saver</b> in the lesson.</p>
    </>
  );
}
