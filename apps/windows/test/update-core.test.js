/* node test/update-core.test.js — checks the parts of the updater that do not need Electron (update 30). */
"use strict";
const assert = require("assert");
const core = require("../app/update-core");
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

t("version order", () => {
  assert.ok(core.isNewer("1.2.0", "1.1.0"));
  assert.ok(core.isNewer("1.10.0", "1.9.9"));
  assert.ok(core.isNewer("v2.0.0", "1.99.99"));
  assert.ok(!core.isNewer("1.2.0", "1.2.0"));
  assert.ok(!core.isNewer("1.1.9", "1.2.0"));
  assert.ok(core.isNewer("1.2.0", "1.2.0-beta.1"));
  assert.ok(!core.isNewer("1.2.0-beta.1", "1.2.0"));
  assert.ok(core.isNewer("1.2.1", "1.2"));
});

const good = { version: "1.2.0", file: "Doravo-Core-1.2.0-portable.exe", size: 103809024,
  url: "https://github.com/savorscopesoln-stack/doravo-apps/releases/download/v1.2.0/Doravo-Core-1.2.0-portable.exe",
  sha256: "a".repeat(64) };

t("a complete portable manifest is accepted", () => {
  assert.deepStrictEqual(core.checkPortableManifest(good), good);
  assert.ok(core.checkPortableManifest({ ...good, url: "https://www.doravocore.co.ke/app-updates/windows/Doravo-Core-1.2.0-portable.exe" }));
});

t("unsafe or incomplete manifests are refused", () => {
  for (const bad of [
    null, "x", {},
    { ...good, url: "https://github.com/someone-else/doravo-apps/releases/download/v1.2.0/x.exe" },
    { ...good, url: "http://www.doravocore.co.ke/x.exe" },
    { ...good, url: "https://doravocore.co.ke.evil.example/x.exe" },
    { ...good, sha256: "abc" },
    { ...good, size: 0 },
    { ...good, size: 10 * 1024 * 1024 * 1024 },
    { ...good, version: "latest" },
    { ...good, file: "..\\..\\Windows\\evil.exe" },
    { ...good, file: "Doravo.bat" },
  ]) assert.strictEqual(core.checkPortableManifest(bad), null, JSON.stringify(bad));
});

t("the swap script copies over the old exe, retries while it is in use, then deletes itself", () => {
  const s = core.portableSwapScript("C:\\Users\\A B\\AppData\\Local\\Temp\\DoravoCoreUpdate\\Doravo-Core-1.2.0-portable.exe", "D:\\Doravo 100%\\Doravo-Core-1.1.0-portable.exe");
  assert.ok(s.includes('set "SRC=C:\\Users\\A B\\AppData\\Local\\Temp\\DoravoCoreUpdate\\Doravo-Core-1.2.0-portable.exe"'));
  assert.ok(s.includes('set "DST=D:\\Doravo 100%%\\Doravo-Core-1.1.0-portable.exe"'), "% is escaped for cmd");
  assert.ok(s.includes('copy /y /b "%SRC%" "%DST%"'));
  assert.ok(s.includes("if %N% geq 180 goto end"));
  assert.ok(s.includes('del "%~f0"'));
  assert.ok(s.split("\r\n").length > 10, "Windows line endings");
});

t("feeds: the website first, then GitHub", () => {
  assert.strictEqual(core.PORTABLE_FEEDS[0], "https://www.doravocore.co.ke/app-updates/windows/latest-portable.json");
  assert.strictEqual(core.PORTABLE_FEEDS[1], "https://github.com/savorscopesoln-stack/doravo-apps/releases/latest/download/latest-portable.json");
  const pkg = require("../package.json");
  assert.strictEqual(pkg.build.publish[0].url, core.FEED, "latest.yml / app-update.yml use the same feed");
  assert.ok(pkg.dependencies["electron-updater"], "electron-updater ships inside the app");
});

console.log(`${n} passed, 0 failed`);
