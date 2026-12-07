/* Run: node scripts/test-nav-progress.mjs   (no framework — plain node:assert)
   Update 28: the top progress bar's busy logic (src/utils/navProgress.js), the loading screen in index.html
   and the prerender guard that puts it back on app pages. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { begin, markNavigation, inNavWindow, isBusy, subscribe, trackRequests, _reset, NAV_WINDOW_MS, SESSION_MS, settled, QUIET_MS } from "../src/utils/navProgress.js";

let n = 0, failed = 0;
const test = async (name, fn) => {
  try { _reset(); await fn(); n++; console.log("  ok  ", name); }
  catch (e) { failed++; console.log("  FAIL", name, "\n      ", e.message); }
};
/* A stand-in for an axios instance: runs request interceptors, then the adapter, then response interceptors. */
function fakeAxios() {
  const reqs = [], ress = [];
  return {
    interceptors: { request: { use: (f) => reqs.push(f) }, response: { use: (ok, bad) => ress.push([ok, bad]) } },
    send(cfg, answer) {
      let c = cfg;
      for (const f of reqs) c = f(c);
      return {
        cfg: c,
        finish: (fail = false) => {
          const [ok, bad] = ress[0];
          return fail ? bad({ config: c }).catch(() => "rejected") : ok({ config: c, data: answer });
        },
      };
    },
  };
}

console.log("navProgress");

await test("update 31: settled only when nothing is loading and it has been quiet for a moment (the apps' loading screen)", () => {
  const t0 = Date.now();
  markNavigation(t0);
  assert.equal(settled(t0 + 10), false, "the page just changed");
  const end = begin();
  assert.equal(settled(Date.now() + QUIET_MS + 50), false, "a request of the page is still out");
  end();
  assert.equal(settled(Date.now() + 10), false, "the answer just came: another request may follow");
  assert.equal(settled(Date.now() + QUIET_MS + 10), true);
});

await test("begin / end count, and ending twice is harmless", () => {
  const seen = [];
  subscribe((on) => seen.push(on));
  const a = begin(), b = begin();
  assert.equal(isBusy(), true);
  a(); a();
  assert.equal(isBusy(), true, "b is still open");
  b();
  assert.equal(isBusy(), false);
  assert.deepEqual(seen, [true, true, true, false]);
});

await test("requests count only while a page is opening", () => {
  const t = Date.now();
  assert.equal(inNavWindow(t), false, "no page change yet");
  markNavigation(t);
  assert.equal(inNavWindow(t + 100), true);
  assert.equal(inNavWindow(t + NAV_WINDOW_MS + 50), false, "quiet for longer than the window");
});

await test("a chain of requests keeps the session open, but never longer than SESSION_MS", () => {
  const t0 = Date.now() - SESSION_MS - 10;
  markNavigation(t0);
  begin()(); // activity just now
  assert.equal(inNavWindow(), false, "the page change was too long ago");
});

await test("axios: page requests hold the bar until they answer; prefetch and background requests do not", async () => {
  const ax = fakeAxios();
  trackRequests(ax);
  const bg = ax.send({ url: "/notifications" });
  assert.equal(bg.cfg._navEnd, undefined, "before any page change: not counted");
  markNavigation();
  const pre = ax.send({ url: "/students", prefetch: true });
  assert.equal(pre.cfg._navEnd, undefined, "prefetch is never counted");
  const r1 = ax.send({ url: "/dashboard" });
  const r2 = ax.send({ url: "/classes" });
  assert.equal(isBusy(), true);
  await r1.finish();
  assert.equal(isBusy(), true, "r2 still loading");
  assert.equal(await r2.finish(true), "rejected", "errors are passed on unchanged");
  assert.equal(isBusy(), false, "a failed request also ends");
});

await test("index.html: the loading screen is in the page and fonts no longer block the first paint", () => {
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(html.includes('id="dv-boot-tpl"') && html.includes("window.__dvBootMount"), "template + starter");
  const root = html.slice(html.indexOf('<div id="root">'));
  assert.ok(root.indexOf("__dvBootMount()") < root.indexOf("<noscript>"), "started inside #root");
  assert.ok(html.indexOf('id="dv-boot-tpl"') < html.indexOf('<div id="root">'), "template before #root so the starter finds it");
  assert.ok(!/<link\s+href="https:\/\/fonts\.googleapis\.com[^>]*rel="stylesheet"/.test(html), "no render-blocking font stylesheet");
  assert.ok(/rel="preload" as="style" href="https:\/\/fonts\.googleapis\.com/.test(html));
  // the prerender fills #root with a regex that needs </div> right before </body>
  assert.ok(/<div id="root">[\s\S]*?<\/div>\s*<script type="module"[^>]*><\/script>\s*<\/body>/.test(html) || /<div id="root">[\s\S]*?<\/div>\s*<\/body>/.test(html));
});

await test("prerender guard: app pages get the loading screen, not a blank page", () => {
  const src = fs.readFileSync(new URL("./prerender-landing.mjs", import.meta.url), "utf8");
  assert.ok(/r&&\(r\.innerHTML=\\?"\\?"\);[^`]*window\.__dvBootMount&&window\.__dvBootMount\(\)/.test(src), "guard starts the loading screen after emptying #root");
});

await test("the first page no longer downloads jsPDF", () => {
  const te = fs.readFileSync(new URL("../src/utils/tableExport.js", import.meta.url), "utf8");
  assert.ok(!/^import[^\n]*pdfExport/m.test(te), "no static import of pdfExport in tableExport");
  assert.ok(te.includes('await import("./pdfExport")'));
});

console.log(`\n${n} passed, ${failed} failed`);
if (failed) process.exit(1);
