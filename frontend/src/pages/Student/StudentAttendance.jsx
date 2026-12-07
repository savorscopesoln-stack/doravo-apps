/* Student ▸ Check in — /student/attendance
   1. Scan the code on the classroom screen (or open the link from the phone's camera app: ?c=…)
   2. Type the 4-digit passcode shown under the code — or, only if the school switched the location
      check on, the phone confirms it is on school grounds
   3. Take a live face photo → marked Present (or Late after the grace time)
   The scan is accepted first (2-minute pending token), so typing the passcode or waiting for GPS
   never makes the 20-second code expire.
   Backend: /api/attendance-checkin/me/* */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ScanLine, MapPin, Camera, CheckCircle2, AlertTriangle, RefreshCw, CalendarCheck, Clock, History, QrCode, ArrowLeft, ShieldCheck, KeyRound,
} from "lucide-react";
import API from "../../api";
import { Screen, PageHeader, Panel, Button, Badge, EmptyState, Skeleton } from "../../components/dashboard/DashboardKit";
import QrScanner from "../../components/attendance/QrScanner";
import FaceCapture from "../../components/attendance/FaceCapture";
import { ATT_BASE, STATUS, METHOD, STATE, errMsg, errCode, getPosition, deviceId, codeFromScan, timeOf, fmtDate, attGet } from "../../utils/attendanceCheckin";

const CSS = `
.sa-grid { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 20px; align-items: start; }
@media (max-width: 960px) { .sa-grid { grid-template-columns: minmax(0, 1fr); } }
.sa-stack { display: grid; gap: 20px; }
.sa-steps { display: flex; gap: 6px; margin-bottom: 16px; flex-wrap: wrap; }
.sa-step { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--border); font-size: 12.5px; color: var(--text-muted); background: var(--card); }
.sa-step.is-on { color: var(--primary); border-color: var(--primary); background: var(--primary-tint); font-weight: 600; }
.sa-step.is-done { color: var(--success); border-color: var(--success); background: var(--success-tint); }
.sa-center { display: grid; justify-items: center; text-align: center; gap: 12px; padding: 22px 8px; }
.sa-center h3 { margin: 0; font-size: 18px; font-weight: 600; color: var(--text); letter-spacing: -0.01em; }
.sa-center p { margin: 0; color: var(--text-secondary); font-size: 14px; line-height: 1.55; width: min(100%, 46ch); }
.sa-ring { width: 60px; height: 60px; border-radius: 50%; display: grid; place-items: center; }
.sa-ring[data-tone="success"] { background: var(--success-tint); color: var(--success); }
.sa-ring[data-tone="warning"] { background: var(--warning-tint); color: var(--warning); }
.sa-ring[data-tone="danger"] { background: var(--destructive-tint); color: var(--destructive); }
.sa-ring[data-tone="info"] { background: var(--primary-tint); color: var(--primary); }
.sa-spin { animation: sa-spin 1s linear infinite; }
@keyframes sa-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .sa-spin { animation: none; } }
.sa-session { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-top: 1px solid var(--border); }
.sa-session:first-child { border-top: 0; padding-top: 0; }
.sa-session-main { flex: 1; min-width: 0; }
.sa-session-title { font-size: 14px; font-weight: 600; color: var(--text); }
.sa-session-sub { font-size: 12.5px; color: var(--text-muted); margin-top: 2px; }
.sa-icon { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; background: var(--bg); border: 1px solid var(--border); color: var(--text-secondary); flex: none; }
.sa-facts { display: grid; gap: 8px; margin: 4px 0 0; padding: 0; list-style: none; text-align: left; width: min(100%, 420px); }
.sa-facts li { display: flex; gap: 10px; align-items: flex-start; font-size: 13.5px; color: var(--text-secondary); }
.sa-facts svg { flex: none; margin-top: 2px; color: var(--text-muted); }
.sa-meta { font-size: 12.5px; color: var(--text-muted); }
.sa-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
.sa-pin-form { display: grid; justify-items: center; gap: 12px; padding: 8px 0 4px; }
.sa-pin { width: min(100%, 220px); height: 64px; text-align: center; font-size: 34px; font-weight: 600; letter-spacing: 0.45em; padding-left: 0.45em; font-variant-numeric: tabular-nums; }
.sa-pin-head { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; flex-wrap: wrap; width: 100%; }
`;

