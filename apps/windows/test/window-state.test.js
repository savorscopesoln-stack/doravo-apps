/* node test/window-state.test.js — window size and place (1.3.0). */
"use strict";
const assert = require("assert");
const ws = require("../app/window-state");
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const one = [{ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }];
const two = [...one, { workArea: { x: 1920, y: 0, width: 1600, height: 860 } }];

t("first run: default size, centred", () => {
  assert.deepStrictEqual(ws.fitBounds({}, one), { width: 1280, height: 820 });
  assert.deepStrictEqual(ws.fitBounds(null, []), { width: 1280, height: 820 });
});
t("a saved place on screen is kept", () => {
  assert.deepStrictEqual(ws.fitBounds({ x: 100, y: 50, width: 1000, height: 700 }, one), { x: 100, y: 50, width: 1000, height: 700 });
  assert.deepStrictEqual(ws.fitBounds({ x: 2000, y: 40, width: 1200, height: 800 }, two), { x: 2000, y: 40, width: 1200, height: 800 });
});
t("second screen unplugged: back on the main screen, centred", () => {
  assert.deepStrictEqual(ws.fitBounds({ x: 2000, y: 40, width: 1200, height: 800 }, one), { width: 1200, height: 800 });
});
t("title bar above the screen or almost off the bottom: centred", () => {
  assert.deepStrictEqual(ws.fitBounds({ x: 100, y: -300, width: 900, height: 700 }, one), { width: 900, height: 700 });
  assert.deepStrictEqual(ws.fitBounds({ x: 100, y: 1020, width: 900, height: 700 }, one), { width: 900, height: 700 });
});
t("too big for the screen: shrunk; too small: minimum size", () => {
  assert.deepStrictEqual(ws.fitBounds({ width: 5000, height: 3000 }, one), { width: 1920, height: 1040 });
  assert.deepStrictEqual(ws.fitBounds({ width: 100, height: 100 }, one), { width: 360, height: 480 });
  assert.deepStrictEqual(ws.fitBounds({ x: "a", y: null, width: "big" }, one), { width: 1280, height: 820 });
});
t("zoom kept in range, in half steps", () => {
  assert.strictEqual(ws.zoomLevel({}), 0);
  assert.strictEqual(ws.zoomLevel({ zoom: 1.2 }), 1);
  assert.strictEqual(ws.zoomLevel({ zoom: 9 }), 4);
  assert.strictEqual(ws.zoomLevel({ zoom: -9 }), -3);
  assert.strictEqual(ws.zoomLevel({ zoom: NaN }), 0);
  assert.strictEqual(ws.zoomPercent(0), 100);
  assert.strictEqual(ws.zoomPercent(1), 120);
});
console.log(`\n${n} passed`);
