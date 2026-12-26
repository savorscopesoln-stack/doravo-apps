#!/usr/bin/env node
/* Publishes a new version of the Doravo Core apps to GitHub Releases (update 30).
   Every installed app checks this release and updates itself (see apps/README-APPS.md, "In-app updates").

   Usage (from the project folder, after building the apps):
     GITHUB_TOKEN=github_pat_xxx node apps/release/publish.mjs [--notes "What changed"] [--dry-run] [--init]

   - GITHUB_TOKEN: a fine-grained token for the repository with "Contents: Read and write".
     On Windows PowerShell:  $env:GITHUB_TOKEN="github_pat_xxx"; node apps/release/publish.mjs
   - The release tag is v<version>. Android (apps/android/app.properties) and Windows
     (apps/windows/package.json) normally have the same version. If only one app was rebuilt, the
     other app's files are copied from the previous release, so the newest release always has both.
   - The release is created as a draft, every file is uploaded, and only then is it published, so an
     app never sees half a release.
   - --dry-run builds the update files in apps/release/out/ and uploads nothing.
   - --init: if the repository has no commits yet, create a README so a release can be made.
   Needs Node 18 or newer. */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APPS = path.resolve(HERE, "..");
const REPO = process.env.DORAVO_REPO || "savorscopesoln-stack/doravo-apps";
// test hooks only (apps/release/test): point the script at a fake GitHub
const API = process.env.DORAVO_GH_API || "https://api.github.com";
const UPLOADS = process.env.DORAVO_GH_UPLOADS || "https://uploads.github.com";
const WEB = process.env.DORAVO_GH_WEB || "https://github.com";
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const DRY = flag("--dry-run");
const OUT = path.join(HERE, "out");
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";

const die = (m) => { console.error(`\n✖ ${m}\n`); process.exit(1); };
const say = (m) => console.log(m);
const sha = (buf, alg = "sha256", enc = "hex") => crypto.createHash(alg).update(buf).digest(enc);

if (!DRY && !TOKEN) die("Set GITHUB_TOKEN first (a fine-grained token for " + REPO + " with Contents: Read and write).");
if (typeof fetch !== "function") die("Node 18 or newer is needed.");

// ------------------------------------------------------------------ versions and built files
const winPkg = JSON.parse(fs.readFileSync(path.join(APPS, "windows/package.json"), "utf8"));
const props = Object.fromEntries(fs.readFileSync(path.join(APPS, "android/app.properties"), "utf8")
  .split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => [l.split("=")[0], l.slice(l.indexOf("=") + 1).trim()]));
const WIN_V = winPkg.version;
const KIOSK_V = JSON.parse(fs.readFileSync(path.join(APPS, "kiosk/package.json"), "utf8")).version;
const AND_V = props.versionName;
const AND_CODE = parseInt(props.versionCode, 10);
const newer = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
let VERSION = newer(AND_V, WIN_V) ? AND_V : WIN_V;
let TAG = `v${VERSION}`;
const dl = (tag, name) => `https://github.com/${REPO}/releases/download/${tag}/${name}`;   // written into the update files: always the real GitHub

const winFiles = {
  setup: path.join(APPS, `windows/out/Doravo-Core-Setup-${WIN_V}.exe`),
  blockmap: path.join(APPS, `windows/out/Doravo-Core-Setup-${WIN_V}.exe.blockmap`),
  latestYml: path.join(APPS, "windows/out/latest.yml"),
  portable: path.join(APPS, `windows/out/Doravo-Core-${WIN_V}-portable.exe`),
};
const andFiles = { apk: path.join(APPS, `android/out/Doravo-Core-${AND_V}.apk`) };
const andAab = path.join(APPS, `android/out/Doravo-Core-${AND_V}.aab`);
const kioskFiles = { exe: path.join(APPS, `kiosk/out/Doravo-Exam-Kiosk-${KIOSK_V}.exe`) };
const templateFile = path.join(APPS, 'offline-server/Doravo-School-Server-template.exe');
const templateName = 'Doravo-School-Server-template-v1.exe';
const have = (o) => Object.values(o).every((f) => fs.existsSync(f));
if (have(winFiles) && !fs.readFileSync(winFiles.latestYml, "utf8").includes(`version: ${WIN_V}`)) die(`windows/out/latest.yml is not for ${WIN_V}. Rebuild Windows (npm run dist).`);

