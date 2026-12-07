/* Writes dist/sw-precache.json: the list of public app files of this release (code, styles, fonts, app icons)
   that public/lms-sw.js saves on a student's or teacher's phone so every screen opens with no internet
   (update 9). Public build files only: nothing under /api, /uploads, /templates or /offline-exams. */
import { readdirSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { createHash } from "node:crypto";

const DIST = new URL("../dist/", import.meta.url).pathname;
const KEEP = /^(assets\/[^/]+\.(js|css)|fonts\/[^/]+\.(woff2?|ttf|otf)|assets\/(favicon-192|favicon-512|app-icon-192|app-icon-512|apple-touch-icon)\.png|manifest\.webmanifest|icons\.svg|favicon\.(ico|svg))$/i;
const SKIP = /^(api|uploads|templates|offline-exams|invigilator-app|downloads)\//;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(relative(DIST, p).split(sep).join("/"));
  }
  return out;
}

if (!existsSync(DIST)) { console.error("write-sw-precache: dist/ not found (run vite build first)"); process.exit(1); }
const files = walk(DIST).filter((f) => KEEP.test(f) && !SKIP.test(f)).sort();
const bytes = files.reduce((n, f) => n + statSync(join(DIST, f)).size, 0);
const version = createHash("sha256").update(files.join("\n")).digest("hex").slice(0, 12);
writeFileSync(join(DIST, "sw-precache.json"), JSON.stringify({ version, files: files.map((f) => "/" + f) }));
console.log(`sw-precache.json: ${files.length} files, ${(bytes / 1048576).toFixed(1)} MB before compression, version ${version}`);
