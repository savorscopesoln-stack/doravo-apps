import React, { useMemo, useState } from "react";
import axios from "axios";
import { Store, LogOut, CheckCircle2, Radio, FileText } from "lucide-react";
import { BASE_URL } from "../../api";
import { AuthScreen, Button, PasswordField, Screen, PageHeader, ConfirmProvider, Tabs } from "../../components/dashboard/DashboardKit";
import LiveManager from "../../components/live/LiveManager";
import ContributorStudio from "../../components/market/ContributorStudio";
import { MarketStyles, Field } from "../../components/market/marketShared";
import { errText } from "../../components/market/marketUtil";

/* =========================================================================
   /contribute — "Become a Doravo contributor" (update 33), public, no school login.
   Independent teachers sign up with their TSC number and ID, Doravo verifies them, then they
   write papers, submit them for review and get paid monthly by M-Pesa.
   It has its OWN login (localStorage "mkt_token" + its own axios), kept apart from any school
   session on the same browser; the server signs it with a separate secret so it can never open
   a school API.
========================================================================= */
const KEY = "mkt_token";
const creatorRoomPath = (sessionId) => `/learn/room/${sessionId}?as=creator`;
const readToken = () => { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } };

export default function ContributorPortal() {
  const [token, setToken] = useState(readToken);
  const api = useMemo(() => {
    const a = axios.create({ baseURL: BASE_URL, timeout: 60000 });
    a.interceptors.request.use((cfg) => { const t = readToken(); if (t) cfg.headers.Authorization = `Bearer ${t}`; return cfg; });
    a.interceptors.response.use((r) => r, (e) => {
      if (e?.response?.status === 401 && readToken() && !String(e.config?.url || "").startsWith("/market/public")) { localStorage.removeItem(KEY); setToken(""); }
      return Promise.reject(e);
    });
    return a;
  }, []);
  const [part, setPart] = useState(() => (typeof window !== "undefined" && window.location.hash === "#live" ? "live" : "papers"));
  const pick = (k) => { setPart(k); try { window.history.replaceState(null, "", k === "live" ? "#live" : window.location.pathname); } catch { /* ignore */ } };
  const signIn = (t) => { localStorage.setItem(KEY, t); setToken(t); };
  const signOutC = () => { localStorage.removeItem(KEY); setToken(""); };

  if (!token) return <Gate api={api} onToken={signIn} />;
  return (
    <ConfirmProvider>
      <Screen>
        <PageHeader title="Doravo contributor studio" Icon={Store} desc="Write papers with marking schemes, sell live classes at your own price, and track your earnings."
          actions={<Button Icon={LogOut} onClick={signOutC}>Sign out</Button>} />
        {/* update 35: live classes sold to the public (80 % to the teacher) */}
        <div style={{ marginBottom: 14 }}>
          <Tabs value={part} onChange={pick} tabs={[{ key: "papers", label: "Papers", Icon: FileText }, { key: "live", label: "Live classes", Icon: Radio }]} />
        </div>
        {part === "live" ? <LiveManager api={api} roomPath={creatorRoomPath} /> : <ContributorStudio api={api} kind="independent" />}
      </Screen>
    </ConfirmProvider>
  );
}

