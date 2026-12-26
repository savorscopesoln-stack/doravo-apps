/* node apps/release/test/publish.test.mjs
   Runs publish.mjs against a fake GitHub (update 30): a first release with both apps, then an
   Android-only release that must carry the Windows files over, then a repeat that must be refused. */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = "savorscopesoln-stack/doravo-apps";

// ---------------------------------------------------------------- fake GitHub
const releases = [];   // { id, tag_name, draft, assets: [{ id, name, data }] }
let commits = 0, nextId = 1;
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const body = Buffer.concat(chunks);
    const json = (code, data) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(data)); };
    const pub = (r) => ({ id: r.id, tag_name: r.tag_name, draft: r.draft, html_url: `http://x/${r.tag_name}`,
      assets: r.assets.map((a) => ({ id: a.id, name: a.name, size: a.data.length, browser_download_url: `http://127.0.0.1:${port}/web/${REPO}/releases/download/${r.tag_name}/${a.name}` })) });
    const latest = () => [...releases].reverse().find((r) => !r.draft);
    let m;
    if (req.headers.authorization !== "Bearer test-token" && !u.pathname.startsWith("/web/")) return json(401, { message: "Bad credentials" });
    if (req.method === "GET" && u.pathname === `/api/repos/${REPO}/releases/latest`) return latest() ? json(200, pub(latest())) : json(404, { message: "Not Found" });
    if (req.method === "GET" && u.pathname === `/api/repos/${REPO}/commits`) return commits ? json(200, [{ sha: "abc" }]) : json(409, { message: "Git Repository is empty." });
    if (req.method === "PUT" && u.pathname === `/api/repos/${REPO}/contents/README.md`) { commits++; return json(201, { content: {} }); }
    if (req.method === "POST" && u.pathname === `/api/repos/${REPO}/releases`) {
      const b = JSON.parse(body); const r = { id: nextId++, tag_name: b.tag_name, draft: !!b.draft, assets: [] }; releases.push(r); return json(201, pub(r));
    }
    if ((m = u.pathname.match(new RegExp(`^/api/repos/${REPO}/releases/(\\d+)/assets$`))) && req.method === "GET") return json(200, pub(releases.find((r) => r.id === +m[1])).assets);
    if ((m = u.pathname.match(new RegExp(`^/api/repos/${REPO}/releases/assets/(\\d+)$`))) && req.method === "DELETE") {
      for (const r of releases) r.assets = r.assets.filter((a) => a.id !== +m[1]); res.writeHead(204); return res.end();
    }
    if ((m = u.pathname.match(new RegExp(`^/api/repos/${REPO}/releases/(\\d+)$`))) && req.method === "PATCH") {
      const r = releases.find((x) => x.id === +m[1]); Object.assign(r, { draft: JSON.parse(body).draft }); return json(200, pub(r));
    }
    if ((m = u.pathname.match(new RegExp(`^/uploads/repos/${REPO}/releases/(\\d+)/assets$`))) && req.method === "POST") {
      assert.equal(+req.headers["content-length"], body.length);
      const r = releases.find((x) => x.id === +m[1]); const a = { id: nextId++, name: u.searchParams.get("name"), data: body }; r.assets.push(a); return json(201, { id: a.id });
    }
    if ((m = u.pathname.match(new RegExp(`^/web/${REPO}/releases/(?:latest/download|download/([^/]+))/(.+)$`)))) {
      const r = m[1] ? releases.find((x) => x.tag_name === m[1]) : latest();
      const a = r && r.assets.find((x) => x.name === decodeURIComponent(m[2]));
      if (!a) { res.writeHead(404); return res.end(); }
      res.writeHead(200); return res.end(a.data);
    }
    json(404, { message: `no route ${req.method} ${u.pathname}` });
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

