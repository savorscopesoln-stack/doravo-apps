/* Run: node scripts/test-offline-pack.mjs   (update 8: installed app — saved copy, confirm-it's-you, install steps) */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createOfflinePack, packable, packKey, ownerOf, scrub, PACK_PREFIX, PACK_INDEX, PACK_MAX_AGE_MS, unreachableError, looksLikePage } from "../src/utils/offlinePack.js";
import { createReauthController, reauthMessage, isReauthError } from "../src/utils/reauth.js";
import { installPlatform, INSTALL_STEPS, installBannerState } from "../src/utils/pwaInstall.js";

let n = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); n++; console.log("  ok  ", name); }
  catch (e) { failed++; console.log("  FAIL", name, "\n      ", e.message); }
};
const memStorage = () => {
  const m = new Map();
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    _m: m,
  };
};

console.log("offlinePack / reauth / install");

await test("allowlist: the screens a student / teacher can open offline", () => {
  for (const u of ["/timetable/student/me", "/api/notifications", "/attendance-checkin/me/history", "/leave-outs/student?studentId=4",
    "/student/marks", "/report-card-source", "/student/positions", "/student-fees/me", "/student/main-exams/dashboard", "/student/main-exams/7/timetable", "/meals/my/4"]) {
    assert.ok(packable(u, "student"), u);
  }
  for (const u of ["/timetable/teacher/me", "/teacher/profile", "/notifications", "/attendance-checkin/staff/me"]) assert.ok(packable(u, "teacher"), u);
  assert.ok(!packable("/timetable/teacher/me", "student"), "rules are per role");
});

await test("never saved: exams, money movement, marks entry, auth; and nothing for admins / finance", () => {
  for (const u of ["/e-assessments", "/e-assessments/5/questions", "/e-assessments/results/5", "/offline-exams/me/today", "/student-fees/me/intents/3",
    "/student-fees/me/pay/mpesa", "/marks/12", "/paper-marks/exams", "/auth/refresh", "/attendance-checkin/me/today", "/lms/courses"]) {
    assert.ok(!packable(u, "student") && !packable(u, "teacher"), u);
  }
  assert.ok(packable("/e-assessments/grading-system", "student"), "grading bands are reference data");
  for (const role of ["admin", "sub_admin", "module_admin", "finance", ""]) assert.ok(!packable("/notifications", role), role);
  assert.equal(ownerOf({ role: "admin", id: 1 }), null);
  assert.equal(ownerOf({ role: "student", id: 4, examOnly: true }), null, "an exam-only session never saves");
  assert.equal(ownerOf({ role: "Student", id: 4, tenant: "eregi" }), "eregi:student:4");
});

await test("keys: inline query and params agree, order does not matter", () => {
  assert.equal(packKey("/student/marks?studentId=4", { reportCard: 1 }), packKey("/api/student/marks", { reportCard: "1", studentId: 4 }));
  assert.notEqual(packKey("/student/marks", { studentId: 4 }), packKey("/student/marks", { studentId: 5 }));
});

await test("save / read for the owner only; another sign-in on the phone wipes the previous person's copy", () => {
  const st = memStorage(); let t = 1000;
  const p = createOfflinePack({ storage: st, now: () => t });
  assert.ok(p.save("d:student:4", "k1", { rows: [1, 2] }, { url: "/student/marks", params: { studentId: 4 } }));
  assert.deepEqual(p.read("d:student:4", "k1").data, { rows: [1, 2] });
  assert.equal(p.read("d:student:5", "k1"), null, "someone else cannot read it");
  assert.deepEqual(p.entries("d:student:4").map((e) => e.url), ["/student/marks"]);
  p.save("d:teacher:9", "k2", { x: 1 });
  assert.equal(p.read("d:student:4", "k1"), null);
  assert.ok(![...st._m.keys()].some((k) => k === PACK_PREFIX + "k1"), "the old body is gone from storage");
  assert.equal(p.lastUpdated("d:teacher:9"), 1000);
});

await test("wipe (sign-out) removes every saved body and the index; nothing else in storage is touched", () => {
  const st = memStorage(); st.setItem("theme", "dark");
  const p = createOfflinePack({ storage: st });
  p.save("d:student:4", "a", [1]); p.save("d:student:4", "b", [2]);
  p.wipe();
  assert.deepEqual([...st._m.keys()], ["theme"]);
  assert.equal(st.getItem(PACK_INDEX), null);
});

