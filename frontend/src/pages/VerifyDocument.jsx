import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ShieldCheck, ShieldAlert, ShieldX } from "lucide-react";
import { BASE_URL } from "../api";
import { StatusCard, Button } from "../components/dashboard/DashboardKit";

/* Public document verification at /verify/doc/:school/:code (update 16). No login: the code printed on the
   document (and in its QR code) is the credential. Works for report cards, transcripts, exam reports,
   progress reports and every other document issued through the document registry.
   Reads GET {API}/doc-verify/:school/:code with plain fetch (no auth header, no cookies, no referrer).
   Shows only what the school chose to publish, plus the bead fingerprint, which must match the bead border
   of the printed document. */

const BEADS = ["#B5502B", "#D9A23A", "#1F4D3A", "#F4EBDD"]; // same order as backend utils/docKit/theme.js BEAD_COLOURS
const when = (d) => { const t = d ? new Date(d) : null; return t && !Number.isNaN(t.getTime()) ? t.toLocaleString("en-GB", { timeZone: "Africa/Nairobi", dateStyle: "medium", timeStyle: "short" }) : "—"; };
const pretty = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/(.{4})(?=.)/g, "$1-");

export function Fingerprint({ seq = [], height = 18 }) {
  const u = height * 1.6, w = u * seq.length, d = height * 0.18;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} width="100%" role="img" aria-label="Document fingerprint"
      style={{ maxWidth: w, display: "block", margin: "0 auto", background: "#1C1917", borderRadius: 3 }}>
      {seq.map((k, i) => {
        const x = i * u, col = BEADS[k] || BEADS[0];
        return (
          <g key={i}>
            <path d={`M${x} ${height / 2}L${x + u / 2} 0L${x + u} ${height / 2}L${x + u / 2} ${height}Z`} fill={col} />
            <path d={`M${x + u / 2 - d} ${height / 2}L${x + u / 2} ${height * 0.32}L${x + u / 2 + d} ${height / 2}L${x + u / 2} ${height * 0.68}Z`} fill={k === 3 ? "#1F4D3A" : "#FFFFFF"} />
          </g>
        );
      })}
    </svg>
  );
}

function Result({ school, code }) {
  const [state, setState] = useState({ phase: "loading" });
  useEffect(() => {
    let alive = true;
    const meta = [["robots", "noindex, nofollow"], ["referrer", "no-referrer"]].map(([n, c]) => { const e = document.createElement("meta"); e.name = n; e.content = c; document.head.appendChild(e); return e; });
    fetch(`${BASE_URL}/doc-verify/${encodeURIComponent(school)}/${encodeURIComponent(code)}`, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" })
      .then(async (r) => {
        if (r.status === 429) throw Object.assign(new Error("busy"), { busy: true });
        if (!r.ok) throw new Error("http");
        return r.json();
      })
      .then((d) => { if (alive) setState({ phase: "done", data: d }); })
      .catch((e) => { if (alive) setState({ phase: "error", busy: !!e.busy }); });
    return () => { alive = false; meta.forEach((e) => e.remove()); };
  }, [school, code]);

  if (state.phase === "loading") return <StatusCard loading title="Checking document" message={`Code ${pretty(code)}`} />;
  if (state.phase === "error") {
    return (
      <StatusCard error title={state.busy ? "Too many checks" : "Could not check this document"}
        message={state.busy ? "Please wait a minute and try again." : "Check your internet connection and try again."}>
        <Button variant="secondary" onClick={() => window.location.reload()}>Try again</Button>
      </StatusCard>
    );
  }
  const d = state.data || {};
  if (!d.valid) {
    return (
      <StatusCard error Icon={ShieldX} title="No matching document"
        message="This code does not match any document issued by the school. Check the code under the QR code, or contact the school office.">
        <CodeForm school={school} initial={code} />
      </StatusCard>
    );
  }
  const revoked = d.status === "revoked";
  const rows = [["Document", d.title], ["Document no.", d.docNo], ["Issued", when(d.issuedAt)], ...(d.holder ? [["Holder", d.holder]] : []), ...(Array.isArray(d.lines) ? d.lines : [])];
  return (
    <StatusCard Icon={revoked ? ShieldAlert : ShieldCheck} title={d.school || "School document"}
      message={revoked ? "The school revoked this document. The printed copy must not be accepted." : "This document was issued by the school. Compare the details below with the printed copy."}>
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
        <span className="dc-badge" data-tone={revoked ? "danger" : "success"} style={{ fontSize: 13, height: 26, padding: "0 12px" }}>
          {revoked ? "Revoked: not valid" : "Genuine document"}
        </span>
      </div>
      <dl aria-label="Document details" style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "8px 16px", margin: 0, textAlign: "left", fontSize: 14 }}>
        {rows.map(([k, v], i) => (
          <React.Fragment key={`${k}-${i}`}>
            <dt className="dc-muted">{k}</dt>
            <dd className="dc-num" style={{ margin: 0, fontWeight: 600, wordBreak: "break-word" }}>{v}</dd>
          </React.Fragment>
        ))}
      </dl>
      <p className="dc-muted" style={{ fontSize: 12.5, margin: "16px 0 6px", textAlign: "left" }}>Fingerprint: the bead border on the printed document must show this same colour sequence.</p>
      <Fingerprint seq={d.fingerprint || []} />
      <p className="dc-muted" style={{ fontSize: 12.5, margin: "14px 0 0" }}>If any detail differs from the printed copy, the document has been altered.</p>
    </StatusCard>
  );
}

function CodeForm({ school, initial = "" }) {
  const navigate = useNavigate();
  const [val, setVal] = useState(pretty(initial));
  const clean = val.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (clean.length === 12) navigate(`/verify/doc/${encodeURIComponent(school)}/${clean}`); }}
      style={{ display: "grid", gap: 8, textAlign: "left" }}>
      <label className="dc-field">
        <span className="dc-field-label">Verification code</span>
        <input className="dc-input dc-num" value={val} onChange={(e) => setVal(e.target.value)} placeholder="XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} maxLength={16} style={{ letterSpacing: 1 }} />
      </label>
      <Button type="submit" variant="primary" disabled={clean.length !== 12}>Check document</Button>
    </form>
  );
}

export default function VerifyDocument() {
  const { school = "", code = "" } = useParams();
  if (!code) {
    return (
      <StatusCard Icon={ShieldCheck} title="Verify a school document" message="Enter the verification code printed next to the QR code on the report card, transcript or report.">
        <CodeForm school={school} />
      </StatusCard>
    );
  }
  return <Result key={`${school}/${code}`} school={school} code={code} />;
}
