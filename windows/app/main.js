/* Doravo Core for Windows: the school's Doravo site in its own window.
   Everything (sign-in, offline copies, exams) is the website itself; this file adds what a
   desktop app needs: one window, saved downloads, printing, camera/location for check-in,
   copy/paste menu, external links in the browser and an offline page.
   1.3.0 (native polish): find in page (Ctrl+F), the window comes back where it can be seen, zoom is
   remembered, the title bar and menus follow the page's light/dark theme, download progress on the
   taskbar, mouse back/forward buttons, Help > Check for updates, and a new offline page that tries
   again by itself. */
"use strict";

const { app, BrowserWindow, WebContentsView, Menu, Notification, session, shell, dialog, ipcMain, nativeTheme, screen, desktopCapturer } = require("electron");
const path = require("path");
const fs = require("fs");
const { startUpdates, checkForUpdatesNow } = require("./updater");   // update 30: in-app updates
const winState = require("./window-state");                          // 1.3.0
const notifier = require("./notifier");                              // 1.4.0: school notifications + taskbar counter

// DORAVO_START_URL: developers only (a local test server); the installed app always opens the real site.
// 1.4.1: a WebContentsView whose page was closed reports webContents === undefined (Electron 30+), so
// `view.webContents.isDestroyed()` threw "Cannot read properties of undefined (reading 'isDestroyed')"
// (e.g. resizing the window after the loading screen had closed). Always ask through these two helpers.
// 1.4.1: a stray error in the main process must not stop the app with a "JavaScript error occurred in the
// main process" box. Write it to %APPDATA%\Doravo Core\main-errors.log (kept small) and carry on.
process.on("uncaughtException", (err) => {
  try {
    const f = path.join(app.getPath("userData"), "main-errors.log");
    let old = ""; try { old = fs.readFileSync(f, "utf8").slice(-20000); } catch { /* first error */ }
    fs.writeFileSync(f, `${old}${new Date().toISOString()} ${app.getVersion()} ${(err && err.stack) || err}\n`);
  } catch { /* nowhere to write: ignore */ }
});
const viewWc = (v) => (v && v.webContents && !v.webContents.isDestroyed() ? v.webContents : null);
const viewAlive = (v) => !!viewWc(v);
const START_URL = (!app.isPackaged && process.env.DORAVO_START_URL) || "https://www.doravocore.co.ke/login?source=app";
const SITE = "doravocore.co.ke";
const VERSION = app.getVersion();
const UA_TAG = ` DoravoApp/${VERSION} (Windows)`;

/** "wait" until the Doravo page has drawn AND its data has arrived (1.4.0, window.__doravoSettled); then the page's theme ("light" / "dark"). Same test as Android. */
const READY_JS = `(function(){try{
  if(location.protocol==='file:')return document.readyState==='loading'?'wait':'light';
  if(!document.body||location.href==='about:blank')return 'wait';
  var th=document.documentElement.getAttribute('data-theme')==='dark'?'dark':'light';
  var r=document.getElementById('root');
  if(!r)return document.readyState==='complete'?th:'wait';
  if(document.getElementById('dv-boot'))return 'wait';
  var c=r.children,has=false;for(var i=0;i<c.length;i++){var t=c[i].tagName;if(t!=='SCRIPT'&&t!=='NOSCRIPT'&&t!=='TEMPLATE'&&t!=='STYLE')has=true;}
  if(!has)return 'wait';
  if(!((r.innerText||'').trim().length>0||r.querySelector('img,svg,canvas,video')))return 'wait';
  if(typeof window.__doravoSettled==='function'){if(!window.__dvSeenAt)window.__dvSeenAt=Date.now();
    if(!window.__doravoSettled()&&Date.now()-window.__dvSeenAt<15000)return 'wait';}
  return th;
}catch(e){return 'wait'}})()`;

