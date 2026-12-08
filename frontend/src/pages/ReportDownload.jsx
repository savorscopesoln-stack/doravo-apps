import React, { useEffect, useState } from "react";
import API from "../api";
import StudentDownloadHub from "../components/StudentDownloadHub";
import PassportPhotoStep from "../components/PassportPhotoStep";
import TeacherReportsHub from "../components/TeacherReportsHub";
import DownloadBranding from "../components/DownloadBranding";
import { ArrowRight, CheckCircle2, AlertTriangle, Info, LogOut, Lock, UserRound, Camera, FileDown, CalendarClock } from "lucide-react";
import { Screen, Button } from "../components/dashboard/DashboardKit";

/* =========================================================================
   REPORT DOWNLOAD  —  /report-download   (public, no portal login)

   Behaves like /take-assessment: nobody signs in to the portal and there is
   no password. The student types their username, and the server (POST
   /report-access/verify) answers with one of two things:

     1. "profile_required"  – their profile was never filled in. They fill it
                              in right here (POST /report-access/profile) and
                              the download stays locked until it is saved.
     2. "photo_required"    – no passport photo on file yet. They upload one or
                              take one with the camera right here (POST
                              /report-access/photo) and the download unlocks.
     3. "ready"             – a 2-hour REPORT-ONLY session. It lives in this
                              tab's sessionStorage (never localStorage), so it
                              cannot sign anyone in to, or out of, the normal
                              portal on a shared computer. api.js and
                              StudentReport.jsx use it only on this path.

   While downloads are CLOSED / NOT OPEN YET the student can still do step 1: a
   student whose profile is empty fills it in here (the server answers
   "profile_saved" and no download session is created). Everything else waits
   until the school opens downloads.

   The top of every step shows the school logo, the government logo and the
   admin's typed message (GET /report-access/info, see DownloadBranding.jsx).

   Then the normal report form (with its own Download PDF button) is shown.
   Nothing is remembered: reloading the page asks for the details again, which
   is what you want on a shared lab computer.
========================================================================= */

const SESSION_KEYS = ["report_link_token", "report_link_user", "report_link_downloads"];
const clearSession = () => SESSION_KEYS.forEach((k) => sessionStorage.removeItem(k));

