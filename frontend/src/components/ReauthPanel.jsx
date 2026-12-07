import React, { useEffect, useRef, useState } from "react";
import { ShieldCheck, Fingerprint, X, WifiOff } from "lucide-react";
import API from "../api";
import { reauth, completeReauth, cancelReauth, reauthMessage } from "../utils/reauth";
import { passkeysAvailable } from "../utils/passkey";
import { startAuthentication } from "@simplewebauthn/browser";
import { Button, PasswordField, useDashboardStyles } from "./dashboard/DashboardKit";

/* =========================================================
   CONFIRM IT'S YOU — inline panel (update 8)
   Opens at the top of the page (under the NavBar, in the page flow, no
   popup or backdrop: UI_RULES §2) when the server asks a student or
   teacher to confirm before a critical action, or before a change once
   the last password entry is more than 12 hours old (utils/reauth.js).
   Password, or fingerprint / face when this device has a passkey for the
   account. On success the waiting request is sent again automatically.
========================================================= */
const CSS = `
.rap-wrap { position: sticky; top: var(--navbar-h, 0px); z-index: 850; padding: 12px 16px 0; background: var(--bg); }
.rap { display: grid; gap: 14px; padding: 16px 18px; border: 1px solid color-mix(in srgb, var(--primary) 35%, var(--border)); border-radius: var(--radius, 12px); background: var(--card); box-shadow: var(--shadow-lg); }
.rap-head { display: flex; align-items: flex-start; gap: 12px; }
.rap-icon { flex: none; width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; background: var(--primary-tint, color-mix(in srgb, var(--primary) 12%, transparent)); color: var(--primary); }
.rap-title { margin: 0; font-size: 15px; font-weight: 600; color: var(--text); }
.rap-text { margin: 3px 0 0; font-size: 13px; color: var(--text-muted); line-height: 1.5; }
.rap-close { margin-left: auto; flex: none; background: none; border: 0; color: var(--text-muted); cursor: pointer; padding: 4px; border-radius: 8px; }
.rap-close:hover { background: var(--hover); color: var(--text); }
.rap-form { display: grid; grid-template-columns: minmax(0, 440px) auto; justify-content: start; gap: 10px; align-items: end; }
.rap-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.rap-err { margin: 0; font-size: 13px; color: var(--destructive); }
.rap-off { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-secondary); padding: 10px 12px; border-radius: 10px; background: var(--warning-tint, color-mix(in srgb, orange 12%, transparent)); }
@media (max-width: 560px) { .rap-form { grid-template-columns: 1fr; } .rap-actions .dc-btn { flex: 1; } }
`;

const readUser = () => { try { return JSON.parse(localStorage.getItem("user") || "{}") || {}; } catch { return {}; } };

export default function ReauthPanel() {
  useDashboardStyles();
  const [info, setInfo] = useState(reauth.current());
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [canPasskey, setCanPasskey] = useState(false);
  const [offline, setOffline] = useState(typeof navigator !== "undefined" && navigator.onLine === false);
  const boxRef = useRef(null);

  useEffect(() => reauth.subscribe((i) => { setInfo(i); setPassword(""); setError(""); setBusy(false); }), []);
  useEffect(() => {
    const on = () => setOffline(false), off = () => setOffline(true);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  useEffect(() => {
    if (!info) return;
    passkeysAvailable().then(setCanPasskey).catch(() => setCanPasskey(false));
    try { boxRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }); } catch { /* ignore */ }
    const t = setTimeout(() => document.getElementById("rap-password")?.focus(), 120);
    const esc = (e) => { if (e.key === "Escape") cancelReauth(); };
    window.addEventListener("keydown", esc);
    return () => { clearTimeout(t); window.removeEventListener("keydown", esc); };
  }, [info]);

  if (!info) return null;

  const done = (data) => {
    if (!data?.token) throw new Error("Invalid server response.");
    localStorage.setItem("token", data.token);
    localStorage.setItem("lastOnlineAt", String(Date.now()));
    localStorage.setItem("lastActivityAt", String(Date.now()));
    completeReauth(data.token);
  };

  const withPassword = async (e) => {
    e.preventDefault();
    if (!password) { setError("Enter your password."); return; }
    setBusy(true); setError("");
    try {
      const { data } = await API.post("/auth/reauth", { password });
      done(data);
    } catch (err) {
      setError(err?.response?.data?.message || (err?.response ? "Could not confirm. Try again." : "No connection. Connect to the internet and try again."));
      setBusy(false);
    }
  };

  const withPasskey = async () => {
    setBusy(true); setError("");
    try {
      const { data: opt } = await API.post("/auth/passkey/reauth/options", {});
      const response = await startAuthentication({ optionsJSON: opt.options });
      const { data } = await API.post("/auth/passkey/reauth/verify", { response, challengeToken: opt.challengeToken });
      done(data);
    } catch (err) {
      const msg = err?.name === "NotAllowedError" ? "Cancelled, or the fingerprint / face check didn't complete." : err?.response?.data?.message || "Could not confirm with fingerprint / face. Use your password.";
      setError(msg);
      setBusy(false);
    }
  };

  const user = readUser();
  return (
    <div className="rap-wrap" ref={boxRef}>
      <style>{CSS}</style>
      <section className="rap" role="region" aria-labelledby="rap-title" aria-live="polite">
        <div className="rap-head">
          <span className="rap-icon" aria-hidden="true"><ShieldCheck size={18} strokeWidth={2} /></span>
          <div style={{ minWidth: 0 }}>
            <h2 className="rap-title" id="rap-title">Confirm it's you</h2>
            <p className="rap-text">{reauthMessage(info)}</p>
          </div>
          <button type="button" className="rap-close" onClick={cancelReauth} aria-label="Cancel"><X size={16} /></button>
        </div>
        {offline ? (
          <div className="rap-off"><WifiOff size={15} aria-hidden="true" /> You are offline. Connect to the internet, then confirm.</div>
        ) : (
          <form className="rap-form" onSubmit={withPassword}>
            {/* lets the phone's password manager fill the right account */}
            <input type="text" name="username" autoComplete="username" value={user.username || ""} readOnly hidden />
            <PasswordField id="rap-password" label="Password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} />
            <div className="rap-actions">
              <Button type="submit" variant="primary" loading={busy} disabled={busy}>Confirm</Button>
              {canPasskey && <Button Icon={Fingerprint} onClick={withPasskey} disabled={busy}>Fingerprint / face</Button>}
              <Button variant="ghost" onClick={cancelReauth} disabled={busy}>Cancel</Button>
            </div>
          </form>
        )}
        {error && <p className="rap-err" role="alert">{error}</p>}
      </section>
    </div>
  );
}
