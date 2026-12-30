"use strict";
const { contextBridge, ipcRenderer } = require("electron");
/* Native integrity signals (window blur/minimise/close attempts, fullscreen
   exit) arrive here from the main process and are re-dispatched on the page
   window as "doravo:exam-event" — the same event the Android app sends — so
   the exam page counts them like its own detectors. Listening starts at
   preload time: events that fire before the page subscribes are not lost. */
ipcRenderer.on("kiosk:integrity", (_e, ev) => {
  try { window.dispatchEvent(new CustomEvent("doravo:exam-event", { detail: ev || {} })); } catch { /* ignore */ }
});
contextBridge.exposeInMainWorld("DoravoKiosk", Object.freeze({
  version: "1.1.0", platform: "Windows", available: true,
  blockInternet: () => ipcRenderer.sendSync("kiosk:block"),
  settings: () => ipcRenderer.invoke("kiosk:settings"),
  save: (config) => ipcRenderer.invoke("kiosk:save", config),
  start: (config) => ipcRenderer.invoke("kiosk:start", config),
  import: () => ipcRenderer.invoke("kiosk:import"),
  export: () => ipcRenderer.invoke("kiosk:export"),
  quit: (password) => ipcRenderer.invoke("kiosk:quit", String(password || "")),
  requestQuit: () => ipcRenderer.invoke("kiosk:requestQuit"),
  reload: () => ipcRenderer.invoke("kiosk:reload"),
  configure: () => ipcRenderer.invoke("kiosk:configure"),
  enroll: (assessment, api) => ipcRenderer.invoke("kiosk:enroll", Number(assessment), String(api || "")),
  state: (state) => ipcRenderer.send("kiosk:state", state),
  saveSchoolServer: (envelope, name) => ipcRenderer.invoke("kiosk:server", envelope, name),
  /* 1.1.0 exam mode: the website's gate tells the kiosk when the school's
     exam mode should lock this device (and release it for staff). The
     remembered switch + schedule are kept by the app itself. */
  examMode: (on) => ipcRenderer.invoke("kiosk:exam-mode", !!on),
  examModeStore: (json) => ipcRenderer.invoke("kiosk:exam-mode-store", String(json || "")),
  examModeStored: () => ipcRenderer.sendSync("kiosk:exam-mode-stored"),
  onIntegrity: (cb) => ipcRenderer.on("kiosk:integrity", (_e, ev) => { if (typeof cb === "function") cb(ev); }),
  onFlags: (cb) => ipcRenderer.on("kiosk:flags", (_e, n) => { if (typeof cb === "function") cb(n); }),
}));
