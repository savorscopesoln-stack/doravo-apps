/* Doravo Core for Windows: the school's Doravo site in its own window.
   Everything (sign-in, offline copies, exams) is the website itself; this file adds what a
   desktop app needs: one window, saved downloads, printing, camera/location for check-in,
   copy/paste menu, external links in the browser and an offline page. */
"use strict";

const { app, BrowserWindow, WebContentsView, Menu, Notification, session, shell, dialog } = require("electron");
const path = require("path");
const fs = require("fs");
const { startUpdates } = require("./updater");   // update 30: in-app updates

// DORAVO_START_URL: developers only (a local test server); the installed app always opens the real site.
const START_URL = (!app.isPackaged && process.env.DORAVO_START_URL) || "https://www.doravocore.co.ke/login?source=app";
const SITE = "doravocore.co.ke";
const VERSION = app.getVersion();
const UA_TAG = ` DoravoApp/${VERSION} (Windows)`;

/** "wait" until the Doravo page has drawn something; then the page's theme ("light" / "dark"). Same test as Android. */
const READY_JS = `(function(){try{
  if(location.protocol==='file:')return document.readyState==='loading'?'wait':'light';
  if(!document.body||location.href==='about:blank')return 'wait';
  var th=document.documentElement.getAttribute('data-theme')==='dark'?'dark':'light';
  var r=document.getElementById('root');
  if(!r)return document.readyState==='complete'?th:'wait';
  if(document.getElementById('dv-boot'))return 'wait';
  var c=r.children,has=false;for(var i=0;i<c.length;i++){var t=c[i].tagName;if(t!=='SCRIPT'&&t!=='NOSCRIPT'&&t!=='TEMPLATE'&&t!=='STYLE')has=true;}
  if(!has)return 'wait';
  return (r.innerText||'').trim().length>0||r.querySelector('img,svg,canvas,video')?th:'wait';
}catch(e){return 'wait'}})()`;

