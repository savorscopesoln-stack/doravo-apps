import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Fingerprint, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { passkeysAvailable, registerThisDevice } from "../utils/passkey";

/* After a user signs in on a MOBILE phone/tablet, offer to turn on fingerprint / face
   sign-in for that device. Shown once per login. Buttons:
     - "Turn on"         -> registers this device (same call as the profile page)
     - "Not now"         -> closes it; it comes back at the next login
     - "Don't show again"-> never asked again for this account on this device
   Skipped for: exam-only sessions, finance accounts (password + authenticator code),
   accounts that must change their password, the login/exam pages, desktops, and
   devices that already have fingerprint/face sign-in turned on from this prompt.

   This bottom sheet over a dimmed page is a reviewed exception to the "no popups"
   rule (UI_RULES.md §2, ALLOW list). Look and behaviour polish:
     - dashboard type scale (600 weight, not 800), 44px touch targets, kit colours;
     - focus moves to "Turn on" when the sheet opens; Escape = "Not now";
     - the auto-close timer is cleared if the sheet closes or unmounts first;
     - a cancelled phone prompt shows a plain message instead of the raw browser error. */

const isMobileDevice = () => {
  const ua = navigator.userAgent || "";
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
  return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1; // iPadOS reports a Mac user agent
};

const SKIP_PATHS = ["/login", "/take-assessment", "/report-download", "/force-password-change", "/register", "/complete-profile"];

const readUser = () => { try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; } };
const keyFor = (kind, u) => `doravo_bio_${kind}_${String(u?.role || "").toLowerCase()}_${u?.id}`;
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
};

export default function BiometricPrompt() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { tone, text }
  const primaryRef = useRef(null);
  const closeTimer = useRef(null);
  const busyRef = useRef(false);
  busyRef.current = busy;

  useEffect(() => {
    if (open) return undefined;
    if (SKIP_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))) return undefined;
    const token = store.get("token");
    const user = readUser();
    if (!token || !user?.id || !user?.role) return undefined;
    if (user.examOnly || user.mustChangePassword || String(user.role).toLowerCase() === "finance") return undefined;
    if (!isMobileDevice()) return undefined;
    if (store.get(keyFor("off", user)) === "1" || store.get(keyFor("done", user)) === "1") return undefined;

    // once per login: loginAt changes every time the user signs in
    const loginAt = store.get("loginAt") || "";
    try { if (sessionStorage.getItem("doravo_bio_seen") === loginAt) return undefined; } catch { /* ignore */ }

    let cancelled = false;
    passkeysAvailable().then((ok) => {
      if (cancelled || !ok) return;
      try { sessionStorage.setItem("doravo_bio_seen", loginAt); } catch { /* ignore */ }
      setMsg(null);
      setOpen(true);
    }).catch(() => { /* no passkey support: just don't offer it */ });
    return () => { cancelled = true; };
  }, [pathname, open]);

  useEffect(() => {
    if (!open) return undefined;
    primaryRef.current?.focus();
    const onKey = (e) => { if (e.key === "Escape" && !busyRef.current) setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); clearTimeout(closeTimer.current); };
  }, [open]);

  if (!open) return null;
  const user = readUser();

  const turnOn = async () => {
    setBusy(true); setMsg(null);
    try {
      const ua = navigator.userAgent || "";
      const label = /iPhone|iPod/.test(ua) ? "iPhone" : /iPad|Macintosh/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android phone" : "This device";
      await registerThisDevice(label);
      store.set(keyFor("done", user), "1");
      setMsg({ tone: "ok", text: "Done. Next time use “Sign in with fingerprint / face” on the login page." });
      closeTimer.current = setTimeout(() => setOpen(false), 2200);
    } catch (e) {
      const cancelled = e?.name === "NotAllowedError" || e?.name === "AbortError";
      setMsg({ tone: "err", text: cancelled ? "That was cancelled. You can try again, or turn it on later from your profile." : (e?.message || "Could not turn it on. Please try again.") });
    } finally { setBusy(false); }
  };
  const never = () => { store.set(keyFor("off", user), "1"); setOpen(false); };

  const btn = { width: "100%", minHeight: 44, padding: "11px 16px", borderRadius: 10, fontWeight: 600, fontSize: 15, cursor: "pointer", fontFamily: "inherit", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 };
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,.45)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div role="dialog" aria-modal="true" aria-labelledby="bio-title"
        aria-describedby="bio-desc"
        style={{ width: "100%", maxWidth: 480, background: "var(--card, #fff)", color: "var(--text, #0B0F19)", borderRadius: "16px 16px 0 0", border: "1px solid var(--border, #E2E5EA)", borderBottom: "none", boxShadow: "0 -8px 32px rgba(0,0,0,.12)", padding: "10px 20px calc(20px + env(safe-area-inset-bottom, 0px))", boxSizing: "border-box" }}>
        <div aria-hidden="true" style={{ width: 36, height: 4, borderRadius: 2, background: "var(--border-strong, #D9D6D0)", margin: "0 auto 18px" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
          <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 40, height: 40, borderRadius: 12, background: "var(--primary-tint, #F8EDEE)", color: "var(--primary, #8B1E2D)", flexShrink: 0 }}>
            <Fingerprint size={22} />
          </span>
          <h2 id="bio-title" style={{ margin: 0, fontSize: 18, fontWeight: 600, letterSpacing: "-.01em" }}>Sign in faster next time</h2>
        </div>
        <p id="bio-desc" style={{ margin: "0 0 16px", fontSize: 14, lineHeight: 1.6, color: "var(--text-secondary, var(--text-muted, #64748B))" }}>
          Use this phone's fingerprint, face or screen lock instead of typing your password. Your fingerprint or face never leaves the phone. Only turn it on for a phone that is yours.
        </p>

        {msg && (
          <div role="status" style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 12, padding: "10px 12px", borderRadius: 10, fontSize: 14, lineHeight: 1.5, background: msg.tone === "ok" ? "var(--success-tint, #EAF6EE)" : "var(--destructive-tint, #FDEFEF)", color: msg.tone === "ok" ? "var(--success, #15803D)" : "var(--destructive, #DC2626)" }}>
            {msg.tone === "ok" ? <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 2 }} /> : <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />}
            <span>{msg.text}</span>
          </div>
        )}

        <div style={{ display: "grid", gap: 8 }}>
          <button type="button" ref={primaryRef} onClick={turnOn} disabled={busy}
            style={{ ...btn, border: "none", background: "var(--primary-solid, var(--primary, #8B1E2D))", color: "#fff", opacity: busy ? 0.7 : 1 }}>
            {busy ? <Loader2 size={16} className="spin" /> : <Fingerprint size={16} />} Turn on fingerprint / face
          </button>
          <button type="button" onClick={() => setOpen(false)} disabled={busy}
            style={{ ...btn, border: "1px solid var(--border, #E2E5EA)", background: "transparent", color: "var(--text, #0B0F19)" }}>
            Not now
          </button>
          <button type="button" onClick={never} disabled={busy}
            style={{ ...btn, border: "none", background: "transparent", color: "var(--text-muted, #64748B)", fontWeight: 500, fontSize: 14 }}>
            Don't show again
          </button>
        </div>
      </div>
    </div>
  );
}
