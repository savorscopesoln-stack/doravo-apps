// Tests apps/release/what-to-build.mjs against a fake GitHub. Run: node apps/release/test/what-to-build.test.mjs
import http from "node:http";
import { execFile } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(HERE, "../what-to-build.mjs");
const APPS = path.resolve(HERE, "../..");
const winV = JSON.parse(fs.readFileSync(path.join(APPS, "windows/package.json"), "utf8")).version;
const props = fs.readFileSync(path.join(APPS, "android/app.properties"), "utf8");
const andV = /versionName=(.*)/.exec(props)[1].trim(), andCode = +/versionCode=(\d+)/.exec(props)[1];

let state = null;   // { tag, android: {...}, portable: {...} } or null = no release
const server = http.createServer((req, res) => {
  const base = `http://127.0.0.1:${server.address().port}`;
  if (req.url.endsWith("/releases/latest")) {
    if (!state) { res.writeHead(404); return res.end("{}"); }
    const assets = [];
    if (state.android) assets.push({ name: "latest-android.json", browser_download_url: `${base}/dl/android` });
    if (state.portable) assets.push({ name: "latest-portable.json", browser_download_url: `${base}/dl/portable` });
    res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ tag_name: state.tag, assets }));
  }
  if (req.url === "/dl/android") { res.writeHead(200); return res.end(JSON.stringify(state.android)); }
  if (req.url === "/dl/portable") { res.writeHead(200); return res.end(JSON.stringify(state.portable)); }
  res.writeHead(404); res.end();
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const run = () => new Promise((resolve) => execFile(process.execPath, [SCRIPT], { env: { ...process.env, GITHUB_OUTPUT: "", GITHUB_STEP_SUMMARY: "", DORAVO_GH_API: `http://127.0.0.1:${server.address().port}` } },
  (err, stdout) => resolve({ code: err ? err.code : 0, out: Object.fromEntries(stdout.split("\n").filter((l) => /^\w+=/.test(l)).map((l) => l.split("="))), stdout })));

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + info}`); };
const bump = (v) => v.split(".").map((n, i) => (i === 2 ? +n - 1 : n)).join(".");   // a lower version

state = null;
let r = await run();
check("no release yet: build both", r.out.android === "true" && r.out.windows === "true" && r.out.release === "true", r.stdout);

state = { tag: `v${andV}`, android: { version: andV, versionCode: andCode }, portable: { version: winV } };
r = await run();
check("nothing raised: no release", r.code === 0 && r.out.release === "false" && r.out.android === "false" && r.out.windows === "false", r.stdout);

state = { tag: "v0.9.0", android: { version: "0.9.0", versionCode: andCode - 1 }, portable: { version: winV } };
r = await run();
check("only Android raised: build Android only", r.out.android === "true" && r.out.windows === "false" && r.out.release === "true", r.stdout);

state = { tag: "v0.9.0", android: { version: andV, versionCode: andCode }, portable: { version: bump(winV) } };
r = await run();
check("only Windows raised: build Windows only", r.out.android === "false" && r.out.windows === "true" && r.out.release === "true", r.stdout);

state = { tag: `v${andV}`, android: { version: andV, versionCode: andCode - 1 }, portable: { version: winV } };
r = await run();
check("versionCode raised but tag already used: fails with a clear message", r.code !== 0 && /already exists/.test(r.stdout), r.stdout);

server.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
