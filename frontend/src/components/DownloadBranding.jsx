import React from "react";
import { Megaphone, Clock, Lock, CheckCircle2 } from "lucide-react";
import { resolveFileUrl } from "../api";

/* =========================================================================
   DOWNLOAD BRANDING — the top of the public download page (/report-download)

     [school logo]      SCHOOL NAME      [government logo]
     ┌───────────────────────────────────────────────────┐
     │  the admin's typed message, in big letters        │
     └───────────────────────────────────────────────────┘
     ┌ Downloads are not open yet. They open on …        ┐   (only when closed)

   `info` is the answer of GET /report-access/info (public, no login):
     { notice, state: "open" | "not_open" | "closed", message, closesAt,
       school: { name, logoUrl, governmentLogoUrl } }

   The message is typed by the admin in Main Examinations → Report Download
   Link → "Message on the download page".

   Props
     info         the /report-access/info answer (null while loading: nothing is drawn)
     showLogos    draw the logo row (default true)
     showStatus   draw the open / closed banner (default true)
     profileHint  extra line in the closed banner: "you can still update your profile"

   Look: matches the dashboard. The admin's message is still the biggest thing on
   the page, but in a calm tinted panel with a 1px outline and an icon chip instead
   of a thick amber frame and glow. Colours come from the theme tokens (each has a
   light AND a dark value), so it stays readable in dark mode without hard-coding
   light colours. Status banners are tinted rows with an icon.
========================================================================= */

const fmtWhen = (iso) => {
  if (!iso) return "";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }); } catch { return ""; }
};

const LOGO = 64;

const CSS = `
.dlb { width: 100%; display: flex; flex-direction: column; gap: 14px; color: var(--text, #1C1917); }
.dlb-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 14px; border-bottom: 1px solid var(--border, #E8E6E2); }
.dlb-logo { flex: 0 0 ${LOGO}px; width: ${LOGO}px; height: ${LOGO}px; display: flex; align-items: center; justify-content: center; }
.dlb-logo img { max-width: 100%; max-height: 100%; object-fit: contain; }
.dlb-name { flex: 1; min-width: 0; text-align: center; font-size: 15px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; line-height: 1.35; overflow-wrap: anywhere; }

.dlb-notice { display: flex; gap: 14px; align-items: flex-start; padding: 18px; border-radius: 14px;
  background: var(--warning-tint, #FCF3E6); border: 1px solid color-mix(in srgb, var(--warning, #B45309) 28%, transparent); }
.dlb-notice-icon { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 10px; flex-shrink: 0;
  background: color-mix(in srgb, var(--warning, #B45309) 14%, transparent); color: var(--warning, #B45309); }
.dlb-notice-tag { margin: 2px 0 6px; font-size: 11.5px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--warning, #B45309); }
.dlb-notice-text { margin: 0; font-size: clamp(19px, 5vw, 25px); font-weight: 600; line-height: 1.4; letter-spacing: -.01em; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--text, #1C1917); }

.dlb-banner { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: 10px; font-size: 14px; line-height: 1.55; color: var(--text, #1C1917); border: 1px solid transparent; }
.dlb-banner svg { flex-shrink: 0; margin-top: 2px; }
.dlb-banner[data-tone="danger"] { background: var(--destructive-tint, #FDEFEF); border-color: color-mix(in srgb, var(--destructive, #DC2626) 22%, transparent); }
.dlb-banner[data-tone="danger"] svg { color: var(--destructive, #DC2626); }
.dlb-banner[data-tone="info"] { background: var(--info-tint, #EDF2FD); border-color: color-mix(in srgb, var(--info, #1D4ED8) 22%, transparent); }
.dlb-banner[data-tone="info"] svg { color: var(--info, #1D4ED8); }
.dlb-banner[data-tone="success"] { background: var(--success-tint, #EAF6EE); border-color: color-mix(in srgb, var(--success, #15803D) 22%, transparent); font-size: 13.5px; padding: 10px 14px; }
.dlb-banner[data-tone="success"] svg { color: var(--success, #15803D); }
.dlb-banner-title { margin: 0 0 2px; font-size: 14.5px; font-weight: 600; }
.dlb-banner-sub { margin-top: 6px; color: var(--text-secondary, #57534E); }
`;

function Logo({ url }) {
  if (!url) return <div className="dlb-logo" aria-hidden="true" />;
  return (
    <div className="dlb-logo">
      <img src={resolveFileUrl(url)} alt="" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />
    </div>
  );
}

export default function DownloadBranding({ info, showLogos = true, showStatus = true, profileHint = false }) {
  if (!info) return null;
  const school = info.school || {};
  const hasLogos = !!(school.logoUrl || school.governmentLogoUrl);
  const notice = String(info.notice || "").trim();
  const state = info.state || "open";
  const closed = state === "closed";

  return (
    <div className="dlb">
      <style>{CSS}</style>
      {showLogos && (hasLogos || school.name) && (
        <div className="dlb-head">
          <Logo url={school.logoUrl} />
          <div className="dlb-name">{school.name}</div>
          <Logo url={school.governmentLogoUrl} />
        </div>
      )}

      {notice && (
        <div className="dlb-notice" role="status">
          <span className="dlb-notice-icon" aria-hidden="true"><Megaphone size={18} /></span>
          <div style={{ minWidth: 0 }}>
            <p className="dlb-notice-tag">Important message</p>
            <p className="dlb-notice-text">{notice}</p>
          </div>
        </div>
      )}

      {showStatus && state !== "open" && (
        <div className="dlb-banner" data-tone={closed ? "danger" : "info"} role="status">
          {closed ? <Lock size={17} aria-hidden="true" /> : <Clock size={17} aria-hidden="true" />}
          <div style={{ minWidth: 0 }}>
            <p className="dlb-banner-title">{closed ? "Downloads are closed" : "Downloads are not open yet"}</p>
            <div>{info.message}</div>
            {profileHint && !closed && (
              <div className="dlb-banner-sub">You can still update your profile details below, so you are ready when downloads open.</div>
            )}
            {profileHint && closed && (
              <div className="dlb-banner-sub">If your profile details are not filled in yet, you can still update them below.</div>
            )}
          </div>
        </div>
      )}

      {showStatus && state === "open" && info.closesAt && (
        <div className="dlb-banner" data-tone="success" role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          <div>Downloads are open now · they close on {fmtWhen(info.closesAt)}.</div>
        </div>
      )}
    </div>
  );
}
