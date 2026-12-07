/* Check-in ▸ Card scanner — office / gate desk station for RFID student ID cards.
   Works with USB desk readers (they "type" the card number and press Enter), and with phones
   that support Web NFC (Chrome on Android). Optionally takes a webcam photo at each scan so the
   class report has a face for card check-ins too. */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CreditCard, Nfc, Camera, CameraOff, CheckCircle2, AlertTriangle, XCircle, UserPlus, CalendarCheck, Keyboard, RotateCcw, ExternalLink,
} from "lucide-react";
import API from "../../api";
import { Panel, Button, Badge, EmptyState, Skeleton, Switch } from "../../components/dashboard/DashboardKit";
import { ATT_BASE, STATUS, errMsg, errCode, todayISO, timeOf, classesLabel, normalizeUid, frameToJpeg, cameraError, attGet } from "../../utils/attendanceCheckin";

const CSS = `
.cs-grid { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(300px, 1fr); gap: 20px; align-items: start; }
@media (max-width: 1000px) { .cs-grid { grid-template-columns: minmax(0, 1fr); } }
.cs-stack { display: grid; gap: 20px; }
.cs-pad { position: relative; display: grid; place-items: center; text-align: center; gap: 10px; padding: 34px 20px; border: 1px dashed var(--border-strong); border-radius: 14px; background: var(--bg); cursor: text; }
.cs-pad[data-ready="true"] { border-style: solid; border-color: var(--primary); box-shadow: 0 0 0 3px var(--ring); }
.cs-pad-icon { width: 54px; height: 54px; border-radius: 14px; display: grid; place-items: center; background: var(--card); border: 1px solid var(--border); color: var(--primary); }
.cs-pad-title { font-size: 16px; font-weight: 600; color: var(--text); }
.cs-pad-hint { font-size: 13px; color: var(--text-muted); width: min(100%, 420px); }
.cs-pad input { position: absolute; left: 0; bottom: 0; width: 100%; height: 1px; opacity: 0; border: 0; padding: 0; }
.cs-manual { display: flex; gap: 8px; margin-top: 12px; }
.cs-manual .dc-input { flex: 1; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.cs-result { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 16px; align-items: center; padding: 18px; border-radius: 14px; border: 1px solid var(--border); background: var(--card); margin-top: 16px; }
.cs-result[data-tone="success"] { background: var(--success-tint); border-color: color-mix(in srgb, var(--success) 35%, transparent); }
.cs-result[data-tone="info"] { background: var(--info-tint); border-color: color-mix(in srgb, var(--info) 35%, transparent); }
.cs-result[data-tone="warning"] { background: var(--warning-tint); border-color: color-mix(in srgb, var(--warning) 35%, transparent); }
.cs-result[data-tone="danger"] { background: var(--destructive-tint); border-color: color-mix(in srgb, var(--destructive) 35%, transparent); }
.cs-result-icon { width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center; background: var(--card); border: 1px solid var(--border); }
.cs-result[data-tone="success"] .cs-result-icon { color: var(--success); }
.cs-result[data-tone="info"] .cs-result-icon { color: var(--info); }
.cs-result[data-tone="warning"] .cs-result-icon { color: var(--warning); }
.cs-result[data-tone="danger"] .cs-result-icon { color: var(--destructive); }
.cs-result-name { font-size: 20px; font-weight: 700; color: var(--text); letter-spacing: -0.01em; }
.cs-result-sub { font-size: 13.5px; color: var(--text-secondary); margin-top: 2px; }
.cs-result-actions { grid-column: 1 / -1; display: flex; gap: 8px; flex-wrap: wrap; }
.cs-cam[data-off="true"] { aspect-ratio: auto; height: 120px; background: var(--bg); border: 1px dashed var(--border-strong); color: var(--text-muted); }
.cs-cam { position: relative; width: 100%; aspect-ratio: 4 / 3; border-radius: 12px; overflow: hidden; background: #111; display: grid; place-items: center; color: #bbb; font-size: 13px; }
.cs-cam video { width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
.cs-row { display: flex; align-items: center; gap: 10px; justify-content: space-between; flex-wrap: wrap; }
.cs-sel { display: grid; gap: 8px; }
.cs-count { font-size: 30px; font-weight: 700; color: var(--text); font-variant-numeric: tabular-nums; letter-spacing: -0.02em; }
.cs-count small { font-size: 14px; font-weight: 500; color: var(--text-muted); letter-spacing: 0; }
.cs-sub { font-size: 12px; color: var(--text-muted); }
.cs-uid { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: var(--text-muted); }
`;