// ------------------------------------------------------------------ GitHub
async function gh(method, url, body, headers = {}) {
  const r = await fetch(url.startsWith("http") ? url : API + url, {
    method,
    headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "doravo-release", ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}), ...headers },
    body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body),
  });
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: r.status, ok: r.ok, data };
}
async function download(url) {
  const r = await fetch(url, { headers: { "User-Agent": "doravo-release", Accept: "application/octet-stream" }, redirect: "follow" });
  if (!r.ok) throw new Error(`download ${url}: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

async function previousRelease() {
  const r = await gh("GET", `/repos/${REPO}/releases/latest`);
  if (r.status === 404) return null;
  if (!r.ok) die(`Could not read the latest release (${r.status}): ${JSON.stringify(r.data)}`);
  return r.data;
}
async function assetJson(rel, name) {
  const a = rel && rel.assets.find((x) => x.name === name);
  if (!a) return null;
  try { return JSON.parse((await download(a.browser_download_url)).toString("utf8")); } catch { return null; }
}
async function assetBuf(rel, name) {
  const a = rel && rel.assets.find((x) => x.name === name);
  if (!a) throw new Error(`the previous release has no ${name}`);
  return download(a.browser_download_url);
}

// ------------------------------------------------------------------ main
const files = new Map();   // name -> Buffer
const add = (name, buf) => files.set(name, buf);

const prev = DRY && !TOKEN ? await previousRelease().catch(() => null) : await previousRelease();
const prevAnd = await assetJson(prev, "latest-android.json");
const prevPort = await assetJson(prev, "latest-portable.json");
const prevKiosk = await assetJson(prev, "latest-kiosk.json");
const prevWinV = prevPort && prevPort.version;
if (prev && prev.tag_name === TAG && !flag("--replace")) {
  const androidChanged = !prevAnd || AND_CODE > prevAnd.versionCode, windowsChanged = !prevPort || newer(WIN_V, prevPort.version), kioskChanged = !prevKiosk || newer(KIOSK_V, prevKiosk.version);
  if (kioskChanged && !androidChanged && !windowsChanged) { const v = VERSION.split(".").map(Number); VERSION = `${v[0]}.${v[1]}.${(v[2] || 0) + 1}`; TAG = `v${VERSION}`; }
  else die(`Release ${TAG} already exists. Raise the version (Android versionName + versionCode, Windows package.json), rebuild, and run again.`);
}

say(`Repository: ${REPO}\nRelease:    ${TAG}${DRY ? "  (dry run)" : ""}\nPrevious:   ${prev ? prev.tag_name : "none"}\n`);

// Android
let android;
if (have(andFiles) && (!prevAnd || AND_CODE > prevAnd.versionCode)) {
  const apk = fs.readFileSync(andFiles.apk);
  const name = `Doravo-Core-${AND_V}.apk`;
  add(name, apk);
  add("Doravo-Core.apk", apk);
  if (fs.existsSync(andAab)) add(path.basename(andAab), fs.readFileSync(andAab));
  android = { version: AND_V, versionCode: AND_CODE, file: name, url: dl(TAG, name), sha256: sha(apk), size: apk.length };
  if (fs.existsSync(andAab)) android.aab = path.basename(andAab);
  say(`Android  ${AND_V} (versionCode ${AND_CODE}): new`);
} else if (prevAnd) {
  if (have(andFiles) && AND_CODE <= prevAnd.versionCode && AND_V !== prevAnd.version) die(`Android versionCode ${AND_CODE} is not higher than the released ${prevAnd.versionCode}. Raise versionCode in apps/android/app.properties.`);
  const apk = await assetBuf(prev, prevAnd.file);
  add(prevAnd.file, apk);
  add("Doravo-Core.apk", apk);
  const previousAab = prevAnd.aab || `Doravo-Core-${prevAnd.version}.aab`;
  if (prev.assets.some((a) => a.name === previousAab)) add(previousAab, await assetBuf(prev, previousAab));
  android = { ...prevAnd, url: dl(TAG, prevAnd.file) };
  say(`Android  ${prevAnd.version}: unchanged, copied from ${prev.tag_name}`);
} else die(`apps/android/out/Doravo-Core-${AND_V}.apk is missing. Build it: bash apps/android/build.sh`);
android.released = new Date().toISOString();
add("latest-android.json", Buffer.from(JSON.stringify(android, null, 2) + "\n"));

// Windows
if (have(winFiles) && (!prevWinV || newer(WIN_V, prevWinV))) {
  const setup = fs.readFileSync(winFiles.setup), portable = fs.readFileSync(winFiles.portable);
  add(path.basename(winFiles.setup), setup);
  add(path.basename(winFiles.blockmap), fs.readFileSync(winFiles.blockmap));
  add("latest.yml", fs.readFileSync(winFiles.latestYml));
  add(path.basename(winFiles.portable), portable);
  add("Doravo-Core-Setup.exe", setup);
  add("Doravo-Core-Portable.exe", portable);
  const pname = path.basename(winFiles.portable);
  add("latest-portable.json", Buffer.from(JSON.stringify({ version: WIN_V, file: pname, url: dl(TAG, pname), sha256: sha(portable), size: portable.length, released: new Date().toISOString() }, null, 2) + "\n"));
  // the previous installer's blockmap lets installed apps download only the changed parts
  if (prevWinV && prevWinV !== WIN_V) {
    const old = `Doravo-Core-Setup-${prevWinV}.exe.blockmap`;
    try { add(old, await assetBuf(prev, old)); } catch { /* full download then */ }
  }
  say(`Windows  ${WIN_V}: new`);
} else if (prevWinV) {
  if (have(winFiles) && !newer(WIN_V, prevWinV) && WIN_V !== prevWinV) die(`Windows ${WIN_V} is older than the released ${prevWinV}.`);
  for (const name of [`Doravo-Core-Setup-${prevWinV}.exe`, `Doravo-Core-Setup-${prevWinV}.exe.blockmap`, "latest.yml", prevPort.file, "Doravo-Core-Setup.exe", "Doravo-Core-Portable.exe"]) {
    add(name, await assetBuf(prev, name));
  }
  add("latest-portable.json", Buffer.from(JSON.stringify({ ...prevPort, url: dl(TAG, prevPort.file) }, null, 2) + "\n"));
  say(`Windows  ${prevWinV}: unchanged, copied from ${prev.tag_name}`);
} else die(`The Windows files for ${WIN_V} are missing in apps/windows/out. Build them: cd apps/windows && npm run dist`);

// Exam kiosk (portable; it deliberately does not auto-update during an exam)
if (have(kioskFiles) && (!prevKiosk || newer(KIOSK_V, prevKiosk.version))) {
  const exe = fs.readFileSync(kioskFiles.exe), name = path.basename(kioskFiles.exe);
  add(name, exe); add("Doravo-Exam-Kiosk.exe", exe);
  add("latest-kiosk.json", Buffer.from(JSON.stringify({ version: KIOSK_V, file: name, url: dl(TAG, name), sha256: sha(exe), size: exe.length, released: new Date().toISOString() }, null, 2) + "\n"));
  say(`Kiosk    ${KIOSK_V}: new`);
} else if (prevKiosk) {
  if (have(kioskFiles) && !newer(KIOSK_V, prevKiosk.version) && KIOSK_V !== prevKiosk.version) die(`Kiosk ${KIOSK_V} is older than the released ${prevKiosk.version}.`);
  const exe = await assetBuf(prev, prevKiosk.file); add(prevKiosk.file, exe); add("Doravo-Exam-Kiosk.exe", exe);
  add("latest-kiosk.json", Buffer.from(JSON.stringify({ ...prevKiosk, url: dl(TAG, prevKiosk.file) }, null, 2) + "\n"));
  say(`Kiosk    ${prevKiosk.version}: unchanged, copied from ${prev.tag_name}`);
} else die(`apps/kiosk/out/Doravo-Exam-Kiosk-${KIOSK_V}.exe is missing. Build it: cd apps/kiosk && npm run dist`);

// Generic offline template (built in CI; never committed as source). It is also published to a dedicated prerelease for website builds.
let template = null;
if (fs.existsSync(templateFile)) template = fs.readFileSync(templateFile);
else if (prev && prev.assets.some((a) => a.name === templateName)) template = await assetBuf(prev, templateName);
if (template) {
  add(templateName, template);
  add('latest-school-server.json', Buffer.from(JSON.stringify({ version: 'v1', file: templateName, url: dl(TAG, templateName), sha256: sha(template), size: template.length, released: new Date().toISOString() }, null, 2) + '\n'));
} else if (process.env.GITHUB_ACTIONS === 'true') die(`The generic offline template is missing. Run the template job before publishing.`);

// checksums
const sums = [...files.entries()].filter(([n]) => /\.(exe|apk|aab)$/.test(n)).map(([n, b]) => `${sha(b)}  ${n}`).join("\n") + "\n";
add("SHA256SUMS.txt", Buffer.from(sums));

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const [n, b] of files) if (!/\.(exe|apk|aab|blockmap)$/.test(n)) fs.writeFileSync(path.join(OUT, n), b);
say(`\nFiles (${files.size}):`);
for (const [n, b] of files) say(`  ${n.padEnd(44)} ${(b.length / 1048576).toFixed(1).padStart(7)} MB`);
if (DRY) { say(`\nDry run: the update files are in ${path.relative(process.cwd(), OUT)}. Nothing was uploaded.`); process.exit(0); }

// an empty repository cannot have releases
const commits = await gh("GET", `/repos/${REPO}/commits?per_page=1`);
if (commits.status === 409) {
  if (!flag("--init")) die(`${REPO} has no commits yet, and GitHub needs one before a release. Push your project first, or run again with --init to add a README.`);
  const readme = `# Doravo Core apps\n\nReleases of the Doravo Core apps for Android and Windows. The apps download their updates from here.\n`;
  const r = await gh("PUT", `/repos/${REPO}/contents/README.md`, { message: "Add README", content: Buffer.from(readme).toString("base64") });
  if (!r.ok) die(`Could not create the first commit (${r.status}): ${JSON.stringify(r.data)}`);
  say("Created README.md (first commit).");
}

const notes = opt("--notes") || `Doravo Core apps ${VERSION}.\n\nInstalled apps update themselves. New installs: download Doravo-Core.apk (Android), Doravo-Core-Setup.exe (Windows) or Doravo-Core-Portable.exe (Windows, no installing).`;
// 1.3.0: a fixed last line the website reads (landing page: the version of each app on GitHub)
const notesWithVersions = `${notes.trim()}\n\nApp versions: Android ${AND_V}, Windows ${WIN_V}, Kiosk ${KIOSK_V}.`;
let rel;
if (prev && prev.tag_name === TAG) rel = prev;   // --replace
else {
  const r = await gh("POST", `/repos/${REPO}/releases`, { tag_name: TAG, name: `Doravo Core apps ${VERSION}`, body: notesWithVersions, draft: true, prerelease: false });
  if (!r.ok) die(`Could not create the release (${r.status}): ${JSON.stringify(r.data)}`);
  rel = r.data;
}
say(`\nUploading to the draft release ${TAG}…`);
for (const [name, buf] of files) {
  for (let attempt = 1; ; attempt++) {
    const list = await gh("GET", `/repos/${REPO}/releases/${rel.id}/assets?per_page=100`);
    const old = (list.data || []).find((a) => a.name === name);
    if (old) await gh("DELETE", `/repos/${REPO}/releases/assets/${old.id}`);
    process.stdout.write(`  ${name} … `);
    const up = await gh("POST", `${UPLOADS}/repos/${REPO}/releases/${rel.id}/assets?name=${encodeURIComponent(name)}`, buf,
      { "Content-Type": name.endsWith(".json") ? "application/json" : name.endsWith(".apk") ? "application/vnd.android.package-archive" : "application/octet-stream", "Content-Length": String(buf.length) });
    if (up.ok) { say("ok"); break; }
    say(`failed (${up.status})`);
    if (attempt >= 3) die(`Upload of ${name} failed: ${JSON.stringify(up.data)}. The release is still a draft; run again with --replace.`);
  }
}
const pub = await gh("PATCH", `/repos/${REPO}/releases/${rel.id}`, { draft: false, make_latest: "true" });
if (!pub.ok) die(`Could not publish the release (${pub.status}): ${JSON.stringify(pub.data)}`);
say(`\nPublished: ${pub.data.html_url}`);

// check what the apps will see
await new Promise((r) => setTimeout(r, 3000));
try {
  const seen = JSON.parse((await download(`${WEB}/${REPO}/releases/latest/download/latest-android.json`)).toString("utf8"));
  say(`Apps now see Android ${seen.version} (versionCode ${seen.versionCode}).`);
  const yml = (await download(`${WEB}/${REPO}/releases/latest/download/latest.yml`)).toString("utf8");
  say(`Apps now see Windows ${(yml.match(/^version:\s*(.+)$/m) || [])[1]}.`);
} catch (e) { say(`(Could not read the release back yet: ${e.message}. GitHub can take a minute.)`); }
say("\nInstalled apps pick this up within 3 hours while they are open, and install it when they are closed.");
