#!/usr/bin/env node
/**
 * Keeps index.html's search data in step with the landing page content.
 *
 * landingContent.js is the single source of truth (TITLE, DESC, FAQS, buildJsonLd()).
 * index.html carries a static copy so crawlers, WhatsApp/Facebook link previews and
 * AI engines that don't run JavaScript see the same title, description, FAQ and
 * structured data as the live page. This script rewrites that copy.
 *
 *   node scripts/sync-landing-seo.mjs          rewrite index.html
 *   node scripts/sync-landing-seo.mjs --check  only report; exit 1 if out of date
 *
 * Run it from the frontend folder (the one with index.html and src/).
 * It finds src/**​/landingContent.js and its site.js automatically.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const CHECK = process.argv.includes("--check");
const ROOT = process.cwd();
const INDEX = path.join(ROOT, "index.html");

function findFile(dir, name) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const hit = findFile(full, name);
      if (hit) return hit;
    } else if (entry.name === name) {
      return full;
    }
  }
  return null;
}

function fail(msg) {
  console.error(`sync-landing-seo: ${msg}`);
  process.exit(1);
}

if (!fs.existsSync(INDEX)) fail(`no index.html in ${ROOT} — run this from the frontend folder.`);
const contentPath = findFile(path.join(ROOT, "src"), "landingContent.js");
if (!contentPath) fail("could not find src/**/landingContent.js");
const sitePath = path.join(path.dirname(contentPath), "site.js");
if (!fs.existsSync(sitePath)) fail(`landingContent.js imports ./site.js but ${sitePath} is missing`);

// Load the two ES modules regardless of the project's "type" setting:
// copy them to a temp folder as .mjs and point the import at the copy.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "landing-seo-"));
fs.writeFileSync(path.join(tmp, "site.mjs"), fs.readFileSync(sitePath, "utf8"));
fs.writeFileSync(
  path.join(tmp, "landingContent.mjs"),
  fs.readFileSync(contentPath, "utf8").replace(/from\s+["']\.\/site(\.js)?["']/, 'from "./site.mjs"')
);
const content = await import(pathToFileURL(path.join(tmp, "landingContent.mjs")).href);
fs.rmSync(tmp, { recursive: true, force: true });

const { TITLE, DESC, buildJsonLd } = content;
if (!TITLE || !DESC || typeof buildJsonLd !== "function") fail("landingContent.js must export TITLE, DESC and buildJsonLd()");

const attr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const text = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
// JSON inside <script>: never allow "</" to close the tag early.
const json = JSON.stringify(buildJsonLd(), null, 2).replace(/<\//g, "<\\/");
const indentJson = json.split("\n").map((l) => "      " + l).join("\n");

const before = fs.readFileSync(INDEX, "utf8");
let html = before;
const swaps = [
  ["JSON-LD block", /(<script type="application\/ld\+json" id="landing-jsonld">)[\s\S]*?(<\/script>)/, `$1\n${indentJson}\n    $2`],
  ["<title>", /(<title>)[\s\S]*?(<\/title>)/, `$1${text(TITLE)}$2`],
  ["meta description", /(<meta\s+name="description"\s+content=")[^"]*(")/, `$1${attr(DESC)}$2`],
  ["og:title", /(<meta\s+property="og:title"\s+content=")[^"]*(")/, `$1${attr(TITLE)}$2`],
];
for (const [label, re, rep] of swaps) {
  if (!re.test(html)) fail(`index.html has no ${label} to update`);
  html = html.replace(re, rep);
}

if (html === before) {
  console.log("sync-landing-seo: index.html already matches landingContent.js");
} else if (CHECK) {
  fail("index.html is out of date with landingContent.js — run: node scripts/sync-landing-seo.mjs");
} else {
  fs.writeFileSync(INDEX, html);
  console.log("sync-landing-seo: index.html updated from " + path.relative(ROOT, contentPath));
}
