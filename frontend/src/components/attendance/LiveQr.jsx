/* The classroom QR. Asks the server for the current code and refreshes it every rotation
   (default 20 s), so a photo of the code sent to a friend stops working almost at once.
   The QR holds a link — a phone's camera app opens the check-in page directly.
   When the location check is off (the default) the server also sends a 4-digit passcode that
   changes with the code; it is shown large under the QR and students type it after scanning. */
import React, { useEffect, useRef, useState } from "react";
import * as qrMod from "react-qr-code";
import { ATT_BASE, checkinLink, errMsg, timeOf, attGet } from "../../utils/attendanceCheckin";

/* react-qr-code is CommonJS: in a Vite production build the default import can be the whole module
   object instead of the component (React error #130). Same safe pick as components/QRCode.jsx. */
const isComponent = (c) => typeof c === "function" || (c && typeof c === "object" && "$$typeof" in c);
const QRCode = [qrMod.QRCode, qrMod.default?.QRCode, qrMod.default?.default, qrMod.default, qrMod].find(isComponent);

export default function LiveQr({ sessionId, size = 260, onState }) {
  const [qr, setQr] = useState(null);
  const [error, setError] = useState("");
  const [left, setLeft] = useState(0);
  const timer = useRef(null);
  const tickRef = useRef(null);
  const onStateRef = useRef(onState);
  onStateRef.current = onState;

  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const r = await attGet(`${ATT_BASE}/sessions/${sessionId}/qr`);
        if (!live) return;
        setQr(r.data);
        setError("");
        if (onStateRef.current) onStateRef.current(r.data.state);
        if (r.data.code) {
          setLeft(r.data.expiresIn);
          timer.current = setTimeout(load, Math.max(1, r.data.expiresIn) * 1000 + 150);
        } else {
          timer.current = setTimeout(load, 15000);
        }
      } catch (e) {
        if (!live) return;
        setError(errMsg(e, "The code could not be loaded."));
        timer.current = setTimeout(load, 5000);
      }
    };
    load();
    tickRef.current = setInterval(() => setLeft((l) => (l > 0 ? l - 1 : 0)), 1000);
    return () => { live = false; clearTimeout(timer.current); clearInterval(tickRef.current); };
  }, [sessionId]);

  const frame = { width: size + 32, minHeight: size + 32, display: "grid", placeItems: "center", background: "#FFFFFF", borderRadius: 14, border: "1px solid var(--border)", padding: 16, boxSizing: "border-box" };

  if (error && !qr) return <div style={{ ...frame, color: "var(--destructive)", fontSize: 13, textAlign: "center" }}>{error}</div>;
  if (!qr) return <div style={{ ...frame, color: "#6B7280", fontSize: 13 }}>Loading code…</div>;
  if (!qr.code) {
    return (
      <div style={{ ...frame, color: "#374151", fontSize: 14, textAlign: "center", lineHeight: 1.5 }}>
        {qr.state === "scheduled" ? <>Opens at <b>{timeOf(qr.opens_at)}</b>.<br />The code appears here then.</> : <>This register is closed.<br />Reopen it to show the code.</>}
      </div>
    );
  }
  const pinSize = Math.round(Math.min(96, Math.max(34, size * 0.19)));
  return (
    <div style={{ display: "grid", justifyItems: "center", gap: 10 }}>
      <div style={frame}>
        {QRCode ? <QRCode value={checkinLink(qr.code)} size={size} level="M" bgColor="#FFFFFF" fgColor="#0B0F19" /> : <code>{qr.code}</code>}
      </div>
      {qr.passcode && (
        <div
          role="group"
          aria-label={`Passcode ${qr.passcode.split("").join(" ")}`}
          style={{ width: size + 32, boxSizing: "border-box", border: "1px solid var(--border)", borderRadius: 14, background: "var(--card, #FFFFFF)", padding: "10px 16px 12px", textAlign: "center" }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--text-muted)" }}>Passcode</div>
          <div style={{ fontSize: pinSize, lineHeight: 1.1, fontWeight: 700, letterSpacing: "0.22em", paddingLeft: "0.22em", fontVariantNumeric: "tabular-nums", color: "var(--text)" }}>
            {qr.passcode}
          </div>
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--text-muted)" }} aria-live="off">
        <span style={{ width: 120, height: 4, borderRadius: 4, background: "var(--border)", overflow: "hidden", display: "inline-block" }}>
          <span style={{ display: "block", height: "100%", width: `${Math.round((left / (qr.rotate || 20)) * 100)}%`, background: "var(--primary)", transition: "width 1s linear" }} />
        </span>
        New code{qr.passcode ? " and passcode" : ""} in {left}s
      </div>
    </div>
  );
}
