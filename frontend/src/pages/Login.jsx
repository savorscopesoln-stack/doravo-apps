import React, { useState, useEffect } from "react";
import API, { offlineSchool } from "../api";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Fingerprint, ArrowLeft, LogIn, GraduationCap } from "lucide-react";
import useSchoolSettings from "../hooks/useSchoolSettings";
import { useTheme } from "../context/ThemeContext";
import { getDefaultRoute } from "../permissions";
import { prefetchAfterLogin } from "../utils/routePrefetch";
import { passkeysAvailable, signInWithPasskey } from "../utils/passkey";
import { PasswordField, Button, ThemeToggle, useDashboardStyles } from "../components/dashboard/DashboardKit";
import LoginShowcase from "../components/auth/LoginShowcase";
import { clearSignedInData } from "../utils/deviceKeep";

/*
  Hero photo: a PUBLIC path (not a static import) so a missing file
  simply leaves the solid brand panel instead of breaking the build.
  Add the real photo at: frontend/public/assets/student-hero.jpg
  It sits faintly behind the animated showcase (components/auth/LoginShowcase.jsx).
*/
const HERO_IMAGE_SRC = "/assets/student-hero.jpg";

/* ═══════════════════════════════════════════════════════════
   NEW — LOGIN RETRY CONFIG
   ─────────────────────────────────────────────────────────
   Under a login burst (many students/staff hitting /auth/login at
   once), a request can fail for a purely TRANSIENT reason — the
   connection is refused/reset before it reaches Express, or the
   backend responds with a retryable status (408/429/500/502/503/504)
   rather than a definitive auth decision. Retrying those for a
   bounded window turns a temporary blip into a successful login
   instead of an immediate error. A definitive failure — wrong
   credentials (401), forbidden (403), or any other 4xx business-logic
   response — must never be retried; those are handled exactly as
   before, on the first attempt.
   ═════════════════════════════════════════════════════════ */
const LOGIN_RETRY_WINDOW_MS = 15000;
const LOGIN_RETRY_BASE_DELAY_MS = 400;
const LOGIN_RETRY_MAX_DELAY_MS = 2000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isRetryableLoginError = (err) => {
  if (!err.response) return true; // connection refused/reset, timeout, DNS, etc. — nothing reached us
  return [408, 429, 500, 502, 503, 504].includes(err.response.status);
};