const stepsFor = (second) => [
  ["scan", "Scan code", QrCode],
  second === "location" ? ["check", "Location", MapPin] : ["check", "Passcode", KeyRound],
  ["face", "Face photo", Camera],
  ["done", "Done", CheckCircle2],
];
const LOCATION_ERRORS = ["LOCATION_IMPRECISE", "LOCATION_REQUIRED", "OUTSIDE_SCHOOL"];

export default function StudentAttendance() {
  const location = useLocation();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [history, setHistory] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [step, setStep] = useState("idle"); // idle | scan | verify | locating | passcode | face | done | error
  const [problem, setProblem] = useState(null); // { message, code, retry }
  const [pending, setPending] = useState(null); // { pending, need, session, expiresAt } — scan accepted, second check to go
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [ticket, setTicket] = useState(null); // { ticket, session, willBe, expiresAt }
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(0);
  const lastCode = useRef("");
  const pinRef = useRef(null);

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const [t, h] = await Promise.all([attGet(`${ATT_BASE}/me/today`), attGet(`${ATT_BASE}/me/history`)]);
      setData(t.data);
      setHistory(h.data || []);
    } catch (e) {
      setLoadError(errMsg(e, "Your check-ins could not be loaded."));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const fail = useCallback((e, pend) => {
    const c = errCode(e);
    if (c === "ALREADY") {
      setResult({ checkin: e.response.data.checkin, already: true });
      setStep("done");
      load();
      return;
    }
    const pendOk = pend && Date.now() < pend.expiresAt - 2000;
    let retry = null;
    if (["QR_EXPIRED", "QR_INVALID", "TICKET_EXPIRED"].includes(c)) retry = "scan";
    else if (LOCATION_ERRORS.includes(c) || (pend && pend.need === "location" && !e.response)) retry = pendOk ? "location" : "scan";
    else if (!c) retry = pendOk && pend.need === "passcode" ? "passcode" : "scan"; // network trouble
    setProblem({ message: errMsg(e), code: c, retry });
    setStep("error");
  }, [load]);

  // Server answered: either a ticket (go to the face photo) or "still need the passcode / location".
  const handle = useCallback(async function next(d) {
    if (d.ticket) {
      setTicket({ ...d, expiresAt: Date.now() + d.expiresIn * 1000 });
      setStep("face");
      return;
    }
    const pend = { pending: d.pending, need: d.need, session: d.session, expiresAt: Date.now() + d.expiresIn * 1000 };
    setPending(pend);
    if (d.need === "passcode") {
      setPin("");
      setPinError("");
      setStep("passcode");
      return;
    }
    // need === "location": only when the school switched the location check on
    setStep("locating");
    try {
      const pos = await getPosition();
      const r = await API.post(`${ATT_BASE}/me/verify`, { pending: pend.pending, ...pos, deviceId: deviceId() });
      await next(r.data);
    } catch (e) {
      fail(e, pend);
    }
  }, [fail]);

  const verify = useCallback(async (raw) => {
    const code = codeFromScan(raw);
    lastCode.current = code;
    setStep("verify");
    setProblem(null);
    setPending(null);
    setTicket(null);
    try {
      const r = await API.post(`${ATT_BASE}/me/verify`, { code, deviceId: deviceId() });
      await handle(r.data);
    } catch (e) {
      fail(e, null);
    }
  }, [handle, fail]);

  const retryLocation = () => {
    if (!pending || Date.now() >= pending.expiresAt - 2000) { setStep("scan"); return; }
    handle({ need: "location", pending: pending.pending, session: pending.session, expiresIn: Math.round((pending.expiresAt - Date.now()) / 1000) });
  };

  const submitPin = async (value) => {
    const p = String(value || "").replace(/\D/g, "");
    if (p.length !== 4 || busy || !pending) return;
    setBusy(true);
    setPinError("");
    try {
      const r = await API.post(`${ATT_BASE}/me/verify`, { pending: pending.pending, passcode: p, deviceId: deviceId() });
      await handle(r.data);
    } catch (e) {
      if (errCode(e) === "PASSCODE_WRONG") {
        setPinError(errMsg(e));
        setPin("");
        setTimeout(() => pinRef.current && pinRef.current.focus(), 0);
      } else {
        fail(e, pending);
      }
    } finally {
      setBusy(false);
    }
  };

  // Opened from the phone camera: /student/attendance?c=...
  useEffect(() => {
    const c = new URLSearchParams(location.search).get("c");
    if (!c || !data) return;
    navigate(location.pathname, { replace: true });
    verify(c);
  }, [location.search, location.pathname, data, navigate, verify]);

  useEffect(() => {
    const deadline = step === "face" && ticket ? ticket.expiresAt : step === "passcode" && pending ? pending.expiresAt : null;
    if (!deadline) return undefined;
    const tick = () => {
      const s = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        setProblem({ message: "That took too long. Scan the class code again.", code: "TICKET_EXPIRED", retry: "scan" });
        setStep("error");
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [step, ticket, pending]);

  const submitPhoto = async (blob) => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("ticket", ticket.ticket);
      fd.append("deviceId", deviceId());
      fd.append("photo", blob, "face.jpg");
      // api.js defaults to Content-Type: application/json, and axios then turns FormData into JSON
      // (the photo becomes {}). Say multipart so the photo is sent; the browser adds the boundary.
      const r = await API.post(`${ATT_BASE}/me/checkin`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      setResult(r.data);
      setStep("done");
      load();
    } catch (e) {
      const c = errCode(e);
      if (c === "ALREADY") { setResult({ checkin: e.response.data.checkin, already: true }); setStep("done"); load(); return; }
      setProblem({ message: errMsg(e), code: c, retry: ["TICKET_EXPIRED", "TICKET_INVALID"].includes(c) ? "scan" : c === "PHOTO_REQUIRED" || !c ? "photo" : null });
      setStep("error");
    } finally {
      setBusy(false);
    }
  };

  const reset = () => { setStep("idle"); setProblem(null); setTicket(null); setPending(null); setPin(""); setPinError(""); setResult(null); };
  const second = pending ? pending.need : data && data.locationRequired ? "location" : "passcode";
  const STEPS = stepsFor(second);
  const stepIndex = { scan: 0, verify: 0, locating: 1, passcode: 1, face: 2, done: 3, error: -1 }[step] ?? -1;
  const clock = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
  const openNow = (data?.sessions || []).filter((s) => s.state === "open" && !s.checkin);

  const flow = () => {
    if (step === "scan") {
      return (
        <>
          <QrScanner onResult={verify} />
          <div className="sa-actions" style={{ marginTop: 12 }}>
            <Button Icon={ArrowLeft} onClick={reset}>Cancel</Button>
          </div>
        </>
      );
    }
    if (step === "verify" || step === "locating") {
      return (
        <div className="sa-center" aria-live="polite">
          <span className="sa-ring" data-tone="info">{step === "locating" ? <MapPin size={26} /> : <RefreshCw size={26} className="sa-spin" />}</span>
          <h3>{step === "locating" ? "Confirming you are on school grounds" : "Checking the code"}</h3>
          <p>{step === "locating" ? "If your phone asks, allow location. It is only used for this check." : "This takes a moment."}</p>
        </div>
      );
    }
    if (step === "passcode" && pending) {
      return (
        <form className="sa-pin-form" onSubmit={(e) => { e.preventDefault(); submitPin(pin); }}>
          <div className="sa-pin-head">
            <div>
              <div className="sa-session-title">{pending.session.period}{pending.session.title ? ` · ${pending.session.title}` : ""}</div>
              <div className="sa-meta">Code accepted. Type the 4-digit passcode shown under the code on the screen.</div>
            </div>
            <Badge tone={left < 30 ? "warning" : undefined}><Clock size={12} /> {clock(left)} left</Badge>
          </div>
          <input
            className="dc-input sa-pin"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="one-time-code"
            maxLength={4}
            autoFocus
            aria-label="Passcode"
            aria-invalid={pinError ? "true" : undefined}
            ref={pinRef}
            value={pin}
            readOnly={busy}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "").slice(0, 4);
              setPin(v);
              if (pinError) setPinError("");
              if (v.length === 4) submitPin(v);
            }}
          />
          {pinError
            ? <span className="dc-field-hint" data-tone="danger" role="alert">{pinError}</span>
            : <span className="dc-field-hint">The passcode changes with the code. Type the one showing now.</span>}
          <div className="sa-actions">
            <Button variant="primary" type="submit" Icon={KeyRound} loading={busy} disabled={pin.length !== 4}>Continue</Button>
            <Button Icon={ArrowLeft} onClick={reset}>Cancel</Button>
          </div>
        </form>
      );
    }
    if (step === "face" && ticket) {
      return (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline", marginBottom: 12, flexWrap: "wrap" }}>
            <div>
              <div className="sa-session-title">{ticket.session.period}{ticket.session.title ? ` · ${ticket.session.title}` : ""}</div>
              <div className="sa-meta">Code accepted. Take a clear photo of your face to finish.</div>
            </div>
            <Badge tone={left < 30 ? "warning" : undefined}><Clock size={12} /> {clock(left)} left</Badge>
          </div>
          <FaceCapture onCapture={submitPhoto} busy={busy} submitLabel="Check me in" />
          <p className="sa-meta" style={{ marginTop: 10 }}>Your class teacher sees this photo with the register. It is deleted after 7 days; your attendance record stays.</p>
        </>
      );
    }
    if (step === "done" && result) {
      const c = result.checkin || {};
      const st = STATUS[c.status] || STATUS.present;
      return (
        <div className="sa-center" aria-live="polite">
          <span className="sa-ring" data-tone={c.status === "late" ? "warning" : "success"}><CheckCircle2 size={30} /></span>
          <h3>{result.already ? "You are already checked in" : `You are marked ${st.label.toLowerCase()}`}</h3>
          <p>{result.session ? `${result.session.period}${result.session.title ? ` · ${result.session.title}` : ""} · ` : ""}{timeOf(c.checked_at)}{c.status === "late" ? ". You arrived after the grace time." : "."}</p>
          {c.flag && <p className="sa-meta">Your teacher will review this check-in: {c.flag.toLowerCase()}.</p>}
          <div className="sa-actions"><Button onClick={reset}>Done</Button></div>
        </div>
      );
    }
    if (step === "error" && problem) {
      const outside = problem.code === "OUTSIDE_SCHOOL";
      return (
        <div className="sa-center" role="alert">
          <span className="sa-ring" data-tone={outside || problem.code === "WRONG_CLASS" ? "danger" : "warning"}>{outside ? <MapPin size={28} /> : <AlertTriangle size={28} />}</span>
          <h3>{outside ? "You are not on school grounds" : problem.code === "SESSION_CLOSED" ? "This register is closed" : problem.code === "WRONG_CLASS" ? "This code is for another class" : problem.code === "PASSCODE_LOCKED" ? "Too many wrong passcodes" : "Check-in did not go through"}</h3>
          <p>{problem.message}</p>
          <div className="sa-actions">
            {problem.retry === "scan" && <Button variant="primary" Icon={ScanLine} onClick={() => setStep("scan")}>Scan again</Button>}
            {problem.retry === "location" && <Button variant="primary" Icon={RefreshCw} onClick={retryLocation}>Try again</Button>}
            {problem.retry === "passcode" && <Button variant="primary" Icon={KeyRound} onClick={() => { setPinError(""); setStep("passcode"); }}>Try again</Button>}
            {problem.retry === "photo" && ticket && Date.now() < ticket.expiresAt && <Button variant="primary" Icon={Camera} onClick={() => setStep("face")}>Retake photo</Button>}
            <Button onClick={reset}>Close</Button>
          </div>
        </div>
      );
    }
    return (
      <div className="sa-center">
        <span className="sa-ring" data-tone="info"><ScanLine size={28} /></span>
        <h3>{openNow.length ? `${openNow[0].period} register is open` : "Ready when your teacher shows the code"}</h3>
        <p>Scan the code on the classroom screen, then take a quick photo of your face. You can also point your phone's camera app at the code and tap the link.</p>
        <ul className="sa-facts">
          <li><QrCode size={15} /> The code changes every few seconds, so scan it in class.</li>
          <li><KeyRound size={15} /> If asked, type the 4-digit passcode shown under the code.</li>
          {data?.locationRequired && <li><MapPin size={15} /> If asked, allow location. It confirms you are on school grounds.</li>}
          <li><ShieldCheck size={15} /> Only your teachers see your photo. It is deleted after 7 days.</li>
        </ul>
        <div className="sa-actions"><Button variant="primary" Icon={ScanLine} onClick={() => setStep("scan")}>Scan class code</Button></div>
      </div>
    );
  };

  return (
    <Screen>
      <style>{CSS}</style>
      <PageHeader
        title="Check in"
        Icon={CalendarCheck}
        desc={data ? `${data.student.name} · ${data.student.admissionNo} · ${data.student.studentClass || "No class"}` : "Mark your attendance with the class code and a face photo."}
        actions={<Button Icon={RefreshCw} onClick={load}>Refresh</Button>}
      />
      {loadError && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span style={{ flex: 1 }}>{loadError}</span><Button size="sm" onClick={load}>Retry</Button></div>}
      <div className="sa-grid">
        <Panel title="Mark attendance" Icon={ScanLine}>
          {step !== "idle" && (
            <div className="sa-steps" aria-label="Progress">
              {STEPS.map(([k, label, I], i) => (
                <span key={k} className={`sa-step${i === stepIndex ? " is-on" : i < stepIndex || (step === "done" && i <= 3) ? " is-done" : ""}`}><I size={13} /> {label}</span>
              ))}
            </div>
          )}
          {flow()}
        </Panel>
        <div className="sa-stack">
          <Panel title="Today" Icon={Clock} desc={data ? fmtDate(data.today, { weekday: "long", day: "numeric", month: "long" }) : undefined}>
            {!data ? (
              <div style={{ display: "grid", gap: 12 }}><Skeleton h={40} /><Skeleton h={40} /></div>
            ) : !data.sessions.length ? (
              <EmptyState Icon={CalendarCheck} title="No registers yet today" hint="When a teacher opens a register for your class it shows here." />
            ) : (
              <div>
                {data.sessions.map((s) => {
                  const st = s.checkin ? STATUS[s.checkin.status] : s.state === "closed" ? STATUS.absent : null;
                  return (
                    <div className="sa-session" key={s.id}>
                      <span className="sa-icon"><CalendarCheck size={17} /></span>
                      <div className="sa-session-main">
                        <div className="sa-session-title">{s.period}{s.title ? ` · ${s.title}` : ""}</div>
                        <div className="sa-session-sub">
                          {s.checkin ? `Checked in ${timeOf(s.checkin.checked_at)} · ${METHOD[s.checkin.method] || s.checkin.method}` : `${timeOf(s.opens_at)} – ${timeOf(s.closes_at)}`}
                        </div>
                      </div>
                      {st ? <Badge tone={st.tone}>{st.label}</Badge> : <Badge tone={STATE[s.state]?.tone}>{STATE[s.state]?.label}</Badge>}
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </div>
      </div>

      <Panel title="Recent check-ins" Icon={History} style={{ marginTop: 20 }} bodyStyle={{ padding: 0 }}>
        {!history ? (
          <div style={{ padding: 20, display: "grid", gap: 10 }}><Skeleton h={16} /><Skeleton h={16} /><Skeleton h={16} /></div>
        ) : !history.length ? (
          <div style={{ padding: 20 }}><EmptyState Icon={History} title="No check-ins yet" hint="Your check-ins appear here." /></div>
        ) : (
          <div className="dc-table-wrap">
            <table className="dc-table" aria-label="My check-ins">
              <thead><tr><th>Date</th><th>Session</th><th>Time</th><th>How</th><th>Status</th></tr></thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td>{fmtDate(h.session.session_date)}</td>
                    <td>{h.session.period}{h.session.title ? ` · ${h.session.title}` : ""}</td>
                    <td>{timeOf(h.checked_at)}</td>
                    <td>{METHOD[h.method] || h.method}</td>
                    <td><Badge tone={STATUS[h.status]?.tone}>{STATUS[h.status]?.label || h.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </Screen>
  );
}