function Gate({ api, onToken }) {
  const [mode, setMode] = useState("signup");
  const [f, setF] = useState({ fullName: "", displayName: "", email: "", password: "", tscNo: "", idNo: "", payoutPhone: "", subjects: "", experienceYears: "", schoolName: "", bio: "", acceptTerms: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const r = mode === "signup" ? await api.post("/market/public/signup", f) : await api.post("/market/public/login", { email: f.email, password: f.password });
      onToken(r.data.token);
    } catch (err) { setError(errText(err)); } finally { setBusy(false); }
  }
  return (
    <AuthScreen wide statement="Sell the exam papers you set to schools across Kenya. Doravo reviews every paper, collects payment by M-Pesa and pays you every month.">
      <MarketStyles />
      <div>
        <h1 className="dc-auth-title">{mode === "signup" ? "Become a Doravo contributor" : "Contributor sign in"}</h1>
        <p className="dc-auth-desc">{mode === "signup" ? "For TSC-registered teachers. Teachers at a Doravo school can also apply from their teacher portal (Marketplace → Sell your papers)." : "Sign in with the email and password you registered with."}</p>
        {error && <div className="dc-alert" role="alert"><span>{error}</span></div>}
        <form onSubmit={submit}>
          {mode === "signup" ? (
            <div className="dc-form-2">
              <Field label="Full name (as on your ID)"><input className="dc-input" value={f.fullName} maxLength={120} required autoComplete="name" onChange={(e) => set("fullName", e.target.value)} /></Field>
              <Field label="Name schools will see" hint="e.g. Mr. J. Otieno"><input className="dc-input" value={f.displayName} maxLength={80} required onChange={(e) => set("displayName", e.target.value)} /></Field>
              <Field label="Email"><input className="dc-input" type="email" value={f.email} required autoComplete="email" onChange={(e) => set("email", e.target.value)} /></Field>
              <PasswordField id="mkt-pw" label="Password" value={f.password} autoComplete="new-password" hint="At least 8 characters with letters and numbers" onChange={(e) => set("password", e.target.value)} />
              <Field label="TSC number"><input className="dc-input" value={f.tscNo} inputMode="numeric" required onChange={(e) => set("tscNo", e.target.value)} /></Field>
              <Field label="National ID number"><input className="dc-input" value={f.idNo} inputMode="numeric" required onChange={(e) => set("idNo", e.target.value)} /></Field>
              <Field label="M-Pesa number for your earnings"><input className="dc-input" value={f.payoutPhone} inputMode="tel" required placeholder="0712 345 678" onChange={(e) => set("payoutPhone", e.target.value)} /></Field>
              <Field label="Subjects you teach" hint="Separate with commas"><input className="dc-input" value={f.subjects} required onChange={(e) => set("subjects", e.target.value)} /></Field>
              <Field label="Years of teaching"><input className="dc-input" type="number" min="0" max="60" value={f.experienceYears} onChange={(e) => set("experienceYears", e.target.value)} /></Field>
              <Field label="School (optional)"><input className="dc-input" value={f.schoolName} maxLength={160} onChange={(e) => set("schoolName", e.target.value)} /></Field>
              <label className="mk-row is-full" style={{ alignItems: "flex-start", flexWrap: "nowrap", fontSize: 13 }}>
                <input type="checkbox" checked={f.acceptTerms} onChange={(e) => set("acceptTerms", e.target.checked)} style={{ marginTop: 3 }} />
                <span>I confirm my papers are my own work with correct marking schemes (no KNEC, KICD or publisher material). I accept Doravo's commission (30%), the hold period before a sale is payable, monthly M-Pesa payouts above the minimum, and that Doravo may remove items or suspend my account after valid reports.</span>
              </label>
            </div>
          ) : (
            <>
              <Field label="Email"><input className="dc-input" type="email" value={f.email} required autoComplete="email" onChange={(e) => set("email", e.target.value)} /></Field>
              <PasswordField id="mkt-pw-in" label="Password" value={f.password} onChange={(e) => set("password", e.target.value)} />
            </>
          )}
          <div className="mk-row" style={{ marginTop: 14 }}>
            <Button variant="primary" type="submit" loading={busy} Icon={CheckCircle2}>{mode === "signup" ? "Create my contributor account" : "Sign in"}</Button>
            <Button variant="ghost" onClick={() => { setMode(mode === "signup" ? "login" : "signup"); setError(""); }}>{mode === "signup" ? "I already have an account" : "Create an account"}</Button>
          </div>
        </form>
      </div>
    </AuthScreen>
  );
}
