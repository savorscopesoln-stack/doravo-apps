/* The Doravo Core apps for Android and Windows (update 30).
   From version 1.2.0 the apps update themselves (apps/README-APPS.md, "In-app updates").
   Apps older than that cannot, so the website, which they show, asks their users to install the new
   version once. Pure functions: tested in scripts/test-offline-pack.mjs. */
import { APP_DOWNLOADS, APP_SELF_UPDATING, APP_VERSION } from "../config/landingContent.js";

/** "DoravoApp/1.1.0 (Android)" at the end of the user agent -> { version, platform } or null. */
export function appFromUserAgent(ua) {
  const m = /\bDoravoApp\/(\d+(?:\.\d+){0,3})\s*\((Android|Windows)\)/.exec(String(ua || ""));
  return m ? { version: m[1], platform: m[2] } : null;
}

export function versionBelow(a, b) {
  const x = String(a).split(".").map((n) => parseInt(n, 10) || 0);
  const y = String(b).split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  }
  return false;
}

/** For an app that cannot update itself: what to show. Otherwise null. */
export function appReinstallNotice(ua) {
  const app = appFromUserAgent(ua);
  if (!app || !versionBelow(app.version, APP_SELF_UPDATING)) return null;
  const byId = Object.fromEntries(APP_DOWNLOADS.map((d) => [d.id, d]));
  return app.platform === "Android"
    ? { ...app, latest: APP_VERSION, links: [{ label: "Download the update", href: byId.android.href }] }
    : { ...app, latest: APP_VERSION, links: [{ label: "Download the installer", href: byId.windows.href }, { label: "Portable version", href: byId.portable.href }] };
}
