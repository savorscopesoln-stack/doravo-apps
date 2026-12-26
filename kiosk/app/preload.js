"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("DoravoKiosk", Object.freeze({
  version: "1.0.0", platform: "Windows", available: true,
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
}));
