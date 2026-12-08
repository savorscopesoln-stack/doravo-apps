# Doravo Core public site v4 (SEO + AEO)

## Pages
| URL | Purpose |
|---|---|
| `/` | Home: definition, facts, 9 modules, how exams work, Kenya fit, comparison table, roles, security, plans, grouped FAQ (24) |
| `/features/online-exams`, `/offline-exams`, `/report-cards`, `/school-fees`, `/lms`, `/attendance`, `/boarding`, `/student-elections`, `/practicum`, `/timetabling`, `/live-classes`, `/professional-documents`, `/marketplace` | One page per module, each aimed at its own search ("online exam system Kenya", "school fees management system M-Pesa", ...) |
| `/plans` | Basic / Standard / Premium side by side plus a module-by-module table |

All copy lives in `src/config/landingContent.js` (home) and `src/config/featurePages.js` (module pages and plans). Edit there; everything else (pages, schema, sitemap, llms files) is generated from them.

## What the build does
`npm run build` = `vite build && node scripts/prerender-landing.mjs`. The script writes a fully rendered HTML file for every public page (`dist/index.html`, `dist/features/<slug>/index.html`, `dist/plans/index.html`) with its own title, description, canonical, Open Graph and one JSON-LD block, then writes `dist/sitemap.xml`, `dist/llms.txt` and `dist/llms-full.txt`. If a page fails to render it still gets its head tags, and the build never fails because of it.

`node scripts/prerender-landing.mjs --public` refreshes the copies in `public/`. `node scripts/sync-landing-seo.mjs` copies the home title/description into `index.html`.

## Structured data (per page)
Organization, SoftwareApplication, WebPage with speakable selectors (the question-and-answer block at the top), BreadcrumbList, HowTo (steps), ItemList (plans), FAQPage.

## Answer-engine (AEO) choices
- Every section heading is the question people ask ("Does Doravo Core accept M-Pesa?"), answered in the first sentence below it.
- A fact table (product, category, made in, payments, portals, plans) on each page.
- `llms.txt` (summary + links) and `llms-full.txt` (all page text) for AI crawlers.
- `robots.txt` lets search and AI crawlers read the public pages and blocks the app paths for all of them.
- App routes (/login, dashboards, exams) get `noindex` from `index.html`, so they never show in results.

## Claims
Only shipped features are described (update 36 adds Professional documents and Marketplace pages; Live classes shipped in update 35). Not claimed: SCORM, plagiarism checks, voting per post. CBC/CBE and CBET report cards are claimed since the institution-type feature shipped; class positions are a per-institution option (on for TTC, off for CBE/CBET).

## Apps and manual (update 36)
The top line offers the real apps (APK on Android, installer on Windows) from GitHub Releases; the site no longer offers to install itself as a web app. The user manual is `public/downloads/Doravo-Core-User-Manual.pdf` (web edition: `MANUAL_JPEG_Q=62 MANUAL_MAX_W=1200`); replace it when the manual changes.
