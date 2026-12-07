/* In-app updates (update 30).

   While Doravo is open and online it checks for a newer version (20 s after opening, then every
   3 hours and whenever the internet comes back) and downloads it quietly. When the person closes
   Doravo, the update is installed with no questions; the next time they open Doravo it is the new
   version. Updates are not optional.

   - Installed app (NSIS): electron-updater. Feed: www.doravocore.co.ke/app-updates/windows/latest.yml,
     which the website forwards to the newest GitHub release; if the site cannot be reached it asks
     GitHub directly.
   - Portable app: there is nothing to install, so the new portable exe is downloaded next to Doravo's
     temporary files, checked (SHA-256 and size), and copied over the old exe after Doravo closes.
*/
"use strict";

const { app, net, Notification, powerMonitor } = require("electron");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { spawn } = require("child_process");
const core = require("./update-core");

const logFile = () => path.join(app.getPath("userData"), "updates.log");
function log(...parts) {
  try {
    const line = `${new Date().toISOString()} ${parts.map((p) => (p instanceof Error ? p.message : typeof p === "string" ? p : JSON.stringify(p))).join(" ")}\n`;
    const f = logFile();
    if (fs.existsSync(f) && fs.statSync(f).size > 256 * 1024) fs.renameSync(f, f + ".old");
    fs.appendFileSync(f, line);
  } catch { /* ignore */ }
}

let told = false;
let manual = null;   // 1.3.0: Help > Check for updates

/** Help > Check for updates (1.3.0): { state: "dev" | "offline" | "busy" | "latest" | "downloading" | "ready" | "error", version? }. */
async function checkForUpdatesNow() {
  if (!manual) return { state: "dev" };
  try { return await manual(); } catch (e) { log("manual check failed", e); return { state: "error", message: e.message }; }
}
function tell(version) {
  if (told || !Notification.isSupported()) return;
  told = true;
  new Notification({
    title: "Doravo Core update ready",
    body: `Version ${version} has been downloaded. It installs by itself when you close Doravo.`,
    silent: true,
  }).show();
}

// ------------------------------------------------------------------ installed app (NSIS)

function startInstalled() {
  let autoUpdater;
  try { ({ autoUpdater } = require("electron-updater")); } catch (e) { log("electron-updater missing", e); return; }
  autoUpdater.logger = { info: (m) => log("info", m), warn: (m) => log("warn", m), error: (m) => log("error", m), debug: () => {} };
  autoUpdater.autoDownload = true;           // download as soon as a new version is found
  autoUpdater.autoInstallOnAppQuit = true;   // ...and install it, silently, when Doravo closes
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.disableWebInstaller = true;

  let source = "site";
  const useSite = () => { source = "site"; autoUpdater.setFeedURL({ provider: "generic", url: core.FEED }); };
  const useGithub = () => { source = "github"; autoUpdater.setFeedURL({ provider: "github", owner: core.GITHUB.owner, repo: core.GITHUB.repo }); };
  let downloaded = false;
  let checking = false;

  autoUpdater.on("update-available", (i) => log("found", i && i.version, "via", source));
  autoUpdater.on("update-not-available", () => log("up to date via", source));
  let readyVersion = "";
  autoUpdater.on("update-downloaded", (i) => { downloaded = true; readyVersion = (i && i.version) || ""; log("downloaded", i && i.version); tell(i && i.version); });
  autoUpdater.on("error", (e) => log("error via", source, e));

  const check = async () => {
    if (downloaded || checking || !net.isOnline()) return;
    checking = true;
    try {
      useSite();
      try { await autoUpdater.checkForUpdates(); }
      catch (e) { log("site feed failed, trying GitHub", e); useGithub(); await autoUpdater.checkForUpdates(); }
    } catch (e) { log("check failed", e); }
    finally { checking = false; }
  };
  manual = async () => {
    if (downloaded) return { state: "ready", version: readyVersion };
    if (checking) return { state: "busy" };
    if (!net.isOnline()) return { state: "offline" };
    checking = true;
    try {
      let r;
      useSite();
      try { r = await autoUpdater.checkForUpdates(); }
      catch (e) { log("site feed failed, trying GitHub", e); useGithub(); r = await autoUpdater.checkForUpdates(); }
      const v = r && r.updateInfo && r.updateInfo.version;
      return v && core.isNewer(v, app.getVersion()) ? { state: "downloading", version: v } : { state: "latest" };
    } finally { checking = false; }
  };
  schedule(check);
}

