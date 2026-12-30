/* Doravo Core for Windows 1.4.0: what the Doravo website may ask of the app (window.DoravoDesktop).
   Only short messages go to app/main.js, which checks that they come from a Doravo page. No Node in the page. */
"use strict";
const { contextBridge, ipcRenderer } = require("electron");

const str = (v, max) => String(v == null ? "" : v).slice(0, max);
/* 1.8.0 exam kiosk signals from the main process, re-dispatched on the page
   window as "doravo:exam-event" (same as Android + the Exam Kiosk EXE). */
ipcRenderer.on("doravo-exam-event", (_e, type) => {
  try { window.dispatchEvent(new CustomEvent("doravo:exam-event", { detail: { type: String(type || "") } })); } catch { /* ignore */ }
});
contextBridge.exposeInMainWorld("DoravoDesktop", {
  version: () => ipcRenderer.sendSync("doravo-site-version"),
  signedIn: () => ipcRenderer.send("doravo-site", { kind: "signedIn" }),
  signedOut: () => ipcRenderer.send("doravo-site", { kind: "signedOut" }),
  badge: (n) => ipcRenderer.send("doravo-site", { kind: "badge", count: Math.max(0, Math.min(9999, Number(n) || 0)) }),
  apiBase: (api) => ipcRenderer.send("doravo-site", { kind: "apiBase", api: str(api, 300) }),
  secure: (on) => ipcRenderer.send("doravo-site", { kind: "secure", on: !!on }),
  saveSchoolServer: (envelope, name) => ipcRenderer.invoke("doravo-site-school-server", String(envelope || ""), String(name || "")),
  notifications: (token, api, path) => ipcRenderer.send("doravo-site", { kind: "notifications", token: str(token, 120), api: str(api, 300), path: str(path, 200) }),
  /* 1.8.0 exam kiosk: lock/release this window with the school's exam mode,
     and remember the switch + schedule in the app (browsers keep nothing). */
  examKiosk: (on) => ipcRenderer.send("doravo-site", { kind: "examKiosk", on: !!on }),
  examModeStore: (json) => ipcRenderer.send("doravo-site", { kind: "examModeStore", json: str(json, 65536) }),
  examModeStored: () => ipcRenderer.sendSync("doravo-site-exam-mode-stored"),
});