app.setAppUserModelId("ke.co.doravocore.app"); // Windows notifications and taskbar grouping

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let win = null;

  // 1.8.0 exam kiosk: the school's exam mode, remembered by the app itself
  // (exam-mode.json). While on, the window locks down (kiosk + always on
  // top + content protection), closing/minimising is refused and escapes
  // are reported to the page as "doravo:exam-event" (integrity flags).
  // `saved` carries the switch + schedule the website saved natively;
  // browsers remember nothing. Staff sign-in (the website gate) releases it.
  const examFile = () => path.join(app.getPath("userData"), "exam-mode.json");
  let examCache = null;
  const examState = () => {
    if (!examCache) {
      try { examCache = JSON.parse(fs.readFileSync(examFile(), "utf8")) || {}; } catch { examCache = {}; }
      if (typeof examCache !== "object" || Array.isArray(examCache)) examCache = {};
    }
    return examCache;
  };
  const saveExamState = () => { try { fs.writeFileSync(examFile(), JSON.stringify(examState())); } catch { /* ignore */ } };
  const examKioskOn = () => !!examState().on;
  const examEventPage = (type) => { try { if (win && !win.isDestroyed()) win.webContents.send("doravo-exam-event", String(type)); } catch { /* ignore */ } };
  const setExamKiosk = (on) => {
    examState().on = !!on;
    saveExamState();
    if (!win || win.isDestroyed()) return;
    try {
      if (on) { win.setKiosk(true); win.setAlwaysOnTop(true, "screen-saver"); win.setContentProtection(true); win.focus(); }
      else { win.setKiosk(false); win.setAlwaysOnTop(false); try { win.setContentProtection(false); } catch { /* ignore */ } }
    } catch { /* older Electron */ }
  };

  const isDoravo = (raw) => {
    try {
      const u = new URL(raw);
      const host = u.hostname.toLowerCase();
      return u.protocol === "https:" && (host === SITE || host.endsWith("." + SITE));
    } catch { return false; }
  };
  const isLocal = (raw) => /^(blob:|data:|about:blank)/i.test(String(raw || "")) || String(raw || "") === "";
  const openOutside = (raw) => {
    try {
      const u = new URL(raw);
      if (["http:", "https:", "mailto:", "tel:"].includes(u.protocol)) shell.openExternal(raw);
    } catch { /* ignore */ }
  };

  // ---------------------------------------------------------------- window size, remembered
  const stateFile = () => path.join(app.getPath("userData"), "window-state.json");
  const readState = () => { try { return JSON.parse(fs.readFileSync(stateFile(), "utf8")); } catch { return {}; } };
  const saveState = (w) => {
    try {
      const b = w.getNormalBounds();
      fs.writeFileSync(stateFile(), JSON.stringify({ ...readState(), ...b, maximized: w.isMaximized(), zoom: w.webContents.getZoomLevel() }));
    } catch { /* ignore */ }
  };

  const theme = () => (readState().theme === "dark" ? "dark" : "light");   // the page's theme last time
  const saveTheme = (t) => {
    try { if (readState().theme !== t) fs.writeFileSync(stateFile(), JSON.stringify({ ...readState(), theme: t })); } catch { /* ignore */ }
  };

  // 1.3.0: the page went light or dark: the title bar, menus, window colour and the app's own views follow.
  const applyTheme = (w, t) => {
    t = t === "dark" ? "dark" : "light";
    saveTheme(t);
    nativeTheme.themeSource = t;
    if (!w || w.isDestroyed()) return;
    w.setBackgroundColor(t === "dark" ? "#0F1115" : "#F8FAFC");
    for (const v of [w.__dvBar, w.__dvFind]) {
      const vw = viewWc(v);
      if (vw) vw.executeJavaScript(`window.dvTheme&&dvTheme(${JSON.stringify(t)})`).catch(() => {});
    }
  };
  // Injected into Doravo pages: reports theme changes through the console (no preload needed on the site).
  const THEME_WATCH_JS = `(function(){if(window.__dvTheme)return;window.__dvTheme=1;var last='';
    function r(){var t=document.documentElement.getAttribute('data-theme')==='dark'?'dark':'light';if(t!==last){last=t;console.debug('__doravo_theme:'+t);}}
    try{new MutationObserver(r).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});}catch(e){}r();})()`;

  // ---------------------------------------------------------------- loading screen and top bar (update 28)
  // The window opens at once with app/loading.html over it while the site loads underneath, so nobody stares
  // at a blank window on a slow line. When the site has drawn, the loading screen fades out. Full page loads
  // after that get a thin bar along the top (app/topbar.html).
  const localView = (file, t, preload) => {
    const v = new WebContentsView({ webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, javascript: true, ...(preload ? { preload: path.join(__dirname, preload) } : {}) } });
    v.setBackgroundColor("#00000000");
    v.webContents.loadFile(path.join(__dirname, file), { search: `theme=${t}` });
    v.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    v.webContents.on("will-navigate", (e) => e.preventDefault());
    return v;
  };

  const addLoader = (w) => {
    const t = theme();
    const loader = localView("loading.html", t);
    loader.setBackgroundColor(t === "dark" ? "#0F1115" : "#F8FAFC");
    const bar = localView("topbar.html", t);
    w.__dvBar = bar;
    let loaderGone = false;
    const fit = () => {
      if (w.isDestroyed()) return;
      const { width, height } = w.getContentBounds();
      if (!loaderGone && viewAlive(loader)) loader.setBounds({ x: 0, y: 0, width, height });
      if (viewAlive(bar)) bar.setBounds({ x: 0, y: 0, width, height: 3 });
    };
    w.contentView.addChildView(loader);
    fit();
    w.on("resize", fit);

    const site = w.webContents;
    let up = true, poll = null, barOn = false;
    const tell = (n) => { const lw = up && viewWc(loader); if (lw) lw.executeJavaScript(`window.dvProgress&&dvProgress(${n})`).catch(() => {}); };
    const check = () => {
      if (!up || site.isDestroyed()) return;
      site.executeJavaScript(READY_JS).then((r) => {
        if (r === "light" || r === "dark") ready(r);
        else poll = setTimeout(check, 350);   // 1.4.0: was 250 ms
      }).catch(() => { poll = setTimeout(check, 350); });
    };
    const ready = (t) => {
      if (!up) return;
      up = false;
      clearTimeout(poll);
      if (!site.getURL().startsWith("file:")) applyTheme(w, t);
      // fade out while opening up a little (1.3.0), then drop it; the bar takes over for later loads
      const lw = viewWc(loader);
      if (lw) lw.executeJavaScript("document.body.style.transition='opacity .38s ease, transform .42s cubic-bezier(.2,0,0,1)';document.body.style.transform='scale(1.04)';document.body.style.opacity='0'").catch(() => {});
      setTimeout(() => {
        loaderGone = true;
        try { if (!w.isDestroyed()) w.contentView.removeChildView(loader); } catch { /* window closed */ }
        try { const gone = viewWc(loader); if (gone) gone.close(); } catch { /* already closed */ }
        try { if (!w.isDestroyed() && viewAlive(bar)) { w.contentView.addChildView(bar); fit(); } } catch { /* window closed */ }
      }, 380);
    };

    site.on("did-start-loading", () => {
      if (up) { tell(10); return; }
      if (barOn) return;
      barOn = true;
      const bw = viewWc(bar); if (bw) bw.executeJavaScript("window.dvBar&&dvBar(true)").catch(() => {});
    });
    site.on("did-stop-loading", () => {
      if (!barOn) return;
      barOn = false;
      const bw = viewWc(bar); if (bw) bw.executeJavaScript("window.dvBar&&dvBar(false)").catch(() => {});
    });
    site.on("did-navigate", () => { tell(45); if (up) { clearTimeout(poll); poll = setTimeout(check, 250); } });
    site.on("dom-ready", () => tell(75));
    // "Try again" on the loading screen (shown after 35 s)
    viewWc(loader) && viewWc(loader).on("did-navigate-in-page", (_e, url) => { if (up && /#retry-/.test(url)) site.loadURL(START_URL); });
    poll = setTimeout(check, 400);
    w.on("closed", () => { up = false; clearTimeout(poll); });
  };

  // ---------------------------------------------------------------- downloads
  const downloadsDir = () => {
    const dir = path.join(app.getPath("downloads"), "Doravo");
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  };
  const reserved = new Set();
  const uniquePath = (dir, name) => {
    const clean = (name || "Doravo-document").replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").slice(0, 150) || "Doravo-document";
    const ext = path.extname(clean), base = clean.slice(0, clean.length - ext.length);
    let p = path.join(dir, clean), i = 1;
    // reserved: names handed to downloads still in progress (two quick clicks must not share a file)
    while (fs.existsSync(p) || reserved.has(p.toLowerCase())) p = path.join(dir, `${base} (${i++})${ext}`);
    reserved.add(p.toLowerCase());
    return p;
  };

  const setUpSession = (ses) => {
    const ua = ses.getUserAgent().replace(/\s(doravo-core|Doravo ?Core)\/\S+/gi, "").replace(/\sElectron\/\S+/, "");
    ses.setUserAgent(ua + UA_TAG);

    const active = new Set();   // 1.3.0: download progress on the taskbar button
    const showProgress = () => {
      if (!win || win.isDestroyed()) return;
      let got = 0, total = 0, unknown = false;
      for (const it of active) { const t = it.getTotalBytes(); if (t > 0) { total += t; got += it.getReceivedBytes(); } else unknown = true; }
      if (!active.size) win.setProgressBar(-1);
      else if (unknown || !total) win.setProgressBar(2, { mode: "indeterminate" });
      else win.setProgressBar(Math.min(1, got / total));
    };
    ses.on("will-download", (_e, item) => {
      const target = uniquePath(downloadsDir(), item.getFilename());
      item.setSavePath(target);
      active.add(item);
      showProgress();
      item.on("updated", showProgress);
      item.once("done", (_ev, state) => {
        active.delete(item);
        showProgress();
        if (state === "completed" && win && !win.isDestroyed() && !win.isFocused()) win.flashFrame(true);
        reserved.delete(target.toLowerCase());
        if (state !== "completed") {
          if (state !== "cancelled") dialog.showErrorBox("Download failed", "The file could not be saved. Please try again.");
          return;
        }
        const name = path.basename(target);
        if (Notification.isSupported()) {
          const n = new Notification({ title: "Saved to Downloads › Doravo", body: `${name}\nClick to open it.`, icon: path.join(__dirname, "icon.png") });
          n.on("click", () => shell.openPath(target));
          n.show();
        }
        if (/\.pdf$/i.test(name)) shell.openPath(target); // official PDFs open straight away, as in a browser
      });
    });

    // Camera (QR and face check-in, passport photo), microphone (Live Classes, 1.5.0), location
    // (attendance check) and notifications, for Doravo pages only.
    const allowed = new Set(["media", "display-capture", "geolocation", "notifications", "clipboard-sanitized-write", "fullscreen", "pointerLock"]);
    ses.setPermissionRequestHandler((wc, permission, callback, details) => {
      const origin = (details && (details.requestingUrl || details.securityOrigin)) || (wc && wc.getURL()) || "";
      if (!isDoravo(origin) || !allowed.has(permission)) return callback(false);
      callback(true);
    });
    ses.setPermissionCheckHandler((_wc, permission, origin) => isDoravo(origin) && allowed.has(permission));
    // Live Classes (1.5.0): "Share screen" in a live lesson. Electron has no screen picker of its own,
    // so the system picker is used where Windows offers it, else the first whole screen is shared.
    try {
      ses.setDisplayMediaRequestHandler((request, callback) => {
        const origin = (request && request.securityOrigin) || (request && request.frame && request.frame.url) || "";
        if (!isDoravo(origin)) return callback({});
        desktopCapturer.getSources({ types: ["screen", "window"] })
          .then((sources) => {
            const pick = sources.find((x) => x.id.startsWith("screen:")) || sources[0];
            callback(pick ? { video: pick } : {});
          })
          .catch(() => callback({}));
      }, { useSystemPicker: true });
    } catch { /* older Electron: screen sharing is simply not offered */ }
  };

  // ---------------------------------------------------------------- pages and windows
  const wire = (w) => {
    const wc = w.webContents;

    wc.setWindowOpenHandler(({ url }) => {
      if (isLocal(url) || isDoravo(url)) {
        // Print views, letters, gate passes, PDFs and Doravo links open in an app window.
        return {
          action: "allow",
          overrideBrowserWindowOptions: {
            width: 1000, height: 760, autoHideMenuBar: true, icon: path.join(__dirname, "icon.png"),
            // 1.4.0 (lag): print views, letters and PDFs are read, not typed in: no spell checker there
            webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, plugins: true, spellcheck: false },
          },
        };
      }
      openOutside(url);
      return { action: "deny" };
    });
    wc.on("did-create-window", (child) => wire(child));

    wc.on("will-navigate", (e, url) => {
      if (isDoravo(url) || isLocal(url) || url.startsWith("file:")) return;
      e.preventDefault();
      openOutside(url);
    });

    wc.on("did-fail-load", (_e, code, _desc, url, isMainFrame) => {
      // -3 = aborted (a new page started); anything else on the main page: show the offline page,
      // which tries the same address again (1.3.0).
      if (!isMainFrame || code === -3 || String(url).startsWith("file:")) return;
      w.loadFile(path.join(__dirname, "offline.html"), { query: { theme: theme(), url: isDoravo(url) ? url : START_URL } });
    });

    // 1.3.0: theme changes on the page, mouse back/forward buttons, Ctrl+wheel zoom (remembered)
    wc.on("did-finish-load", () => { if (isDoravo(wc.getURL())) wc.executeJavaScript(THEME_WATCH_JS).catch(() => {}); });
    wc.on("console-message", (e, _level, message) => {
      const msg = String((e && e.message) || message || "");
      if (msg.startsWith("__doravo_theme:") && isDoravo(wc.getURL())) applyTheme(w, msg.slice(15));
    });
    w.on("app-command", (_e, cmd) => {
      if (cmd === "browser-backward" && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
      else if (cmd === "browser-forward" && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
      else if (cmd === "browser-refresh") wc.reload();
    });
    wc.on("zoom-changed", (_e, dir) => {
      const z = Math.min(winState.ZOOM_MAX, Math.max(winState.ZOOM_MIN, wc.getZoomLevel() + (dir === "in" ? 0.5 : -0.5)));
      wc.setZoomLevel(z);
    });
    wc.on("found-in-page", (_e, r) => {
      const f = w.__dvFind;
      const fw = viewWc(f);
      if (fw) fw.send("doravo-find-result", { active: r.activeMatchOrdinal, total: r.matches });
    });

    wc.on("context-menu", (_e, p) => {
      const items = [];
      for (const s of (p.dictionarySuggestions || []).slice(0, 5)) items.push({ label: s, click: () => wc.replaceMisspelling(s) });
      if (items.length) items.push({ type: "separator" });
      if (p.isEditable) items.push({ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" });
      else if (p.selectionText) items.push({ role: "copy" });
      if (p.linkURL && !p.linkURL.startsWith("blob:")) items.push({ type: "separator" }, { label: "Copy link", click: () => require("electron").clipboard.writeText(p.linkURL) }, { label: "Open link in browser", click: () => openOutside(p.linkURL) });
      if (p.mediaType === "image" && p.srcURL && !p.isEditable) {
        if (items.length) items.push({ type: "separator" });
        items.push({ label: "Copy image", click: () => wc.copyImageAt(p.x, p.y) }, { label: "Save image as…", click: () => wc.downloadURL(p.srcURL) });
      }
      if (p.selectionText && !p.isEditable) items.push({ label: `Find “${p.selectionText.trim().slice(0, 24)}${p.selectionText.trim().length > 24 ? "…" : ""}” on this page`, click: () => openFind(w, p.selectionText.trim()) });
      if (!items.length) {
        items.push(
          { label: "Back", accelerator: "Alt+Left", enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
          { label: "Forward", accelerator: "Alt+Right", enabled: wc.navigationHistory.canGoForward(), click: () => wc.navigationHistory.goForward() },
          { label: "Reload", accelerator: "F5", click: () => wc.reload() },
          { type: "separator" },
          { label: "Find on this page…", accelerator: "CmdOrCtrl+F", click: () => openFind(w) },
          { label: "Print…", accelerator: "CmdOrCtrl+P", click: () => wc.print() },
        );
      }
      Menu.buildFromTemplate(items).popup({ window: w });
    });
  };

  // ---------------------------------------------------------------- find in page (1.3.0)
  const FIND_W = 420, FIND_H = 62;
  const placeFind = (w) => {
    const f = w.__dvFind;
    if (!viewAlive(f) || w.isDestroyed()) return;
    const { width } = w.getContentBounds();
    f.setBounds({ x: Math.max(0, width - FIND_W - 18), y: 4, width: Math.min(FIND_W, width), height: FIND_H });
  };
  const openFind = (w, text) => {
    if (!w || w.isDestroyed()) return;
    if (w.__dvFind && !viewAlive(w.__dvFind)) { w.__dvFind = null; w.__dvFindOn = false; }   // its page died: make a new one
    if (!w.__dvFind) {
      const f = localView("find.html", theme(), "find-preload.js");
      w.__dvFind = f;
      if (!w.__dvFindResize) { w.__dvFindResize = true; w.on("resize", () => placeFind(w)); }
      f.webContents.once("did-finish-load", () => f.webContents.send("doravo-find-open", { theme: theme(), text: text || "" }));
    } else {
      viewWc(w.__dvFind).send("doravo-find-open", { theme: theme(), text: text || "" });
    }
    if (!w.__dvFindOn) { w.contentView.addChildView(w.__dvFind); w.__dvFindOn = true; }
    placeFind(w);
    const fw = viewWc(w.__dvFind); if (fw) fw.focus();
  };
  const closeFind = (w) => {
    if (!w || w.isDestroyed() || !w.__dvFindOn) return;
    w.webContents.stopFindInPage("clearSelection");
    try { const fw = viewWc(w.__dvFind); if (fw) fw.send("doravo-find-closed"); w.contentView.removeChildView(w.__dvFind); } catch { /* closed */ }
    w.__dvFindOn = false;
    w.webContents.focus();
  };
  const findOwner = (sender) => BrowserWindow.getAllWindows().find((w) => !w.isDestroyed() && viewWc(w.__dvFind) === sender);
  ipcMain.on("doravo-find", (e, q) => {
    const w = findOwner(e.sender);
    if (!w || !q || typeof q.text !== "string") return;
    if (!q.text) { w.webContents.stopFindInPage("clearSelection"); return; }
    w.webContents.findInPage(q.text, { forward: q.forward !== false, findNext: !!q.findNext });
  });
  ipcMain.on("doravo-find-close", (e) => closeFind(findOwner(e.sender)));

  // ---------------------------------------------------------------- the main window
  const createWindow = () => {
    const st = readState();
    const b = winState.fitBounds(st, screen.getAllDisplays());   // 1.3.0: never out of sight
    win = new BrowserWindow({
      ...b, minWidth: winState.MIN.width, minHeight: winState.MIN.height,
      title: "Doravo Core", backgroundColor: theme() === "dark" ? "#0F1115" : "#F8FAFC", show: false, autoHideMenuBar: false,
      icon: path.join(__dirname, "icon.png"),
      // 1.4.0: site-preload.js gives Doravo pages window.DoravoDesktop (sign-in/out, notifications, counter)
      webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, plugins: true, spellcheck: true, preload: path.join(__dirname, "site-preload.js") },
    });
    nativeTheme.themeSource = theme();
    if (st.maximized) win.maximize();
    win.on("close", (e) => { if (examKioskOn()) { e.preventDefault(); examEventPage("close_attempted"); return; } saveState(win); });
    wire(win);
    if (examKioskOn()) setExamKiosk(true);   // 1.8.0: re-engage the exam kiosk after a restart
    win.on("blur", () => { if (examKioskOn() && win && !win.isDestroyed()) { examEventPage("window_blurred"); setTimeout(() => { if (examKioskOn() && win && !win.isDestroyed()) win.focus(); }, 250); } });
    win.on("minimize", () => { if (examKioskOn() && win && !win.isDestroyed()) { examEventPage("window_minimized"); setTimeout(() => { if (win && !win.isDestroyed() && win.isMinimized()) win.restore(); }, 300); } });
    win.webContents.on("leave-html-full-screen", () => { if (examKioskOn()) examEventPage("fullscreen_exited"); });
    addLoader(win);
    let zoom = winState.zoomLevel(st);   // Chromium then keeps it for the Doravo site
    win.webContents.on("did-finish-load", () => {
      if (!zoom || !win || win.isDestroyed() || !isDoravo(win.webContents.getURL())) return;
      win.webContents.setZoomLevel(zoom);
      zoom = 0;
    });
    win.webContents.on("before-input-event", (e, input) => {
      if (input.type === "keyDown" && input.key === "Escape" && win.__dvFindOn) { e.preventDefault(); closeFind(win); }
    });
    win.webContents.on("did-finish-load", () => {
      // 1.4.0: signed out — once the sign-in page is open it becomes page one (Back cannot reach the last person's pages)
      if (clearHistoryAfterLoad && win && !win.isDestroyed() && isDoravo(win.webContents.getURL())) { clearHistoryAfterLoad = false; clearHistory(win.webContents); }
    });
    win.show();            // at once: the loading screen is local, so the window is never blank
    wakeServer();
    win.loadURL(START_URL);
  };

  // ---------------------------------------------------------------- 1.4.0: what the website tells the app
  let clearHistoryAfterLoad = false;
  const clearHistory = (wc) => { try { wc.navigationHistory.clear(); } catch { try { wc.clearHistory(); } catch { /* old Electron */ } } };
  // A sleeping school server (free hosting) wakes while the loading screen shows.
  const wakeServer = () => {
    const api = readState().api;
    if (notifier._core.validApi(api)) fetch(`${api}/health`, { signal: AbortSignal.timeout(30000) }).catch(() => {});
  };
  const fromSite = (e) => win && !win.isDestroyed() && e.sender === win.webContents && isDoravo(e.sender.getURL());
  ipcMain.handle("doravo-site-school-server", async (e, envelope, name) => {
    if (!fromSite(e)) throw new Error("Not allowed.");
    if (typeof envelope !== "string" || envelope.length > 65536 || !/^[A-Za-z0-9_.-]+\.exe$/i.test(String(name || ""))) throw new Error("Invalid school server configuration.");
    const parsed = JSON.parse(envelope); if (parsed.v !== 1 || !parsed.payload || !parsed.signature) throw new Error("Invalid school server signature envelope.");
    const resource = app.isPackaged ? path.join(process.resourcesPath, "Doravo-School-Server-template.exe") : path.join(__dirname, "../resources/Doravo-School-Server-template.exe");
    if (!fs.existsSync(resource)) throw new Error("This app does not include the offline server. Update Doravo Core.");
    const r = await dialog.showSaveDialog(win, { title: "Save your configured Windows school server", defaultPath: name, filters: [{ name: "Windows executable", extensions: ["exe"] }] });
    if (r.canceled || !r.filePath) return { canceled: true };
    const magic = Buffer.from("DORAVO-SCHOOL-LAN-CONFIG-V1\n", "ascii"), bytes = Buffer.from(envelope), len = Buffer.alloc(8); len.writeBigUInt64BE(BigInt(bytes.length));
    const out = fs.createWriteStream(r.filePath, { flags: "w" });
    await new Promise((resolve, reject) => { const src = fs.createReadStream(resource); src.on("error", reject); out.on("error", reject); out.on("finish", resolve); src.pipe(out, { end: false }); src.on("end", () => out.end(Buffer.concat([bytes, len, magic]))); });
    return { saved: true, path: r.filePath };
  });
  ipcMain.on("doravo-site-version", (e) => { e.returnValue = VERSION; });
  ipcMain.on("doravo-site-exam-mode-stored", (e) => { if (!fromSite(e)) { e.returnValue = ""; return; } const v = examState().saved; e.returnValue = v && typeof v === "object" ? JSON.stringify(v) : ""; });
  ipcMain.on("doravo-site", (e, m) => {
    if (!fromSite(e) || !m || typeof m.kind !== "string") return;
    const wc = win.webContents;
    if (m.kind === "signedIn") clearHistory(wc);                                   // this page is page one
    else if (m.kind === "signedOut") { notifier.stop(); clearHistory(wc); clearHistoryAfterLoad = true; }
    else if (m.kind === "badge") notifier.pageCount(m.count);
    else if (m.kind === "apiBase" && notifier._core.validApi(m.api)) {
      try { if (readState().api !== m.api) fs.writeFileSync(stateFile(), JSON.stringify({ ...readState(), api: m.api })); } catch { /* ignore */ }
    } else if (m.kind === "notifications") notifier.start(m.token, m.api, m.path);
    else if (m.kind === "examKiosk") setExamKiosk(!!m.on);   // 1.8.0: the website gate locks/releases the window
    else if (m.kind === "examModeStore") { try { const v = JSON.parse(String(m.json || "")); if (v && typeof v === "object" && !Array.isArray(v)) { examState().saved = v; saveExamState(); } } catch { /* ignore */ } }
    // 1.5.1: Teacher Docs preview. Windows leaves the window out of screenshots and screen recordings while on.
    else if (m.kind === "secure") { try { win.setContentProtection(!!m.on); } catch { /* older Windows */ } }
  });
  const openPage = (p) => {
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show(); win.focus();
    win.loadURL(`https://www.${SITE}${notifier._core.safePath(p)}`);
  };

  // Help > Check for updates (1.3.0)
  const checkUpdates = async () => {
    const w = focused();
    const r = await checkForUpdatesNow();
    const msg = {
      dev: ["Updates", "This copy of Doravo was not installed from a release, so it does not update itself."],
      offline: ["No internet", "Doravo checks for updates when this computer is online."],
      busy: ["Checking", "Doravo is already checking for updates. Try again in a minute."],
      latest: ["Doravo is up to date", `You have the newest version, ${VERSION}.`],
      downloading: ["Update found", `Version ${r.version} is downloading in the background. It installs by itself when you close Doravo.`],
      ready: ["Update ready", `Version ${r.version} has been downloaded. Close Doravo to install it; it opens again as the new version.`],
      error: ["Could not check", "Doravo could not check for updates just now. It tries again by itself every few hours."],
    }[r.state] || ["Updates", "Doravo checks for updates by itself."];
    dialog.showMessageBox(w, { type: r.state === "error" ? "warning" : "info", title: "Doravo Core updates", message: msg[0], detail: msg[1] });
  };

  // ---------------------------------------------------------------- menu
  const focused = () => BrowserWindow.getFocusedWindow() || win;
  const menu = Menu.buildFromTemplate([
    { label: "File", submenu: [
      { label: "Home", accelerator: "Alt+Home", click: () => win && win.loadURL(START_URL) },
      { label: "Print…", accelerator: "CmdOrCtrl+P", click: () => focused() && focused().webContents.print() },
      { label: "Open the Downloads › Doravo folder", accelerator: "CmdOrCtrl+J", click: () => shell.openPath(downloadsDir()) },
      { type: "separator" },
      { role: "quit", label: "Exit" },
    ] },
    { label: "Edit", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" },
      { type: "separator" },
      { label: "Find on this page…", accelerator: "CmdOrCtrl+F", click: () => openFind(win) },
      { label: "Find next", accelerator: "F3", click: () => openFind(win) },
    ] },
    { label: "View", submenu: [
      { label: "Back", accelerator: "Alt+Left", click: () => { const wc = focused() && focused().webContents; if (wc && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack(); } },
      { label: "Forward", accelerator: "Alt+Right", click: () => { const wc = focused() && focused().webContents; if (wc && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward(); } },
      { role: "reload", accelerator: "F5" },
      { label: "Reload (Ctrl+R)", accelerator: "CmdOrCtrl+R", visible: false, click: () => focused() && focused().webContents.reload() },
      { label: "Reload without saved copies", accelerator: "CmdOrCtrl+Shift+R", click: () => focused() && focused().webContents.reloadIgnoringCache() },
      { type: "separator" },
      { role: "zoomIn", accelerator: "CmdOrCtrl+=" }, { role: "zoomOut" }, { role: "resetZoom" },
      { type: "separator" },
      { role: "togglefullscreen", accelerator: "F11" },
    ] },
    { label: "Help", submenu: [
      { label: "Doravo Core website", click: () => shell.openExternal("https://www.doravocore.co.ke") },
      { label: "Open this page in your browser", click: () => { const u = focused() && focused().webContents.getURL(); if (u && isDoravo(u)) shell.openExternal(u); } },
      { type: "separator" },
      { label: "Check for updates…", click: () => checkUpdates() },
      { label: "Keyboard shortcuts", click: () => dialog.showMessageBox(focused(), { type: "info", title: "Keyboard shortcuts", message: "Keyboard shortcuts",
        detail: "Ctrl+F  Find on this page\nF3  Find next\nF5 or Ctrl+R  Reload\nAlt+Left / Alt+Right  Back / Forward\nAlt+Home  Home\nCtrl+P  Print\nCtrl+J  Downloads folder\nCtrl+ + / Ctrl+ - / Ctrl+0  Zoom in / out / reset\nF11  Full screen\n\nThe back and forward buttons on a mouse work too." }) },
      { type: "separator" },
      { label: `About Doravo Core (version ${VERSION})`, click: () => dialog.showMessageBox(focused(), { type: "info", title: "Doravo Core", message: `Doravo Core for Windows\nVersion ${VERSION}`, detail: "School management by Doravo.\nwww.doravocore.co.ke" }) },
    ] },
  ]);

  app.on("second-instance", () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.on("browser-window-focus", (_e, w) => { if (w === win) w.flashFrame(false); });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(menu);
    setUpSession(session.defaultSession);
    createWindow();
    notifier.init(() => win, openPage);   // 1.4.0
    startUpdates();
  });

  app.on("window-all-closed", () => app.quit());

  // Nothing but Doravo pages may attach webviews or open windows with Node.
  app.on("web-contents-created", (_e, wc) => {
    wc.on("will-attach-webview", (ev) => ev.preventDefault());
  });
}
