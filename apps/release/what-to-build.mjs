#!/usr/bin/env node
/**
 * Decides which apps need a new release, by comparing the versions in the code with the latest GitHub release.
 * Used by .github/workflows/apps-release.yml, so a push only builds and releases what really changed.
 *
 *   node apps/release/what-to-build.mjs
 *
 * Prints  android=true|false  windows=true|false  release=true|false  tag=v<version>
 * and appends them to $GITHUB_OUTPUT when that is set. Env: DORAVO_REPO (default savorscopesoln-stack/doravo-apps),
 * GITHUB_TOKEN (optional, avoids rate limits), DORAVO_GH_API / DORAVO_GH_WEB (tests only).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APPS = path.resolve(HERE, "..");
const REPO = process.env.DORAVO_REPO || "savorscopesoln-stack/doravo-apps";
const API = process.env.DORAVO_GH_API || "https://api.github.com";
const TOKEN = process.env.GITHUB_TOKEN || "";

const winV = JSON.parse(fs.readFileSync(path.join(APPS, "windows/package.json"), "utf8")).version;
const kioskV = JSON.parse(fs.readFileSync(path.join(APPS, "kiosk/package.json"), "utf8")).version;
const props = Object.fromEntries(fs.readFileSync(path.join(APPS, "android/app.properties"), "utf8")
  .split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => [l.split("=")[0], l.slice(l.indexOf("=") + 1).trim()]));
const andV = props.versionName;
const andCode = parseInt(props.versionCode, 10);
const newer = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const base = newer(andV, winV) ? andV : winV;

const headers = { Accept: "application/vnd.github+json", "User-Agent": "doravo-release", ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}) };
async function json(url) {
  const r = await fetch(url, { headers: url.startsWith(API) ? headers : { "User-Agent": "doravo-release" }, redirect: "follow" });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}

const latest = await json(`${API}/repos/${REPO}/releases/latest`);
const asset = async (name) => {
  const a = latest && latest.assets.find((x) => x.name === name);
  return a ? json(a.browser_download_url).catch(() => null) : null;
};
const prevAnd = await asset("latest-android.json");
const prevPort = await asset("latest-portable.json");
const prevKiosk = await asset("latest-kiosk.json");

const android = !prevAnd || andCode > prevAnd.versionCode;
const windows = !prevPort || newer(winV, prevPort.version);
const kiosk = !prevKiosk || newer(kioskV, prevKiosk.version);
let release = android || windows || kiosk;
let why = [];
if (android) why.push(`Android ${andV} (versionCode ${andCode})${prevAnd ? ` replaces ${prevAnd.version} (${prevAnd.versionCode})` : ""}`);
if (windows) why.push(`Windows ${winV}${prevPort ? ` replaces ${prevPort.version}` : ""}`);
if (kiosk) why.push(`Kiosk ${kioskV}${prevKiosk ? ` replaces ${prevKiosk.version}` : ""}`);
let tag = `v${base}`;
if (release && latest && latest.tag_name === tag) {
  if (kiosk && !android && !windows) { const v = base.split(".").map(Number); tag = `v${v[0]}.${v[1]}.${(v[2] || 0) + 1}`; }
  else { console.log(`::error::Release ${tag} already exists. Raise versionName in apps/android/app.properties and/or version in apps/windows/package.json.`); process.exit(1); }
}
if (!release) why.push(`No app version was raised (Android ${andV}/${andCode}, Windows ${winV}, Kiosk ${kioskV} are already released in ${latest.tag_name}). Nothing to release.`);

const out = { android, windows, kiosk, release, tag };
for (const [k, v] of Object.entries(out)) console.log(`${k}=${v}`);
console.log(why.join("\n"));
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(out).map(([k, v]) => `${k}=${v}`).join("\n") + "\n");
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Doravo apps release\n\n${why.map((w) => `- ${w}`).join("\n")}\n`);
