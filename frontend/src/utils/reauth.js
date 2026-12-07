/* =========================================================
   reauth — "Confirm it's you" (update 8)

   The server answers 401 { code: "REAUTH_REQUIRED", reason, action } when a
   student or teacher must type their password (or use fingerprint / face)
   again: before a critical action (paying fees, voting, saving marks,
   changing phone / email, downloading an official report) or before any
   change once the last confirmation is more than 12 hours old.

   api.js calls requestReauth(info) and waits; components/ReauthPanel.jsx
   shows the inline panel (no popup, UI_RULES §2) and calls completeReauth
   with the new token, or cancelReauth. Every request that was waiting is
   then retried (or rejected) together. No imports: testable in node.
========================================================= */

export const REAUTH_CODE = "REAUTH_REQUIRED";

export const ACTION_TEXT = {
  pay_fees: "to pay fees",
  vote: "to cast your vote",
  marks: "to save marks",
  change_contact: "to change your phone number or email",
  download_report: "to download your official report",
  critical: "to continue",
};

export function reauthMessage(info = {}) {
  if (info.reason === "stale") return "It has been more than 12 hours since you last entered your password on this device. Enter your password again to continue.";
  return `Enter your password ${ACTION_TEXT[info.action] || ACTION_TEXT.critical}.`;
}

export const isReauthError = (err) => err?.response?.status === 401 && err?.response?.data?.code === REAUTH_CODE;

export function createReauthController() {
  let pending = null; // { info, promise, resolve, reject }
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => { try { fn(pending ? pending.info : null); } catch { /* ignore */ } });

  function request(info = {}) {
    if (pending) return pending.promise; // several requests at once share one confirmation
    let resolve, reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    pending = { info: { reason: info.reason || "critical", action: info.action || null, at: Date.now() }, promise, resolve, reject };
    emit();
    return promise;
  }
  function complete(token) {
    if (!pending) return;
    const p = pending; pending = null; emit();
    p.resolve(token);
  }
  function cancel() {
    if (!pending) return;
    const p = pending; pending = null; emit();
    const e = new Error("Not confirmed.");
    e.reauthCancelled = true;
    p.reject(e);
  }
  const current = () => (pending ? pending.info : null);
  const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
  return { request, complete, cancel, current, subscribe };
}

export const reauth = createReauthController();
export const requestReauth = (info) => reauth.request(info);
export const completeReauth = (token) => reauth.complete(token);
export const cancelReauth = () => reauth.cancel();