// ---------------------------------------------------------------- a fake project with built apps
const root = fs.mkdtempSync(path.join(os.tmpdir(), "doravo-release-"));
const apps = path.join(root, "apps");
fs.mkdirSync(path.join(apps, "release"), { recursive: true });
fs.copyFileSync(path.join(HERE, "..", "publish.mjs"), path.join(apps, "release", "publish.mjs"));
fs.mkdirSync(path.join(apps, "windows/out"), { recursive: true });
fs.mkdirSync(path.join(apps, "android/out"), { recursive: true });
fs.mkdirSync(path.join(apps, "kiosk/out"), { recursive: true });
fs.mkdirSync(path.join(apps, "offline-server"), { recursive: true });
fs.writeFileSync(path.join(apps, "offline-server/Doravo-School-Server-template.exe"), "generic template");
const setVersions = (win, and, code) => {
  fs.writeFileSync(path.join(apps, "windows/package.json"), JSON.stringify({ version: win }));
  fs.writeFileSync(path.join(apps, "android/app.properties"), `versionCode=${code}\nversionName=${and}\nminSdk=24\n`);
  fs.writeFileSync(path.join(apps, "kiosk/package.json"), JSON.stringify({ version: "1.0.0" }));
  fs.writeFileSync(path.join(apps, "kiosk/out/Doravo-Exam-Kiosk-1.0.0.exe"), "kiosk 1.0.0");
};
const buildWin = (v) => {
  const o = path.join(apps, "windows/out");
  fs.writeFileSync(path.join(o, `Doravo-Core-Setup-${v}.exe`), `setup ${v} ` + "x".repeat(1000));
  fs.writeFileSync(path.join(o, `Doravo-Core-Setup-${v}.exe.blockmap`), `blockmap ${v}`);
  fs.writeFileSync(path.join(o, `Doravo-Core-${v}-portable.exe`), `portable ${v} ` + "y".repeat(900));
  fs.writeFileSync(path.join(o, "latest.yml"), `version: ${v}\npath: Doravo-Core-Setup-${v}.exe\n`);
};
const buildAndroid = (v) => { fs.writeFileSync(path.join(apps, `android/out/Doravo-Core-${v}.apk`), `apk ${v}`); fs.writeFileSync(path.join(apps, `android/out/Doravo-Core-${v}.aab`), `aab ${v}`); };
const env = { ...process.env, GITHUB_TOKEN: "test-token", DORAVO_GH_API: `http://127.0.0.1:${port}/api`, DORAVO_GH_UPLOADS: `http://127.0.0.1:${port}/uploads`, DORAVO_GH_WEB: `http://127.0.0.1:${port}/web` };
// async: the fake GitHub runs in this process, so the script must not block it
const exec = (a, e = env) => new Promise((resolve) => execFile(process.execPath, [path.join(apps, "release/publish.mjs"), ...a], { env: e, encoding: "utf8" },
  (err, stdout, stderr) => resolve({ code: err ? err.code || 1 : 0, stdout, stderr })));
const run = async (...a) => { const r = await exec(a); if (r.code) assert.fail(`script failed:\n${r.stdout}\n${r.stderr}`); return r.stdout; };
const fails = async (...a) => { const r = await exec(a); assert.notEqual(r.code, 0, "expected the script to stop"); return r.stderr; };
const asset = (tag, name) => releases.find((r) => r.tag_name === tag).assets.find((a) => a.name === name);
const names = (tag) => releases.find((r) => r.tag_name === tag).assets.map((a) => a.name).sort();
let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log("ok -", name); };

