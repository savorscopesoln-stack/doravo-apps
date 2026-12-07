import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import API, { resolveFileUrl } from "../../api";
import { startOfflinePaper, offlineSebFileUrl, IN_SEB } from "../../utils/offlineLaunch";
import {
  MonitorCheck, Clock, Inbox, AlertTriangle, FileText, PlayCircle, Timer, BookOpen, Eye,
  RefreshCw, CalendarDays, ListChecks, User, Building2, LogOut, ArrowRight, GraduationCap, WifiOff, Download,
} from "lucide-react";
import { Screen, PageHeader, Panel, Badge, Button, EmptyState } from "../../components/dashboard/DashboardKit";

const LOGO_URL = import.meta.env.VITE_DORAVO_LOGO_URL || "/doravo-core-logo.png";

const TP_CSS = `
.tp-brand { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
.tp-brand img { display: block; height: 32px; max-width: 160px; object-fit: contain; object-position: left center; }
.tp-brand-fallback { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; color: var(--text); }
.tp-brand-fallback span { width: 28px; height: 28px; border-radius: 8px; background: var(--primary-solid, #8B1E2D); color: #fff; display: grid; place-items: center; font-size: 14px; }
.tp-id-form { display: grid; grid-template-columns: minmax(0, 360px) max-content; justify-content: start; gap: 12px; align-items: end; }
.tp-id-error { font-size: 12.5px; color: var(--destructive); margin-top: 8px; }
.tp-who { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; padding: 14px 18px; background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); margin-bottom: 20px; }
.tp-who-avatar { width: 40px; height: 40px; border-radius: 50%; background: var(--primary-tint); color: var(--primary); display: grid; place-items: center; flex: none; }
.tp-who-name { font-size: 15px; font-weight: 600; color: var(--text); }
.tp-who-meta { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 3px; font-size: 12.5px; color: var(--text-secondary); }
.tp-who-meta span { display: inline-flex; align-items: center; gap: 5px; }
.tp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 16px; }
.tp-card { display: flex; flex-direction: column; gap: 12px; padding: 18px 20px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--card); min-width: 0; transition: border-color .15s ease; }
.tp-card[data-selected="true"] { border-color: var(--primary); }
.tp-card-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
.tp-card-title { margin: 0; font-size: 15.5px; font-weight: 600; color: var(--text); line-height: 1.35; }
.tp-meta { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12.5px; color: var(--text-secondary); }
.tp-meta span { display: inline-flex; align-items: center; gap: 5px; }
.tp-time { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--hover); }
.tp-time[data-urgent="true"] { background: var(--warning-tint); border-color: color-mix(in srgb, var(--warning) 35%, transparent); }
.tp-time-icon { width: 34px; height: 34px; border-radius: 8px; background: var(--card); border: 1px solid var(--border); display: grid; place-items: center; color: var(--text-secondary); flex: none; }
.tp-time[data-urgent="true"] .tp-time-icon { color: var(--warning); }
.tp-time-label { font-size: 12px; color: var(--text-muted); }
.tp-time-value { font-size: 18px; font-weight: 600; color: var(--text); font-variant-numeric: tabular-nums; margin-top: 1px; }
.tp-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: auto; }
.tp-live { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text-muted); }
.tp-live-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--success); }
.tp-cover { height: min(75vh, 900px); min-height: 360px; border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; background: #fff; }
.tp-cover iframe { display: block; width: 100%; height: 100%; border: 0; }
@media (max-width: 640px) { .tp-id-form { grid-template-columns: 1fr; } .tp-cover { height: 62vh; min-height: 320px; } }
`;

// The student's identity (assessment number, name, school) is remembered for
// this browser tab only, so the exam sign-in page can pre-fill the username.
// Key is shared with TakeEAssessment.jsx.
const IDENTITY_KEY = "doravo_exam_identity";
const readIdentity = () => {
  try {
    const raw = sessionStorage.getItem(IDENTITY_KEY);
    const v = raw ? JSON.parse(raw) : null;
    return v && v.username ? v : null;
  } catch { return null; }
};
const saveIdentity = (v) => { try { sessionStorage.setItem(IDENTITY_KEY, JSON.stringify(v)); } catch { /* ignore */ } };
const clearIdentity = () => { try { sessionStorage.removeItem(IDENTITY_KEY); } catch { /* ignore */ } };

