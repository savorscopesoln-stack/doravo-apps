import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { FileWarning, Download, Printer, Phone, Mail, Globe } from "lucide-react";
import { BASE_URL } from "../api";
import { StatusCard, Button, useDashboardStyles } from "../components/dashboard/DashboardKit";
import FeeStructureSheet from "../components/fees/FeeStructureSheet";

/* =========================================================================
   PUBLIC FEE STRUCTURE  —  /f/:school/:code   (no login)

   Opened from the link a school sends parents by SMS, WhatsApp or email, or posts in a group.
   Reads GET {API}/fee-structure/:school/:code with plain fetch: no auth header, no cookies, no
   referrer, so nobody is signed in or out and the portal's 401 handling never runs. The backend
   answers only for a published structure and the same "not found" for everything else.
   Shows the school's letterhead text, the structure, how to pay and a PDF download.
========================================================================= */
const CSS = `
.pfs { min-height: calc(100vh - var(--navbar-h, 0px)); background: var(--bg); color: var(--text); padding: 28px clamp(14px, 4vw, 48px) 48px; }
.pfs-doc { background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow-sm); padding: clamp(18px, 3vw, 34px); display: grid; gap: 22px; }
.pfs-head { display: grid; gap: 4px; text-align: center; padding-bottom: 18px; border-bottom: 1px solid var(--border); }
.pfs-school { font-size: clamp(18px, 2.4vw, 24px); font-weight: 700; letter-spacing: .02em; text-transform: uppercase; }
.pfs-motto { font-size: 13px; font-style: italic; color: var(--primary); }
.pfs-contact { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 16px; font-size: 12.5px; color: var(--text-muted); margin-top: 4px; }
.pfs-contact span { display: inline-flex; align-items: center; gap: 5px; }
.pfs-title { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; }
.pfs-title h1 { margin: 0; font-size: 18px; font-weight: 600; }
.pfs-title p { margin: 2px 0 0; font-size: 13.5px; color: var(--text-secondary); }
.pfs-actions { display: flex; gap: 8px; flex-wrap: wrap; }
@media (max-width: 560px) { .pfs { padding: 12px 8px 32px; } .pfs-doc { padding: 16px 12px; } }
.pfs-foot { font-size: 12px; color: var(--text-muted); text-align: center; }
@media print {
  .pfs { padding: 0; background: #fff; }
  .pfs-doc { border: 0; box-shadow: none; padding: 0; }
  .pfs-actions { display: none; }
}
`;

const dateText = (d) => {
  const x = d ? new Date(d) : null;
  return x && !Number.isNaN(x.getTime()) ? x.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
};

export default function PublicFeeStructure() {
  useDashboardStyles();
  const { school, code } = useParams();
  const [state, setState] = useState({ phase: "loading" });
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const api = `${BASE_URL}/fee-structure/${encodeURIComponent(school || "")}/${encodeURIComponent(code || "")}`;

  useEffect(() => {
    let alive = true;
    const meta = [["robots", "noindex, nofollow"], ["referrer", "no-referrer"]].map(([n, c]) => { const e = document.createElement("meta"); e.name = n; e.content = c; document.head.appendChild(e); return e; });
    fetch(api, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" })
      .then(async (r) => {
        if (r.status === 429) throw Object.assign(new Error("busy"), { busy: true });
        if (!r.ok) throw new Error("http");
        return r.json();
      })
      .then((d) => { if (alive) setState({ phase: d && d.found ? "ready" : "missing", data: d }); })
      .catch((e) => { if (alive) setState({ phase: "error", busy: !!e.busy }); });
    return () => { alive = false; meta.forEach((e) => e.remove()); };
  }, [api]);

  useEffect(() => {
    if (state.phase !== "ready") return undefined;
    const prev = document.title;
    const { school: sc, structure: st } = state.data;
    document.title = `${st.name} fee structure ${st.academic_year}${sc.name ? ` · ${sc.name}` : ""}`;
    return () => { document.title = prev; };
  }, [state]);

  async function download() {
    setDownloadError("");
    setDownloading(true);
    try {
      const r = await fetch(`${api}/pdf`, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
      if (!r.ok) {
        let message = "Could not download the fee structure. Try again.";
        try { message = (await r.json()).message || message; } catch { /* generic */ }
        throw new Error(message);
      }
      const disposition = r.headers.get("content-disposition") || "";
      const name = /filename="?([^"]+)"?/i.exec(disposition)?.[1] || "Fee-structure.pdf";
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (e) {
      setDownloadError(e.message || "Could not download the fee structure.");
    } finally {
      setDownloading(false);
    }
  }

  if (state.phase === "loading") return <StatusCard loading title="Opening the fee structure…" />;
  if (state.phase === "error") {
    return (
      <StatusCard error Icon={FileWarning} title={state.busy ? "Too many requests" : "Could not open the fee structure"}
        message={state.busy ? "Please wait a minute and try again." : "Check your internet connection and try again."}>
        <Button variant="secondary" onClick={() => window.location.reload()}>Try again</Button>
      </StatusCard>
    );
  }
  if (state.phase === "missing") {
    return <StatusCard error Icon={FileWarning} title="This link is no longer available" message="The school may have replaced or withdrawn this fee structure. Ask the school office for the current link." />;
  }

  const { school: sc, structure: st, channels } = state.data;
  return (
    <div className="pfs">
      <style>{CSS}</style>
      <div className="pfs-doc">
        <header className="pfs-head">
          <div className="pfs-school">{sc.name || "Fee structure"}</div>
          {sc.motto && <div className="pfs-motto">"{sc.motto}"</div>}
          <div className="pfs-contact">
            {sc.address && <span>{sc.address}</span>}
            {sc.phone && <span><Phone size={12} />{sc.phone}</span>}
            {sc.email && <span><Mail size={12} />{sc.email}</span>}
            {sc.website && <span><Globe size={12} />{sc.website}</span>}
          </div>
        </header>
        <div className="pfs-title">
          <div>
            <h1>Fee structure {st.academic_year}</h1>
            <p>{st.name}</p>
          </div>
          <div className="pfs-actions">
            <Button variant="primary" Icon={Download} loading={downloading} onClick={download}>Download PDF</Button>
            <Button Icon={Printer} onClick={() => window.print()}>Print</Button>
          </div>
        </div>
        {downloadError && <div className="dc-field-hint" data-tone="danger" role="alert">{downloadError}</div>}
        <FeeStructureSheet structure={st} channels={channels} />
        <div className="pfs-foot">{st.published_at ? `Issued ${dateText(st.published_at)}. ` : ""}For questions about fees, contact the school office.</div>
      </div>
    </div>
  );
}
