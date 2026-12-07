#!/usr/bin/env node
/* =========================================================================
   UI RULES CHECK  —  run by `npm run check:ui` and automatically before every
   `npm run build` (prebuild). Fails the build if the rules in UI_RULES.md are
   broken:

     1. NO ACCENT BORDERS — no thick one-sided coloured border (left / top /
        right, 2px or more) used as a stripe on a card, panel, header, box or
        quote. (Spinners, tab underlines, avatar rings, full outlines and bottom
        rules are fine.)
     2. NO POPUPS — no dimmed "modal card in the middle of the screen". A
        full-screen overlay (position: fixed + inset: 0) must be an opaque
        full-screen page, not a translucent backdrop.

   A line that is a genuine, reviewed exception can carry the comment
   `ui-rules-allow` (with a reason) on the same line or the line above.
========================================================================= */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
const exts = new Set([".js", ".jsx", ".css"]);
const problems = [];

// Reviewed exceptions — keep this list short and give a reason. Each entry matches a file
// (path ends with) and a piece of the offending line. NOT tab/page popups.
const ALLOW = [
  ["components/BiometricPrompt.jsx", "zIndex: 10000", "system biometric sign-in sheet, not a page or tab"],
  ["components/TrialBanner.jsx", "zIndex: 3000", "blocking 'trial ended' notice"],
  ["components/LampBackground.jsx", "bk-front", "decorative 3D book illustration on the landing page"],
  ["pages/Dashboard.jsx", ".dash-backdrop", "scrim behind the mobile sidebar drawer"],
  ["pages/Student/StudentLayout.jsx", ".dash-backdrop", "scrim behind the mobile sidebar drawer"],
  ["pages/teacher/TeacherLayout.jsx", ".dash-backdrop", "scrim behind the mobile sidebar drawer"],
  ["pages/Landing.jsx", ".dv-overlay", "scrim behind the landing-page mobile menu drawer"],
  ["pages/ReportDownload.jsx", ".rd-success-overlay", "full-page success animation on the public report link"],
  ["pages/Student/TakeEAssessment.jsx", "rgba(5,8,14,0.85)", "exam lock screen shown while the student is taking an exam"],
  ["config/landingStyles.js", "border-left:3px solid var(--gold)", "landing page: pull-quote note on the dark section (owner-approved design exception)"],
  ["config/landingStyles.js", "border-top:5px solid var(--brand)", "landing page: hero product mock-up card (owner-approved design exception)"],
];
const isAllowListed = (rel, line) => ALLOW.some(([f, frag]) => rel.endsWith(f) && line.includes(frag));

const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (exts.has(path.extname(e.name))) check(p);
  }
};

const allowed = (lines, i) => /ui-rules-allow/.test(lines[i]) || (i > 0 && /ui-rules-allow/.test(lines[i - 1]));
// the lines of the style object that contains line i (one-liners stay one line)
const objWindow = (lines, i) => {
  let a = i, b = i;
  while (a > 0 && !/[{}]/.test(lines[a - 1])) a--;
  if (a > 0 && /\{/.test(lines[a - 1]) && !/\}/.test(lines[a - 1])) a--;
  while (b < lines.length - 1 && !/\}/.test(lines[b])) b++;
  return lines.slice(a, b + 1).join("\n");
};
// a round, animated element (loading spinner): its one coloured arc is a border on purpose
const isSpinner = (lines, i) => {
  const ctx = objWindow(lines, i);
  return /borderRadius:\s*"50%"|border-radius:\s*50%/.test(ctx) && /animation|spin/i.test(ctx);
};

// 1. accent borders ---------------------------------------------------------
const jsBorder = /border(Left|Top|Right)\s*:\s*[`"'][^`"']*?(\d+(?:\.\d+)?)px\s+solid/g;
const jsWidth = /border(Left|Top|Right)Width\s*:\s*(\d+(?:\.\d+)?)/g;
const cssBorder = /border-(left|top|right)\s*:\s*(\d+(?:\.\d+)?)px\s+solid/g;

// 2. popups -----------------------------------------------------------------
const translucent = /background\s*:\s*[`"']?\s*(rgba?\([^)]*,\s*0?\.\d+\)|var\(--backdrop\))/;

function check(file) {
  const lines = fs.readFileSync(file, "utf8").split("\n");
  const rel = path.relative(path.resolve(root, ".."), file);
  lines.forEach((line, i) => {
    if (allowed(lines, i) || isAllowListed(rel, line)) return;
    for (const re of [jsBorder, cssBorder]) {
      re.lastIndex = 0;
      for (let m; (m = re.exec(line)); ) {
        if (Number(m[2]) >= 2 && !isSpinner(lines, i))
          problems.push([rel, i + 1, "accent border stripe — remove it (UI_RULES.md §1)", line.trim().slice(0, 110)]);
      }
    }
    const tw = line.match(/\bborder-(l|t|r)-([2-9]|[1-9]\d)\b/);
    if (tw && !/spinner|animate-spin/.test(line)) problems.push([rel, i + 1, "Tailwind accent border — remove it (UI_RULES.md §1)", line.trim().slice(0, 110)]);
    jsWidth.lastIndex = 0;
    for (let m; (m = jsWidth.exec(line)); ) {
      if (Number(m[2]) >= 2) problems.push([rel, i + 1, "thick one-sided border width (UI_RULES.md §1)", line.trim().slice(0, 110)]);
    }
  });
  // popups: look at the style object that holds every `inset: 0` that is also position: fixed
  lines.forEach((line, i) => {
    if (!/inset\s*:\s*0\b/.test(line) || allowed(lines, i) || isAllowListed(rel, line)) return;
    const win = objWindow(lines, i);
    if (isAllowListed(rel, win)) return;
    if (!/position\s*:\s*["'`]?fixed/.test(win)) return;
    if (translucent.test(win)) problems.push([rel, i + 1, "dimmed popup backdrop — overlays must be opaque full-screen pages (UI_RULES.md §2)", line.trim().slice(0, 110)]);
  });
}

walk(root);

if (problems.length) {
  console.error(`\nUI rules check failed — ${problems.length} problem(s). See frontend/UI_RULES.md\n`);
  for (const [f, l, why, code] of problems) console.error(`  ${f}:${l}  ${why}\n      ${code}`);
  console.error("");
  process.exit(1);
}
console.log("UI rules check passed.");