export default function ReportDownload() {
  const [step, setStep] = useState("verify"); // verify | profile | saved | photo | ready | teacher
  const [username, setUsername] = useState("");
  const [profileToken, setProfileToken] = useState("");
  const [who, setWho] = useState({ name: "", username: "" });
  const [classes, setClasses] = useState([]);
  const [form, setForm] = useState({ studentClass: "", gender: "", email: "", phone: "", assessmentNumber: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [downloads, setDownloads] = useState({ mode: "report" }); // what the school offers (report form / transcript / both)
  const [errorTone, setErrorTone] = useState("error"); // "error" (red) | "info" (amber: downloads are closed)
  const [info, setInfo] = useState(null);              // logos, the admin's message, open / closed (GET /report-access/info)
  const [downloadsOpen, setDownloadsOpen] = useState(true);
  const [closedMessage, setClosedMessage] = useState("");
  // Downloads are closed (or not open yet): the page widens and asks students to update their details instead.
  const closedMode = !!info && info.state !== "open";

  // The page header (logos + admin message + open/closed). A failure just means a plain page.
  const loadInfo = () => API.get("/report-access/info").then((r) => setInfo(r.data)).catch(() => {});

  // A fresh visit always starts logged out of this page (shared lab computers).
  useEffect(() => { clearSession(); loadInfo(); return clearSession; }, []);

  // Re-check open / closed every 20s on the first step so the page switches by itself.
  useEffect(() => {
    if (step !== "verify") return undefined;
    const t = setInterval(loadInfo, 20000);
    return () => clearInterval(t);
  }, [step]);

  const showError = (err, fallback) => {
    const d = err?.response?.data;
    setErrorTone(/^DOWNLOADS_/.test(d?.code || "") ? "info" : "error"); // "not open yet / closed" is not the student's mistake
    setError(d?.message || fallback);
  };

  // A teacher's username: a teacher-only session that opens just the three teacher reports (never student data).
  const openTeacher = (data) => {
    sessionStorage.setItem("report_link_token", data.token);
    sessionStorage.setItem("report_link_user", JSON.stringify(data.user || {}));
    sessionStorage.removeItem("report_link_downloads");
    setStep("teacher");
  };

  const openReport = (data) => {
    sessionStorage.setItem("report_link_token", data.token);
    sessionStorage.setItem("report_link_user", JSON.stringify(data.user));
    sessionStorage.setItem("report_link_downloads", JSON.stringify(data.downloads || {}));
    setProfileToken("");
    setDownloads(data.downloads || { mode: "report" });
    setStep("ready");
  };

  // One place decides what the server's answer means: ask for the photo, or open the report.
  const handleResult = (data) => {
    if (data.status === "profile_saved") {
      // Details saved while downloads are closed: nothing to unlock yet.
      setProfileToken("");
      setClosedMessage(data.message || "");
      setWho(data.student || { name: "", username: username.trim() });
      setStep("saved");
    } else if (data.status === "photo_required") {
      setProfileToken(data.token);
      setWho(data.student || { name: "", username: username.trim() });
      setStep("photo");
    } else {
      openReport(data);
    }
  };

  const verify = async (e) => {
    e.preventDefault();
    setError(""); setErrorTone("error");
    if (!username.trim()) { setError("Enter your username."); return; }
    try {
      setBusy(true);
      clearSession(); // api.js would otherwise attach an old report session to this request
      const { data } = await API.post("/report-access/verify", { username: username.trim() });
      if (data.status === "teacher_ready") {
        openTeacher(data);
      } else if (data.status === "profile_required") {
        setDownloadsOpen(data.downloadsOpen !== false);
        setClosedMessage(data.downloadsMessage || "");
        setProfileToken(data.token);
        setWho(data.student || { name: "", username: username.trim() });
        setClasses(data.classes || []);
        setForm((f) => ({ ...f, ...(data.profile || {}) }));
        setStep("profile");
      } else {
        handleResult(data);
      }
    } catch (err) {
      const d = err?.response?.data;
      if (d?.profileSaved) {
        // Details already up to date while downloads are closed: show the confirmation screen.
        setError(""); setProfileToken(""); setClosedMessage(d.message || "");
        setWho(d.student || { name: "", username: username.trim() });
        setStep("saved");
      } else {
        showError(err, "Could not verify you. Check your connection and try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setError(""); setErrorTone("error");
    const { studentClass, gender, email, phone, assessmentNumber } = form;
    if (!studentClass.trim() || !gender.trim() || !email.trim() || !phone.trim() || !assessmentNumber.trim()) {
      setError("Class, gender, email, phone and assessment number are required.");
      return;
    }
    try {
      setBusy(true);
      clearSession();
      const { data } = await API.post("/report-access/profile", form, { headers: { Authorization: `Bearer ${profileToken}` } });
      handleResult(data);
    } catch (err) {
      const expired = err?.response?.data?.expired;
      if (expired) { setStep("verify"); setProfileToken(""); }
      showError(err, "Could not save your details. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const finish = () => {
    clearSession();
    setUsername(""); setError(""); setErrorTone("error");
    setDownloadsOpen(true); setClosedMessage("");
    loadInfo(); // the school may have opened (or closed) downloads in the meantime
    setStep("verify");
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // Logos + the admin's message above whatever step is showing (a function call, not a component, so inputs keep focus).
  const shell = (children, { profileHint = false, aside = true } = {}) => (
    <Screen className="rd-page">
      <style>{RD_CSS}</style>
      <div style={{ display: "grid", gap: 16 }}>
        <DownloadBranding info={info} profileHint={profileHint} showStatus={false} />
        {closedMode && (
          <div className="rd-closed" role="status">
            <CalendarClock size={20} />
            <div>
              <div style={{ fontWeight: 600, fontSize: 15.5 }}>Downloads are closed</div>
              <div style={{ fontSize: 13.5, marginTop: 2 }}>You can still update your details so you're ready when they open.</div>
            </div>
          </div>
        )}
        <div className={aside ? "rd-layout" : undefined}>
          {children}
          {aside && (
            <aside className="dc-panel rd-steps" aria-label="How it works">
              <h2 className="dc-panel-title" style={{ marginBottom: 12 }}>How it works</h2>
              <ol>
                {[
                  [UserRound, "Enter your username", "No portal password needed."],
                  [Info, "Complete your profile", "Only if it was never filled in."],
                  [Camera, "Add a passport photo", "Upload one or use the camera."],
                  [FileDown, "Download", "Report form, transcript, or both."],
                ].map(([I, t, d], i) => (
                  <li key={t}>
                    <span className="rd-step-num">{i + 1}</span>
                    <div><div style={{ fontWeight: 500 }}>{t}</div><div className="dc-muted" style={{ fontSize: 12.5 }}>{d}</div></div>
                  </li>
                ))}
              </ol>
              <div className="dc-muted" style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12.5, marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--border)" }}>
                <Lock size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>Nothing is remembered. Reloading the page signs you out, which keeps shared lab computers safe.</span>
              </div>
            </aside>
          )}
        </div>
      </div>
    </Screen>
  );

  // Slim "signed in" bar for the report / teacher session (in the page flow, not fixed).
  const sessionBar = (name, fallback) => (
    <div className="rd-session rd-no-print">
      <span className="dc-muted">Signed in as <b style={{ color: "var(--text)", fontWeight: 600 }}>{name || fallback}</b></span>
      <Button size="sm" Icon={LogOut} onClick={finish}>Finish and sign out</Button>
    </div>
  );

  const ErrorBox = () => error ? (
    <div className="dc-inline" data-tone={errorTone === "info" ? "warning" : "danger"} role="alert" style={{ marginBottom: 18 }}>
      <AlertTriangle size={16} color={errorTone === "info" ? "var(--warning)" : "var(--destructive)"} style={{ flexShrink: 0 }} />
      <span>{error}</span>
    </div>
  ) : null;

  if (step === "teacher") {
    let tname = "";
    try { tname = JSON.parse(sessionStorage.getItem("report_link_user") || "{}").name || ""; } catch { /* ignore */ }
    return (
      <Screen style={{ paddingTop: 0 }}>
        <style>{RD_CSS}</style>
        {sessionBar(tname, "teacher")}
        <TeacherReportsHub onExpired={() => { finish(); setError("Your session timed out. Enter your username again."); }} />
      </Screen>
    );
  }

  if (step === "ready") {
    let name = "";
    try { name = JSON.parse(sessionStorage.getItem("report_link_user") || "{}").name || ""; } catch { /* ignore */ }
    return (
      <Screen style={{ paddingTop: 0 }}>
        <style>{RD_CSS}</style>
        {sessionBar(name, "student")}
        {info?.notice && (
          <div className="rd-no-print" style={{ marginBottom: 16 }}>
            <DownloadBranding info={info} showLogos={false} showStatus={false} />
          </div>
        )}
        <StudentDownloadHub downloads={downloads} />
      </Screen>
    );
  }

  if (step === "photo") {
    return shell(
        <PassportPhotoStep
          name={who.name || who.username}
          token={profileToken}
          onDone={openReport}
          onExpired={() => { setStep("verify"); setProfileToken(""); setError("That step timed out. Enter your username again."); }}
          onCancel={finish}
        />,
        { aside: false }
    );
  }

  if (step === "saved") {
    return shell(
      <section className="dc-panel rd-card rd-saved" role="status" aria-live="polite">
        <div className="dc-center-icon" data-tone="success" style={{ width: 56, height: 56 }}><CheckCircle2 size={28} /></div>
        <h1 className="rd-h1" style={{ marginTop: 18 }}>Your details are up to date</h1>
        <p className="rd-sub" style={{ marginBottom: 22 }}>
          {/* the server says when downloads open (or that they have closed: contact the office) */}
          {closedMessage.replace(/\s*Your profile details are already saved\.?\s*$/, "") || "Come back when the school releases results."} You can close this page now.
        </p>
        <Button variant="primary" onClick={finish}>Back</Button>
      </section>,
      { aside: false }
    );
  }

  return shell(
    <>
      {step === "verify" ? (
        <form className="dc-panel rd-card" onSubmit={verify} autoComplete="off">
          {closedMode ? (
            <>
              <h1 className="rd-h1">Update your details</h1>
              <p className="rd-sub">Enter your assessment number (for example TA 70474…) and select Continue.</p>
            </>
          ) : (
            <>
              <h1 className="rd-h1">Download your results</h1>
              <p className="rd-sub">Enter your username to continue. Students can download their report form or transcript; teachers can download examination reports.</p>
            </>
          )}
          <ErrorBox />
          <label className="dc-field-label" htmlFor="rd-username" style={{ display: "block", marginBottom: 8 }}>{closedMode ? "Assessment number" : "Username"}</label>
          <div className="rd-input-group">
            <input id="rd-username" className="dc-input" value={username} onChange={(e) => setUsername(e.target.value)}
              placeholder={closedMode ? "TA 70474…" : "Your username"}
              autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus />
            <button type="submit" className="dc-btn dc-btn-primary" disabled={busy}>
              {busy ? <><span className="dc-spin" style={{ display: "inline-flex" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M21 12a9 9 0 1 1-6.2-8.55" /></svg></span>Checking</> : <>Continue <ArrowRight size={16} /></>}
            </button>
          </div>
          <div className="dc-muted" style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 14, fontSize: 12.5 }}>
            <Lock size={13} /> No portal password required
          </div>
        </form>
      ) : (
        <form className="dc-panel rd-card" onSubmit={saveProfile}>
          <h1 className="rd-h1">Update your details</h1>
          <p className="rd-sub">
            {downloadsOpen
              ? <>Hi {who.name || who.username}. Your profile hasn't been filled in yet. Save your details and your report form unlocks straight away.</>
              : <>Hi {who.name || who.username}. Your profile hasn't been filled in yet. Downloads aren't open right now, but you can save your details so you're ready when they open.</>}
          </p>
          <div className="dc-inline" data-tone="info" style={{ marginBottom: 18, fontSize: 13 }}>
            <Info size={15} color="var(--info)" style={{ flexShrink: 0 }} />
            <span>Your name and admission number are set by the school and can't be changed here.</span>
          </div>
          <ErrorBox />

          <div className="dc-form-2" style={{ marginBottom: 20 }}>
            <label className="dc-field">
              <span className="dc-field-label">Class</span>
              {classes.length > 0 ? (
                <select id="rd-class" className="dc-select" value={form.studentClass} onChange={set("studentClass")}>
                  <option value="">Select class</option>
                  {classes.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              ) : (
                <input id="rd-class" className="dc-input" value={form.studentClass} onChange={set("studentClass")} />
              )}
            </label>
            <label className="dc-field">
              <span className="dc-field-label">Gender</span>
              <select id="rd-gender" className="dc-select" value={form.gender} onChange={set("gender")}>
                <option value="">Select gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </label>
            <label className="dc-field">
              <span className="dc-field-label">Email</span>
              <input id="rd-email" type="email" className="dc-input" placeholder="you@example.com" value={form.email} onChange={set("email")} autoComplete="email" />
            </label>
            <label className="dc-field">
              <span className="dc-field-label">Phone number</span>
              <input id="rd-phone" type="tel" className="dc-input" placeholder="07XXXXXXXX" value={form.phone} onChange={set("phone")} autoComplete="tel" />
            </label>
            <label className="dc-field">
              <span className="dc-field-label">Assessment number</span>
              <input id="rd-an" className="dc-input" value={form.assessmentNumber} onChange={set("assessmentNumber")} />
            </label>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <Button variant="ghost" onClick={finish}>Not you? Start over</Button>
            <Button type="submit" variant="primary" loading={busy} disabled={busy}>
              {busy ? "Saving…" : downloadsOpen ? "Save and unlock my report form" : "Save my details"}
            </Button>
          </div>
        </form>
      )}
    </>,
    { profileHint: step === "verify" }
  );
}

const RD_CSS = `
  .rd-layout { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); gap: 16px; align-items: start; }
  @media (max-width: 960px) { .rd-layout { grid-template-columns: minmax(0, 1fr); } }
  .rd-card { padding: clamp(22px, 3.5vw, 40px); }
  .rd-h1 { margin: 0 0 8px; font-size: clamp(22px, 2.6vw, 28px); line-height: 1.2; font-weight: 600; letter-spacing: -0.02em; color: var(--text); }
  .rd-sub { margin: 0 0 22px; font-size: 14.5px; line-height: 1.6; color: var(--text-secondary); }
  .rd-input-group { display: flex; gap: 8px; }
  .rd-input-group .dc-input { flex: 1; min-width: 0; height: 48px; font-size: 15.5px; }
  .rd-input-group .dc-btn { height: 48px; padding: 0 22px; font-size: 15px; flex-shrink: 0; }
  @media (max-width: 600px) { .rd-input-group { flex-direction: column; } .rd-input-group .dc-btn { justify-content: center; } }
  .rd-closed { display: flex; align-items: center; gap: 12px; padding: 14px 18px; border-radius: var(--radius); background: var(--warning-tint); color: var(--warning); border: 1px solid color-mix(in srgb, var(--warning) 30%, transparent); }
  .rd-closed > div { color: var(--text); }
  .rd-steps { padding: 20px; }
  .rd-steps ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
  .rd-steps li { display: flex; gap: 12px; align-items: flex-start; font-size: 13.5px; }
  .rd-step-num { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; background: var(--hover); color: var(--text-secondary); font-size: 12px; font-weight: 600; flex-shrink: 0; }
  .rd-saved { display: flex; flex-direction: column; align-items: center; text-align: center; padding: clamp(36px, 6vw, 72px) 24px; }
  .rd-session { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 0; margin-bottom: 16px; border-bottom: 1px solid var(--border); font-size: 13.5px; }
  @media print { .rd-no-print { display: none !important; } }
`;
