import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Radio, Search, BookOpen, LogOut, LogIn, UserRound, Bell, Receipt, GraduationCap, Wifi, Wallet, PenTool } from "lucide-react";
import { Screen, Button, Tabs, Panel, EmptyState, StatusCard, Badge, PasswordField, ConfirmProvider, PageOverlay } from "../../components/dashboard/DashboardKit";
import { Field } from "../../components/market/marketShared";
import { Catalog, ClassPage, MyClasses } from "../../components/live/LearnParts";
import { LiveUiStyles } from "../../components/live/LiveParts";
import { tokenApi, hasToken, saveToken, dropToken, LEARNER_KEY, errText, fmtDay, money } from "../../components/live/liveUtil";

/* =========================================================================
   /learn — DORAVO LIVE CLASSES for the public (update 35). No school login.
   Anyone finds a class taught live by a verified teacher, signs up with a phone number and password,
   enrols (free, M-Pesa, or a free trial lesson) and joins the lessons from a phone or computer.
   /learn               catalogue        /learn/class/:id   one class (shareable link)
   /learn/my            my classes, payments, notices, account
   /learn/room/:id      the live lesson (LiveRoomPage)
   The learner login lives in localStorage "live_learner_token", signed with its own secret on the server,
   so it can never open a school API.
========================================================================= */
export default function LearnPortal() {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const [signedIn, setSignedIn] = useState(() => hasToken(LEARNER_KEY));
  const api = useMemo(() => tokenApi(LEARNER_KEY, () => setSignedIn(false)), []);
  const [meRaw, setMe] = useState(null);
  const me = signedIn ? meRaw : null;
  const [gate, setGate] = useState(false);
  const page = location.pathname.startsWith("/learn/my") ? "my" : id ? "class" : "find";

  const loadMe = useCallback(() => (signedIn ? api.get("/live/me").then((r) => setMe(r.data)).catch(() => {}) : Promise.resolve()), [api, signedIn]);
  useEffect(() => { loadMe(); }, [loadMe]);
  useEffect(() => { document.title = "Live classes | Doravo"; }, []);

  const onToken = (t) => { saveToken(LEARNER_KEY, t); setSignedIn(true); setGate(false); };
  const signOut = () => { dropToken(LEARNER_KEY); setSignedIn(false); setMe(null); navigate("/learn"); };
  const join = (sessionId) => navigate(`/learn/room/${sessionId}`);

  return (
    <ConfirmProvider>
      <LiveUiStyles />
      <style>{CSS}</style>
      <header className="lp-top">
        <button type="button" className="lp-brand" onClick={() => navigate("/learn")}><span className="lp-logo"><Radio size={18} /></span><span><b>Doravo</b> Live Classes</span></button>
        <nav className="lp-nav">
          <button type="button" className={page === "find" ? "on" : ""} onClick={() => navigate("/learn")}><Search size={15} /> <span>Find a class</span></button>
          {signedIn && <button type="button" className={page === "my" ? "on" : ""} onClick={() => navigate("/learn/my")}><BookOpen size={15} /> <span>My classes</span>{me?.unread > 0 && <i>{me.unread}</i>}</button>}
          {signedIn ? <button type="button" onClick={signOut}><LogOut size={15} /> <span>Sign out</span></button> : <button type="button" className="cta" onClick={() => setGate(true)}><LogIn size={15} /> <span>Sign in</span></button>}
        </nav>
      </header>
      {gate && !signedIn ? (
        <PageOverlay title="Sign in to Doravo Live Classes" Icon={UserRound} onClose={() => setGate(false)} desc="One account for all your classes. Parents can create an account for their child.">
          <Gate api={api} onToken={onToken} />
        </PageOverlay>
      ) : (
        <Screen>
          {page === "find" && (
            <>
              <section className="lp-hero">
                <div>
                  <h1>Learn live from Kenya's best teachers.</h1>
                  <p>Real lessons, taught live by verified teachers — ask questions, answer polls and get the notes. Works on a phone, even on a weak connection.</p>
                  <div className="lp-points">
                    <span><GraduationCap size={15} /> TSC-verified teachers</span>
                    <span><Wifi size={15} /> Data saver for small bundles</span>
                    <span><Wallet size={15} /> Pay with M-Pesa</span>
                    <span><PenTool size={15} /> Recap of every lesson</span>
                  </div>
                </div>
              </section>
              <Catalog api={api} onOpen={(cid) => navigate(`/learn/class/${cid}`)} />
              <p className="lc-muted lc-small" style={{ marginTop: 18 }}>Are you a teacher? <a href="/contribute">Become a Doravo creator</a> and sell your own live classes — you keep 80%.</p>
            </>
          )}
          {page === "class" && <ClassPage api={api} id={id} signedIn={signedIn} defaultPhone={me?.learner?.phone ? `0${String(me.learner.phone).slice(-9)}` : ""} onNeedLogin={() => setGate(true)} onJoin={(sid) => (signedIn ? join(sid) : setGate(true))} onBack={() => navigate("/learn")} />}
          {page === "my" && (signedIn ? <Mine api={api} me={me} onJoin={join} onOpenClass={(cid) => navigate(`/learn/class/${cid}`)} onBrowse={() => navigate("/learn")} reloadMe={loadMe} /> : (
            <EmptyState Icon={LogIn} title="Sign in to see your classes"><Button variant="primary" onClick={() => setGate(true)}>Sign in</Button></EmptyState>
          ))}
        </Screen>
      )}
    </ConfirmProvider>
  );
}

