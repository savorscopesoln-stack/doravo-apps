#!/usr/bin/env node
/* =========================================================================
   IMPORT CHECK (hotfix 32a)
   Lists EVERY relative import in src/ that points at a file that is not there,
   in one go, before Vite starts. Vite stops at the first missing file, so
   without this a deploy with several missing files fails once per file.

   It matches letter case exactly, the way Vercel's Linux build does. Windows
   ignores case, so "./components/appUpdateBanner" can build on a PC and still
   fail on Vercel; this check catches that on the PC too.

   When it runs inside a git checkout it also lists imported files that exist on
   disk but were never committed (git add missed them). Those build on your PC
   and fail on Vercel, which only sees what was pushed.

   Run:  npm run check:imports      (also runs automatically before every build)
========================================================================= */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src");
const EXTS = [".js", ".jsx", ".mjs", ".ts", ".tsx", ".json", ".css"];
const CODE = /\.(m?jsx?|tsx?)$/;

/* exact-case directory listing, cached */
const listing = new Map();
function namesIn(dir) {
  if (!listing.has(dir)) {
    let names = null;
    try { names = new Set(fs.readdirSync(dir)); } catch { names = null; }
    listing.set(dir, names);
  }
  return listing.get(dir);
}
/* true only if every path segment exists with exactly this case */
function existsExact(abs) {
  const rel = path.relative(ROOT, abs);
  if (rel.startsWith("..")) return fs.existsSync(abs);
  let dir = ROOT;
  for (const seg of rel.split(path.sep)) {
    const names = namesIn(dir);
    if (!names || !names.has(seg)) return false;
    dir = path.join(dir, seg);
  }
  return true;
}
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

/* resolves like Vite: exact file, file + extension, folder/index.* ; returns the path or null */
function resolve(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec.split("?")[0]);
  const tries = [base, ...EXTS.map((e) => base + e)];
  if (isDir(base)) tries.push(...EXTS.map((e) => path.join(base, "index" + e)));
  for (const t of tries) if (isFile(t) && existsExact(t)) return t;
  return null;
}
/* the same lookup ignoring case (each folder compared case-insensitively): tells "wrong case" apart from "missing" */
function findLoose(abs) {
  const rel = path.relative(ROOT, abs);
  if (rel.startsWith("..")) return null;
  let dir = ROOT;
  for (const seg of rel.split(path.sep)) {
    const names = namesIn(dir);
    if (!names) return null;
    const hit = names.has(seg) ? seg : [...names].find((n) => n.toLowerCase() === seg.toLowerCase());
    if (!hit) return null;
    dir = path.join(dir, hit);
  }
  return isFile(dir) ? dir : null;
}
function resolveLoose(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec.split("?")[0]);
  for (const t of [base, ...EXTS.map((e) => base + e), ...EXTS.map((e) => path.join(base, "index" + e))]) {
    const hit = findLoose(t);
    if (hit) return hit;
  }
  return null;
}

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === "node_modules" || ent.name.startsWith(".")) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else if (CODE.test(ent.name)) out.push(p);
  }
  return out;
}

/* strips comments so commented-out imports are ignored (strings are kept) */
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
}
const IMPORT_RES = [
  /\bimport\s+(?:[\w*{}\s,$]+?\s+from\s+)?["'](\.{1,2}\/[^"']+)["']/g, // import x from "./a" / import "./a.css"
  /\bexport\s+(?:\*|\{[^}]*\})\s*(?:as\s+\w+\s+)?from\s+["'](\.{1,2}\/[^"']+)["']/g, // export { a } from "./a"
  /\bimport\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g, // lazy(() => import("./a"))
];

function lineOf(src, index) { return src.slice(0, index).split("\n").length; }

export function checkImports({ root = ROOT } = {}) {
  const files = walk(path.join(root, "src"));
  const problems = [];
  const used = new Set();
  for (const file of files) {
    const raw = fs.readFileSync(file, "utf8");
    const src = stripComments(raw);
    for (const re of IMPORT_RES) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(src))) {
        const spec = m[1];
        const hit = resolve(file, spec);
        if (hit) { used.add(hit); continue; }
        const loose = resolveLoose(file, spec);
        problems.push({
          file: path.relative(root, file).split(path.sep).join("/"),
          line: lineOf(src, m.index),
          spec,
          kind: loose ? "case" : "missing",
          actual: loose ? path.relative(root, loose).split(path.sep).join("/") : null,
        });
      }
    }
  }
  return { files: files.length, problems, used };
}

/* imported files that git does not track (only when this is a git checkout) */
function untracked(used) {
  let out;
  try {
    out = execFileSync("git", ["ls-files", "-z", "--", "src"], { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString("utf8");
  } catch { return null; } // no git here (Vercel build, zip copy): skip
  if (!out) return null;
  const tracked = new Set(out.split("\0").filter(Boolean).map((p) => path.resolve(ROOT, p)));
  return [...used].filter((p) => !tracked.has(p)).map((p) => path.relative(ROOT, p).split(path.sep).join("/")).sort();
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { files, problems, used } = checkImports();
  const loose = untracked(used);
  if (problems.length) {
    const missing = problems.filter((p) => p.kind === "missing");
    const cased = problems.filter((p) => p.kind === "case");
    console.error(`\nImport check FAILED: ${problems.length} import(s) in src/ point at files that are not there.\n`);
    if (missing.length) {
      console.error("Missing files (copy them from the latest Doravo update zip, then git add them):");
      for (const p of missing) console.error(`  ${p.file}:${p.line}  imports "${p.spec}"`);
      const need = [...new Set(missing.map((p) => path.relative(ROOT, path.resolve(ROOT, path.dirname(p.file), p.spec)).split(path.sep).join("/")))].sort();
      console.error("\n  Needed:\n" + need.map((n) => `    frontend/${n}  (.jsx / .js)`).join("\n"));
    }
    if (cased.length) {
      console.error("\nWrong letter case (works on Windows, fails on Vercel):");
      for (const p of cased) console.error(`  ${p.file}:${p.line}  imports "${p.spec}" but the file is ${p.actual}`);
    }
    console.error("");
    process.exit(1);
  }
  if (loose && loose.length) {
    console.error(`\nImport check FAILED: ${loose.length} file(s) are used by the app but were never committed to git,`);
    console.error("so they exist on this computer but NOT on GitHub/Vercel. Run  git add -A  then commit and push:\n");
    for (const p of loose) console.error(`  frontend/${p}`);
    console.error("");
    process.exit(1);
  }
  console.log(`Import check passed (${files} files, every relative import found with the exact letter case${loose ? ", all committed" : ""}).`);
}