await test("secrets are stripped, size caps and the 30-day age limit hold", () => {
  assert.deepEqual(scrub({ name: "A", password: "x", nested: [{ token: "t", ok: 1 }] }), { name: "A", nested: [{ ok: 1 }] });
  const st = memStorage(); let t = 0;
  const p = createOfflinePack({ storage: st, now: () => t, maxChars: 200, maxEntries: 2 });
  assert.equal(p.save("o", "big", "x".repeat(500)), false, "too big: not saved");
  p.save("o", "a", 1); t = 1; p.save("o", "b", 2); t = 2; p.save("o", "c", 3);
  assert.equal(p.read("o", "a"), null, "oldest evicted at the entry cap");
  assert.ok(p.read("o", "c"));
  t = 2 + PACK_MAX_AGE_MS + 1;
  assert.equal(p.read("o", "c"), null, "older than the sign-in: not shown");
});

await test("confirm-it's-you: several waiting requests share ONE panel; complete resolves all, cancel rejects all", async () => {
  const c = createReauthController();
  const seen = [];
  c.subscribe((i) => seen.push(i ? i.action : null));
  const a = c.request({ reason: "critical", action: "vote" });
  const b = c.request({ reason: "critical", action: "marks" });
  assert.equal(a, b);
  assert.equal(c.current().action, "vote");
  c.complete("tok");
  assert.equal(await a, "tok");
  assert.deepEqual(seen, ["vote", null]);
  const d = c.request({ reason: "stale" });
  c.cancel();
  await assert.rejects(d, (e) => e.reauthCancelled === true);
  assert.equal(c.current(), null);
});

await test("panel wording and error detection", () => {
  assert.match(reauthMessage({ reason: "critical", action: "pay_fees" }), /to pay fees/);
  assert.match(reauthMessage({ reason: "stale" }), /12 hours/);
  assert.ok(isReauthError({ response: { status: 401, data: { code: "REAUTH_REQUIRED" } } }));
  assert.ok(!isReauthError({ response: { status: 401, data: { message: "Token expired" } } }), "a dead session is not a confirmation");
});

