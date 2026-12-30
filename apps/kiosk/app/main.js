"use strict";
const { app, BrowserWindow, WebContentsView, Menu, session, dialog, ipcMain, globalShortcut, net } = require("electron");
const fs = require("fs"), path = require("path");
const C = require("./config"), P = require("./proof");
const VERSION = "1.1.0", MAGIC = Buffer.from("DORAVO-SCHOOL-LAN-CONFIG-V1\n", "ascii"), PARTITION = "persist:doravo-exam-kiosk";
app.setAppUserModelId("ke.co.doravocore.examkiosk"); app.commandLine.appendSwitch("disable-dev-shm-usage");
if (!app.requestSingleInstanceLock()) { app.quit(); } else {
let win = null, quitWin = null, toolbar = null, toolbarShown = false, forceQuit = false, active = false, activeLan = false, locked = false, currentAssessment = null, lastTarget = "", policy = {}, enrollments = {}, pending = new Map(), config = C.normalize({});
const userFile = (name) => path.join(app.getPath("userData"), name);
const read = (name, fallback) => { try { return JSON.parse(fs.readFileSync(userFile(name), "utf8")); } catch { return fallback; } };
const save = (name, value) => { fs.mkdirSync(app.getPath("userData"), { recursive: true }); const file = userFile(name); fs.writeFileSync(file + ".tmp", JSON.stringify(value, null, 2), { mode: 0o600 }); fs.renameSync(file + ".tmp", file); };
try { config = C.normalize(read("kiosk.json", {})); } catch { /* invalid local settings: show setup */ }
let identity = read("identity.json", null); if (!identity?.privateKey || !identity?.publicKey) { identity = P.keyPair(); save("identity.json", identity); }
enrollments = read("enrollments.json", {}); if (!enrollments || typeof enrollments !== "object") enrollments = {};
/* 1.1.0 exam mode: remembered by the app itself (exam-mode.json) — whether
   the school's exam mode should lock this device, and the last status the
   website saved. examLock marks a lock that exam mode (not the setup page's
   Start) engaged, so releasing exam mode never undoes a manual Start. */
let examModeOn = false, examLock = false, examSaved = null, flagCount = 0;
{ const s = read("exam-mode.json", {}); examModeOn = !!s?.on; examSaved = s?.saved && typeof s.saved === "object" && !Array.isArray(s.saved) ? s.saved : null; }
const localFile = (name) => path.join(__dirname, name);
const fromWindow = (e) => e.sender && win && !win.isDestroyed() && e.sender === win.webContents;
const fromQuit = (e) => e.sender && quitWin && !quitWin.isDestroyed() && e.sender === quitWin.webContents;
const fromToolbar = (e) => e.sender && toolbar && !toolbar.webContents.isDestroyed() && e.sender === toolbar.webContents;
const localPage = (u) => { try { const x = new URL(u); return x.protocol === "file:" && ["setup.html", "quit.html", "error.html", "toolbar.html"].some((n) => x.href.split(/[?#]/)[0] === require("url").pathToFileURL(localFile(n)).href); } catch { return false; } };
const effective = () => ({ ...config, blockInternet: config.blockInternet || !!policy.block_internet, lanUrl: activeLan ? config.lanUrl : "", fullscreen: config.fullscreen, reload: policy.reload === undefined ? config.reload : !!policy.reload, clock: policy.clock === undefined ? config.clock : !!policy.clock, spellcheck: policy.spellcheck === undefined ? config.spellcheck : !!policy.spellcheck });
const networkAllowed = (u) => C.allowed(u, effective());
const validPage = (u) => localPage(u) || (/^https?:\/\//i.test(String(u || "")) && networkAllowed(u));
const siteSender = (e) => (fromWindow(e) || fromQuit(e) || fromToolbar(e)) && validPage(e.sender.getURL());
const safeError = (e) => e?.message || "Something went wrong. Try again.";
function fitToolbar() { if (!toolbar || !win || win.isDestroyed()) return; const b = win.getContentBounds(); toolbar.setBounds({ x: 0, y: Math.max(0, b.height - 42), width: b.width, height: 42 }); }
function setLock(on) { locked = !!on; if (!win || win.isDestroyed()) return; try { win.setKiosk(locked && config.fullscreen); win.setAlwaysOnTop(locked, "screen-saver"); win.setMenuBarVisibility(false); win.setAutoHideMenuBar(true); win.setContentProtection(locked); if (toolbar) { if (locked && !toolbarShown) { win.contentView.addChildView(toolbar); toolbarShown = true; fitToolbar(); toolbar.webContents.loadFile(localFile("toolbar.html")); } else if (!locked && toolbarShown) { win.contentView.removeChildView(toolbar); toolbarShown = false; } } if (locked) { win.setFullScreen(config.fullscreen); win.focus(); } } catch {} }
function notify(message) { if (win && !win.isDestroyed()) win.webContents.send("kiosk:notice", message); }
function applyPolicy(p) { policy = p || {}; if (toolbar && !toolbar.webContents.isDestroyed()) toolbar.webContents.send("kiosk:policy", effective()); if (win && !win.isDestroyed()) win.webContents.session.setSpellCheckerEnabled(effective().spellcheck); }
/* Forward a native integrity signal to the exam page (as the same
   "doravo:exam-event" the Android app sends) and bump the toolbar counter. */
function examEvent(type) { if (!win || win.isDestroyed()) return; flagCount += 1; try { win.webContents.send("kiosk:integrity", { type }); } catch {} try { if (toolbar && !toolbar.webContents.isDestroyed()) toolbar.webContents.send("kiosk:flags", flagCount); } catch {} }
function resetFlags() { flagCount = 0; try { if (toolbar && !toolbar.webContents.isDestroyed()) toolbar.webContents.send("kiosk:flags", 0); } catch {} }
function persistExamMode() { try { save("exam-mode.json", { on: examModeOn, saved: examSaved }); } catch {} }
/* The school's exam mode (toggled from the website's Exam Mode panel, or a
   schedule the app saved) locks/unlocks THIS kiosk: on -> start locked on
   the school page; off -> release a lock that exam mode engaged. */
function setExamMode(on) {
  examModeOn = !!on;
  persistExamMode();
  if (examModeOn) {
    examLock = true;
    if (!active) { try { start(); } catch { setLock(true); } } else setLock(true);
  } else if (examLock) {
    examLock = false;
    setLock(false);
  }
  try { if (toolbar && !toolbar.webContents.isDestroyed()) toolbar.webContents.send("kiosk:policy", effective()); } catch {}
  return examModeOn;
}
function showQuit() { if (quitWin && !quitWin.isDestroyed()) { quitWin.focus(); return; } if (!active) { forceQuit = true; app.quit(); return; } quitWin = new BrowserWindow({ width: 440, height: 330, parent: win, modal: true, frame: true, resizable: false, minimizable: false, maximizable: false, alwaysOnTop: true, title: "Leave Doravo Exam Kiosk", icon: localFile("icon.png"), webPreferences: { preload: localFile("preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false, devTools: false } }); quitWin.setMenuBarVisibility(false); quitWin.loadFile(localFile("quit.html")); quitWin.on("closed", () => { quitWin = null; if (win && !win.isDestroyed()) win.focus(); }); }
function quit(password) { if (!active) { forceQuit = true; app.quit(); return true; } const h = policy.quit_hash || config.quitHash; if (h && C.hash(password) !== h) throw new Error("Incorrect quit password. Ask your invigilator."); forceQuit = true; app.quit(); return true; }
function target(c, lan = false) { if (lan || (c.blockInternet && c.lanUrl)) return c.lanUrl || c.startUrl; return c.startUrl; }
function applyConfig(c) { config = C.normalize(c); save("kiosk.json", config); if (win && !win.isDestroyed()) win.webContents.session.setSpellCheckerEnabled(config.spellcheck); return config; }
function openSetup() { if (active) { showQuit(); return false; } setLock(false); if (win && !win.isDestroyed()) win.loadFile(localFile("setup.html")); return true; }
function start(c, lan = false) { if (c) applyConfig(c); if (lan && !config.lanUrl) throw new Error("Enter the school LAN address first."); active = true; activeLan = !!lan || !!(config.blockInternet && config.lanUrl); currentAssessment = null; policy = {}; setLock(true); const u = target(config, lan); if (!u) throw new Error("Enter a school website or LAN address first."); lastTarget = u; win.loadURL(u); return true; }
function key(api, assessment) { return `${new URL(api).origin}|${Number(assessment)}`; }
function cached(api, assessment) { const v = enrollments[key(api, assessment)]; if (!v || Number(v.expires_at) <= Date.now() + 60000) return null; return v; }
async function enroll(assessment, api = "") {
  if (!Number.isInteger(assessment) || assessment < 1) throw new Error("This page has no valid assessment ID.");
  const base = api ? new URL(api, win?.webContents.getURL() || config.startUrl).href.replace(/\/$/, "") : activeLan && config.lanUrl ? `${C.origin(config.lanUrl)}/api` : C.apiBase(effective());
  if (!networkAllowed(base)) throw new Error("This API address is not allowed in the kiosk settings.");
  const u = new URL(base); if (!u.pathname.endsWith("/api")) throw new Error("The API address must end in /api.");
  const k = key(base, assessment); currentAssessment = assessment; const old = cached(base, assessment); if (old) { applyPolicy(old.policy || {}); return { token: old.token, policy }; }
  if (pending.has(k)) return pending.get(k);
  const work = (async () => { const ses = session.fromPartition(PARTITION); const fetcher = typeof ses.fetch === "function" ? ses.fetch.bind(ses) : net.fetch; const r = await fetcher(`${base}/e-assessments/public/${assessment}/kiosk-enroll`, { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": `DoravoExamKiosk/${VERSION} (Windows)` }, body: JSON.stringify({ public_key: identity.publicKey }), cache: "no-store" }); const data = await r.json().catch(() => ({})); if (!r.ok || !data.token) throw new Error(data.message || "The school could not enroll this kiosk. Check the website address and try again."); const v = { token: data.token, expires_at: Number(data.expires_at) || Date.now() + 3600000, policy: data.policy || {}, origin: u.origin, assessment }; enrollments[k] = v; save("enrollments.json", enrollments); applyPolicy(v.policy); return { token: v.token, policy }; })();
  pending.set(k, work); try { return await work; } finally { pending.delete(k); }
}
function assessmentFrom(raw) { try { const u = new URL(raw); const m = u.pathname.match(/(?:take-assessment|e-assessments)\/(\d+)/i) || u.pathname.match(/\/e-assessments\/public\/(\d+)/i); return m ? Number(m[1]) : Number(u.searchParams.get("assessment") || 0) || null; } catch { return null; } }
function certMatches(cert, want) { for (let c = cert, i = 0; c && i < 8; c = c.issuerCert, i++) { const raw = String(c.fingerprint256 || c.fingerprint || "").replace(/^sha256[/:]/i, ""); const f = raw.replace(/[^a-f0-9]/gi, "").toLowerCase(); if (f === want) return true; } return false; }
function installSession(s) {
  const baseUA = s.getUserAgent().replace(/\sElectron\/\S+/g, ""); s.setUserAgent(`${baseUA} DoravoExamKiosk/${VERSION} (Windows)`); s.setSpellCheckerEnabled(config.spellcheck);
  s.setPermissionRequestHandler((wc, permission, cb, details) => { const u = details?.requestingUrl || wc?.getURL() || ""; if (!networkAllowed(u)) return cb(false); if (permission === "media") return cb(!!((config.camera && details?.mediaTypes?.includes("video")) || (config.microphone && details?.mediaTypes?.includes("audio")))); if (permission === "fullscreen") return cb(true); return cb(false); });
  s.setPermissionCheckHandler((wc, permission, origin) => networkAllowed(origin) && (permission === "fullscreen" || (permission === "media" && (config.camera || config.microphone))));
  s.setDisplayMediaRequestHandler((_request, cb) => cb({})); s.on("will-download", (e) => e.preventDefault());
  s.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (d, cb) => cb({ cancel: !!(active && !networkAllowed(d.url)) }));
  s.webRequest.onBeforeSendHeaders({ urls: ["http://*/*", "https://*/*"] }, (d, cb) => { if (!active || !/\/api\/e-assessments\//.test(d.url) || /kiosk-enroll/.test(d.url)) return cb({ requestHeaders: d.requestHeaders }); let u; try { u = new URL(d.url); } catch { return cb({ requestHeaders: d.requestHeaders }); } const id = assessmentFrom(d.url) || currentAssessment; if (!id) return cb({ requestHeaders: d.requestHeaders }); const v = cached(`${u.origin}/api`, id); if (!v) return cb({ requestHeaders: d.requestHeaders }); cb({ requestHeaders: { ...d.requestHeaders, ...P.headers({ token: v.token, private_key: identity.privateKey, method: d.method, url: d.url }) } }); });
}
function shortcuts() { for (const k of ["Alt+Tab", "Alt+Esc", "CommandOrControl+Tab", "CommandOrControl+Shift+Tab", "CommandOrControl+N", "CommandOrControl+T", "CommandOrControl+W", "CommandOrControl+Q", "F11", "F12"]) { try { globalShortcut.register(k, () => { if (active && ["CommandOrControl+Q", "CommandOrControl+W"].includes(k)) showQuit(); }); } catch {} } }
function create() {
  win = new BrowserWindow({ width: 1100, height: 760, minWidth: 800, minHeight: 600, title: "Doravo Exam Kiosk", icon: localFile("icon.png"), backgroundColor: "#0B1020", autoHideMenuBar: true, webPreferences: { preload: localFile("preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false, devTools: false, spellcheck: config.spellcheck, partition: PARTITION } });
  Menu.setApplicationMenu(null); win.setMenuBarVisibility(false); installSession(win.webContents.session);
  toolbar = new WebContentsView({ webPreferences: { preload: localFile("preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false, devTools: false } }); toolbar.setBackgroundColor("#172033"); toolbar.webContents.loadFile(localFile("toolbar.html")); toolbar.webContents.setWindowOpenHandler(() => ({ action: "deny" })); toolbar.webContents.on("will-navigate", (e) => e.preventDefault()); win.on("resize", fitToolbar);
  win.on("close", (e) => { if (!forceQuit && active) { e.preventDefault(); examEvent("close_attempted"); showQuit(); } }); win.on("blur", () => { if (active && !quitWin && win && !win.isDestroyed()) { if (locked) examEvent("window_blurred"); setTimeout(() => { if (active && !quitWin && win && !win.isDestroyed()) win.focus(); }, 250); } });
  win.on("minimize", () => { if (locked && win && !win.isDestroyed()) { examEvent("window_minimized"); setTimeout(() => { if (win && !win.isDestroyed() && win.isMinimized()) win.restore(); }, 300); } });
  win.webContents.on("leave-html-full-screen", () => { if (locked && config.fullscreen) examEvent("fullscreen_exited"); });
  win.webContents.on("before-input-event", (e, input) => { if (!active) return; const key = String(input.key || "").toLowerCase(), ctrl = input.control || input.meta, alt = input.alt; if (key === "f11" || key === "f12" || key === "f5" || (alt && key === "f4") || (ctrl && ["n", "t", "w", "q", "l", "p", "u", "f", "r", "tab"].includes(key)) || (ctrl && input.shift && ["i", "j", "c"].includes(key)) || (!config.clipboard && ((ctrl && ["c", "v", "x"].includes(key)) || (ctrl && key === "insert") || (input.shift && key === "insert")))) { e.preventDefault(); if ((alt && key === "f4") || (ctrl && ["q", "w"].includes(key))) showQuit(); } });
  win.webContents.on("context-menu", (e) => { if (active) e.preventDefault(); }); win.webContents.on("devtools-opened", () => win.webContents.closeDevTools()); win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e, u) => { if (u.startsWith("file:") && localPage(u)) return; if (active && !networkAllowed(u)) e.preventDefault(); }); win.webContents.on("will-redirect", (e, u) => { if (active && !networkAllowed(u)) e.preventDefault(); });
  win.webContents.on("did-navigate", (_e, u) => { const id = assessmentFrom(u); if (id && active) { currentAssessment = id; enroll(id).catch((err) => notify(safeError(err))); } }); win.webContents.on("did-navigate-in-page", (_e, u) => { const id = assessmentFrom(u); if (id && active) { currentAssessment = id; enroll(id).catch((err) => notify(safeError(err))); } });
  win.webContents.on("did-fail-load", (_e, code, desc, u, main) => { if (main && active && code !== -3) win.loadFile(localFile("error.html"), { query: { message: `Could not open ${u}. ${desc}. Check the school address, network and LAN certificate.` } }); });
  win.webContents.on("did-finish-load", () => { if (!active) return; resetFlags(); win.webContents.insertCSS(`html { -webkit-user-select: text; } body { padding-bottom: 42px !important; } ${!config.clipboard ? "* { -webkit-touch-callout: none; }" : ""}`).catch(() => {}); win.webContents.executeJavaScript(`window.dispatchEvent(new Event('doravo-kiosk-ready'));`).catch(() => {}); }); win.loadFile(localFile("setup.html"));
}
app.on("certificate-error", (e, wc, u, error, certificate, cb) => { if (config.lanUrl && config.lanCertSha256 && C.origin(u) === C.origin(config.lanUrl) && certMatches(certificate, config.lanCertSha256)) { e.preventDefault(); cb(true); } else cb(false); });
app.on("web-contents-created", (_e, wc) => { wc.setWindowOpenHandler(() => ({ action: "deny" })); wc.on("devtools-opened", () => wc.closeDevTools()); }); app.on("second-instance", () => { if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.focus(); } }); app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); }); app.on("will-quit", () => globalShortcut.unregisterAll());
ipcMain.handle("kiosk:settings", (e) => { if (!siteSender(e)) return {}; return { ...effective(), examMode: examModeOn, flags: flagCount, quitHash: localPage(e.sender.getURL()) ? config.quitHash : "", quitPassword: "", version: VERSION, active, hasQuit: !!(policy.quit_hash || config.quitHash) }; });
ipcMain.on("kiosk:block", (e) => { e.returnValue = !!(siteSender(e) && effective().blockInternet); });
ipcMain.handle("kiosk:save", (e, c) => { if (!fromWindow(e) || !localPage(e.sender.getURL())) throw new Error("Settings can only be changed from the kiosk setup page."); return applyConfig(c); });
ipcMain.handle("kiosk:start", (e, c) => { if (!fromWindow(e) || !localPage(e.sender.getURL())) throw new Error("Start from the kiosk setup page."); examLock = false; return start(c?.config, !!c?.lan); });
ipcMain.handle("kiosk:import", async (e) => { if (!fromWindow(e) || !localPage(e.sender.getURL())) throw new Error("Import from the kiosk setup page."); const r = await dialog.showOpenDialog(win, { title: "Import Doravo kiosk configuration", filters: [{ name: "Doravo kiosk configuration", extensions: ["json"] }], properties: ["openFile"] }); if (r.canceled || !r.filePaths[0]) return null; return applyConfig(JSON.parse(fs.readFileSync(r.filePaths[0], "utf8"))); });
ipcMain.handle("kiosk:export", async (e) => { if (!fromWindow(e) || !localPage(e.sender.getURL())) throw new Error("Export from the kiosk setup page."); const r = await dialog.showSaveDialog(win, { title: "Export Doravo kiosk configuration", defaultPath: "doravo-kiosk.json", filters: [{ name: "JSON", extensions: ["json"] }] }); if (r.canceled || !r.filePath) return false; fs.writeFileSync(r.filePath, JSON.stringify({ ...config, quitPassword: undefined }, null, 2)); return true; });
ipcMain.handle("kiosk:quit", (e, password) => { if ((!fromQuit(e) && !fromWindow(e)) || !localPage(e.sender.getURL())) throw new Error("Use the kiosk quit dialog."); return quit(password); });
ipcMain.handle("kiosk:requestQuit", (e) => { if (!fromToolbar(e) && !(fromWindow(e) && localPage(e.sender.getURL()))) return false; showQuit(); return true; });
ipcMain.handle("kiosk:reload", (e) => { if ((!fromWindow(e) && !fromToolbar(e)) || !active || !effective().reload) return false; if (localPage(win.webContents.getURL()) && lastTarget) win.loadURL(lastTarget); else win.webContents.reload(); return true; });
ipcMain.handle("kiosk:configure", (e) => { if (!fromWindow(e)) return false; return openSetup(); });
ipcMain.handle("kiosk:enroll", async (e, id, api) => { if (!siteSender(e)) throw new Error("Not allowed."); return enroll(id, api); });
ipcMain.on("kiosk:state", (e, state) => { if (!fromWindow(e) || !networkAllowed(e.sender.getURL())) return; if (state && typeof state === "object" && Number.isInteger(Number(state.assessment)) && Number(state.assessment) > 0) currentAssessment = Number(state.assessment); });
/* 1.1.0: the website's ExamModeGate drives the lock from the school's exam
   mode, and the remembered status lives in exam-mode.json (like the Android
   app's prefs) — browsers remember nothing, the kiosk app does. */
ipcMain.handle("kiosk:exam-mode", (e, on) => { if (!fromWindow(e) || !networkAllowed(e.sender.getURL())) return false; return setExamMode(!!on); });
ipcMain.handle("kiosk:exam-mode-store", (e, json) => { if (!fromWindow(e) || !networkAllowed(e.sender.getURL())) return false; try { const v = JSON.parse(String(json || "")); if (!v || typeof v !== "object" || Array.isArray(v)) return false; examSaved = v; persistExamMode(); return true; } catch { return false; } });
ipcMain.on("kiosk:exam-mode-stored", (e) => { e.returnValue = examSaved ? JSON.stringify(examSaved) : ""; });
ipcMain.handle("kiosk:server", async (e, envelope, name) => { if (!siteSender(e) || !envelope || typeof envelope !== "string" || envelope.length > 65536 || !/^[A-Za-z0-9_.-]+\.exe$/i.test(String(name || ""))) throw new Error("Invalid school server configuration."); const parsed = JSON.parse(envelope); if (parsed.v !== 1 || !parsed.payload || !parsed.signature) throw new Error("Invalid school server signature envelope."); const resource = app.isPackaged ? path.join(process.resourcesPath, "Doravo-School-Server-template.exe") : path.join(__dirname, "../resources/Doravo-School-Server-template.exe"); if (!fs.existsSync(resource)) throw new Error("The offline server is not bundled in this app."); const r = await dialog.showSaveDialog(win, { title: "Save your configured Windows school server", defaultPath: name, filters: [{ name: "Windows executable", extensions: ["exe"] }] }); if (r.canceled || !r.filePath) return { canceled: true }; const bytes = Buffer.from(envelope), len = Buffer.alloc(8); len.writeBigUInt64BE(BigInt(bytes.length)); const out = fs.createWriteStream(r.filePath, { flags: "w" }); await new Promise((resolve, reject) => { const src = fs.createReadStream(resource); src.on("error", reject); out.on("error", reject); out.on("finish", resolve); src.pipe(out, { end: false }); src.on("end", () => out.end(Buffer.concat([bytes, len, MAGIC]))); }); return { saved: true, path: r.filePath }; });
app.whenReady().then(() => { create(); shortcuts(); const arg = process.argv.find((x) => x.startsWith("--config=")); const adjacent = path.join(path.dirname(process.env.PORTABLE_EXECUTABLE_FILE || process.execPath), "doravo-kiosk.json"); const file = arg ? arg.slice(9) : fs.existsSync(adjacent) ? adjacent : null; if (file) { try { applyConfig(JSON.parse(fs.readFileSync(file, "utf8"))); if (config.autoStart || process.argv.includes("--start")) start(); } catch (e) { dialog.showErrorBox("Doravo kiosk configuration", safeError(e)); } } if (examModeOn) { try { setExamMode(true); } catch {} } });
}