const END_KEYS = ["end_time", "ends_at", "scheduled_end", "end_at", "available_until", "closes_at"];

const pickTime = (row, keys) => {
  for (const key of keys) {
    if (row?.[key]) {
      const timestamp = new Date(row[key]).getTime();
      if (!Number.isNaN(timestamp)) return timestamp;
    }
  }
  return null;
};

const pad2 = (number) => String(number).padStart(2, "0");

const fmtCountdown = (milliseconds) => {
  if (milliseconds <= 0) return "0s";
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return `${days}d ${pad2(hours)}h ${pad2(minutes)}m`;
  if (hours > 0) return `${hours}h ${pad2(minutes)}m ${pad2(seconds)}s`;
  return `${minutes}m ${pad2(seconds)}s`;
};

function DoravoLogo() {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <div className="tp-brand-fallback" aria-label="Doravo Core"><span>D</span>Doravo Core</div>;
  }
  return <img src={LOGO_URL} alt="Doravo Core" onError={() => setFailed(true)} />;
}

export default function TakeAssessmentPicker() {
  const navigate = useNavigate();

  const [data, setData] = useState({ active: [], fetchedAt: Date.now() });

  // identity: null until the student has entered their assessment number
  const [identity, setIdentity] = useState(readIdentity);
  const [accountActive, setAccountActive] = useState(true);
  const [inactiveMsg, setInactiveMsg] = useState("");
  const [numberInput, setNumberInput] = useState("");
  const [identifying, setIdentifying] = useState(false);
  const [identifyError, setIdentifyError] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [now, setNow] = useState(Date.now());
  // Offline papers: one press starts SEB, which downloads the paper by itself.
  // The exam password is typed later, on the offline page, once the internet is off.
  const [offlineRun, setOfflineRun] = useState({}); // id -> { busy, err, code }
  const goOffline = async (assessment) => {
    const id = assessment.id;
    if (offlineRun[id]?.busy) return;
    setOfflineRun((m) => ({ ...m, [id]: { busy: true } }));
    try {
      const r = await startOfflinePaper({ assessmentId: id, username: identity.username });
      if (r.online) { navigate(`/take-assessment/${id}`); return; } // no longer offline
      setOfflineRun((m) => ({ ...m, [id]: { code: r.code } }));
    } catch (err) {
      setOfflineRun((m) => ({ ...m, [id]: { err: err.message } }));
    }
  };

  // Looks the student up and loads the exams they may sit.
  // `initial` = the explicit form submit (errors show on the form);
  // otherwise it is a quiet background refresh.
  const identify = async (username, { initial = false } = {}) => {
    try {
      if (initial) { setIdentifying(true); setIdentifyError(""); } else setLoading(true);
      setError("");

      const response = await API.post("/e-assessments/public/identify", { username });
      const payload = response.data || {};
      const who = payload.student || { username };

      saveIdentity(who);
      setIdentity(who);
      setAccountActive(payload.active !== false);
      setInactiveMsg(payload.message || "");
      setData({
        active: Array.isArray(payload.assessments) ? payload.assessments : [],
        fetchedAt: Date.now(),
      });
    } catch (err) {
      const msg = err?.response?.data?.message || "That could not be checked right now. Try again.";
      if (initial) setIdentifyError(msg);
      else if (err?.response?.status === 404) { clearIdentity(); setIdentity(null); setIdentifyError(msg); }
      else setError(msg);
    } finally {
      setIdentifying(false);
      setLoading(false);
    }
  };

  const handleIdentify = (e) => {
    e.preventDefault();
    const v = numberInput.trim();
    if (!v) { setIdentifyError("Enter your assessment number."); return; }
    identify(v, { initial: true });
  };

  const notYou = () => {
    clearIdentity();
    setIdentity(null);
    setNumberInput("");
    setData({ active: [], fetchedAt: Date.now() });
    setIdentifyError("");
  };

  const fetchAssessments = () => identity && identify(identity.username);

  // Remembered identity (same tab): load their exams straight away, then keep fresh.
  useEffect(() => {
    if (!identity?.username) return undefined;
    identify(identity.username);
    // 45-75s so 400 students do not all refresh on the same second
    const poll = setInterval(() => identify(identity.username), 45000 + Math.floor(Math.random() * 30000));
    return () => clearInterval(poll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity?.username]);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const active = useMemo(() => {
    const relativeEnd = (seconds) =>
      seconds === null || seconds === undefined ? null : data.fetchedAt + Number(seconds) * 1000;
    return data.active
      .map((row) => ({ ...row, _end: relativeEnd(row.seconds_until_end) ?? pickTime(row, END_KEYS) }))
      .filter((row) => row._end === null || row._end > now);
  }, [data, now]);

  const selected =
    active.find((a) => String(a.id) === String(selectedId)) ||
    active.find((a) => a.cover_page_url) ||
    active[0] ||
    null;

  return (
    <Screen>
      <style>{TP_CSS}</style>
      <div className="tp-brand"><DoravoLogo /></div>
      <PageHeader
        title="Take an assessment"
        desc="Enter your assessment number to see the papers open for you. Read the instructions on each paper before you start."
        Icon={MonitorCheck}
      />

      {!identity ? (
        <Panel title="Your assessment number" Icon={User} desc="We use it to find your school and the assessments open for you.">
          <form onSubmit={handleIdentify} noValidate>
            <div className="tp-id-form">
              <div className="dc-field">
                <label className="dc-field-label" htmlFor="tp-number">Assessment number</label>
                <input
                  id="tp-number"
                  className="dc-input"
                  value={numberInput}
                  onChange={(e) => { setNumberInput(e.target.value); setIdentifyError(""); }}
                  placeholder="For example, 1234"
                  autoComplete="username"
                  autoCapitalize="off"
                  autoFocus
                  aria-invalid={!!identifyError}
                  aria-describedby={identifyError ? "tp-number-error" : undefined}
                />
              </div>
              <Button type="submit" variant="primary" Icon={ArrowRight} loading={identifying} disabled={identifying || !numberInput.trim()}>
                {identifying ? "Checking…" : "Continue"}
              </Button>
            </div>
            {identifyError && <div className="tp-id-error" id="tp-number-error" role="alert">{identifyError}</div>}
          </form>
        </Panel>
      ) : (
        <>
          <div className="tp-who">
            <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
              <div className="tp-who-avatar"><User size={18} /></div>
              <div style={{ minWidth: 0 }}>
                <div className="tp-who-name">{identity.name || identity.username}</div>
                <div className="tp-who-meta">
                  <span><ListChecks size={13} />No. {identity.username}</span>
                  {identity.school && <span><Building2 size={13} />{identity.school}</span>}
                  {identity.class && <span><GraduationCap size={13} />{identity.class}</span>}
                </div>
              </div>
            </div>
            <Button Icon={LogOut} onClick={notYou}>Not you?</Button>
          </div>

          {!accountActive && (
            <div className="dc-inline" data-tone="danger" role="alert" style={{ marginTop: 0, marginBottom: 20 }}>
              <AlertTriangle size={15} style={{ flexShrink: 0 }} />
              <span className="dc-inline-text">{inactiveMsg || "Your account is not active, so you cannot sit assessments. Contact the school office."}</span>
            </div>
          )}

          {error && !loading && (
            <div className="dc-inline" data-tone="danger" role="alert" style={{ marginTop: 0, marginBottom: 20 }}>
              <AlertTriangle size={15} style={{ flexShrink: 0 }} />
              <span className="dc-inline-text">{error}</span>
              <Button size="sm" Icon={RefreshCw} onClick={fetchAssessments}>Try again</Button>
            </div>
          )}

          {!accountActive ? null : (
            <div style={{ display: "grid", gap: 20 }}>
              <Panel
                title="Open assessments"
                Icon={MonitorCheck}
                desc="Choose a paper when you are ready to begin."
                actions={
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span className="tp-live"><span className="tp-live-dot" aria-hidden="true" />Updates automatically</span>
                    <Badge tone={active.length ? "success" : undefined}>{active.length} open</Badge>
                  </div>
                }
              >
                {loading && data.active.length === 0 ? (
                  <p className="dc-muted" role="status" aria-live="polite" style={{ margin: 0, fontSize: 13.5 }}>Checking for open assessments…</p>
                ) : active.length === 0 ? (
                  <EmptyState Icon={Inbox} title="No open assessments" hint="When your teacher opens an assessment for you, it appears here without refreshing." />
                ) : (
                  <div className="tp-grid">
                    {active.map((assessment) => {
                      const isSelected = selected && String(selected.id) === String(assessment.id);
                      const timeLeft = assessment._end ? assessment._end - now : null;
                      const urgent = timeLeft !== null && timeLeft < 10 * 60 * 1000;

                      return (
                        <article key={assessment.id} className="tp-card" data-selected={isSelected && assessment.cover_page_url ? "true" : undefined}>
                          <div className="tp-card-top">
                            {assessment.offline ? <Badge tone="info">Offline paper</Badge> : <Badge tone="success">Open now</Badge>}
                            {assessment.duration_minutes ? (
                              <span className="tp-meta"><span><Clock size={13} />{assessment.duration_minutes} minutes allowed</span></span>
                            ) : null}
                          </div>

                          <div>
                            <h3 className="tp-card-title">{assessment.title || "Assessment"}</h3>
                            <div className="tp-meta" style={{ marginTop: 6 }}>
                              {assessment.subject && <span><BookOpen size={13} />{assessment.subject}</span>}
                              {assessment.question_count != null && <span><ListChecks size={13} />{assessment.question_count} questions</span>}
                              {assessment.opens_at && <span><CalendarDays size={13} />Opens {new Date(assessment.opens_at).toLocaleString()}</span>}
                            </div>
                          </div>

                          <div className="tp-time" data-urgent={urgent ? "true" : undefined}>
                            <div className="tp-time-icon"><Timer size={17} /></div>
                            <div>
                              <div className="tp-time-label">{assessment._end ? "Time left to submit" : "Time allowed"}</div>
                              <div className="tp-time-value">
                                {assessment._end
                                  ? fmtCountdown(timeLeft)
                                  : assessment.duration_minutes ? `${assessment.duration_minutes} minutes` : "Not set"}
                              </div>
                              {urgent && <div className="tp-time-label" style={{ color: "var(--warning)" }}>Closing soon</div>}
                            </div>
                          </div>

                          {assessment.offline && (
                            <div className="dc-inline" data-tone="info" role="note" style={{ marginTop: 0 }}>
                              <WifiOff size={15} style={{ flexShrink: 0 }} aria-hidden="true" />
                              <span className="dc-inline-text">Sat offline. Press Go to offline exams: Safe Exam Browser opens and downloads the paper by itself. Turn off the internet, then enter the exam password your invigilator gives you.</span>
                            </div>
                          )}

                          {assessment.offline && offlineRun[assessment.id]?.err && (
                            <div className="tp-id-error" role="alert">{offlineRun[assessment.id].err}</div>
                          )}
                          {assessment.offline && offlineRun[assessment.id]?.code && !IN_SEB && (
                            <div className="dc-inline" data-tone="info" role="status" style={{ marginTop: 0 }}>
                              <span className="dc-inline-text">Starting Safe Exam Browser. If your browser asks, choose <b>Open Safe Exam Browser</b>. Nothing opened? <a href={offlineSebFileUrl(assessment.id, offlineRun[assessment.id].code)}>Download the offline exams file</a> and double-click it.</span>
                            </div>
                          )}

                          <div className="tp-actions">
                            {assessment.offline ? (
                              <Button variant="primary" Icon={Download} onClick={() => goOffline(assessment)}
                                loading={!!offlineRun[assessment.id]?.busy} disabled={!!offlineRun[assessment.id]?.busy}>
                                {offlineRun[assessment.id]?.busy ? "Starting…" : offlineRun[assessment.id]?.code ? "Go to offline exams again" : "Go to offline exams"}
                              </Button>
                            ) : (
                              <Button variant="primary" Icon={PlayCircle} onClick={() => navigate(`/take-assessment/${assessment.id}`)}>
                                Start assessment
                              </Button>
                            )}
                            {assessment.cover_page_url && (
                              <Button Icon={Eye} aria-pressed={!!isSelected} onClick={() => setSelectedId(assessment.id)}>
                                {isSelected ? "Cover shown" : "View cover"}
                              </Button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </Panel>

              {selected?.cover_page_url && (
                <Panel title="Cover page" Icon={FileText} desc={selected.title}>
                  <div className="tp-cover">
                    <iframe
                      key={selected.id}
                      src={`${resolveFileUrl(selected.cover_page_url)}#toolbar=0&navpanes=0&view=FitH`}
                      title={`${selected.title} cover page`}
                    />
                  </div>
                </Panel>
              )}
            </div>
          )}
        </>
      )}
    </Screen>
  );
}