await test("install steps per platform (iPhone Safari / other iPhone browsers / Android / desktop; iPadOS reports a Mac)", () => {
  assert.equal(installPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604.1"), "ios-safari");
  assert.equal(installPlatform("Mozilla/5.0 (iPhone) CriOS/120 Safari"), "ios-other");
  assert.equal(installPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Safari", 5), "ios-safari");
  assert.equal(installPlatform("Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile"), "android");
  assert.equal(installPlatform("Mozilla/5.0 (Windows NT 10.0) Chrome/120"), "desktop");
  for (const k of Object.keys(INSTALL_STEPS)) assert.equal(INSTALL_STEPS[k].length, 2);
  assert.deepEqual(Object.keys(INSTALL_STEPS).sort(), ["android", "in-app", "windows"]);
  assert.ok(!/Add to Home Screen|Install app/i.test(JSON.stringify(INSTALL_STEPS)), "no more install-this-page steps");
});

await test("service worker v4: the manifest and app icons are cached, school data still never", () => {
  const mod = { exports: {} };
  vm.runInNewContext(fs.readFileSync(new URL("../public/lms-sw.js", import.meta.url), "utf8"), { module: mod, URL });
  const sw = mod.exports;
  const req = (path, mode = "no-cors") => ({ method: "GET", url: "https://x.test" + path, mode, headers: { get: () => null } });
  assert.equal(sw.CACHE, "doravo-lms-shell-v4");
  assert.equal(sw.LIST_URL, "/sw-precache.json");
  assert.equal(sw.classify(req("/manifest.webmanifest"), "https://x.test"), "static");
  assert.equal(sw.classify(req("/assets/app-icon-512.png"), "https://x.test"), "static");
  assert.equal(sw.classify(req("/api/student/marks"), "https://x.test"), null);
  assert.equal(sw.classify(req("/student", "navigate"), "https://x.test"), "shell");
  // update 25: app downloads (/downloads/Doravo-Core.apk) never get the cached app page instead of the file
  assert.equal(sw.classify(req("/downloads/Doravo-Core.apk", "navigate"), "https://x.test"), null);
  assert.equal(sw.classify(req("/downloads/Doravo-Core.apk"), "https://x.test"), null);
});

await test("update 28: on a weak line the saved app opens after 1.5 s instead of 4 s", () => {
  const mod = { exports: {} };
  vm.runInNewContext(fs.readFileSync(new URL("../public/lms-sw.js", import.meta.url), "utf8"), { module: mod, URL });
  const { shellWaitMs } = mod.exports;
  assert.equal(shellWaitMs(undefined), 4000, "no connection info (Firefox, Safari): unchanged");
  assert.equal(shellWaitMs({ effectiveType: "4g", rtt: 80 }), 4000);
  assert.equal(shellWaitMs({ effectiveType: "3g" }), 1500);
  assert.equal(shellWaitMs({ effectiveType: "2g" }), 1500);
  assert.equal(shellWaitMs({ effectiveType: "4g", rtt: 900 }), 1500, "a 4g label with a slow round trip");
  assert.equal(shellWaitMs({ effectiveType: "4g", saveData: true }), 1500);
});

await test("update 9: a sleeping / broken backend counts as unreachable; real refusals do not", () => {
  assert.equal(unreachableError({ code: "ERR_NETWORK" }), true);
  assert.equal(unreachableError({ code: "ECONNABORTED", response: undefined }), true);
  assert.equal(unreachableError({ message: "x" }), true); // no answer at all
  for (const st of [0, 408, 500, 502, 503, 504]) assert.equal(unreachableError({ response: { status: st, data: {} } }), true, String(st));
  assert.equal(unreachableError({ response: { status: 404, data: "<!DOCTYPE html><html>Not Found</html>" } }), true); // host page
  assert.equal(unreachableError({ response: { status: 200, data: "<html><body>Wi-Fi login</body></html>" } }), true); // captive portal
  for (const st of [400, 401, 403, 404, 409, 422, 429]) assert.equal(unreachableError({ response: { status: st, data: { message: "no" } } }), false, String(st));
  assert.equal(unreachableError({ response: { status: 401, data: "<html>" } }), false); // sign-in problems keep their handling
  assert.equal(looksLikePage("  <!doctype html>"), true);
  assert.equal(looksLikePage("[]"), false);
  assert.equal(looksLikePage({ a: 1 }), false);
});

await test("update 36: the line offers the REAL apps (Android APK, Windows installer), never install-this-page", () => {
  const AND = "Mozilla/5.0 (Linux; Android 14; SM-A146P) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
  const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1";
  const IOS_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 CriOS/131.0 Mobile/15E148 Safari/604.1";
  const WA = "Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 WhatsApp";
  const PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36";
  const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15";
  const LINUX = "Mozilla/5.0 (X11; Linux x86_64) Chrome/131.0 Safari/537.36";
  const student = { role: "student" };
  assert.deepEqual(installBannerState({ ua: AND, path: "/login" }), { platform: "android", mode: "app", inAppViewer: false });
  assert.deepEqual(installBannerState({ ua: AND, path: "/", canPrompt: true }), { platform: "android", mode: "app", inAppViewer: false }, "the browser's install box is never used");
  assert.deepEqual(installBannerState({ ua: AND, path: "/student/timetable", user: student, longSession: true }), { platform: "android", mode: "app", inAppViewer: false });
  assert.deepEqual(installBannerState({ ua: AND, path: "/login", standalone: true }), { platform: "android", mode: "app", inAppViewer: false }, "an old home-screen copy moves to the real app");
  assert.deepEqual(installBannerState({ ua: WA, path: "/login" }), { platform: "android", mode: "app", inAppViewer: true });
  assert.deepEqual(installBannerState({ ua: PC, path: "/login" }), { platform: "windows", mode: "app", inAppViewer: false });
  assert.deepEqual(installBannerState({ ua: PC, path: "/" }), { platform: "windows", mode: "app", inAppViewer: false });
  assert.equal(installBannerState({ ua: IOS, path: "/student/timetable", user: student, longSession: true }), null, "no iPhone app");
  assert.equal(installBannerState({ ua: IOS_CHROME, path: "/login" }), null);
  assert.equal(installBannerState({ ua: MAC, path: "/login" }), null);
  assert.equal(installBannerState({ ua: LINUX, path: "/login" }), null);
  assert.equal(installBannerState({ ua: `${AND} DoravoApp/1.5.0`, path: "/login" }), null, "inside the app");
  assert.equal(installBannerState({ ua: `${PC} DoravoApp/1.5.0`, path: "/login" }), null);
  assert.equal(installBannerState({ ua: AND, path: "/login", hiddenUntil: Date.now() + 1000 }), null); // Not now
  assert.notEqual(installBannerState({ ua: AND, path: "/login", hiddenUntil: Date.now() - 1000 }), null); // Not now has run out
  assert.equal(installBannerState({ ua: AND, path: "/admin", user: { role: "admin" }, longSession: false }), null); // admin / finance
  assert.equal(installBannerState({ ua: PC, path: "/take-assessment/12", user: student, longSession: true }), null); // never in an exam
  assert.equal(installBannerState({ ua: AND, path: "/r/abc" }), null); // report link
  assert.equal(installBannerState({ ua: AND, path: "/student" }), null); // signed out on an inner page
  assert.equal(installPlatform(WA), "in-app");
});


await test("update 25: the Doravo Core app for Android / Windows counts as installed (no install line, no open-in-browser advice)", async () => {
  const { isNativeApp } = await import("../src/utils/pwaInstall.js");
  const APP = "Mozilla/5.0 (Linux; Android 14; SM-A145F Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 DoravoApp/1.0.0 (Android)";
  const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) DoravoCore/1.0.0 Chrome/138.0 Electron/37.2.0 Safari/537.36 DoravoApp/1.0.0 (Windows)";
  assert.equal(installBannerState({ ua: APP, path: "/login" }), null); // a plain WebView would otherwise be "in-app"
  assert.equal(installBannerState({ ua: WIN, path: "/", canPrompt: true }), null);
  assert.equal(isNativeApp(APP), true);
  assert.equal(isNativeApp(WIN), true);
  assert.equal(isNativeApp("Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile Safari/537.36"), false);
  assert.deepEqual(installBannerState({ ua: "Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile Safari/537.36", path: "/login" }), { platform: "android", mode: "app", inAppViewer: true });
});

await test("update 30: apps older than 1.2.0 are asked to install the new version once; newer apps update themselves", async () => {
  const { appFromUserAgent, appReinstallNotice, versionBelow } = await import("../src/utils/appUpdate.js");
  const ua = (v, p) => `Mozilla/5.0 (X) Chrome/131.0 Safari/537.36 DoravoApp/${v} (${p})`;
  assert.deepEqual(appFromUserAgent(ua("1.1.0", "Android")), { version: "1.1.0", platform: "Android" });
  assert.equal(appFromUserAgent("Mozilla/5.0 Chrome/131.0"), null);
  assert.ok(versionBelow("1.1.0", "1.2.0") && versionBelow("1.9", "1.10") && !versionBelow("1.2.0", "1.2.0") && !versionBelow("2.0.0", "1.2.0"));
  const a = appReinstallNotice(ua("1.0.0", "Android"));
  assert.equal(a.links.length, 1);
  assert.match(a.links[0].href, /^https:\/\/github\.com\/savorscopesoln-stack\/doravo-apps\/releases\/latest\/download\/Doravo-Core\.apk$/);
  const w = appReinstallNotice(ua("1.1.0", "Windows"));
  assert.deepEqual(w.links.map((l) => l.href.split("/").pop()), ["Doravo-Core-Setup.exe", "Doravo-Core-Portable.exe"]);
  assert.equal(appReinstallNotice(ua("1.2.0", "Android")), null);
  assert.equal(appReinstallNotice(ua("1.3.1", "Windows")), null);
  assert.equal(appReinstallNotice("Mozilla/5.0 (iPhone) Safari"), null);
  // the website forwards the apps' update requests and the old download link to the newest GitHub release
  const vercel = JSON.parse(fs.readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const gh = "https://github.com/savorscopesoln-stack/doravo-apps/releases/latest/download/:file";
  assert.ok(vercel.redirects.some((r) => r.source.startsWith("/app-updates/:platform(android|windows)/") && r.destination === gh && r.permanent === false));
  assert.ok(vercel.redirects.some((r) => r.source.startsWith("/downloads/") && r.source.includes("Doravo-Core\\.apk") && r.destination === gh));
  assert.ok(!fs.existsSync(new URL("../public/downloads/Doravo-Core.apk", import.meta.url)), "the APK is no longer copied into the website");
});

await test("1.3.0: the landing page reads each app's version from the newest GitHub release", async () => {
  const { appsFromRelease, fetchAppRelease, formatSize, APP_RELEASE_API } = await import("../src/utils/appUpdate.js");
  const asset = (name, size) => ({ name, size });
  // the live v1.2.0 release (versioned file names, notes without the versions line)
  const v120 = { tag_name: "v1.2.0", draft: false, prerelease: false, body: "better perfomance", published_at: "2026-12-07T09:19:19Z", html_url: "https://github.com/x",
    assets: [asset("Doravo-Core-1.2.0-portable.exe", 103020048), asset("Doravo-Core-1.2.0.apk", 198616), asset("Doravo-Core-Portable.exe", 103020048),
      asset("Doravo-Core-Setup-1.2.0.exe", 113449716), asset("Doravo-Core-Setup.exe", 113449716), asset("Doravo-Core.apk", 198616), asset("latest.yml", 351)] };
  assert.deepEqual(appsFromRelease(v120).apps, { android: { version: "1.2.0", size: "0.2 MB" }, windows: { version: "1.2.0", size: "108 MB" }, portable: { version: "1.2.0", size: "98 MB" } });
  // only Android raised: Windows files carried over from 1.2.0 keep their own version
  const mixed = { tag_name: "v1.3.0", body: "Faster\n\nApp versions: Android 1.3.0, Windows 1.2.0.",
    assets: [asset("Doravo-Core-1.3.0.apk", 219096), asset("Doravo-Core-Setup-1.2.0.exe", 1), asset("Doravo-Core-1.2.0-portable.exe", 1)] };
  const m = appsFromRelease(mixed).apps;
  assert.equal(m.android.version, "1.3.0"); assert.equal(m.windows.version, "1.2.0"); assert.equal(m.portable.version, "1.2.0");
  // no versioned names: the notes' line, then the tag
  assert.equal(appsFromRelease({ tag_name: "v1.4.0", body: "App versions: Android 1.4.0, Windows 1.3.5.", assets: [asset("Doravo-Core.apk", 5)] }).apps.windows.version, "1.3.5");
  assert.equal(appsFromRelease({ tag_name: "v1.4.0", body: "", assets: [] }).apps.android.version, "1.4.0");
  assert.equal(appsFromRelease({ tag_name: "v2.0.0", draft: true, assets: [] }), null);
  assert.equal(appsFromRelease({ message: "Not Found" }), null);
  assert.equal(formatSize(0), ""); assert.equal(formatSize(219096), "0.2 MB");
  // fetched at most once an hour; null (static fallback) when GitHub fails
  const store = new Map(); const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  let calls = 0;
  const ok = async (url) => { calls++; assert.equal(url, APP_RELEASE_API); return { ok: true, json: async () => v120 }; };
  assert.equal((await fetchAppRelease({ fetchImpl: ok, storage, now: 1000 })).apps.android.version, "1.2.0");
  await fetchAppRelease({ fetchImpl: ok, storage, now: 1000 + 30 * 60 * 1000 });
  assert.equal(calls, 1);
  await fetchAppRelease({ fetchImpl: ok, storage, now: 1000 + 61 * 60 * 1000 });
  assert.equal(calls, 2);
  assert.equal(await fetchAppRelease({ fetchImpl: async () => ({ ok: false, status: 403 }), storage: null }), null);
  assert.equal(await fetchAppRelease({ fetchImpl: async () => { throw new Error("offline"); }, storage: null }), null);
});

await test("update 9: the build lists every app file for the phone (dist/sw-precache.json, public files only)", () => {
  const f = new URL("../dist/sw-precache.json", import.meta.url);
  if (!fs.existsSync(f)) { console.log("        (skipped: run npm run build first)"); return; }
  const list = JSON.parse(fs.readFileSync(f, "utf8"));
  assert.ok(Array.isArray(list.files) && list.files.length > 50);
  assert.ok(list.files.some((x) => /^\/assets\/index-[^/]+\.js$/.test(x)));
  assert.ok(list.files.includes("/manifest.webmanifest"));
  assert.equal(list.files.filter((x) => /^\/(api|uploads|templates|offline-exams)\//.test(x)).length, 0);
});

console.log(`\n${n} passed, ${failed} failed`);
if (failed) process.exit(1);
