import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ShieldCheck, ShieldAlert, ShieldX } from "lucide-react";
import { BASE_URL } from "../api";
import { StatusCard, Button } from "../components/dashboard/DashboardKit";

/* Public fee-receipt verification at /verify/receipt/:school/:code (round 7). No login: the code printed on the
   receipt (and in its QR code) is the credential. Reads GET {API}/fees-verify/:school/:code with plain fetch
   (no auth header, no cookies, no referrer). Shows only what the school agreed to publish: genuine or not,
   receipt no., amount, date, channel, school and a masked student name. */

const money = (n, cur = "KES") => `${cur} ${Number(n || 0).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const when = (d) => { const t = d ? new Date(d) : null; return t && !Number.isNaN(t.getTime()) ? t.toLocaleString("en-KE", { timeZone: "Africa/Nairobi", dateStyle: "medium", timeStyle: "short" }) : "—"; };
const pretty = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/(.{4})(?=.)/g, "$1-");

function Result({ school, code }) {
  const [state, setState] = useState({ phase: "loading" });
  useEffect(() => {
    let alive = true;
    const meta = [["robots", "noindex, nofollow"], ["referrer", "no-referrer"]].map(([n, c]) => { const e = document.createElement("meta"); e.name = n; e.content = c; document.head.appendChild(e); return e; });
    fetch(`${BASE_URL}/fees-verify/${encodeURIComponent(school)}/${encodeURIComponent(code)}`, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" })
      .then(async (r) => {
        if (r.status === 429) throw Object.assign(new Error("busy"), { busy: true });
        if (!r.ok) throw new Error("http");
        return r.json();
      })
      .then((d) => { if (alive) setState({ phase: "done", data: d }); })
      .catch((e) => { if (alive) setState({ phase: "error", busy: !!e.busy }); });
    return () => { alive = false; meta.forEach((e) => e.remove()); };
  }, [school, code]);

  if (state.phase === "loading") return <StatusCard loading title="Checking receipt" message={`Code ${pretty(code)}`} />;
  if (state.phase === "error") {
    return (
      <StatusCard error title={state.busy ? "Too many checks" : "Could not check this receipt"}
        message={state.busy ? "Please wait a minute and try again." : "Check your internet connection and try again."}>
        <Button variant="secondary" onClick={() => window.location.reload()}>Try again</Button>
      </StatusCard>
    );
  }
  const d = state.data || {};
  if (!d.valid) {
    return (
      <StatusCard error Icon={ShieldX} title="No matching receipt"
        message="This code does not match any receipt issued by the school. Check the code on the receipt, or contact the school fees office.">
        <CodeForm school={school} initial={code} />
      </StatusCard>
    );
  }
  const reversed = d.status === "reversed";
  const rows = [
    ["Receipt no.", d.receiptNo],
    ["Amount", money(d.amount, d.currency)],
    ["Date paid", when(d.paidAt)],
    ["Channel", [d.channel, d.institution].filter(Boolean).join(" · ")],
    ["Student", d.holder || "—"],
  ];
  return (
    <StatusCard Icon={reversed ? ShieldAlert : ShieldCheck} title={d.school ? `${d.school}` : "Fee receipt"}
      message={reversed ? "The school reversed this payment. The printed receipt must not be accepted." : "This receipt was issued by the school. Compare the details below with the printed receipt."}>
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
        <span className="dc-badge" data-tone={reversed ? "danger" : "success"} style={{ fontSize: 13, height: 26, padding: "0 12px" }}>
          {reversed ? "Reversed: not valid" : "Genuine receipt"}
        </span>
      </div>
      <dl aria-label="Receipt details" style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "8px 16px", margin: 0, textAlign: "left", fontSize: 14 }}>
        {rows.map(([k, v]) => (
          <React.Fragment key={k}>
            <dt className="dc-muted">{k}</dt>
            <dd className="dc-num" style={{ margin: 0, fontWeight: 600, wordBreak: "break-word" }}>{v}</dd>
          </React.Fragment>
        ))}
      </dl>
      <p className="dc-muted" style={{ fontSize: 12.5, margin: "16px 0 0" }}>If any detail differs from the printed receipt, the receipt has been altered.</p>
    </StatusCard>
  );
}

function CodeForm({ school, initial = "" }) {
  const navigate = useNavigate();
  const [val, setVal] = useState(pretty(initial));
  const clean = val.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (clean.length === 12) navigate(`/verify/receipt/${encodeURIComponent(school)}/${clean}`); }}
      style={{ display: "grid", gap: 8, textAlign: "left" }}>
      <label className="dc-field">
        <span className="dc-field-label">Verification code</span>
        <input className="dc-input dc-num" value={val} onChange={(e) => setVal(e.target.value)} placeholder="XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} maxLength={16} style={{ letterSpacing: 1 }} />
      </label>
      <Button type="submit" variant="primary" disabled={clean.length !== 12}>Check receipt</Button>
    </form>
  );
}

export default function VerifyReceipt() {
  const { school = "", code = "" } = useParams();
  if (!code) {
    return (
      <StatusCard Icon={ShieldCheck} title="Verify a fee receipt" message="Enter the verification code printed under the QR code on the receipt.">
        <CodeForm school={school} />
      </StatusCard>
    );
  }
  // Keyed so a new code starts from a clean "loading" state.
  return <Result key={`${school}/${code}`} school={school} code={code} />;
}
