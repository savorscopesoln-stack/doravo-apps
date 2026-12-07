/* In-app updates (update 30): the parts that do not need Electron, so they can be tested with plain Node. */
"use strict";

const FEED = "https://www.doravocore.co.ke/app-updates/windows";
const GITHUB = { owner: "savorscopesoln-stack", repo: "doravo-apps" };
const GITHUB_LATEST = `https://github.com/${GITHUB.owner}/${GITHUB.repo}/releases/latest/download`;
const PORTABLE_FEEDS = [`${FEED}/latest-portable.json`, `${GITHUB_LATEST}/latest-portable.json`];

/** A file may only come from the Doravo site or this repository's releases. */
const ALLOWED_URL = new RegExp(
  "^https://(www\\.)?doravocore\\.co\\.ke/.+|^https://github\\.com/" + GITHUB.owner + "/" + GITHUB.repo + "/releases/download/.+", "i");

const CHECK_EVERY_MS = 3 * 60 * 60 * 1000;
const FIRST_CHECK_MS = 20 * 1000;

/** "1.10.0" > "1.9.3". Pre-release tags (1.2.0-beta) count as older than the release. */
function isNewer(a, b) {
  const parse = (v) => {
    const [main, pre] = String(v || "").trim().replace(/^v/i, "").split("-", 2);
    return { n: main.split(".").map((x) => parseInt(x, 10) || 0), pre: pre || "" };
  };
  const x = parse(a), y = parse(b);
  for (let i = 0; i < Math.max(x.n.length, y.n.length, 3); i++) {
    const d = (x.n[i] || 0) - (y.n[i] || 0);
    if (d) return d > 0;
  }
  if (x.pre === y.pre) return false;
  if (!x.pre) return true;     // 1.2.0 is newer than 1.2.0-beta
  if (!y.pre) return false;
  return x.pre > y.pre;
}

/** latest-portable.json: { version, file, url, sha256, size }. Returns null unless it is complete and safe. */
function checkPortableManifest(m) {
  if (!m || typeof m !== "object") return null;
  const version = String(m.version || "");
  const url = String(m.url || "");
  const sha256 = String(m.sha256 || "").toLowerCase();
  const size = Number(m.size);
  const file = String(m.file || "");
  if (!/^\d+\.\d+\.\d+([-.][0-9A-Za-z.]+)?$/.test(version)) return null;
  if (!ALLOWED_URL.test(url) || !/^[0-9a-f]{64}$/.test(sha256)) return null;
  if (!Number.isFinite(size) || size <= 0 || size > 500 * 1024 * 1024) return null;
  if (!/^[\w.-]+\.exe$/i.test(file)) return null;
  return { version, url, sha256, size, file };
}

/**
 * The portable exe cannot replace itself while it runs. When Doravo closes, this hidden script waits
 * until the old exe is free (up to 3 minutes), copies the new one over it and removes the download.
 */
function portableSwapScript(src, dst) {
  const q = (p) => String(p).replace(/%/g, "%%");
  return [
    "@echo off",
    "setlocal",
    `set "SRC=${q(src)}"`,
    `set "DST=${q(dst)}"`,
    "set /a N=0",
    ":retry",
    'copy /y /b "%SRC%" "%DST%" >nul 2>&1 && goto ok',
    "set /a N+=1",
    "if %N% geq 180 goto end",
    "ping -n 2 127.0.0.1 >nul",
    "goto retry",
    ":ok",
    'del /q "%SRC%" >nul 2>&1',
    ":end",
    '(goto) 2>nul & del "%~f0"',
    "",
  ].join("\r\n");
}

module.exports = { FEED, GITHUB, GITHUB_LATEST, PORTABLE_FEEDS, ALLOWED_URL, CHECK_EVERY_MS, FIRST_CHECK_MS, isNewer, checkPortableManifest, portableSwapScript };
