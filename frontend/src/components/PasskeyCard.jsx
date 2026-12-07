import React, { useEffect, useState, useCallback } from "react";
import API from "../api";
import { Fingerprint, Trash2, CheckCircle2, AlertTriangle, Smartphone, Laptop, Monitor, ShieldCheck, Info } from "lucide-react";
import { passkeysAvailable, registerThisDevice } from "../utils/passkey";
import { useDashboardStyles, Panel, Badge, Button } from "./dashboard/DashboardKit";

/* =========================================================================
   <PasskeyCard /> — turn on / manage fingerprint, face or screen-lock sign-in
   for this account. Drop it into any profile page (student, teacher, admin).

   Was: a hand-styled box; removing a device used the browser's native
   confirmation popup (UI_RULES §2); a failed or cancelled enrolment showed the raw browser
   error text ("The operation either timed out or was not allowed…").
   Now:
     • the dashboard Panel (title, icon, "On / Off" badge, description);
     • each device is a list row with a device icon, added / last-used dates
       and a kit icon button; removing asks INLINE on that row
       ("Remove this device? Cancel / Remove") — no popup, no provider needed;
     • browser errors are mapped to plain sentences (cancelled, already set
       up on this device, not allowed here, timed out); anything else falls
       back to the server's message;
     • success / error notes use the kit's inline tinted notes;
     • while "supported" is still being checked, the button area shows nothing
       rather than briefly flashing "not supported".

   API (unchanged): GET /auth/passkey/list, DELETE /auth/passkey/:id,
   passkeysAvailable(), registerThisDevice(label). Same localStorage flag after
   a successful enrolment. No props.
========================================================================= */

const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "never");

const deviceIcon = (label = "") => {
  if (/iphone|ipad|android|phone/i.test(label)) return Smartphone;
  if (/mac|laptop/i.test(label)) return Laptop;
  return Monitor;
};

/* Browser WebAuthn errors → plain language. */
export const explainPasskeyError = (e) => {
  const name = e?.name || "";
  if (name === "NotAllowedError" || name === "AbortError") return "Cancelled — nothing was changed. Try again when you are ready to use your fingerprint, face or screen lock.";
  if (name === "InvalidStateError") return "This device is already set up for fingerprint / face sign-in.";
  if (name === "SecurityError") return "Fingerprint / face sign-in can't be set up from this address. Open the site from its normal web address and try again.";
  if (name === "NotSupportedError") return "This browser or device doesn't support fingerprint / face sign-in.";
  if (name === "TimeoutError") return "That took too long. Please try again.";
  return e?.response?.data?.message || "Could not turn on fingerprint / face sign-in. Please try again.";
};

const CSS = `
.pk-list { list-style: none; margin: 16px 0 0; padding: 0; }
.pk-row { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-top: 1px solid var(--border); min-width: 0; flex-wrap: wrap; }
.pk-row:first-child { border-top: 0; }
.pk-dev { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 9px; background: var(--hover); color: var(--text-secondary); flex-shrink: 0; }
.pk-name { font-size: 14px; font-weight: 600; color: var(--text); }
.pk-meta { font-size: 12.5px; color: var(--text-muted); margin-top: 2px; }
.pk-ask { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-left: auto; font-size: 13px; color: var(--text-secondary); }
.pk-desc { margin: 0 0 16px; font-size: 13.5px; line-height: 1.6; color: var(--text-secondary); }
.pk-note { display: flex; gap: 8px; align-items: flex-start; }
.pk-note svg { flex-shrink: 0; margin-top: 2px; }
`;

