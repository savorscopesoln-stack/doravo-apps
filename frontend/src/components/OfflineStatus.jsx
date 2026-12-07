import React, { useEffect, useState } from "react";
import { WifiOff, RefreshCw, CheckCircle2 } from "lucide-react";
import { offlinePack, packOwner, offlineSchool } from "../api";
import { syncOfflinePack } from "../utils/appSession";

/* =========================================================
   OFFLINE LINE (update 8)
   One thin line under the NavBar, in the page flow (no popup), for
   signed-in students and teachers:
     offline        "You're offline. Showing what was saved on this phone. Last updated …"
     saved copy     same line when the server was too slow and a saved copy is on screen
     back online    "Back online. Updating your saved information…" -> "Up to date" (then hides)
   Admin and finance sessions never see it (nothing is saved for them).
========================================================= */
const CSS = `
.ofs { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 16px; font-size: 13px; line-height: 1.4; color: var(--text-secondary); background: var(--warning-tint, color-mix(in srgb, orange 12%, var(--bg))); border-bottom: 1px solid var(--border); }
.ofs[data-tone="info"] { background: var(--info-tint, color-mix(in srgb, #2563eb 10%, var(--bg))); }
.ofs[data-tone="success"] { background: var(--success-tint, color-mix(in srgb, #16a34a 10%, var(--bg))); }
.ofs strong { color: var(--text); font-weight: 600; }
.ofs-spin { animation: ofs-spin 1s linear infinite; }
@keyframes ofs-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .ofs-spin { animation: none; } }
`;

const fmtSaved = (t, now = Date.now()) => {
  if (!t) return "";
  const d = new Date(t);
  const sameDay = new Date(now).toDateString() === d.toDateString();
  const time = d.toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" });
  return sameDay ? `today, ${time}` : `${d.toLocaleDateString("en-KE", { day: "numeric", month: "short" })}, ${time}`;
};

export default function OfflineStatus() {
  const [offline, setOffline] = useState(typeof navigator !== "undefined" && navigator.onLine === false);
  const [deviceCopyAt, setDeviceCopyAt] = useState(null);
  const [phase, setPhase] = useState(null); // null | "syncing" | "done"
  const owner = packOwner();

  useEffect(() => {
    const goOff = () => { setOffline(true); setPhase(null); };
    const goOn = () => {
      setOffline(false);
      setDeviceCopyAt(null); // copies shown while offline are not a server problem
      if (!packOwner()) return;
      setPhase("syncing");
      syncOfflinePack().finally(() => { setDeviceCopyAt(null); setPhase("done"); setTimeout(() => setPhase(null), 4000); });
    };
    const copy = (e) => setDeviceCopyAt(e.detail?.savedAt || Date.now());
    window.addEventListener("offline", goOff);
    window.addEventListener("online", goOn);
    window.addEventListener("doravo:device-copy", copy);
    return () => { window.removeEventListener("offline", goOff); window.removeEventListener("online", goOn); window.removeEventListener("doravo:device-copy", copy); };
  }, []);

  if (!owner) return null;
  // Update 10: a teacher on an approved offline computer gets that computer's line instead (components/OfflineSchoolBar.jsx).
  if (offlineSchool.activeFor((() => { try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; } })())) return null;

  if (offline || deviceCopyAt) {
    const last = offlinePack.lastUpdated(owner);
    return (
      <div className="ofs" role="status" aria-live="polite">
        <style>{CSS}</style>
        <WifiOff size={15} aria-hidden="true" />
        <span>
          <strong>{offline ? "You're offline." : "The server is not answering."}</strong>{" "}
          {last ? <>Showing what was saved on this phone. Last updated {fmtSaved(deviceCopyAt && !offline ? deviceCopyAt : last)}.</> : "Nothing has been saved on this phone yet. Open your pages once while online."}
          {" "}Changes, payments and exams need the internet.
        </span>
      </div>
    );
  }
  if (phase === "syncing") {
    return (
      <div className="ofs" data-tone="info" role="status" aria-live="polite">
        <style>{CSS}</style>
        <RefreshCw size={15} className="ofs-spin" aria-hidden="true" />
        <span><strong>Back online.</strong> Updating your saved information…</span>
      </div>
    );
  }
  if (phase === "done") {
    return (
      <div className="ofs" data-tone="success" role="status" aria-live="polite">
        <style>{CSS}</style>
        <CheckCircle2 size={15} aria-hidden="true" />
        <span><strong>Up to date.</strong> Your saved information was refreshed.</span>
      </div>
    );
  }
  return null;
}