export default function Login() {
  const { settings: schoolSettings } = useSchoolSettings();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  /* ================= FINANCE MFA =================
     Only ever populated when POST /auth/login responds with
     { mfaRequired: true, mfaToken } instead of a normal token+user —
     i.e. only for role === "finance" accounts with MFA enabled (see
     routes/auth.js). Every other role's login flow is completely
     unaffected by this state. */
  const [mfaStep, setMfaStep] = useState(false);
  const [mfaToken, setMfaToken] = useState(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaSubmitting, setMfaSubmitting] = useState(false);

  const navigate = useNavigate();

  /* ================= ROUTE MAP (unchanged) ================= */
  /* ================= ROUTE MAP =================
     sub_admin isn't listed here on purpose — getDefaultRoute()
     below sends it to whichever page was granted at setup. */
  const routes = {
    student: "/student",
    teacher: "/teacher-dashboard",
    admin: "/dashboard",
    finance: "/finance",
  };

  /* ================= SESSION-EXPIRED MESSAGE ================= */
  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get("expired");
    if (reason === "idle") {
      setError("You were logged out after 30 minutes of inactivity. Please log in again.");
    } else if (reason === "session") {
      setError("Your session expired after 24 hours. Please log in again.");
    }
  }, []);

  /* ================= AUTO REDIRECT ================= */
  useEffect(() => {
    const token = localStorage.getItem("token");

    let user = null;
    try {
      user = JSON.parse(localStorage.getItem("user"));
    } catch {
      user = null;
    }

    // An exam-only sign-in must not redirect away from the login page: every
    // other route sends it straight back to the exam, so the student could
    // never get here. Let them log in normally (or just leave).
    if (token && user?.role && !user.examOnly) {
      if (user.mustChangePassword) {
        navigate("/force-password-change", { replace: true });
        return;
      }
      const role = (user.role || "").toLowerCase();
      prefetchAfterLogin(); // start the home screen's code + data now, in parallel with the redirect
      navigate(routes[role] || getDefaultRoute(user), { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  /* ================= LOGOUT (unchanged) ================= */
  const logout = () => {
    clearSignedInData(); // keeps the device's exam-mode schedule and offline key (utils/deviceKeep.js)
    navigate("/login", { replace: true });
  };

  /* ================= LOGIN =================
     CHANGED — the single API.post("/auth/login") call is now wrapped
     in a bounded retry loop: up to 15 seconds total, retrying only on
     transient failures (no response at all, or 408/429/5xx) with
     backoff + jitter. A 401/403/any other definitive response is
     handled on the very first attempt exactly as before — no retry.
     A successful response stops the loop immediately, exactly as the
     original single-shot version did. The existing spinner/disabled-
     button state (`loading`) is reused as-is for the whole retry
     window, so "Signing in…" simply stays up a little longer instead
     of flashing an error on the first transient blip. ================= */
  /* ================= FINGERPRINT / FACE (passkey) SIGN-IN ================= */
  const [passkeyOk, setPasskeyOk] = useState(false);
  useEffect(() => { passkeysAvailable().then(setPasskeyOk); }, []);

  const loginWithPasskey = async () => {
    setLoading(true);
    setError("");
    try {
      const { token, user } = await signInWithPasskey();
      if (!token || !user) { setError("Invalid server response."); return; }
      const role = (user.role || "").toLowerCase();
      // this device already uses fingerprint/face: never offer the setup prompt here
      try { localStorage.setItem(`doravo_bio_done_${String(user?.role || "").toLowerCase()}_${user?.id}`, "1"); } catch { /* ignore */ }
      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));
      const now = String(Date.now());
      localStorage.setItem("loginAt", now);
      localStorage.setItem("lastActivityAt", now);
      prefetchAfterLogin(); // start the home screen's code + data now, in parallel with the redirect
      navigate(routes[role] || getDefaultRoute(user), { replace: true });
    } catch (e) {
      setError(e.message || "Fingerprint / face sign-in failed. Use your password.");
    } finally {
      setLoading(false);
    }
  };

  /* Update 10, offline school: on a computer the admin approved, staff who signed in here online before can sign in
     with no internet (password checked against the copy kept on this computer). Returns true when signed in. */
  const signInFromComputer = async () => {
    if (!offlineSchool.readComputer()) return false;
    let hit = null;
    try { hit = await offlineSchool.checkSignIn(username, password); } catch { hit = null; }
    if (!hit) return false;
    localStorage.setItem("token", hit.token);
    localStorage.setItem("user", JSON.stringify({ ...hit.user, signedInOffline: true }));
    const now = String(Date.now());
    localStorage.setItem("loginAt", now);
    localStorage.setItem("lastActivityAt", now);
    const role = (hit.user.role || "").toLowerCase();
    navigate(routes[role] || getDefaultRoute(hit.user), { replace: true });
    return true;
  };

  const login = async (e) => {
    e.preventDefault();

    setLoading(true);
    setError("");

    if (typeof navigator !== "undefined" && navigator.onLine === false && offlineSchool.readComputer()) {
      const ok = await signInFromComputer();
      setLoading(false);
      if (!ok) setError("No internet. On this computer you can sign in offline only after signing in here once while online, with the same password.");
      return;
    }

    const deadline = Date.now() + LOGIN_RETRY_WINDOW_MS;
    let attempt = 0;

    try {
      // eslint-disable-next-line no-constant-condition
      while (true) {
        attempt++;
        try {
          const res = await API.post("/auth/login", {
            username,
            password,
          });

          /* ================= FINANCE MFA CHALLENGE =================
             No token/user yet — the backend needs the current 6-digit
             authenticator code before it'll issue a real session. Stop
             the retry loop cleanly (this is a definitive response, not
             a transient failure) and switch the form to the MFA step. */
          if (res.data?.mfaRequired) {
            setMfaToken(res.data.mfaToken);
            setMfaStep(true);
            return;
          }

          const { token, user } = res.data;

          if (!token || !user) {
            setError("Invalid server response.");
            return;
          }

          const role = (user.role || "").toLowerCase();

          localStorage.setItem("token", token);
          localStorage.setItem("user", JSON.stringify(user));
          // Marks the start of this session for the 30-min-idle / 24-hr
          // absolute session-timeout checks in useSessionTimeout.
          const now = String(Date.now());
          localStorage.setItem("loginAt", now);
          localStorage.setItem("lastActivityAt", now);

          // Approved offline computer: remember this sign-in so it also works with no internet (staff only).
          offlineSchool.rememberSignIn({ username, password, user, token }).catch(() => {});

          if (user.mustChangePassword) {
            navigate("/force-password-change", { replace: true });
            return;
          }

          prefetchAfterLogin(); // start the home screen's code + data now, in parallel with the redirect
      navigate(routes[role] || getDefaultRoute(user), { replace: true });
          return;

        } catch (err) {
          console.log("LOGIN ERROR:", err);

          const status = err.response?.status;

          if (status === 401) {
            logout();
            setError("Invalid username or password.");
            return;
          }

          if (status === 403) {
            setError("You do not have permission to access this system.");
            return;
          }

          // Too many failed sign-ins (server brute-force guard): show its message at once instead of retrying.
          if (status === 429 && err.response?.data?.message) {
            setError(err.response.data.message);
            return;
          }

          if (!isRetryableLoginError(err)) {
            setError(err.response?.data?.message || "Login failed. Try again.");
            return;
          }

          // The server can't be reached: an approved offline computer signs staff in from its own copy.
          if (attempt === 1 && (!err.response || err.response.status >= 502) && (await signInFromComputer())) return;

          const remaining = deadline - Date.now();
          if (remaining <= 0) {
            setError(
              "The server is currently busy. We could not complete your login within 15 seconds. Please try again."
            );
            return;
          }

          // Bounded exponential backoff + jitter, capped, honoring the
          // server's Retry-After when present, never scheduled past the
          // remaining deadline. Jitter keeps many browsers retrying after
          // the same failure from resynchronizing into another burst.
          const serverRetryAfterMs = (Number(err?.response?.headers?.["retry-after"]) || 0) * 1000;
          const backoff = Math.min(
            LOGIN_RETRY_BASE_DELAY_MS * 2 ** (attempt - 1),
            LOGIN_RETRY_MAX_DELAY_MS
          );
          const jitter = Math.random() * backoff * 0.5;
          const delay = Math.min(Math.max(serverRetryAfterMs, backoff) + jitter, Math.max(remaining - 50, 0));

          await sleep(delay);
          // loop continues to the next attempt, unless the deadline check
          // above catches it first on the following iteration
        }
      }
    } finally {
      setLoading(false);
    }
  };

  /* ================= FINANCE MFA — VERIFY CODE =================
     Second step of the finance login flow. Same session-establishment
     shape as the success path inside login() above (store token/user,
     stamp loginAt/lastActivityAt, navigate by role) — kept as its own
     small function rather than forced through the retry-loop machinery
     in login(), since a wrong/expired MFA code is never a transient
     failure worth retrying automatically. */
  const verifyMfaCode = async (e) => {
    e.preventDefault();
    setMfaSubmitting(true);
    setError("");
    try {
      const res = await API.post("/auth/finance-mfa/verify", {
        mfaToken,
        code: mfaCode,
      });
      const { token, user } = res.data;
      if (!token || !user) {
        setError("Invalid server response.");
        return;
      }
      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));
      const now = String(Date.now());
      localStorage.setItem("loginAt", now);
      localStorage.setItem("lastActivityAt", now);

      const role = (user.role || "").toLowerCase();
      if (user.mustChangePassword) {
        navigate("/force-password-change", { replace: true });
        return;
      }
      prefetchAfterLogin(); // start the home screen's code + data now, in parallel with the redirect
      navigate(routes[role] || getDefaultRoute(user), { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || "Incorrect or expired code.");
    } finally {
      setMfaSubmitting(false);
    }
  };

  const cancelMfaStep = () => {
    setMfaStep(false);
    setMfaToken(null);
    setMfaCode("");
    setError("");
  };

  const { theme, toggleTheme } = useTheme();
  useDashboardStyles();
  const [photoOk, setPhotoOk] = useState(true);
  const [logoOk, setLogoOk] = useState(true);

  /* Same layout and classes as the kit's <AuthScreen>, with the animated
     LoginShowcase filling the left panel instead of a single statement. */
  return (
    <div className="dc-auth">
      <aside className="dc-auth-side">
        {photoOk && (
          <img className="dc-auth-photo" src={HERO_IMAGE_SRC} alt="" aria-hidden="true"
            onError={() => setPhotoOk(false)} style={{ opacity: 0.16 }} />
        )}
        <div className="dc-auth-brand">
          <div className="dc-auth-logo">
            {logoOk
              ? <img src="/assets/doravo-icon.png" alt="" onError={() => setLogoOk(false)} style={{ width: 26, height: 26, objectFit: "contain" }} />
              : <GraduationCap size={20} color="#8B1E2D" />}
          </div>
          <div>
            <div className="dc-auth-brand-name">DORAVO CORE</div>
            <div className="dc-auth-brand-sub">Moving Education Forward</div>
          </div>
        </div>
        <LoginShowcase kicker="One sign-in for admin, students and staff" />
        <div className="dc-auth-meta">© {new Date().getFullYear()} Doravocore. All rights reserved.</div>
      </aside>

      <main className="dc-auth-main">
        <div className="dc-auth-top"><ThemeToggle theme={theme} onToggle={toggleTheme} /></div>
        <div className="dc-auth-body">
          <div className="dc-auth-form">
      <div>
        <h1 className="dc-auth-title">{mfaStep ? "Two-step verification" : "Sign in"}</h1>
        <p className="dc-auth-desc">
          {mfaStep
            ? "Enter the 6-digit code from your authenticator app."
            : "Use the username and password issued by your school."}
        </p>
      </div>

      {error && (
        <div className="dc-alert" role="alert">
          <AlertTriangle size={16} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {!mfaStep ? (
        <form onSubmit={login} noValidate style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <label className="dc-field" htmlFor="username">
            <span className="dc-field-label">Username</span>
            <input
              id="username"
              type="text"
              className="dc-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoFocus
              required
            />
          </label>

          <PasswordField
            id="password"
            label="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />

          <Button type="submit" variant="primary" className="dc-btn-lg" Icon={LogIn} loading={loading} disabled={loading} style={{ marginTop: 4 }}>
            {loading ? "Signing in…" : "Sign in"}
          </Button>

          {passkeyOk && (
            <Button type="button" variant="secondary" className="dc-btn-lg" Icon={Fingerprint} onClick={loginWithPasskey} disabled={loading}>
              Sign in with fingerprint or face
            </Button>
          )}
        </form>
      ) : (
        <form onSubmit={verifyMfaCode} noValidate style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <label className="dc-field" htmlFor="mfaCode">
            <span className="dc-field-label">Authenticator code</span>
            <input
              id="mfaCode"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              className="dc-input"
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              required
              autoFocus
              style={{ letterSpacing: "0.3em", fontVariantNumeric: "tabular-nums" }}
            />
          </label>

          <Button type="submit" variant="primary" className="dc-btn-lg" loading={mfaSubmitting} disabled={mfaSubmitting || mfaCode.length < 6}>
            {mfaSubmitting ? "Verifying…" : "Verify"}
          </Button>

          <Button type="button" variant="ghost" Icon={ArrowLeft} onClick={cancelMfaStep} style={{ alignSelf: "center" }}>
            Back to sign in
          </Button>
        </form>
      )}

      <p className="dc-auth-foot">Forgot your password? Ask your school administrator to reset it.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