function Mine({ api, me, onJoin, onOpenClass, onBrowse, reloadMe }) {
  const [tab, setTab] = useState("classes");
  return (
    <>
      <h1 style={{ margin: "4px 0 12px", fontSize: 22 }}>Hello{me?.name ? `, ${me.name.split(" ")[0]}` : ""} 👋</h1>
      <div style={{ marginBottom: 14 }}>
        <Tabs value={tab} onChange={setTab} tabs={[
          { key: "classes", label: "My classes", Icon: BookOpen },
          { key: "notices", label: "Notices", Icon: Bell, count: me?.unread || undefined },
          { key: "orders", label: "Payments", Icon: Receipt },
          { key: "account", label: "Account", Icon: UserRound },
        ]} />
      </div>
      {tab === "classes" && <MyClasses api={api} onJoin={onJoin} onOpenClass={onOpenClass} onBrowse={onBrowse} />}
      {tab === "notices" && <Notices api={api} onRead={reloadMe} />}
      {tab === "orders" && <Orders api={api} />}
      {tab === "account" && <Account key={JSON.stringify(me?.learner || {})} api={api} me={me} onSaved={reloadMe} />}
    </>
  );
}

function Notices({ api, onRead }) {
  const navigate = useNavigate();
  const [list, setList] = useState(null);
  useEffect(() => {
    api.get("/live/my/notices").then((r) => { setList(r.data.notices || []); if ((r.data.notices || []).some((n) => !n.read)) api.post("/live/my/notices/read").then(onRead).catch(() => {}); }).catch(() => setList([]));
  }, [api]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!list) return <StatusCard loading title="Loading notices…" />;
  if (!list.length) return <EmptyState Icon={Bell} title="No notices yet" hint="You are told here (and by notification) when a lesson is scheduled, moved, starts or is cancelled." />;
  return (
    <div className="lc-list">
      {list.map((n) => (
        <div key={n.id} className="lc-item" style={{ cursor: n.link ? "pointer" : "default" }} onClick={() => n.link && navigate(n.link)}>
          <span>{!n.read && <Badge tone="primary">New</Badge>} {n.text}</span><span className="lc-muted lc-small">{fmtDay(n.at)}</span>
        </div>
      ))}
    </div>
  );
}

