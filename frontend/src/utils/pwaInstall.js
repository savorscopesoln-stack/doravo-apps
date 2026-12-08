/* =========================================================
   pwaInstall — "Install Doravo on this phone" (update 8)

   Chrome / Edge / Samsung Internet fire `beforeinstallprompt` once the site
   qualifies (public/manifest.webmanifest + the service worker). It is caught
   here as early as possible (imported by main.jsx) and kept until the Install
   button asks for it. Update 36: Doravo no longer offers this (the real
   Android and Windows apps are offered instead); the offer is still caught
   so the browser's own install bar stays hidden.
========================================================= */
let deferred = null;
let installed = false;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => { try { fn(); } catch { /* ignore */ } });

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // our own button asks, at a moment the person chooses
    deferred = e;
    emit();
  });
  window.addEventListener("appinstalled", () => { installed = true; deferred = null; emit(); });
}

export const canPromptInstall = () => !!deferred;
export const wasInstalled = () => installed;
export const onInstallChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

/** Shows the browser's own install sheet. Resolves "accepted" | "dismissed" | "unavailable". */
export async function promptInstall() {
  if (!deferred) return "unavailable";
  const e = deferred;
  deferred = null;
  emit();
  try {
    await e.prompt();
    const choice = await e.userChoice;
    if (choice?.outcome === "accepted") { installed = true; emit(); return "accepted"; }
    return "dismissed";
  } catch { return "unavailable"; }
}

/* Which instructions to show when the browser can't open its own install sheet. */
export function installPlatform(ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "", touchPoints = typeof navigator !== "undefined" ? navigator.maxTouchPoints || 0 : 0) {
  // Links opened inside WhatsApp, Facebook, Instagram, etc. load in a built-in viewer that can't install anything.
  if (/FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|Snapchat|TikTok|musical_ly|; wv\)/i.test(ua)) return "in-app";
  const iOS = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && touchPoints > 1); // iPadOS reports a Mac
  if (iOS) return /crios|fxios|edgios|opios|opt\//i.test(ua) ? "ios-other" : "ios-safari";
  if (/android/i.test(ua)) return "android";
  return "desktop";
}

/* ---------------------------------------------------------------------------
   The app banner (components/InstallBanner.jsx). A line in the page flow
   under the NavBar, never a popup (UI rule §2). Pure so it is unit-tested.
   Update 36: no more "install this page as an app" (the browser's install box
   or Add to Home Screen). The line links to the REAL apps on GitHub Releases:
   the Android APK on Android phones and the Windows installer on Windows
   computers. iPhone, iPad, Mac and Linux get no line (there is no app for them;
   the site works in the browser). A home-screen copy of the old web app gets
   the line too, so its users move to the real app. Returns null or { platform, mode: "app" },
   platform "android" | "windows"; inAppViewer when the link was opened inside
   WhatsApp / Facebook (their viewers often cannot download a file).
   The browser's own install offer is still caught above (preventDefault), so
   Chrome's mini install bar never appears either.
--------------------------------------------------------------------------- */
export const BANNER_HIDE_KEY = "doravo_install_banner_hidden_until";
export const BANNER_HIDE_DAYS = 3;
const NO_BANNER = /^\/(take-assessment|offline-exams|invigilator|exam|seb|r\/|t\/|force-password-change|reset-password)/i;
const PUBLIC_PAGES = /^\/(login|signin|about|features|pricing|contact|faq)?\/?$/i;
/* The Doravo Core app for Android or Windows (update 25) adds "DoravoApp/<version>" to the user agent.
   It counts as installed: no install line, and no "open this in your browser" advice for its WebView. */
export const NATIVE_APP_UA = /\bDoravoApp\/[\d.]+/;
export function isNativeApp(ua) {
  try {
    const s = ua !== undefined ? ua : (typeof navigator !== "undefined" && navigator.userAgent) || "";
    return NATIVE_APP_UA.test(String(s));
  } catch { return false; }
}

export function installBannerState({ ua = "", touchPoints = 0, path = "/", user = null, hiddenUntil = 0, now = Date.now(), longSession = false } = {}) {
  if (isNativeApp(ua)) return null; // inside the Doravo Core app for Android / Windows (update 25)
  if (Number(hiddenUntil) > now) return null; // "Not now"
  if (NO_BANNER.test(path)) return null; // exams, report links, password pages
  if (user) {
    if (!longSession) return null; // admin / finance / exam-only sign-ins: the app is for students and teachers
  } else if (!PUBLIC_PAGES.test(path)) return null; // signed out: landing and sign-in pages only
  const platform = installPlatform(ua, touchPoints);
  if (platform === "android" || (platform === "in-app" && /android/i.test(ua))) {
    return { platform: "android", mode: "app", inAppViewer: platform === "in-app" };
  }
  if (platform === "desktop" && /Windows NT/i.test(ua)) return { platform: "windows", mode: "app", inAppViewer: false };
  return null; // iPhone, iPad, Mac, Linux: no app to offer
}

export const INSTALL_STEPS = {
  android: ["Tap Download for Android and open Doravo-Core.apk from the notification or from Files, then Downloads.", "Allow installs from this source if the phone asks, then tap Install. If Play Protect asks, tap More details, then Install anyway."],
  windows: ["Click Download for Windows and open Doravo-Core-Setup.exe from Downloads.", "If Windows protected your PC appears, click More info, then Run anyway. Choose Only for me and Install."],
  "in-app": ["This page is open inside another app (WhatsApp, Facebook…), which may not download files.", "Tap the menu (three dots) and choose Open in browser or Open in Chrome, then tap Download for Android."],
};
