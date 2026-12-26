"use strict";
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../assets/doravo-bridge.js"), "utf8");
function setup(implementation) {
  const native = { saveSchoolServer: implementation };
  const window = { DoravoNative: native, addEventListener() {}, open() { return null; } };
  class Anchor { click() {} } class Events { dispatchEvent() {} }
  const ctx = { window, document: { addEventListener() {}, head: null }, navigator: {}, location: { protocol: "https:" }, URL: { createObjectURL() { return "blob:test"; }, revokeObjectURL() {} }, Blob: class {}, HTMLAnchorElement: Anchor, EventTarget: Events, setTimeout, clearTimeout, console };
  vm.runInNewContext(source, ctx, { filename: "doravo-bridge.js" });
  return window;
}
(async () => {
  let call;
  const w = setup((envelope, name, id) => { call = { envelope, name, id }; setImmediate(() => w.__doravoSchoolServerResult(id, true, "saved")); });
  const ok = await w.DoravoSchoolServer.saveSchoolServer("{\"v\":1}", "Doravo-School-Server-school.exe");
  assert.equal(ok.saved, true); assert.equal(call.name, "Doravo-School-Server-school.exe"); assert.match(call.id, /^\d+-[a-z0-9]+$/);
  const bad = setup((_envelope, _name, id) => setImmediate(() => bad.__doravoSchoolServerResult(id, false, "storage failed")));
  await assert.rejects(bad.DoravoSchoolServer.saveSchoolServer("{}", "x.exe"), /storage failed/);
  const thrown = setup(() => { throw new Error("bridge unavailable"); });
  await assert.rejects(thrown.DoravoSchoolServer.saveSchoolServer("{}", "x.exe"), /bridge unavailable/);
  console.log("3/3 Android school-server bridge checks passed");
})().catch((e) => { console.error(e); process.exitCode = 1; });