const COOLDOWN_MS = 2500;

function describe(r) {
  if (r.ok) {
    const st = STATUS[r.data.checkin.status] || STATUS.present;
    return r.data.already
      ? { tone: "info", Icon: CheckCircle2, title: r.data.student.name, sub: `${r.data.student.studentClass} · already checked in at ${timeOf(r.data.checkin.checked_at)}` }
      : { tone: st.tone === "warning" ? "warning" : "success", Icon: CheckCircle2, title: r.data.student.name, sub: `${r.data.student.studentClass} · ${st.label} · ${timeOf(r.data.checkin.checked_at)}` };
  }
  const student = r.extra && r.extra.student;
  if (r.code === "CARD_UNKNOWN") return { tone: "warning", Icon: AlertTriangle, title: "Card not assigned", sub: r.message };
  if (r.code === "WRONG_CLASS" || r.code === "CARD_INACTIVE") return { tone: "danger", Icon: XCircle, title: student ? student.name : "Not accepted", sub: r.message };
  return { tone: "danger", Icon: XCircle, title: "Not recorded", sub: r.message };
}

export default function AttCardScanner({ notify, go, params }) {
  const [sessions, setSessions] = useState(null);
  const [sessionId, setSessionId] = useState(Number(params.get("session")) || null);
  const [detail, setDetail] = useState(null);
  const [focused, setFocused] = useState(false);
  const [buffer, setBuffer] = useState("");
  const [manual, setManual] = useState("");
  const [last, setLast] = useState(null);
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [camError, setCamError] = useState("");
  const [nfcOn, setNfcOn] = useState(false);
  const [nfcError, setNfcError] = useState("");
  const inputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recentRef = useRef(new Map());
  const nfcAbort = useRef(null);
  const busyRef = useRef(false);
  const nfcSupported = typeof window !== "undefined" && "NDEFReader" in window;

  /* ---- registers open today ---- */
  const loadSessions = useCallback(async () => {
    try {
      const r = await attGet(`${ATT_BASE}/sessions`, { params: { date: todayISO() } });
      const list = (r.data.sessions || []).filter((s) => s.state !== "closed" || s.id === sessionId);
      setSessions(list);
      setSessionId((cur) => cur || (list.find((s) => s.state === "open") || {}).id || null);
    } catch (e) {
      setSessions([]);
      notify(errMsg(e, "Registers could not be loaded."), "error");
    }
  }, [notify, sessionId]);
  useEffect(() => { loadSessions(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const loadDetail = useCallback(async () => {
    if (!sessionId) { setDetail(null); return; }
    try {
      const r = await attGet(`${ATT_BASE}/sessions/${sessionId}`);
      setDetail(r.data);
    } catch { /* keep the last numbers */ }
  }, [sessionId]);
  useEffect(() => {
    loadDetail();
    const t = setInterval(loadDetail, 10000);
    return () => clearInterval(t);
  }, [loadDetail]);

  /* ---- camera (optional) ---- */
  const stopCam = useCallback(() => {
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);
  useEffect(() => {
    if (!camOn) { stopCam(); return undefined; }
    let live = true;
    setCamError("");
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } }, audio: false })
      .then((s) => {
        if (!live) { s.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = s;
        if (videoRef.current) { videoRef.current.srcObject = s; videoRef.current.play().catch(() => {}); }
      })
      .catch((e) => { if (live) { setCamError(cameraError(e)); setCamOn(false); } });
    return () => { live = false; stopCam(); };
  }, [camOn, stopCam]);
  useEffect(() => () => { stopCam(); if (nfcAbort.current) nfcAbort.current.abort(); }, [stopCam]);

  /* ---- the scan itself ---- */
  const submit = useCallback(async (raw) => {
    const uid = normalizeUid(raw);
    if (!uid) return;
    if (!sessionId) { setLast({ ok: false, message: "Choose an open register first.", uid }); return; }
    const seen = recentRef.current.get(uid);
    if (seen && Date.now() - seen < COOLDOWN_MS) return;
    recentRef.current.set(uid, Date.now());
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("session_id", String(sessionId));
      fd.append("uid", uid);
      if (camOn && videoRef.current && videoRef.current.readyState >= 2) {
        const blob = await frameToJpeg(videoRef.current, { mirror: true });
        if (blob) fd.append("photo", blob, "card.jpg");
      }
      const r = await API.post(`${ATT_BASE}/rfid/scan`, fd, { headers: { "Content-Type": "multipart/form-data" } }); // see StudentAttendance: api.js defaults to JSON
      const res = { ok: true, data: r.data, uid, at: Date.now() };
      setLast(res);
      setLog((l) => [res, ...l].slice(0, 60));
      loadDetail();
    } catch (e) {
      const data = e?.response?.data || {};
      const res = { ok: false, code: errCode(e), message: errMsg(e), extra: data, uid: data.uid || uid, at: Date.now() };
      setLast(res);
      setLog((l) => [res, ...l].slice(0, 60));
    } finally {
      busyRef.current = false;
      setBusy(false);
      if (inputRef.current) inputRef.current.focus();
    }
  }, [sessionId, camOn, loadDetail]);

  const onKey = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const v = buffer;
      setBuffer("");
      submit(v);
    }
  };

  /* ---- Web NFC ---- */
  const startNfc = async () => {
    setNfcError("");
    try {
      const ctrl = new AbortController();
      const reader = new window.NDEFReader();
      await reader.scan({ signal: ctrl.signal });
      nfcAbort.current = ctrl;
      reader.onreading = (ev) => submit(ev.serialNumber || "");
      reader.onreadingerror = () => setNfcError("That card could not be read. Hold it still against the back of the phone.");
      setNfcOn(true);
    } catch (e) {
      setNfcError(e && e.name === "NotAllowedError" ? "NFC permission was refused. Allow it in the browser and try again." : "NFC could not start on this device. Use a USB card reader instead.");
    }
  };
  const stopNfc = () => { if (nfcAbort.current) nfcAbort.current.abort(); nfcAbort.current = null; setNfcOn(false); };

  const session = sessions && sessions.find((s) => s.id === sessionId);
  const sum = detail && detail.summary;
  const open = session && session.state === "open";
  const shown = last && describe(last);

  return (
    <div>
      <style>{CSS}</style>
      <div className="cs-grid">
        <div className="cs-stack">
          <Panel title="Scan ID cards" Icon={CreditCard} desc="Tap each student's card on the reader. Results appear straight away.">
            {!sessions ? <Skeleton h={160} /> : !sessions.length ? (
              <EmptyState Icon={CalendarCheck} title="No register is open today" hint="Open a register first. Card scans are recorded against it.">
                <Button variant="primary" Icon={CalendarCheck} onClick={() => go("registers", { new: 1 })}>Open a register</Button>
              </EmptyState>
            ) : (
              <>
                <div
                  className="cs-pad"
                  data-ready={String(focused && !!open)}
                  onClick={() => inputRef.current && inputRef.current.focus()}
                  role="button"
                  tabIndex={-1}
                  aria-label="Card reader input"
                >
                  <span className="cs-pad-icon">{nfcOn ? <Nfc size={26} /> : <CreditCard size={26} />}</span>
                  <div className="cs-pad-title">{!open ? "This register is not open" : busy ? "Recording…" : focused || nfcOn ? "Ready. Tap a card" : "Click here, then tap a card"}</div>
                  <div className="cs-pad-hint">
                    {!open ? "Choose an open register on the right." : focused ? "USB readers type the card number and press Enter on their own. Keep this page in front." : "The reader needs this box selected to send card numbers."}
                  </div>
                  <input
                    ref={inputRef}
                    autoFocus
                    value={buffer}
                    disabled={!open}
                    aria-label="Card number from reader"
                    autoComplete="off"
                    onChange={(e) => setBuffer(e.target.value)}
                    onKeyDown={onKey}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                  />
                </div>
                <form className="cs-manual" onSubmit={(e) => { e.preventDefault(); submit(manual); setManual(""); }}>
                  <input className="dc-input" value={manual} disabled={!open} placeholder="Or type the card number" aria-label="Type card number" onChange={(e) => setManual(e.target.value)} />
                  <Button type="submit" Icon={Keyboard} disabled={!open || !manual.trim()}>Record</Button>
                </form>
                {shown && (
                  <div className="cs-result" data-tone={shown.tone} role="status" aria-live="assertive">
                    <span className="cs-result-icon"><shown.Icon size={24} /></span>
                    <div>
                      <div className="cs-result-name">{shown.title}</div>
                      <div className="cs-result-sub">{shown.sub}</div>
                      {last.uid && <div className="cs-uid" style={{ marginTop: 4 }}>Card {last.uid}</div>}
                    </div>
                    {!last.ok && last.code === "CARD_UNKNOWN" && (
                      <div className="cs-result-actions">
                        <Button size="sm" variant="primary" Icon={UserPlus} onClick={() => go("cards", { uid: last.uid })}>Assign this card to a student</Button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </Panel>

          <Panel title="Scans at this desk" Icon={RotateCcw} desc="Since this page was opened." bodyStyle={{ padding: log.length ? 0 : undefined }}>
            {!log.length ? <EmptyState Icon={CreditCard} title="No scans yet" hint="Each card tapped here is listed with the result." /> : (
              <div className="dc-table-wrap">
                <table className="dc-table" aria-label="Card scans at this desk">
                  <thead><tr><th>Time</th><th>Student</th><th>Result</th><th>Card</th></tr></thead>
                  <tbody>
                    {log.map((r, i) => {
                      const d = describe(r);
                      return (
                        <tr key={`${r.at}-${i}`}>
                          <td>{timeOf(new Date(r.at).toISOString())}</td>
                          <td>{r.ok || (r.extra && r.extra.student) ? <><b>{d.title}</b><div className="cs-sub">{(r.ok ? r.data.student : r.extra.student).studentClass}</div></> : <span className="dc-muted">—</span>}</td>
                          <td><Badge tone={d.tone}>{r.ok ? (r.data.already ? "Already in" : STATUS[r.data.checkin.status]?.label) : d.title === "Card not assigned" ? "Unknown card" : "Refused"}</Badge>{!r.ok && <div className="cs-sub" style={{ whiteSpace: "normal", marginTop: 2 }}>{r.message}</div>}</td>
                          <td className="cs-uid">{r.uid}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <div className="cs-stack">
          <Panel title="Register" Icon={CalendarCheck}>
            {!sessions ? <Skeleton h={80} /> : (
              <div className="cs-sel">
                <select className="dc-select" aria-label="Register" value={sessionId || ""} onChange={(e) => { setSessionId(Number(e.target.value) || null); setLast(null); }}>
                  {!sessionId && <option value="">Choose a register</option>}
                  {sessions.map((s) => <option key={s.id} value={s.id}>{s.period} · {classesLabel(s.classes)} · {timeOf(s.opens_at)}–{timeOf(s.closes_at)}{s.state !== "open" ? " (not open)" : ""}</option>)}
                </select>
                {session && sum && (
                  <div className="cs-row" style={{ marginTop: 6 }}>
                    <div className="cs-count">{sum.present + sum.late + sum.excused}<small> of {sum.expected} in</small></div>
                    <Button size="sm" Icon={ExternalLink} onClick={() => go("registers", { session: session.id })}>Open register</Button>
                  </div>
                )}
                <div><Button size="sm" variant="ghost" Icon={RotateCcw} onClick={loadSessions}>Refresh list</Button></div>
              </div>
            )}
          </Panel>

          <Panel title="Photo at each scan" Icon={Camera} desc="Optional. Uses this computer's camera so card check-ins also have a face in the report.">
            <div className="cs-row" style={{ marginBottom: 12 }}>
              <span style={{ fontSize: 13.5, color: "var(--text-secondary)" }}>{camOn ? "Camera on" : "Camera off"}</span>
              <Switch checked={camOn} onChange={setCamOn} label="Take a photo at each scan" />
            </div>
            <div className="cs-cam" data-off={String(!camOn)}>
              {camOn ? <video ref={videoRef} muted playsInline autoPlay aria-label="Camera preview" /> : <span style={{ display: "grid", placeItems: "center", gap: 8 }}><CameraOff size={22} /> Camera off</span>}
            </div>
            {camError && <div className="dc-field-hint" data-tone="danger" style={{ marginTop: 8 }}>{camError}</div>}
          </Panel>

          {nfcSupported && (
            <Panel title="Phone NFC" Icon={Nfc} desc="On Android phones with NFC, hold the card against the back of the phone.">
              {nfcOn
                ? <Button Icon={XCircle} onClick={stopNfc}>Stop NFC reading</Button>
                : <Button variant="primary" Icon={Nfc} onClick={startNfc}>Start NFC reading</Button>}
              {nfcError && <div className="dc-field-hint" data-tone="danger" style={{ marginTop: 8 }}>{nfcError}</div>}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