function Orders({ api }) {
  const [list, setList] = useState(null);
  useEffect(() => { api.get("/live/my/orders").then((r) => setList(r.data.orders || [])).catch(() => setList([])); }, [api]);
  if (!list) return <StatusCard loading title="Loading payments…" />;
  if (!list.length) return <EmptyState Icon={Receipt} title="No payments yet" />;
  const TONE = { paid: "success", pending: "warning", failed: "danger", cancelled: "neutral", refunded: "info" };
  return (
    <div className="dc-table-wrap">
      <table className="dc-table" aria-label="My payments">
        <thead><tr><th>Date</th><th>Class</th><th>Amount</th><th>Status</th><th>M-Pesa receipt</th></tr></thead>
        <tbody>{list.map((o) => <tr key={o.id}><td>{fmtDay(o.paidAt || o.at)}</td><td>{o.title}</td><td>{money(o.amount)}</td><td><Badge tone={TONE[o.status]}>{o.status}</Badge></td><td>{o.receipt || "—"}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function Account({ api, me, onSaved }) {
  const l = me?.learner || {};
  const [f, setF] = useState({ name: l.name || "", email: l.email || "", guardianName: l.guardianName || "", level: l.level || "" });
  const [msg, setMsg] = useState(null);
  const save = async (e) => { e.preventDefault(); try { await api.put("/live/me", f); setMsg({ tone: "ok", text: "Saved." }); onSaved(); } catch (err) { setMsg({ tone: "bad", text: errText(err) }); } };
  return (
    <Panel title="Your account" style={{ maxWidth: 640 }}>
      <form onSubmit={save} className="lc-form">
        <Field label="Learner's full name"><input className="dc-input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={120} /></Field>
        <Field label="Phone (sign-in)"><input className="dc-input" value={l.phone || ""} readOnly /></Field>
        <Field label="Email (optional)"><input className="dc-input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Parent / guardian (optional)"><input className="dc-input" value={f.guardianName} onChange={(e) => setF({ ...f, guardianName: e.target.value })} maxLength={120} /></Field>
        <Field label="Level (optional)"><input className="dc-input" value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })} maxLength={40} placeholder="e.g. Grade 8, Form 3" /></Field>
        <div style={{ gridColumn: "1 / -1" }}><Button type="submit" variant="primary">Save</Button></div>
      </form>
      {msg && <div className="lc-note" data-tone={msg.tone} style={{ marginTop: 12 }}>{msg.text}</div>}
    </Panel>
  );
}

function Gate({ api, onToken }) {
  const [mode, setMode] = useState("signup");
  const [f, setF] = useState({ name: "", phone: "", password: "", email: "", guardianName: "", level: "", terms: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const r = mode === "signup" ? await api.post("/live/public/learner/signup", f) : await api.post("/live/public/learner/login", { phone: f.phone, password: f.password });
      onToken(r.data.token);
    } catch (err) { setError(errText(err)); } finally { setBusy(false); }
  }
  return (
    <div style={{ maxWidth: 620 }}>
      <Tabs value={mode} onChange={(m) => { setMode(m); setError(""); }} tabs={[{ key: "signup", label: "Create an account" }, { key: "login", label: "I have an account" }]} />
      {error && <div className="lc-note" data-tone="bad" style={{ marginTop: 12 }}>{error}</div>}
      <form onSubmit={submit} className="lc-form" style={{ marginTop: 14 }}>
        {mode === "signup" && <Field label="Learner's full name"><input className="dc-input" value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={120} required autoComplete="name" /></Field>}
        <Field label="Phone number" hint={mode === "signup" ? "You sign in with it. M-Pesa prompts can go to it." : undefined}><input className="dc-input" inputMode="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} placeholder="0712 345 678" required autoComplete="tel" /></Field>
        <PasswordField id="lp-pw" label="Password" value={f.password} onChange={(e) => set("password", e.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} hint={mode === "signup" ? "At least 8 characters with letters and numbers" : undefined} />
        {mode === "signup" && (
          <>
            <Field label="Parent / guardian name (optional)"><input className="dc-input" value={f.guardianName} onChange={(e) => set("guardianName", e.target.value)} maxLength={120} /></Field>
            <Field label="Email (optional)"><input className="dc-input" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" /></Field>
            <Field label="Class / level (optional)"><input className="dc-input" value={f.level} onChange={(e) => set("level", e.target.value)} maxLength={40} placeholder="e.g. Grade 8, Form 3" /></Field>
            <label className="lc-toggle" style={{ gridColumn: "1 / -1" }}><input type="checkbox" checked={f.terms} onChange={(e) => set("terms", e.target.checked)} /> <span>I accept Doravo's terms. Lessons are live and not recorded; payments are made to Doravo by M-Pesa and refunds are handled by Doravo.</span></label>
          </>
        )}
        <div style={{ gridColumn: "1 / -1" }}><Button type="submit" variant="primary" disabled={busy} Icon={LogIn}>{mode === "signup" ? "Create account" : "Sign in"}</Button></div>
      </form>
      <p className="lc-muted lc-small">At a Doravo school? Sign in to your student portal and open <b>Live Classes</b> to find and join classes with your school login.</p>
    </div>
  );
}

const CSS = `
.lp-top { position: sticky; top: 0; z-index: 30; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 18px; background: var(--surface, #fff); border-bottom: 1px solid var(--border); }
.lp-brand { display: inline-flex; align-items: center; gap: 10px; background: none; border: 0; cursor: pointer; color: var(--text); font: inherit; font-size: 16px; }
.lp-logo { width: 32px; height: 32px; border-radius: 9px; background: #8B1E2D; color: #fff; display: inline-flex; align-items: center; justify-content: center; }
.lp-nav { display: flex; gap: 6px; } .lp-nav button { position: relative; display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 12px; border-radius: 9px; border: 1px solid transparent; background: transparent; color: var(--text); font: inherit; cursor: pointer; }
.lp-nav button.on { background: var(--primary-tint, rgba(139,30,45,.08)); color: var(--primary, #8B1E2D); } .lp-nav button.cta { background: #8B1E2D; color: #fff; }
.lp-nav i { font-style: normal; background: #e11d48; color: #fff; font-size: 10px; min-width: 16px; height: 16px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; padding: 0 4px; }
@media (max-width: 640px) { .lp-nav span { display: none; } }
.lp-hero { padding: 26px 22px; border-radius: 16px; margin-bottom: 18px; color: #fff; background: radial-gradient(circle at 85% 20%, rgba(255,255,255,.12), transparent 40%), linear-gradient(135deg, #8B1E2D, #3b0d15 70%, #111827); }
.lp-hero h1 { margin: 0 0 8px; font-size: clamp(24px, 4vw, 34px); line-height: 1.15; } .lp-hero p { margin: 0; max-width: 680px; opacity: .92; line-height: 1.55; }
.lp-points { display: flex; flex-wrap: wrap; gap: 8px 16px; margin-top: 14px; font-size: 13.5px; } .lp-points span { display: inline-flex; align-items: center; gap: 6px; }
`;