app.setAppUserModelId("ke.co.doravocore.app"); // Windows notifications and taskbar grouping

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let win = null;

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
      fs.writeFileSync(stateFile(), JSON.stringify({ ...readState(), ...b, maximized: w.isMaximized() }));
    } catch { /* ignore */ }
  };

  const theme = () => (readState().theme === "dark" ? "dark" : "light");   // the page's theme last time
  const saveTheme = (t) => {
    try { fs.writeFileSync(stateFile(), JSON.stringify({ ...readState(), theme: t })); } catch { /* ignore */ }
  };

  // ---------------------------------------------------------------- loading screen and top bar (update 28)
  // The window opens at once with app/loading.html over it while the site loads underneath, so nobody stares
  // at a blank window on a slow line. When the site has drawn, the loading screen fades out. Full page loads
  // after that get a thin bar along the top (app/topbar.html).
  const localView = (file, t) => {
    const v = new WebContentsView({ webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, javascript: true } });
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
    const fit = () => {
      const { width, height } = w.getContentBounds();
      if (!loader.webContents.isDestroyed()) loader.setBounds({ x: 0, y: 0, width, height });
      bar.setBounds({ x: 0, y: 0, width, height: 3 });
    };
    w.contentView.addChildView(loader);
    fit();
    w.on("resize", fit);

    const site = w.webContents;
    let up = true, poll = null, barOn = false;
    const tell = (n) => { if (up && !loader.webContents.isDestroyed()) loader.webContents.executeJavaScript(`window.dvProgress&&dvProgress(${n})`).catch(() => {}); };
    const check = () => {
      if (!up || site.isDestroyed()) return;
      site.executeJavaScript(READY_JS).then((r) => {
        if (r === "light" || r === "dark") ready(r);
        else poll = setTimeout(check, 250);
      }).catch(() => { poll = setTimeout(check, 250); });
    };
    const ready = (t) => {
      if (!up) return;
      up = false;
      clearTimeout(poll);
      if (!site.getURL().startsWith("file:")) saveTheme(t);
      // fade out, then drop it; the bar takes over for later loads
      loader.webContents.executeJavaScript("document.body.style.transition='opacity .35s ease';document.body.style.opacity='0'").catch(() => {});
      setTimeout(() => {
        try { w.contentView.removeChildView(loader); loader.webContents.close(); } catch { /* window closed */ }
        try { w.contentView.addChildView(bar); fit(); } catch { /* window closed */ }
      }, 380);
    };

    site.on("did-start-loading", () => {
      if (up) { tell(10); return; }
      if (barOn) return;
      barOn = true;
      bar.webContents.executeJavaScript("window.dvBar&&dvBar(true)").catch(() => {});
    });
    site.on("did-stop-loading", () => {
      if (!barOn) return;
      barOn = false;
      bar.webContents.executeJavaScript("window.dvBar&&dvBar(false)").catch(() => {});
    });
    site.on("did-navigate", () => { tell(45); if (up) { clearTimeout(poll); poll = setTimeout(check, 250); } });
    site.on("dom-ready", () => tell(75));
    // "Try again" on the loading screen (shown after 35 s)
    loader.webContents.on("did-navigate-in-page", (_e, url) => { if (up && /#retry-/.test(url)) site.loadURL(START_URL); });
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

    ses.on("will-download", (_e, item) => {
      const target = uniquePath(downloadsDir(), item.getFilename());
      item.setSavePath(target);
      item.once("done", (_ev, state) => {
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

    // Camera (QR and face check-in, passport photo), location (attendance check) and notifications,
    // for Doravo pages only.
    const allowed = new Set(["media", "geolocation", "notifications", "clipboard-sanitized-write", "fullscreen", "pointerLock"]);
    ses.setPermissionRequestHandler((wc, permission, callback, details) => {
      const origin = (details && (details.requestingUrl || details.securityOrigin)) || (wc && wc.getURL()) || "";
      if (!isDoravo(origin) || !allowed.has(permission)) return callback(false);
      if (permission === "media" && details.mediaTypes && details.mediaTypes.includes("audio") && !details.mediaTypes.includes("video")) return callback(false);
      callback(true);
    });
    ses.setPermissionCheckHandler((_wc, permission, origin) => isDoravo(origin) && allowed.has(permission));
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
            webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, plugins: true, spellcheck: true },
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
      // -3 = aborted (a new page started); anything else on the main page: show the offline page.
      if (!isMainFrame || code === -3 || String(url).startsWith("file:")) return;
      w.loadFile(path.join(__dirname, "offline.html"));
    });

    wc.on("context-menu", (_e, p) => {
      const items = [];
      for (const s of (p.dictionarySuggestions || []).slice(0, 5)) items.push({ label: s, click: () => wc.replaceMisspelling(s) });
      if (items.length) items.push({ type: "separator" });
      if (p.isEditable) items.push({ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" });
      else if (p.selectionText) items.push({ role: "copy" });
      if (p.linkURL && !p.linkURL.startsWith("blob:")) items.push({ type: "separator" }, { label: "Copy link", click: () => require("electron").clipboard.writeText(p.linkURL) }, { label: "Open link in browser", click: () => openOutside(p.linkURL) });
      if (!items.length) items.push({ label: "Back", enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() }, { label: "Reload", click: () => wc.reload() }, { label: "Print…", click: () => wc.print() });
      Menu.buildFromTemplate(items).popup({ window: w });
    });
  };

  const createWindow = () => {
    const st = readState();
    win = new BrowserWindow({
      x: st.x, y: st.y, width: st.width || 1280, height: st.height || 820, minWidth: 360, minHeight: 480,
      title: "Doravo Core", backgroundColor: theme() === "dark" ? "#0F1115" : "#F8FAFC", show: false, autoHideMenuBar: false,
      icon: path.join(__dirname, "icon.png"),
      webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, plugins: true, spellcheck: true },
    });
    if (st.maximized) win.maximize();
    win.on("close", () => saveState(win));
    wire(win);
    addLoader(win);
    win.show();            // at once: the loading screen is local, so the window is never blank
    win.loadURL(START_URL);
  };

  // ---------------------------------------------------------------- menu
  const focused = () => BrowserWindow.getFocusedWindow() || win;
  const menu = Menu.buildFromTemplate([
    { label: "File", submenu: [
      { label: "Home", accelerator: "Alt+Home", click: () => win && win.loadURL(START_URL) },
      { label: "Print…", accelerator: "CmdOrCtrl+P", click: () => focused() && focused().webContents.print() },
      { label: "Open the Downloads › Doravo folder", click: () => shell.openPath(downloadsDir()) },
      { type: "separator" },
      { role: "quit", label: "Exit" },
    ] },
    { label: "Edit", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] },
    { label: "View", submenu: [
      { label: "Back", accelerator: "Alt+Left", click: () => { const wc = focused() && focused().webContents; if (wc && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack(); } },
      { label: "Forward", accelerator: "Alt+Right", click: () => { const wc = focused() && focused().webContents; if (wc && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward(); } },
      { role: "reload", accelerator: "F5" },
      { type: "separator" },
      { role: "zoomIn", accelerator: "CmdOrCtrl+=" }, { role: "zoomOut" }, { role: "resetZoom" },
      { type: "separator" },
      { role: "togglefullscreen", accelerator: "F11" },
    ] },
    { label: "Help", submenu: [
      { label: "Doravo Core website", click: () => shell.openExternal("https://www.doravocore.co.ke") },
      { label: "Open this page in your browser", click: () => { const u = focused() && focused().webContents.getURL(); if (u && isDoravo(u)) shell.openExternal(u); } },
      { type: "separator" },
      { label: `About Doravo Core (version ${VERSION})`, click: () => dialog.showMessageBox(focused(), { type: "info", title: "Doravo Core", message: `Doravo Core for Windows\nVersion ${VERSION}`, detail: "School management by Doravo.\nwww.doravocore.co.ke" }) },
    ] },
  ]);

  app.on("second-instance", () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(menu);
    setUpSession(session.defaultSession);
    createWindow();
    startUpdates();
  });

  app.on("window-all-closed", () => app.quit());

  // Nothing but Doravo pages may attach webviews or open windows with Node.
  app.on("web-contents-created", (_e, wc) => {
    wc.on("will-attach-webview", (ev) => ev.preventDefault());
  });
}
