"use strict";
/* Structural checks for the 1.8.0 exam kiosk wiring (the Electron main
   process itself needs a display; these pin the bridge contract the
   website relies on: window.DoravoDesktop.examKiosk/examModeStore/
   examModeStored, native persistence, and doravo:exam-event signals). */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const pre = fs.readFileSync(path.join(__dirname, "../app/site-preload.js"), "utf8");
const main = fs.readFileSync(path.join(__dirname, "../app/main.js"), "utf8");

for (const n of ["examKiosk", "examModeStore", "examModeStored"]) {
  assert.ok(pre.includes(`${n}:`), `preload exposes ${n}`);
  assert.ok(pre.includes(n) && (pre.includes("doravo-site") || pre.includes("doravo-site-exam-mode-stored")), `${n} talks to the main process`);
}
assert.ok(pre.includes("doravo:exam-event"), "native signals become page events");
assert.ok(main.includes("doravo-site-exam-mode-stored"), "main answers the stored-status sync call");
assert.ok(main.includes("examKiosk"), "main handles the examKiosk kind");
assert.ok(main.includes("examModeStore"), "main handles the examModeStore kind");
assert.ok(main.includes("exam-mode.json"), "exam mode persists in the app");
assert.ok(main.includes("setKiosk(true)"), "the window actually locks");
assert.ok(main.includes("close_attempted") && main.includes("window_blurred") && main.includes("window_minimized"), "escape signals are forwarded");
assert.ok(main.includes("fromSite"), "bridge stays site-guarded");
console.log("exam-kiosk structural checks passed");