// ------------------------------------------------------------------ portable app

function startPortable(exePath) {
  const dir = path.join(app.getPath("temp"), "DoravoCoreUpdate");
  let ready = null;      // { file, version }
  let checking = false;

  const fetchJson = async () => {
    for (const url of core.PORTABLE_FEEDS) {
      try {
        const r = await net.fetch(`${url}?t=${Date.now()}`, { cache: "no-store" });
        if (r.ok) return await r.json();
        log("portable feed", url, r.status);
      } catch (e) { log("portable feed", url, e); }
    }
    return null;
  };

  const sha256 = (file) => new Promise((resolve, reject) => {
    const h = crypto.createHash("sha256");
    fs.createReadStream(file).on("data", (d) => h.update(d)).on("error", reject).on("end", () => resolve(h.digest("hex")));
  });

  const download = async (m) => {
    fs.mkdirSync(dir, { recursive: true });
    const done = path.join(dir, m.file);
    if (fs.existsSync(done) && fs.statSync(done).size === m.size && (await sha256(done)) === m.sha256) return done;
    for (const f of fs.readdirSync(dir)) { try { fs.unlinkSync(path.join(dir, f)); } catch { /* in use */ } }
    const part = done + ".part";
    const r = await net.fetch(m.url, { cache: "no-store" });
    if (!r.ok || !r.body) throw new Error(`download HTTP ${r.status}`);
    const out = fs.createWriteStream(part);
    let total = 0;
    const reader = r.body.getReader();
    try {
      for (;;) {
        const { done: end, value } = await reader.read();
        if (end) break;
        total += value.length;
        if (total > m.size) throw new Error("larger than expected");
        if (!out.write(Buffer.from(value))) await new Promise((res) => out.once("drain", res));
      }
    } finally { await new Promise((res) => out.end(res)); }
    if (total !== m.size) { fs.unlinkSync(part); throw new Error("incomplete download"); }
    if ((await sha256(part)) !== m.sha256) { fs.unlinkSync(part); throw new Error("checksum does not match"); }
    fs.renameSync(part, done);
    return done;
  };

  const check = async () => {
    if (ready || checking || !net.isOnline()) return;
    checking = true;
    try {
      const m = core.checkPortableManifest(await fetchJson());
      if (!m) return;
      if (!core.isNewer(m.version, app.getVersion())) { log("portable up to date"); return; }
      log("portable found", m.version);
      const file = await download(m);
      ready = { file, version: m.version };
      log("portable downloaded", m.version);
      tell(m.version);
    } catch (e) { log("portable check failed", e); }
    finally { checking = false; }
  };

  manual = async () => {
    if (ready) return { state: "ready", version: ready.version };
    if (checking) return { state: "busy" };
    if (!net.isOnline()) return { state: "offline" };
    const m = core.checkPortableManifest(await fetchJson());
    if (!m) return { state: "error", message: "The update information could not be read." };
    if (!core.isNewer(m.version, app.getVersion())) return { state: "latest" };
    check();   // downloads it in the background
    return { state: "downloading", version: m.version };
  };

  app.on("will-quit", () => {
    if (!ready) return;
    try {
      const script = path.join(dir, `swap-${Date.now()}.cmd`);
      fs.writeFileSync(script, core.portableSwapScript(ready.file, exePath));
      spawn("cmd.exe", ["/d", "/s", "/c", `""${script}""`], { detached: true, stdio: "ignore", windowsHide: true, windowsVerbatimArguments: true }).unref();
      log("portable swap started", ready.version, "->", exePath);
    } catch (e) { log("portable swap failed", e); }
  });

  schedule(check);
}

// ------------------------------------------------------------------ when to check

function schedule(check) {
  setTimeout(check, core.FIRST_CHECK_MS);
  setInterval(check, core.CHECK_EVERY_MS);
  // when the internet comes back or the PC wakes up
  let wasOnline = net.isOnline();
  setInterval(() => { const on = net.isOnline(); if (on && !wasOnline) check(); wasOnline = on; }, 60 * 1000);
  try { powerMonitor.on("resume", () => setTimeout(check, 30 * 1000)); } catch { /* ignore */ }
}

function startUpdates() {
  if (!app.isPackaged || process.env.DORAVO_NO_UPDATES === "1") return;
  const portable = process.env.PORTABLE_EXECUTABLE_FILE;
  if (portable) startPortable(portable);
  else startInstalled();
}

module.exports = { startUpdates, checkForUpdatesNow, log };