export default function PasskeyCard() {
  useDashboardStyles();
  const [supported, setSupported] = useState(null);
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { tone, text }
  const [asking, setAsking] = useState(null); // id of the row awaiting "Remove?"
  const [removing, setRemoving] = useState(null);

  const load = useCallback(async () => {
    try { const r = await API.get("/auth/passkey/list"); setItems(Array.isArray(r.data) ? r.data : []); } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    let alive = true;
    passkeysAvailable().then((v) => { if (alive) setSupported(!!v); }).catch(() => { if (alive) setSupported(false); });
    load();
    return () => { alive = false; };
  }, [load]);

  const enable = async () => {
    setBusy(true); setMsg(null);
    try {
      const ua = navigator.userAgent || "";
      const label = /iPhone|iPad/.test(ua) ? "iPhone / iPad" : /Android/.test(ua) ? "Android phone" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows PC" : "This device";
      await registerThisDevice(label);
      try { const u = JSON.parse(localStorage.getItem("user") || "{}"); localStorage.setItem(`doravo_bio_done_${String(u?.role || "").toLowerCase()}_${u?.id}`, "1"); } catch { /* ignore */ }
      setMsg({ tone: "success", text: "Done. Next time, use “Sign in with fingerprint / face” on the login page." });
      await load();
    } catch (e) {
      const cancelled = e?.name === "NotAllowedError" || e?.name === "AbortError";
      setMsg({ tone: cancelled ? "info" : "danger", text: explainPasskeyError(e) });
    } finally { setBusy(false); }
  };

  const remove = async (id) => {
    setRemoving(id); setMsg(null);
    try {
      await API.delete(`/auth/passkey/${id}`);
      await load();
      setMsg({ tone: "success", text: "Removed. That device will need your password next time." });
    } catch {
      setMsg({ tone: "danger", text: "Could not remove it. Please try again." });
    } finally { setRemoving(null); setAsking(null); }
  };

  const on = items.length > 0;

  return (
    <Panel
      title="Fingerprint / face sign-in"
      Icon={Fingerprint}
      actions={supported === null ? null : <Badge tone={on ? "success" : undefined}>{on ? `On · ${items.length} device${items.length === 1 ? "" : "s"}` : "Off"}</Badge>}
      aria-label="Fingerprint and face sign-in"
      style={{ marginTop: 20 }}
    >
      <style>{CSS}</style>
      <p className="pk-desc">
        Sign in with this device's fingerprint, face or screen-lock PIN instead of typing your password. Your fingerprint or face never leaves the device.
        Only turn this on for a device that is yours, not a shared computer.
      </p>

      {supported === false && (
        <div className="dc-inline pk-note" style={{ marginTop: 0 }}>
          <Info size={15} color="var(--text-muted)" />
          <span>This browser or device doesn't support fingerprint / face sign-in.</span>
        </div>
      )}
      {supported && (
        <Button variant="primary" Icon={Fingerprint} loading={busy} disabled={busy} onClick={enable}>
          {busy ? "Waiting for your device…" : on ? "Add this device" : "Turn on for this device"}
        </Button>
      )}

      {msg && (
        <div className="dc-inline pk-note" data-tone={msg.tone} role="status">
          {msg.tone === "success" ? <CheckCircle2 size={15} color="var(--success)" />
            : msg.tone === "info" ? <Info size={15} color="var(--info)" />
            : <AlertTriangle size={15} color="var(--destructive)" />}
          <span>{msg.text}</span>
        </div>
      )}

      {on && (
        <ul className="pk-list" aria-label="Devices that can sign in">
          {items.map((p) => {
            const DevIcon = deviceIcon(p.label);
            const isAsking = asking === p.id;
            return (
              <li key={p.id} className="pk-row">
                <span className="pk-dev"><DevIcon size={16} /></span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="pk-name">{p.label || "Device"}</div>
                  <div className="pk-meta">Added {fmt(p.createdAt)} · last used {fmt(p.lastUsedAt)}</div>
                </div>
                {isAsking ? (
                  <div className="pk-ask" role="group" aria-label={`Remove ${p.label || "device"}?`}>
                    <span>Remove this device?</span>
                    <Button size="sm" onClick={() => setAsking(null)} disabled={removing === p.id}>Cancel</Button>
                    <Button size="sm" variant="danger" autoFocus loading={removing === p.id} disabled={removing === p.id} onClick={() => remove(p.id)}>Remove</Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="dc-icon-btn is-danger"
                    onClick={() => { setAsking(p.id); setMsg(null); }}
                    aria-label={`Remove ${p.label || "device"}`}
                    title="Remove"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {on && (
        <p className="pk-meta" style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 12 }}>
          <ShieldCheck size={13} /> Removing a device only stops fingerprint / face sign-in there; your password still works.
        </p>
      )}
    </Panel>
  );
}
