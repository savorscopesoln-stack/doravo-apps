#!/usr/bin/env node
/* =========================================================
   PRERENDER THE PUBLIC PAGES (runs after `vite build`)
   For "/", every /features/<slug> page and /plans it writes a static
   HTML file with the page's own <title>, description, canonical,
   Open Graph tags, JSON-LD, CSS and fully rendered content, so search
   engines, link previews and AI engines that do not run JavaScript see
   the real page. It also writes sitemap.xml, llms.txt and llms-full.txt
   from the same content files.

     dist/index.html                       home (also the SPA shell for every other route)
     dist/features/<slug>/index.html       one per feature page
     dist/plans/index.html

   Uses Vite's SSR loader, so it renders the exact components the browser
   uses. It never fails a deploy: if rendering a page fails, that page still
   gets its head data (title, description, JSON-LD) on top of the normal app
   shell, and the build exits 0.

     node scripts/prerender-landing.mjs            after vite build (the build script runs it)
     node scripts/prerender-landing.mjs --public   only rewrite public/sitemap.xml, llms.txt, llms-full.txt
========================================================= */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import React from "react";
import { renderToString } from "react-dom/server";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const PUBLIC_ONLY = process.argv.includes("--public");
const FONTS = "https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,600;0,700;0,800;0,900;1,700;1,800;1,900&family=Manrope:wght@400;500;600;700;800&display=swap";

const attr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const text = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const jsonScript = (obj) => `<script type="application/ld+json" id="landing-jsonld">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`;

/* Replace every SEO tag in the shell's <head> with this page's set. */
function setHead(html, { title, desc, url, image, jsonld, css }) {
  html = html
    .replace(/<title>[\s\S]*?<\/title>/, "")
    .replace(/<meta\s+name="(description|keywords|robots|twitter:[^"]+)"[\s\S]*?\/>\s*/g, "")
    .replace(/<meta\s+property="og:[^"]+"[\s\S]*?\/>\s*/g, "")
    .replace(/<link\s+rel="canonical"[^>]*>\s*/g, "")
    .replace(/<script type="application\/ld\+json" id="landing-jsonld">[\s\S]*?<\/script>\s*/g, "");
  const head = [
    `<title>${text(title)}</title>`,
    `<meta name="description" content="${attr(desc)}" />`,
    `<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" />`,
    `<link rel="canonical" href="${attr(url)}" />`,
    `<link rel="alternate" hreflang="en-KE" href="${attr(url)}" />`,
    `<link rel="alternate" hreflang="x-default" href="${attr(url)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="Doravo Core" />`,
    `<meta property="og:locale" content="en_KE" />`,
    `<meta property="og:title" content="${attr(title)}" />`,
    `<meta property="og:description" content="${attr(desc)}" />`,
    `<meta property="og:url" content="${attr(url)}" />`,
    `<meta property="og:image" content="${attr(image)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="Doravo Core: school management system with online exams" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${attr(title)}" />`,
    `<meta name="twitter:description" content="${attr(desc)}" />`,
    `<meta name="twitter:image" content="${attr(image)}" />`,
    `<link rel="stylesheet" href="${FONTS}" />`,
    jsonScript(jsonld),
    css ? `<style id="landing-tokens">${css}</style>` : "",
  ].filter(Boolean).join("\n    ");
  return html.replace("</head>", `    ${head}\n  </head>`);
}

/* Fill #root with the rendered page; the guard empties it if the URL is not this page and starts the loading
   screen instead (update 28: app pages such as /login used to stay blank until the app code had arrived)
   (the home file is also served for /login, /dashboard and every other app route). */
function setBody(html, body, routePath) {
  const guard = `<script>(function(){var p=location.pathname.replace(/\\/+$/,"")||"/";if(p!==${JSON.stringify(routePath)}){var r=document.getElementById("root");r&&(r.innerHTML="");var s=document.getElementById("landing-tokens");s&&s.remove();window.__dvBootMount&&window.__dvBootMount()}})()</script>`;
  const out = html.replace(/(<div id="root">)[\s\S]*?(<\/div>\s*<\/body>)/, () => `<div id="root">${body}</div>\n    ${guard}\n  </body>`);
  if (out === html) throw new Error("could not find #root to fill");
  return out;
}

