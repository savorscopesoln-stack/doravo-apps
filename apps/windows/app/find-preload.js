/* The find bar's only link to the app (1.3.0): search the page, step through matches, close.
   Sandboxed preload: nothing but these three calls reaches the page in find.html. */
"use strict";
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("doravoFind", {
  find: (text, forward, findNext) => ipcRenderer.send("doravo-find", { text: String(text || "").slice(0, 200), forward: !!forward, findNext: !!findNext }),
  close: () => ipcRenderer.send("doravo-find-close"),
  onResult: (fn) => ipcRenderer.on("doravo-find-result", (_e, r) => fn(r)),
  onOpen: (fn) => ipcRenderer.on("doravo-find-open", (_e, r) => fn(r)),
  onClose: (fn) => ipcRenderer.on("doravo-find-closed", () => fn()),
});
