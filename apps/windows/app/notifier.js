/* Doravo Core for Windows 1.4.0: school notifications on this computer and the counter on the taskbar button.
   After sign-in the website hands the app a DEVICE TOKEN (backend utils/appDevices.js). While Doravo is open the app
   asks GET /api/app-devices/feed every 2 minutes; new unread notifications pop up in Windows' notification centre, the
   taskbar button shows the unread count and flashes when the window is in the background. Signing out forgets the
   token (the server too) and clears the counter. The token is kept encrypted with Windows' own protection (safeStorage). */
"use strict";
const { app, Notification, nativeImage, safeStorage } = require("electron");
const fs = require("fs");
const path = require("path");
const core = require("./notify-core");

const PERIOD_MS = 120 * 1000;
const file = () => path.join(app.getPath("userData"), "notify.json");

let state = null;        // { token, api, path, after }
let timer = null, getWin = () => null, onOpen = () => {}, lastPoll = 0, polling = false;
let shownCount = -1;
const live = new Map();  // notifications on screen, so they are not collected before they are clicked

function load() {
  if (state) return state;
  try {
    const raw = JSON.parse(fs.readFileSync(file(), "utf8"));
    const token = raw.enc && safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(Buffer.from(raw.enc, "base64")) : raw.token;
    state = core.validToken(token) && core.validApi(raw.api) ? { token, api: raw.api, path: core.safePath(raw.path), after: Number.isInteger(raw.after) ? raw.after : null } : {};
  } catch { state = {}; }
  return state;
}
function save() {
  try {
    if (!state || !state.token) { fs.rmSync(file(), { force: true }); return; }
    const enc = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(state.token).toString("base64") : null;
    fs.writeFileSync(file(), JSON.stringify({ ...(enc ? { enc } : { token: state.token }), api: state.api, path: state.path, after: state.after }));
  } catch { /* next time */ }
}

function badge(count) {
  const w = getWin();
  if (!w || w.isDestroyed()) return;
  const name = core.badgeName(count);
  if (name === (shownCount < 0 ? undefined : core.badgeName(shownCount))) return;
  shownCount = Math.max(0, Number(count) || 0);
  try {
    if (!name) w.setOverlayIcon(null, "");
    else w.setOverlayIcon(nativeImage.createFromPath(path.join(__dirname, "badges", `${name}.png`)), `${count} unread notification${count === 1 ? "" : "s"}`);
  } catch { /* not Windows */ }
}

function show(item, pagePath) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title: item.title, body: item.message, icon: path.join(__dirname, "icon.png") });
  live.set(item.id, n);
  n.on("click", () => { live.delete(item.id); onOpen(pagePath); });
  n.on("close", () => live.delete(item.id));
  n.show();
}

async function poll() {
  const s = load();
  if (!s.token || polling) return;
  polling = true; lastPoll = Date.now();
  const token = s.token;
  try {
    const res = await fetch(core.feedUrl(s.api, s.after), { headers: { Authorization: `Device ${token}`, Accept: "application/json" }, signal: AbortSignal.timeout(30000) });
    if (state.token !== token) return;                     // signed out while asking
    if (res.status === 404) { state = {}; save(); badge(0); return; }   // the token was withdrawn
    if (!res.ok) return;
    const p = core.plan(s, await res.json());
    state.after = p.after; save();
    for (const it of p.show) show(it, s.path);
    badge(p.unread);
    const w = getWin();
    if (p.show.length && w && !w.isDestroyed() && !w.isFocused()) w.flashFrame(true);
  } catch { /* offline or a sleeping server: the next look tries again */ }
  finally { polling = false; }
}

function startTimer() {
  clearInterval(timer);
  if (load().token) timer = setInterval(poll, PERIOD_MS);
}

module.exports = {
  /** win(): the main window; open(path): show that Doravo page. */
  init(win, open) { getWin = win; onOpen = open; startTimer(); setTimeout(poll, 15000); },
  start(token, api, pagePath) {
    if (!core.validToken(token) || !core.validApi(api)) return;
    const s = load();
    const same = s.token === token;
    state = { token, api: String(api).replace(/\/+$/, ""), path: core.safePath(pagePath), after: same ? s.after : null };
    save(); startTimer();
    if (Date.now() - lastPoll > 20000) poll();
  },
  stop() {
    const s = load();
    if (s.token && core.validApi(s.api)) fetch(`${s.api}/app-devices`, { method: "DELETE", headers: { Authorization: `Device ${s.token}` }, signal: AbortSignal.timeout(15000) }).catch(() => {});
    state = {}; save(); clearInterval(timer);
    for (const n of live.values()) { try { n.close(); } catch { /* gone */ } }
    live.clear();
    badge(0);
  },
  /** The website's own counter: the same number on the taskbar; a higher number = look now. */
  pageCount(n) {
    const c = Math.max(0, Number(n) || 0);
    const before = shownCount;
    badge(c);
    if (c > before && before >= 0 && load().token && Date.now() - lastPoll > 20000) poll();
  },
  _core: core,
};