try {
  await t("an empty repository: stops and explains, unless --init", async () => {
    setVersions("1.2.0", "1.2.0", 3); buildWin("1.2.0"); buildAndroid("1.2.0");
    assert.match(await fails(), /has no commits yet/);
    assert.equal(releases.length, 0);
  });

  await t("first release v1.2.0: both apps, the update files, stable names for the website, checksums", async () => {
    const out = await run("--init");
    assert.match(out, /Published/);
    const r = releases.find((x) => x.tag_name === "v1.2.0");
    assert.equal(r.draft, false);
    assert.deepEqual(names("v1.2.0"), ["Doravo-Core-1.2.0-portable.exe", "Doravo-Core-1.2.0.aab", "Doravo-Core-1.2.0.apk", "Doravo-Core-Portable.exe", "Doravo-Core-Setup-1.2.0.exe",
      "Doravo-Core-Setup-1.2.0.exe.blockmap", "Doravo-Core-Setup.exe", "Doravo-Core.apk", "Doravo-Exam-Kiosk-1.0.0.exe", "Doravo-Exam-Kiosk.exe", "Doravo-School-Server-template-v1.exe", "SHA256SUMS.txt", "latest-android.json", "latest-kiosk.json", "latest-portable.json", "latest-school-server.json", "latest.yml"]);
    const and = JSON.parse(asset("v1.2.0", "latest-android.json").data);
    assert.equal(and.versionCode, 3);
    assert.equal(and.url, `https://github.com/${REPO}/releases/download/v1.2.0/Doravo-Core-1.2.0.apk`);
    assert.equal(and.sha256, crypto.createHash("sha256").update("apk 1.2.0").digest("hex"));
    assert.equal(and.size, "apk 1.2.0".length);
    const por = JSON.parse(asset("v1.2.0", "latest-portable.json").data);
    assert.equal(por.version, "1.2.0");
    assert.equal(por.file, "Doravo-Core-1.2.0-portable.exe");
    assert.match(por.url, /\/releases\/download\/v1\.2\.0\/Doravo-Core-1\.2\.0-portable\.exe$/);
    assert.deepEqual(asset("v1.2.0", "Doravo-Core-Setup.exe").data, asset("v1.2.0", "Doravo-Core-Setup-1.2.0.exe").data);
    assert.match(asset("v1.2.0", "SHA256SUMS.txt").data.toString(), /Doravo-Core-1\.2\.0\.apk/);
    assert.match(asset("v1.2.0", "SHA256SUMS.txt").data.toString(), /Doravo-Core-1\.2\.0\.aab/);
    assert.match(asset("v1.2.0", "SHA256SUMS.txt").data.toString(), /Doravo-School-Server-template-v1\.exe/);
    assert.equal(asset("v1.2.0", "Doravo-School-Server-template-v1.exe").data.toString(), 'generic template');
    assert.match(out, /Apps now see Android 1\.2\.0 \(versionCode 3\)/);
    assert.match(out, /Apps now see Windows 1\.2\.0/);
  });

  await t("the same version again is refused", async () => {
    assert.match(await fails(), /already exists/);
  });

  await t("Android-only v1.2.1: the Windows files are carried over so the newest release has both", async () => {
    setVersions("1.2.0", "1.2.1", 4); buildAndroid("1.2.1");
    const out = await run();
    assert.match(out, /Windows {2}1\.2\.0: unchanged/);
    assert.ok(names("v1.2.1").includes("Doravo-Core-Setup-1.2.0.exe") && names("v1.2.1").includes("latest.yml") && names("v1.2.1").includes("Doravo-Core-Portable.exe"));
    assert.equal(JSON.parse(asset("v1.2.1", "latest-android.json").data).versionCode, 4);
    assert.equal(JSON.parse(asset("v1.2.1", "latest-portable.json").data).version, "1.2.0");
    assert.equal(asset("v1.2.1", "Doravo-Core.apk").data.toString(), "apk 1.2.1");
    assert.equal(asset("v1.2.1", "Doravo-Core-1.2.1.aab").data.toString(), "aab 1.2.1");
  });

  await t("Android version name raised but versionCode not: refused", async () => {
    setVersions("1.2.0", "1.2.2", 4); buildAndroid("1.2.2");
    assert.match(await fails(), /versionCode 4 is not higher/);
  });

  await t("Windows v1.3.0 with Android unchanged: the old installer's blockmap is attached for small downloads", async () => {
    setVersions("1.3.0", "1.2.1", 4); buildWin("1.3.0");
    fs.rmSync(path.join(apps, "android/out/Doravo-Core-1.2.2.apk"));
    const out = await run();
    assert.match(out, /Android {2}1\.2\.1: unchanged/);
    assert.ok(names("v1.3.0").includes("Doravo-Core-Setup-1.2.0.exe.blockmap"));
    assert.ok(names("v1.3.0").includes("Doravo-Core-Setup-1.3.0.exe"));
    assert.equal(asset("v1.3.0", "Doravo-Core.apk").data.toString(), "apk 1.2.1");
    assert.equal(asset("v1.3.0", "Doravo-Core-1.2.1.aab").data.toString(), "aab 1.2.1");
  });

  await t("--dry-run uploads nothing and writes the update files to apps/release/out", async () => {
    setVersions("1.4.0", "1.2.1", 4); buildWin("1.4.0");
    const before = releases.length;
    const out = await run("--dry-run");
    assert.match(out, /Nothing was uploaded/);
    assert.equal(releases.length, before);
    assert.ok(fs.existsSync(path.join(apps, "release/out/latest-portable.json")));
  });

  await t("without a token it stops before doing anything", async () => {
    const e = { ...env }; delete e.GITHUB_TOKEN;
    const r = await exec([], e);
    assert.notEqual(r.code, 0);
    assert.match(r.stderr, /Set GITHUB_TOKEN/);
  });
} finally {
  server.close();
  fs.rmSync(root, { recursive: true, force: true });
}
console.log(`${n} passed, 0 failed`);