/* ---------------- sitemap + llms files ---------------- */
function seoFiles({ SITE_URL, LAST_UPDATED, DEFINITION, PROOF_LINE, FACTS, FAQS, FEATURE_PAGES, PLANS_PAGE, PLANS, SITE, APP_DOWNLOADS = [], APP_VERSION = "" }) {
  const abs = (u) => (u.startsWith("/") ? SITE_URL + u : u);
  const pages = [{ path: "/", priority: "1.0" }, ...FEATURE_PAGES.map((p) => ({ path: p.path, priority: "0.8" })), { path: PLANS_PAGE.path, priority: "0.7" }, { path: "/learn", priority: "0.7" }]; // update 35: the public live-classes catalogue (an app page, not prerendered)
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url>
    <loc>${SITE_URL}${p.path}</loc>
    <lastmod>${LAST_UPDATED}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>${p.priority}</priority>
  </url>`).join("\n")}
</urlset>
`;

  const llms = `# Doravo Core

> ${DEFINITION}

${PROOF_LINE}

## Key facts
${FACTS.map(([k, v]) => `- ${k}: ${v}`).join("\n")}
- Website: ${SITE_URL}/
- Company: Doravo (${"https://www.doravo.co.ke"})
- Last updated: ${LAST_UPDATED}

## Pages
- [Home](${SITE_URL}/): overview, modules, security, plans and FAQ
${FEATURE_PAGES.map((p) => `- [${p.name}](${SITE_URL}${p.path}): ${p.short}`).join("\n")}
- [Plans](${SITE_URL}${PLANS_PAGE.path}): Basic, Standard and Premium compared module by module

## Plans
${PLANS.map((p) => `- ${p.name}: ${p.tagline} ${p.sms}.`).join("\n")}

## Apps (version ${APP_VERSION}; install steps: ${SITE_URL}/#download)
${APP_DOWNLOADS.map((d) => `- [${d.title}](${abs(d.href)}): ${d.needs}, ${d.size}`).join("\n")}
- iPhone, iPad and Mac: open the school's Doravo link and use Install now (no download)

## Contact
- Demo requests: WhatsApp ${SITE.whatsappDisplay} (preferred) or ${SITE.email}

## Optional
- [Full text of every page](${SITE_URL}/llms-full.txt)
`;

  const full = [
    `# Doravo Core: full site content`,
    `Source: ${SITE_URL}/  Last updated: ${LAST_UPDATED}`,
    ``,
    `## What is Doravo Core?`,
    DEFINITION,
    ``,
    PROOF_LINE,
    ``,
    `## Frequently asked questions`,
    ...FAQS.flatMap(([q, a]) => [`### ${q}`, a, ``]),
    ...[...FEATURE_PAGES, PLANS_PAGE].flatMap((p) => [
      `---`,
      ``,
      `## ${p.h1}`,
      `URL: ${SITE_URL}${p.path}`,
      ``,
      p.lede,
      ``,
      `### ${p.question}`,
      p.answer,
      ``,
      ...(p.facts ? [p.facts.map(([k, v]) => `- ${k}: ${v}`).join("\n"), ``] : []),
      ...(p.highlights ? [`### What you get`, p.highlights.map(([t, c]) => `- ${t}: ${c}`).join("\n"), ``] : []),
      ...(p.steps ? [`### How it works`, p.steps.map(([t, c], i) => `${i + 1}. ${t}: ${c}`).join("\n"), ``] : []),
      ...(p.plans ? [`### Plans`, p.plans.map((x) => `- ${x.name}: ${x.includes.join("; ")}. ${x.sms}.`).join("\n"), ``] : []),
      ...p.faqs.flatMap(([q, a]) => [`### ${q}`, a, ``]),
    ]),
    `---`,
    `Contact: WhatsApp ${SITE.whatsappDisplay}, ${SITE.email}`,
    ``,
  ].join("\n");

  return { "sitemap.xml": sitemap, "llms.txt": llms, "llms-full.txt": full };
}

/* ---------------- main ---------------- */
const vite = await createServer({ root, logLevel: "error", server: { middlewareMode: true }, appType: "custom" });
try {
  const content = await vite.ssrLoadModule("/src/config/landingContent.js");
  const feats = await vite.ssrLoadModule("/src/config/featurePages.js");
  const { SITE } = await vite.ssrLoadModule("/src/config/site.js");
  const files = seoFiles({ ...content, ...feats, SITE });
  const outDir = PUBLIC_ONLY ? path.join(root, "public") : dist;

  if (!PUBLIC_ONLY && !fs.existsSync(path.join(dist, "index.html"))) {
    console.warn("[prerender] dist/index.html missing, skipped");
  } else {
    for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(outDir, name), body);
    console.log(`[prerender] wrote ${Object.keys(files).join(", ")} to ${path.relative(root, outDir)}/`);
  }

  if (!PUBLIC_ONLY && fs.existsSync(path.join(dist, "index.html"))) {
    const shell = fs.readFileSync(path.join(dist, "index.html"), "utf8");
    const { LANDING_CSS } = await vite.ssrLoadModule("/src/config/landingStyles.js");
    const css = LANDING_CSS.replace(/@import url\([^)]*\);\s*/, "");
    const { StaticRouter } = await import("react-router-dom");
    const { default: Landing } = await vite.ssrLoadModule("/src/pages/Landing.jsx");
    const fp = await vite.ssrLoadModule("/src/pages/FeaturePage.jsx");

    const routes = [
      { path: "/", title: content.TITLE, desc: content.DESC, jsonld: content.buildJsonLd(), el: () => React.createElement(Landing) },
      ...feats.FEATURE_PAGES.map((p) => ({ path: p.path, title: p.title, desc: p.desc, jsonld: feats.buildPageJsonLd(p), el: () => React.createElement(fp.default, { slug: p.slug }) })),
      { path: feats.PLANS_PAGE.path, title: feats.PLANS_PAGE.title, desc: feats.PLANS_PAGE.desc, jsonld: feats.buildPageJsonLd(feats.PLANS_PAGE), el: () => React.createElement(fp.PlansPage) },
    ];

    let ok = 0;
    for (const r of routes) {
      const url = `${content.SITE_URL}${r.path === "/" ? "/" : r.path}`;
      let html = setHead(shell, { title: r.title, desc: r.desc, url, image: content.OG_IMAGE, jsonld: r.jsonld, css });
      try {
        const body = renderToString(React.createElement(StaticRouter, { location: r.path }, r.el()));
        html = setBody(html, body, r.path);
        ok += 1;
      } catch (e) {
        console.warn(`[prerender] could not render ${r.path}, head data only:`, e.message);
      }
      const file = r.path === "/" ? path.join(dist, "index.html") : path.join(dist, r.path.slice(1), "index.html");
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, html);
    }
    console.log(`[prerender] ${ok}/${routes.length} public pages rendered into dist/`);
  }
} catch (e) {
  console.warn("[prerender] skipped:", e.message);
} finally {
  await vite.close();
}
