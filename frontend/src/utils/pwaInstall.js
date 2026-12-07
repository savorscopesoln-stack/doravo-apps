/* =========================================================
   pwaInstall — "Install Doravo on this phone" (update 8)

   Chrome / Edge / Samsung Internet fire `beforeinstallprompt` once the site
   qualifies (public/manifest.webmanifest + the service worker). It is caught
   here as early as possible (imported by main.jsx) and kept until the Install
   button asks for it. iPhone / iPad Safari has no such event: the card shows
   the two "Add to Home Screen" steps instead. It is a web app on the home
   screen (no store, no APK); it updates itself with every release.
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
   The install banner (components/InstallBanner.jsx). A line in the page flow
   under the NavBar, never a popup (UI rule §2). Pure so it is unit-tested.
   Update 10: every platform gets the same "Install now" button. Returns null (no
   banner) or { platform, mode }:
     mode "prompt"  the browser can open its own install box: one tap installs
     mode "steps"   iPhone / iPad, in-app viewers, Android before Chrome offers the
                    box: the tap shows the two short steps right under the button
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

export function installBannerState({ ua = "", touchPoints = 0, standalone = false, path = "/", user = null, canPrompt = false, hiddenUntil = 0, now = Date.now(), longSession = false } = {}) {
  if (standalone) return null; // already opened from the home screen
  if (isNativeApp(ua)) return null; // inside the Doravo Core app for Android / Windows (update 25)
  if (Number(hiddenUntil) > now) return null; // "Not now"
  if (NO_BANNER.test(path)) return null; // exams, report links, password pages
  if (user) {
    if (!longSession) return null; // admin / finance / exam-only sign-ins: the app is for students and teachers
  } else if (!PUBLIC_PAGES.test(path)) return null; // signed out: landing and sign-in pages only
  const platform = installPlatform(ua, touchPoints);
  if (platform === "desktop") return canPrompt ? { platform, mode: "prompt" } : null; // computers: only where Chrome/Edge offer it
  if (platform === "android" && canPrompt) return { platform, mode: "prompt" };
  return { platform, mode: "steps" };
}

export const INSTALL_STEPS = {
  "ios-safari": ["Tap the Share button at the bottom of Safari (the square with an arrow).", "Choose Add to Home Screen, then Add."],
  "ios-other": ["Tap the Share button (in the address bar, or in the browser menu).", "Choose Add to Home Screen, then Add. Can't see it? Open this page in Safari and do the same there."],
  "in-app": ["This page is open inside another app (WhatsApp, Facebook…), which can't install apps.", "Tap the menu (three dots) and choose Open in browser, Open in Chrome or Open in Safari, then install from there."],
  android: ["Open the browser menu (the three dots at the top right).", "Choose Install app or Add to Home screen, then Install."],
  desktop: ["In Chrome or Edge, click the install icon at the right end of the address bar.", "Or open the browser menu and choose Install Doravo."],
};
